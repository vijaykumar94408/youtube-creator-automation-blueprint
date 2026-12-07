import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { findTrack } from '../audio/music.js';
import { checkLoudness, measureFileLoudness } from '../audio/mix.js';
import { wavBytes } from '../audio/plinks.js';
import { loadPackage } from '../core/contentPackage.js';
import type { Logger } from '../core/logger.js';
import { checkRender, probe, runFfmpeg } from '../media/ffmpeg.js';

/**
 * Long "slow TV" study timer (Pomodoro) built with FFmpeg only (D-064, D-065): a slowly moving colour
 * gradient, a big countdown, FOCUS/BREAK labels, the session number, a soft chime at every change and
 * licensed calm music. FFmpeg is used instead of Remotion because hours of frames would take too long
 * to render on this laptop. Nothing is uploaded.
 */

export interface TimerSpec {
  focusMin: number;
  breakMin: number;
  cycles: number;
  /** Music track ids from assets/music/tracks.json, played in order and looped. */
  trackIds: string[];
  /** Two gradient colours (hex without #). */
  colors: [string, string];
}

export interface BuildTimerOptions {
  projectsDir: string;
  contentId: string;
  /** Render only the first n seconds (quick check). */
  previewSec?: number;
  log: Logger;
  onProgress: (m: string) => void;
}

const FONT = "C\\:/Windows/Fonts/segoeuib.ttf";

/** Seconds -> "HH:MM:SS" for chapters. */
export const hms = (s: number) => [Math.floor(s / 3600), Math.floor((s % 3600) / 60), Math.floor(s % 60)].map((n) => String(n).padStart(2, '0')).join(':');

/** Phase start times (s) and labels, for chimes and YouTube chapters. */
export function timerPhases(spec: TimerSpec): { at: number; label: string }[] {
  const cycle = (spec.focusMin + spec.breakMin) * 60;
  const out: { at: number; label: string }[] = [];
  for (let c = 0; c < spec.cycles; c++) {
    out.push({ at: c * cycle, label: `Focus ${c + 1}` });
    out.push({ at: c * cycle + spec.focusMin * 60, label: `Break ${c + 1}` });
  }
  return out;
}

/** Expression for the seconds left in the current phase (FFmpeg expression syntax). */
export function secondsLeftExpr(spec: TimerSpec): string {
  const cycle = (spec.focusMin + spec.breakMin) * 60;
  const focus = spec.focusMin * 60;
  return `trunc(if(lt(mod(t,${cycle}),${focus}),${focus}-mod(t,${cycle}),${cycle}-mod(t,${cycle}))+0.999)`;
}

/**
 * Video filter graph: gradient background + countdown, label and session text. Text with expressions is read
 * from files (`textDir`, a path relative to the working directory, without a drive letter) so that FFmpeg's
 * escaping stays simple.
 */
export function timerVideoFilter(spec: TimerSpec, textDir: string): { graph: string; files: Record<string, string> } {
  const cycle = (spec.focusMin + spec.breakMin) * 60;
  const S = secondsLeftExpr(spec);
  const files = {
    'countdown.txt': `%{eif:trunc(${S}/60):d:2}:%{eif:mod(${S},60):d:2}`,
    'session.txt': `Session %{eif:trunc(t/${cycle})+1:d} of ${spec.cycles}`,
  };
  const isFocus = `lt(mod(t,${cycle}),${spec.focusMin * 60})`; // inside '...' commas need no escaping
  const dir = textDir.replace(/\\/g, '/');
  const graph = [
    `[0:v]scale=1920:1080:flags=bicubic,format=yuv420p,`,
    `drawtext=fontfile='${FONT}':text='FOCUS':x=(w-tw)/2:y=250:fontsize=110:fontcolor=white@0.9:enable='${isFocus}',`,
    `drawtext=fontfile='${FONT}':text='BREAK':x=(w-tw)/2:y=250:fontsize=110:fontcolor=0xfde68a:enable='not(${isFocus})',`,
    `drawtext=fontfile='${FONT}':textfile=${dir}/countdown.txt:x=(w-tw)/2:y=(h-th)/2+20:fontsize=300:fontcolor=white:shadowcolor=black@0.35:shadowx=0:shadowy=8,`,
    `drawtext=fontfile='${FONT}':textfile=${dir}/session.txt:x=(w-tw)/2:y=h-260:fontsize=56:fontcolor=white@0.85[v]`,
  ].join('\n');
  return { graph, files };
}

/** Audio graph: looped music (input 1) + one chime (input 2) at each phase start. */
export function timerAudioFilter(phaseStartsSec: number[]): string {
  const n = phaseStartsSec.length;
  const split = `[2:a]asplit=${n}${phaseStartsSec.map((_, i) => `[ch${i}]`).join('')}`;
  const delays = phaseStartsSec.map((at, i) => `[ch${i}]adelay=${Math.round(at * 1000)}:all=1[c${i}]`);
  const mix = `[1:a]${phaseStartsSec.map((_, i) => `[c${i}]`).join('')}amix=inputs=${n + 1}:normalize=0:duration=first[a]`;
  return [split, ...delays, mix].join(';\n');
}

/** A soft two-note bell, synthesised (no samples). */
function chime(): Buffer {
  const sr = 48000;
  const n = Math.round(2.5 * sr);
  const out = new Float32Array(n);
  for (const [f, start] of [[659.25, 0], [987.77, 0.35]] as const) {
    const s0 = Math.round(start * sr);
    for (let k = 0; s0 + k < n; k++) {
      const t = k / sr;
      out[s0 + k]! += 0.35 * Math.min(1, t / 0.005) * Math.exp(-t / 0.6) * (Math.sin(2 * Math.PI * f * t) + 0.25 * Math.sin(2 * Math.PI * 2 * f * t));
    }
  }
  return wavBytes(out, sr);
}

export async function buildTimer(o: BuildTimerOptions) {
  const step = (m: string) => {
    o.log.info(m);
    o.onProgress(m);
  };
  const pkg = loadPackage(o.projectsDir, o.contentId);
  const spec = pkg.storyboard.timer;
  if (!spec) throw new Error(`"${o.contentId}" has no storyboard.timer.`);
  const totalSec = (spec.focusMin + spec.breakMin) * 60 * spec.cycles;
  const lengthSec = o.previewSec ? Math.min(o.previewSec, totalSec) : totalSec;
  const audioDir = path.join(pkg.dir, 'audio');
  const renderDir = path.join(pkg.dir, 'render');
  mkdirSync(audioDir, { recursive: true });
  mkdirSync(renderDir, { recursive: true });

  // Music: the tracks in order, levelled once, then looped by FFmpeg.
  const files = spec.trackIds.map((id) => findTrack(id).file);
  const loop = path.join(audioDir, 'music-loop.wav');
  await runFfmpeg([
    ...files.flatMap((f) => ['-i', f]),
    '-filter_complex', `${files.map((_, i) => `[${i}:a]`).join('')}concat=n=${files.length}:v=0:a=1,loudnorm=I=-15:TP=-3:LRA=11,aresample=48000[a]`,
    '-map', '[a]', '-ac', '2', loop,
  ]);
  const chimeFile = path.join(audioDir, 'chime.wav');
  writeFileSync(chimeFile, chime());
  const phases = timerPhases(spec).filter((p) => p.at < lengthSec);
  step(`Audio: ${files.length} track(s) looped, ${phases.length} chime(s)`);

  const filterFile = path.join(audioDir, 'timer-filter.txt');
  const textDir = path.relative(process.cwd(), audioDir);
  if (/^[A-Za-z]:|\.\./.test(textDir)) throw new Error('Run build-timer from the repository folder.');
  const { graph, files: texts } = timerVideoFilter(spec, textDir);
  for (const [name, text] of Object.entries(texts)) writeFileSync(path.join(audioDir, name), text);
  writeFileSync(filterFile, `${graph};\n${timerAudioFilter(phases.map((p) => p.at))}`);

  const output = path.join(renderDir, o.previewSec ? 'preview.mp4' : 'long.mp4');
  step(`Encoding ${hms(lengthSec)} with FFmpeg (about ${Math.round(lengthSec / 300)} min on this laptop)...`);
  await runFfmpeg([
    '-f', 'lavfi', '-i', `gradients=s=480x270:r=25:c0=0x${spec.colors[0]}:c1=0x${spec.colors[1]}:speed=0.002:duration=${lengthSec}`,
    '-stream_loop', '-1', '-i', loop,
    '-i', chimeFile,
    '-/filter_complex', filterFile,
    '-map', '[v]', '-map', '[a]', '-t', String(lengthSec),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', output,
  ]);
  const result = await probe(output);
  const loudness = await measureFileLoudness(output);
  const problems = [...checkRender(result, { width: 1920, height: 1080, fps: 25, durationSec: lengthSec }), ...(loudness.integratedLufs >= -18 && loudness.integratedLufs <= -13 ? [] : checkLoudness(loudness))]; // calm study music may sit below -14 LUFS
  step(problems.length ? `Automated checks: ${problems.length} problem(s)` : 'Automated checks: PASS');
  const chapters = timerPhases(spec).map((p) => `${hms(p.at)} ${p.label}`);
  return { output, durationSec: result.durationSec, loudness, problems, chapters };
}
