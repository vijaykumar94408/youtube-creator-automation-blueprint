import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildMusicBed, findTrack, musicProblems } from '../audio/music.js';
import { buildSoundBed, checkLoudness, measureFileLoudness, muxFinal } from '../audio/mix.js';
import { writePlinks } from '../audio/plinks.js';
import { checkCues, formatSrt, parseSrt } from '../captions/captions.js';
import { DEFAULT_BOUNCE, simulateBounce, type BounceParams } from '../core/bounce.js';
import { loadPackage } from '../core/contentPackage.js';
import type { Logger } from '../core/logger.js';
import type { CaptionCue } from '../core/timeline.js';
import { checkRender, probe } from '../media/ffmpeg.js';
import { bundleVideo, prepareBrowser, renderComposition, type Progress } from './render.js';

/**
 * Build a code-made satisfying loop Short (D-064): simulation -> frames (Remotion) + bounce sounds (synthesised)
 * + optional quiet music -> mux -> checks. No narration, no downloaded visuals. Nothing is uploaded.
 */

export interface BuildLoopOptions {
  projectsDir: string;
  contentId: string;
  preview: boolean;
  concurrency: number;
  log: Logger;
  onProgress: Progress;
}

function cue(index: number, startMs: number, endMs: number, text: string): CaptionCue {
  return { index, startMs, endMs, text, words: [{ text, display: text, startMs, endMs }] };
}

export async function buildLoop(o: BuildLoopOptions) {
  const step = (m: string) => {
    o.log.info(m);
    o.onProgress(m);
  };
  const pkg = loadPackage(o.projectsDir, o.contentId);
  const spec = pkg.storyboard.loop;
  if (!spec) throw new Error(`"${o.contentId}" has no storyboard.loop; use build-short for narrated Shorts.`);
  const params: BounceParams = {
    ...DEFAULT_BOUNCE,
    fps: pkg.storyboard.fps,
    durationSec: spec.durationSec,
    gravity: spec.gravity,
    growPerBounce: spec.growPerBounce,
    ball: { ...DEFAULT_BOUNCE.ball, vx: spec.ballVx, r: spec.ballRadius },
  };
  const sim = simulateBounce(params);
  const durationMs = params.durationSec * 1000;
  const finishMs = sim.finishFrame !== null ? Math.round((sim.finishFrame / params.fps) * 1000) : null;
  step(`Simulation: ${sim.bounceMs.length} bounces${finishMs ? `, fills the circle at ${(finishMs / 1000).toFixed(1)} s` : ', does not fill the circle'}`);

  const audioDir = path.join(pkg.dir, 'audio');
  const renderDir = path.join(pkg.dir, 'render');
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(renderDir, { recursive: true });

  // Sound: synthesised plinks (as the "narration" track) + quiet music or the generated bed.
  const plinks = path.join(pkg.dir, 'narration.wav');
  writePlinks(sim.bounceMs, durationMs, plinks);
  const bed = path.join(audioDir, 'bed.wav');
  const music = pkg.storyboard.music ? { ...findTrack(pkg.storyboard.music.trackId), startSec: pkg.storyboard.music.startSec } : undefined;
  if (music) await buildMusicBed(music.file, music.startSec, durationMs, bed);
  else await buildSoundBed(durationMs, bed);
  step(`Audio: ${sim.bounceMs.length} plinks${music ? ` + "${music.track.title}"` : ''}`);

  // Captions = the on-screen text (there is no speech).
  const cues = [cue(1, 0, 3300, spec.hook)];
  if (finishMs) cues.push(cue(2, finishMs, Math.min(durationMs - 100, finishMs + 3500), spec.finish));
  const captionsFile = path.join(pkg.dir, pkg.metadata.captions.file);
  writeFileSync(captionsFile, formatSrt(cues), 'utf8');

  // Frames.
  await prepareBrowser(step);
  const serveUrl = await bundleVideo(step);
  const scale = o.preview ? 0.5 : 1;
  const silent = path.join(renderDir, o.preview ? 'preview-540p.silent.mp4' : 'short.silent.mp4');
  await renderComposition({
    serveUrl, id: 'BounceLoop', out: silent, scale, concurrency: o.concurrency, onProgress: step,
    inputProps: { params, hook: spec.hook, finish: spec.finish, hueStart: spec.hueStart },
  });
  const output = path.join(renderDir, o.preview ? 'preview-540p.mp4' : 'short.mp4');
  await muxFinal(silent, plinks, bed, output, music ? 1 : 0); // the sine bed clashes with the pentatonic plinks
  rmSync(silent, { force: true });
  step(`Muxed: ${output}`);

  const result = await probe(output);
  const loudness = await measureFileLoudness(output);
  const problems = [
    ...checkRender(result, { width: 1080 * scale, height: 1920 * scale, fps: params.fps, durationSec: params.durationSec }),
    ...checkCues(parseSrt(readFileSync(captionsFile, 'utf8')), result.durationSec * 1000),
    ...checkLoudness(loudness),
    ...(music ? musicProblems(music.track, pkg.metadata.youtube.description) : []),
    ...(music && !pkg.rights.assets.some((a) => a.id === music.track.id) ? [`rights-manifest.json: add the music track "${music.track.id}" as an asset`] : []),
  ];
  const report = { contentId: o.contentId, builtAt: new Date().toISOString(), preview: o.preview, kind: 'bounce', bounces: sim.bounceMs.length, finishMs, probe: result, loudness, problems };
  writeFileSync(path.join(renderDir, o.preview ? 'auto-checks-preview.json' : 'auto-checks.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  step(problems.length ? `Automated checks: ${problems.length} problem(s)` : 'Automated checks: PASS');
  return { output, captions: captionsFile, durationSec: result.durationSec, loudness, problems, bounces: sim.bounceMs.length, finishMs };
}
