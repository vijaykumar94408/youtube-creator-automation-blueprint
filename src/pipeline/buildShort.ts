import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { writeSfxTrack } from '../audio/sfx.js';
import { buildNarrationTrack, buildSoundBed, checkLoudness, measureFileLoudness, muxFinal } from '../audio/mix.js';
import { buildMusicBed, findTrack, musicProblems } from '../audio/music.js';
import type { AppConfig } from '../core/config.js';
import { IMAGES_DIR, resolveSceneImages, syncRightsManifest } from '../images/sources.js';
import { defaultVoiceFor, narrate } from '../audio/narrator.js';
import { checkCues, formatSrt, parseSrt } from '../captions/captions.js';
import { loadPackage } from '../core/contentPackage.js';
import type { Logger } from '../core/logger.js';
import { checkRender, probe, type ProbeResult } from '../media/ffmpeg.js';
import { bundleVideo, prepareBrowser, renderPoster, renderSilentVideo, type Progress } from './render.js';
import { paceSummary, shotLengths } from './shots.js';
import { buildTimeline, type SceneAudio } from './timeline.js';

/**
 * End-to-end build of one vertical Short from a content package:
 *   narration (Windows voice) -> timeline -> captions.srt -> sound bed -> Remotion frames
 *   -> FFmpeg audio mix + mux -> poster -> automated checks.
 * Writes into the package folder; media outputs are git-ignored. Nothing is uploaded.
 */

/**
 * Default speaking rate for Shorts: +4 is about 32% faster than the engine's normal pace (D-072).
 * The owner found the normal pace slow for Shorts ("the voice has lag", 2026-12-07), and +2 still slow.
 */
export const SHORT_DEFAULT_RATE = 4;

export interface BuildShortOptions {
  projectsDir: string;
  contentId: string;
  /** true = 540x960 preview (render/preview-540p.mp4); false = final 1080x1920 (render/short.mp4). */
  preview: boolean;
  /** Voice id (see src/audio/narrator.ts VOICES); default = the package language's default voice. */
  voice?: string;
  /** Speaking rate -10..10; default = the storyboard's voiceRate, else SHORT_DEFAULT_RATE. */
  rate?: number;
  concurrency: number;
  log: Logger;
  onProgress: Progress;
  /** Needed only when the storyboard has scene pictures (API keys, D-061). */
  config?: Pick<AppConfig, 'images'>;
}

export interface BuildShortResult {
  output: string;
  poster: string;
  captions: string;
  durationSec: number;
  probe: ProbeResult;
  loudness: { integratedLufs: number; truePeakDb: number };
  problems: string[];
  timingScale: number[];
  voice: string;
  voiceCredit: string | null;
}

export async function buildShort(o: BuildShortOptions): Promise<BuildShortResult> {
  const step = (msg: string) => {
    o.log.info(msg);
    o.onProgress(msg);
  };
  const pkg = loadPackage(o.projectsDir, o.contentId);
  if (pkg.metadata.format !== 'short') throw new Error(`"${o.contentId}" is a ${pkg.metadata.format} package; build-short needs format "short".`);

  const audioDir = path.join(pkg.dir, 'audio');
  const renderDir = path.join(pkg.dir, 'render');
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(renderDir, { recursive: true });

  // 1. Narration per scene.
  const spoken = pkg.storyboard.scenes.filter((s) => s.narration.trim().length > 0);
  const voiceSpec = o.voice ?? defaultVoiceFor(pkg.metadata.captions.language);
  const rate = o.rate ?? pkg.storyboard.voiceRate ?? SHORT_DEFAULT_RATE;
  step(`Narration: ${spoken.length} scene(s) with "${voiceSpec}", rate ${rate >= 0 ? '+' : ''}${rate}`);
  const { voice, clips } = await narrate(
    spoken.map((s) => ({ id: s.id, text: s.narration })),
    { voice: voiceSpec, rate, outDir: path.join(audioDir, 'scenes') },
  );
  const audio: SceneAudio[] = clips.map((c) => ({ sceneId: c.id, wav: c.wav, durationMs: c.durationMs, words: c.words }));

  // 2. Scene pictures (downloaded once, then reused), recorded in the rights manifest.
  const sceneImages = await resolveSceneImages(pkg.dir, pkg.storyboard, o.config ?? { images: {} }, { onProgress: step });
  let imageNotes: string[] = [];
  if (sceneImages.length) {
    const sync = syncRightsManifest(pkg.dir, sceneImages);
    step(`Pictures: ${sceneImages.length} scene(s)${sync.added.length ? `, rights manifest updated (${sync.added.join(', ')})` : ''}`);
    if (sync.reviewReset) imageNotes = ['Pictures changed after the owner review, so the review in rights-manifest.json was reset. Review the new render.'];
  }

  // 3. Timeline + captions.
  const { timeline, placements } = buildTimeline(pkg.storyboard, pkg.metadata, audio, sceneImages.reduce((m, i) => m.set(i.sceneId, [...(m.get(i.sceneId) ?? []), i.file]), new Map<string, string[]>()));
  writeFileSync(path.join(renderDir, 'timeline.json'), `${JSON.stringify(timeline, null, 2)}\n`, 'utf8');
  const captionsFile = path.join(pkg.dir, pkg.metadata.captions.file);
  writeFileSync(captionsFile, formatSrt(timeline.cues), 'utf8');
  step(`Timeline: ${(timeline.durationMs / 1000).toFixed(2)} s, ${timeline.scenes.length} scenes, ${timeline.cues.length} caption cues`);

  // 3. Audio tracks.
  const narrationWav = path.join(pkg.dir, 'narration.wav');
  await buildNarrationTrack(placements, timeline.durationMs, narrationWav);
  const bedWav = path.join(audioDir, 'bed.wav');
  const music = pkg.storyboard.music ? { ...findTrack(pkg.storyboard.music.trackId), startSec: pkg.storyboard.music.startSec } : undefined;
  if (music) {
    await buildMusicBed(music.file, music.startSec, timeline.durationMs, bedWav);
    step(`Audio: narration track and music bed ready ("${music.track.title}" by ${music.track.artist})`);
  } else {
    await buildSoundBed(timeline.durationMs, bedWav);
    step('Audio: narration track and generated sound bed ready');
  }

  // Soft blip at every picture change (not at the very start), D-066.
  const sfxWav = path.join(audioDir, 'sfx.wav');
  const cutsMs = timeline.scenes.flatMap((sc) => {
    const starts = sc.shots?.length ? sc.shots.map((sh) => sc.startFrame + sh.from) : [sc.startFrame];
    return starts.map((f) => Math.round((f / timeline.fps) * 1000));
  }).filter((ms) => ms > 0);
  const pace = paceSummary(shotLengths(timeline.scenes, timeline.fps));
  const spotlights = timeline.scenes.filter((sc) => sc.spotlight).length;
  step(`Pace: ${pace.shots} shots, average ${pace.averageSec} s, longest ${pace.longestSec} s${spotlights ? `; ${spotlights} spotlight(s)` : ''}`);
  if (pace.warning) step(`Note: ${pace.warning}`);
  for (const sc of timeline.scenes) {
    if (!sc.spotlight) continue;
    const on = sc.shots?.filter((sh) => sh.from <= sc.spotlight!.from).pop()?.file ?? 'no picture';
    step(`Spotlight: scene "${sc.id}" at ${((sc.startFrame + sc.spotlight.from) / timeline.fps).toFixed(2)} s on ${on}, focus ${sc.spotlight.x}% ${sc.spotlight.y}% (check it is on the subject)`);
  }
  writeSfxTrack(cutsMs, timeline.durationMs, sfxWav);

  // 4. Frames.
  await prepareBrowser(step);
  const serveUrl = await bundleVideo(step, sceneImages.length ? path.join(pkg.dir, IMAGES_DIR) : undefined);
  const scale = o.preview ? 0.5 : 1;
  const silent = path.join(renderDir, o.preview ? 'preview-540p.silent.mp4' : 'short.silent.mp4');
  await renderSilentVideo({ serveUrl, timeline, out: silent, scale, concurrency: o.concurrency, onProgress: step });

  // 5. Mux.
  const output = path.join(renderDir, o.preview ? 'preview-540p.mp4' : 'short.mp4');
  // Transition sounds are off (2026-12-06: the owner disliked both the noise whoosh, "shh", and the tonal blip,
  // "ting ting"). sfx.wav is still written so it can be switched back on for a test.
  await muxFinal(silent, narrationWav, bedWav, output, music ? 1 : undefined, { duck: true });
  rmSync(silent, { force: true });
  step(`Muxed: ${output}`);

  // 6. Poster.
  const poster = path.join(renderDir, o.preview ? 'poster-preview.png' : 'poster.png');
  await renderPoster(serveUrl, { title: pkg.metadata.youtube.title, subtitle: '', image: timeline.scenes.find((s) => s.image)?.image, theme: timeline.theme }, poster, scale);

  // 7. Automated checks.
  const result = await probe(output);
  const expected = { width: timeline.width * scale, height: timeline.height * scale, fps: timeline.fps, durationSec: timeline.durationMs / 1000 };
  const loudness = await measureFileLoudness(output);
  const problems = [
    ...checkRender(result, expected),
    ...checkCues(parseSrt(readFileSync(captionsFile, 'utf8')), result.durationSec * 1000),
    ...checkLoudness(loudness),
    ...(voice.credit && !pkg.metadata.youtube.description.includes(voice.credit)
      ? [`metadata.json: youtube.description must include the voice credit: "${voice.credit}"`]
      : []),
    ...(music ? musicProblems(music.track, pkg.metadata.youtube.description) : []),
    ...imageNotes,
    ...(music && !pkg.rights.assets.some((a) => a.id === music.track.id)
      ? [`rights-manifest.json: add the music track "${music.track.id}" as an asset`]
      : []),
  ];
  const report = {
    contentId: o.contentId,
    builtAt: new Date().toISOString(),
    preview: o.preview,
    output: path.relative(pkg.dir, output),
    voice: voice.id,
    voiceLanguage: voice.language,
    voiceLicence: voice.licence,
    voiceCredit: voice.credit,
    music: music ? { id: music.track.id, title: music.track.title, artist: music.track.artist, licence: music.track.licence } : null,
    timingScale: clips.map((c) => Number(c.scale.toFixed(4))),
    probe: result,
    expected,
    loudness,
    captionCues: timeline.cues.length,
    pace: { ...pace, spotlights },
    problems,
  };
  writeFileSync(path.join(renderDir, o.preview ? 'auto-checks-preview.json' : 'auto-checks.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  step(problems.length === 0 ? 'Automated checks: PASS' : `Automated checks: ${problems.length} problem(s)`);

  if (!existsSync(output)) throw new Error('Render finished but the output file is missing.');
  return { output, poster, captions: captionsFile, durationSec: result.durationSec, probe: result, loudness, problems, timingScale: report.timingScale, voice: voice.id, voiceCredit: voice.credit };
}
