import { runFfmpeg, runFfmpegCapture } from '../media/ffmpeg.js';
import type { AudioPlacement } from '../pipeline/timeline.js';

/** Audio assembly with FFmpeg: narration track, an original generated sound bed, and the final mux. */

const SAMPLE_RATE = 48000;

/** Place every narration clip at its offset on one 48 kHz mono track of exactly `totalMs`. */
export async function buildNarrationTrack(placements: readonly AudioPlacement[], totalMs: number, out: string): Promise<void> {
  const totalSec = (totalMs / 1000).toFixed(3);
  if (placements.length === 0) {
    await runFfmpeg(['-f', 'lavfi', '-i', `anullsrc=r=${SAMPLE_RATE}:cl=mono`, '-t', totalSec, out]);
    return;
  }
  const inputs = placements.flatMap((p) => ['-i', p.wav]);
  const chains = placements.map((p, i) => `[${i}:a]aresample=${SAMPLE_RATE},adelay=${p.offsetMs}:all=1[a${i}]`);
  const labels = placements.map((_, i) => `[a${i}]`).join('');
  const filter = `${chains.join(';')};${labels}amix=inputs=${placements.length}:normalize=0:dropout_transition=0,apad,atrim=0:${totalSec}[out]`;
  await runFfmpeg([...inputs, '-filter_complex', filter, '-map', '[out]', '-ac', '1', '-ar', String(SAMPLE_RATE), '-c:a', 'pcm_s16le', out]);
}

/**
 * Original ambient bed generated from sine tones (A major triad), with slow tremolo, low-pass and fades.
 * Made by code in this project, so it needs no licence (recorded in the rights manifest as generated-by-code).
 */
export async function buildSoundBed(totalMs: number, out: string): Promise<void> {
  const d = (totalMs / 1000).toFixed(3);
  const fadeOutStart = Math.max(0, totalMs / 1000 - 1.5).toFixed(3);
  const tones = [110, 220, 277.18, 329.63];
  const inputs = tones.flatMap((f) => ['-f', 'lavfi', '-i', `sine=frequency=${f}:sample_rate=${SAMPLE_RATE}:duration=${d}`]);
  const labels = tones.map((_, i) => `[${i}:a]`).join('');
  const filter =
    `${labels}amix=inputs=${tones.length}:normalize=1,tremolo=f=0.25:d=0.35,lowpass=f=900,` +
    `afade=t=in:st=0:d=1.5,afade=t=out:st=${fadeOutStart}:d=1.5,volume=0.5[out]`;
  await runFfmpeg([...inputs, '-filter_complex', filter, '-map', '[out]', '-ac', '1', '-c:a', 'pcm_s16le', out]);
}

/** YouTube plays back at about -14 LUFS; -1.5 dBTP leaves headroom for AAC encoding. */
export const LOUDNESS_TARGET = { I: -14, TP: -1.5, LRA: 11 };

export interface LoudnessMeasurement {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** Pull the JSON block that FFmpeg's loudnorm filter prints at the end of a measuring pass. */
export function parseLoudnormJson(stderr: string): LoudnessMeasurement {
  const start = stderr.lastIndexOf('{');
  const end = stderr.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('loudnorm did not report a measurement');
  const m = JSON.parse(stderr.slice(start, end + 1)) as Partial<LoudnessMeasurement>;
  for (const key of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'] as const) {
    if (m[key] === undefined || !Number.isFinite(Number(m[key]))) throw new Error(`loudnorm measurement is missing ${key}`);
  }
  return m as LoudnessMeasurement;
}

/** Integrated loudness (LUFS) and true peak (dBTP) of a finished file. */
export async function measureFileLoudness(file: string): Promise<{ integratedLufs: number; truePeakDb: number }> {
  const stderr = await runFfmpegCapture(['-nostats', '-i', file, '-af', `loudnorm=I=${LOUDNESS_TARGET.I}:print_format=json`, '-f', 'null', '-']);
  const m = parseLoudnormJson(stderr);
  return { integratedLufs: Number(m.input_i), truePeakDb: Number(m.input_tp) };
}

/** Problems if loudness is more than 1 LU from target or the true peak is above -1 dBTP. */
export function checkLoudness(l: { integratedLufs: number; truePeakDb: number }): string[] {
  const problems: string[] = [];
  if (Math.abs(l.integratedLufs - LOUDNESS_TARGET.I) > 1) {
    problems.push(`loudness is ${l.integratedLufs.toFixed(1)} LUFS, expected ${LOUDNESS_TARGET.I} ±1`);
  }
  if (l.truePeakDb > -1) problems.push(`true peak is ${l.truePeakDb.toFixed(1)} dBTP, expected at most -1`);
  return problems;
}

/**
 * Narration -> stereo + gentle 3:1 compression (TTS voices are peaky: about -21 LUFS with -2 dBTP peaks,
 * so plain normalisation would stop at ~-16 LUFS to protect peaks). Bed -> quiet stereo. Then mix.
 */
const mixChain = (narr: number, bed: number, bedVolume: number, opts: MixOptions = {}, sfx?: number) => {
  // Voice clean-up (2026-12-06, owner heard "shh"): cut rumble and hiss, soften harsh "s/sh" sounds (de-esser)
  // before the compressor, which would otherwise make them louder.
  const narration =
    `[${narr}:a]highpass=f=70,lowpass=f=11000,deesser=i=0.6:m=0.6:f=0.5:s=o,` +
    `pan=stereo|c0=c0|c1=c0,acompressor=threshold=-24dB:ratio=3:attack=5:release=150:makeup=3dB`;
  const bedIn = `[${bed}:a]volume=${bedVolume},pan=stereo|c0=c0|c1=c0`;
  const sfxIn = sfx === undefined ? '' : `[${sfx}:a]volume=${opts.sfxVolume ?? 0.35},pan=stereo|c0=c0|c1=c0[fx];`;
  const inputs = sfx === undefined ? 2 : 3;
  const fx = sfx === undefined ? '' : '[fx]';
  if (!opts.duck) return `${narration}[n];${bedIn}[bed];${sfxIn}[n][bed]${fx}amix=inputs=${inputs}:normalize=0:duration=first`;
  // Ducking: the music drops while the voice speaks and comes back in the pauses.
  return (
    `${narration},asplit=2[n][key];${bedIn}[bedraw];${sfxIn}` +
    `[bedraw][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350:makeup=1[bed];` +
    `[n][bed]${fx}amix=inputs=${inputs}:normalize=0:duration=first`
  );
};

export interface MixOptions {
  /** Lower the music while the voice speaks (sidechain compression). */
  duck?: boolean;
  /** Optional sound-effects track (same length as the narration). */
  sfxFile?: string;
  sfxVolume?: number;
}

const { I, TP, LRA } = LOUDNESS_TARGET;

/**
 * Mix narration + quiet bed, normalise loudness for YouTube with two-pass loudnorm (measure, then apply
 * a linear correction — single-pass undershoots on short clips), and mux with the silent video.
 * Video is copied unchanged; audio becomes AAC 48 kHz stereo.
 */
export async function muxFinal(video: string, narration: string, bed: string, out: string, bedVolume = 0.18, opts: MixOptions = {}): Promise<LoudnessMeasurement> {
  const sfxArgs = opts.sfxFile ? ['-i', opts.sfxFile] : [];
  const stderr = await runFfmpegCapture([
    '-nostats', '-i', narration, '-i', bed, ...sfxArgs,
    '-filter_complex', `${mixChain(0, 1, bedVolume, opts, opts.sfxFile ? 2 : undefined)},loudnorm=I=${I}:TP=${TP}:LRA=${LRA}:print_format=json`,
    '-f', 'null', '-',
  ]);
  const m = parseLoudnormJson(stderr);
  const loudnorm =
    `loudnorm=I=${I}:TP=${TP}:LRA=${LRA}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:` +
    `measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  await runFfmpeg([
    '-i', video, '-i', narration, '-i', bed, ...sfxArgs,
    '-filter_complex', `${mixChain(1, 2, bedVolume, opts, opts.sfxFile ? 3 : undefined)},${loudnorm},aresample=${SAMPLE_RATE}[a]`,
    '-map', '0:v:0', '-map', '[a]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2',
    '-shortest', '-movflags', '+faststart',
    out,
  ]);
  return m;
}
