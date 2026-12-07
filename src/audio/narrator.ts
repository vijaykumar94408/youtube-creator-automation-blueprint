import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { RawWord } from '../captions/captions.js';
import { REPO_ROOT } from '../core/paths.js';
import { probe, runFfmpeg, runFfmpegCapture } from '../media/ffmpeg.js';
import { synthesize as synthesizeSapi, type NarrationClip } from './windowsTts.js';

/**
 * One entry point for narration in any supported language (D-046):
 *   sapi:<name>     classic Windows voices (English US)          — scripts/tts-windows.ps1, calibrated timings
 *   onecore:<name>  modern Windows voices (Hindi, Indian English) — scripts/tts-onecore.ps1, exact timings
 *   piper:<model>   Piper open-source voices (Telugu)             — tools/piper, timings estimated from pauses
 *   kokoro:<voice>  Kokoro-82M natural English voices (D-053)    — tools/kokoro (isolated), timings estimated from pauses
 *   parler:<name>   AI4Bharat Indic Parler-TTS hi/te voices (D-066) — tools/indic-tts (isolated Python), timings estimated
 * A bare name (e.g. "Microsoft Zira Desktop") means sapi, for backwards compatibility.
 */

const execFileAsync = promisify(execFile);

export type Engine = 'sapi' | 'onecore' | 'piper' | 'kokoro' | 'parler';

export interface VoiceInfo {
  id: string;
  engine: Engine;
  name: string;
  language: string;
  gender: 'female' | 'male';
  /** Licence/terms summary, recorded in the rights manifest. */
  licence: string;
  /** Text that must appear in the YouTube description when this voice is used (null = none required). */
  credit: string | null;
}

const MS_TERMS = 'Microsoft Windows built-in voice; owner accepted use in published video (2026-12-03, D-024/D-046)';
const KOKORO_LICENCE = 'Kokoro-82M weights Apache-2.0; kokoro-js Apache-2.0 (isolated tool, D-053). Owner chose it 2026-12-03';
const PIPER_TE_CREDIT = 'Telugu voice: Piper TTS, trained on AI4Bharat IndicVoices-R (CC BY 4.0).';

/** Voices approved for published videos. Anything else must be added here deliberately, with its licence. */
const PARLER_LICENCE = 'AI4Bharat Indic Parler-TTS, Apache-2.0 (isolated Python tool, D-066). Owner chose free local voices 2026-12-05';
export const VOICES: readonly VoiceInfo[] = [
  { id: 'parler:Divya', engine: 'parler', name: 'Divya', language: 'hi-IN', gender: 'female', licence: PARLER_LICENCE, credit: null },
  { id: 'parler:Rohit', engine: 'parler', name: 'Rohit', language: 'hi-IN', gender: 'male', licence: PARLER_LICENCE, credit: null },
  { id: 'parler:Lalitha', engine: 'parler', name: 'Lalitha', language: 'te-IN', gender: 'female', licence: PARLER_LICENCE, credit: null },
  { id: 'parler:Prakash', engine: 'parler', name: 'Prakash', language: 'te-IN', gender: 'male', licence: PARLER_LICENCE, credit: null },
  { id: 'kokoro:af_heart', engine: 'kokoro', name: 'af_heart', language: 'en-US', gender: 'female', licence: KOKORO_LICENCE, credit: null },
  { id: 'kokoro:af_bella', engine: 'kokoro', name: 'af_bella', language: 'en-US', gender: 'female', licence: KOKORO_LICENCE, credit: null },
  { id: 'kokoro:am_michael', engine: 'kokoro', name: 'am_michael', language: 'en-US', gender: 'male', licence: KOKORO_LICENCE, credit: null },
  { id: 'kokoro:am_puck', engine: 'kokoro', name: 'am_puck', language: 'en-US', gender: 'male', licence: KOKORO_LICENCE, credit: null },
  { id: 'kokoro:bf_emma', engine: 'kokoro', name: 'bf_emma', language: 'en-GB', gender: 'female', licence: KOKORO_LICENCE, credit: null },
  { id: 'kokoro:bm_george', engine: 'kokoro', name: 'bm_george', language: 'en-GB', gender: 'male', licence: KOKORO_LICENCE, credit: null },
  { id: 'sapi:Microsoft Zira Desktop', engine: 'sapi', name: 'Microsoft Zira Desktop', language: 'en-US', gender: 'female', licence: MS_TERMS, credit: null },
  { id: 'sapi:Microsoft David Desktop', engine: 'sapi', name: 'Microsoft David Desktop', language: 'en-US', gender: 'male', licence: MS_TERMS, credit: null },
  { id: 'onecore:Microsoft Mark', engine: 'onecore', name: 'Microsoft Mark', language: 'en-US', gender: 'male', licence: MS_TERMS, credit: null },
  { id: 'onecore:Microsoft Heera', engine: 'onecore', name: 'Microsoft Heera', language: 'en-IN', gender: 'female', licence: MS_TERMS, credit: null },
  { id: 'onecore:Microsoft Ravi', engine: 'onecore', name: 'Microsoft Ravi', language: 'en-IN', gender: 'male', licence: MS_TERMS, credit: null },
  { id: 'onecore:Microsoft Kalpana', engine: 'onecore', name: 'Microsoft Kalpana', language: 'hi-IN', gender: 'female', licence: MS_TERMS, credit: null },
  { id: 'onecore:Microsoft Hemant', engine: 'onecore', name: 'Microsoft Hemant', language: 'hi-IN', gender: 'male', licence: MS_TERMS, credit: null },
  {
    id: 'piper:te_IN-padmavathi-medium',
    engine: 'piper',
    name: 'te_IN-padmavathi-medium',
    language: 'te-IN',
    gender: 'female',
    licence: 'CC BY 4.0 (dataset AI4Bharat IndicVoices-R); Piper engine MIT. Owner approved 2026-12-03',
    credit: PIPER_TE_CREDIT,
  },
  {
    id: 'piper:te_IN-venkatesh-medium',
    engine: 'piper',
    name: 'te_IN-venkatesh-medium',
    language: 'te-IN',
    gender: 'male',
    licence: 'CC BY 4.0 (dataset AI4Bharat IndicVoices-R); Piper engine MIT. Owner approved 2026-12-03',
    credit: PIPER_TE_CREDIT,
  },
];

/** Default voice per caption/metadata language. */
export const DEFAULT_VOICE_BY_LANGUAGE: Record<string, string> = {
  en: 'kokoro:af_heart',
  hi: 'onecore:Microsoft Kalpana',
  te: 'piper:te_IN-padmavathi-medium',
};

export function resolveVoice(spec: string): VoiceInfo {
  const id = spec.includes(':') ? spec : `sapi:${spec}`;
  const v = VOICES.find((x) => x.id.toLowerCase() === id.toLowerCase());
  if (!v) throw new Error(`Voice "${spec}" is not in the approved list. Approved: ${VOICES.map((x) => x.id).join(', ')}`);
  return v;
}

export function defaultVoiceFor(language: string): string {
  return DEFAULT_VOICE_BY_LANGUAGE[language.split('-')[0]!.toLowerCase()] ?? 'kokoro:af_heart';
}

// ---------------------------------------------------------------------------
// Piper timing estimate
// ---------------------------------------------------------------------------

export interface Segment {
  startMs: number;
  endMs: number;
}

/** Parse ffmpeg silencedetect output into speech segments within [0, durationMs]. */
export function speechSegments(silencedetectLog: string, durationMs: number): Segment[] {
  const silences: Segment[] = [];
  let start: number | null = null;
  for (const line of silencedetectLog.split(/\r?\n/)) {
    const s = /silence_start: (-?[\d.]+)/.exec(line);
    if (s) start = Math.max(0, Number(s[1]) * 1000);
    const e = /silence_end: ([\d.]+)/.exec(line);
    if (e) {
      silences.push({ startMs: start ?? 0, endMs: Number(e[1]) * 1000 });
      start = null;
    }
  }
  if (start !== null) silences.push({ startMs: start, endMs: durationMs });
  const segments: Segment[] = [];
  let cursor = 0;
  for (const sil of silences) {
    if (sil.startMs > cursor + 20) segments.push({ startMs: cursor, endMs: sil.startMs });
    cursor = Math.max(cursor, sil.endMs);
  }
  if (durationMs > cursor + 20) segments.push({ startMs: cursor, endMs: durationMs });
  return segments;
}

/** Visible length of a word, ignoring combining marks so Indic syllables are not over-weighted. */
function weight(word: string): number {
  const letters = word.normalize('NFC').replace(/[\p{M}\p{P}]/gu, '');
  return Math.max(1, [...letters].length);
}

const PHRASE_END = /[.,!?;:।॥—–]["')\]]?$/;

/**
 * Estimate word start times when the engine reports none (Piper).
 * Phrases (split at punctuation) are matched to the longest pauses; inside a phrase, time is
 * shared out by word length. Accurate to roughly a word, which is enough for 1-5 word caption cues.
 */
export function estimateWordTimings(text: string, segments: Segment[]): RawWord[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0 || segments.length === 0) return [];
  // Group words into phrases.
  const phrases: string[][] = [[]];
  for (const w of words) {
    phrases[phrases.length - 1]!.push(w);
    if (PHRASE_END.test(w)) phrases.push([]);
  }
  if (phrases[phrases.length - 1]!.length === 0) phrases.pop();

  // Pick phrase boundaries: the (phrases-1) longest gaps between speech segments, in time order.
  let spans: Segment[];
  if (phrases.length > 1 && segments.length >= phrases.length) {
    const gaps = segments.slice(1).map((s, i) => ({ i: i + 1, len: s.startMs - segments[i]!.endMs }));
    const cuts = gaps
      .sort((a, b) => b.len - a.len)
      .slice(0, phrases.length - 1)
      .map((g) => g.i)
      .sort((a, b) => a - b);
    spans = [];
    let from = 0;
    for (const cut of [...cuts, segments.length]) {
      spans.push({ startMs: segments[from]!.startMs, endMs: segments[cut - 1]!.endMs });
      from = cut;
    }
  } else {
    // Not enough pauses: share the whole speech span by length.
    const whole = { startMs: segments[0]!.startMs, endMs: segments[segments.length - 1]!.endMs };
    const total = phrases.reduce((n, p) => n + p.reduce((m, w) => m + weight(w), 0), 0);
    spans = [];
    let t = whole.startMs;
    for (const p of phrases) {
      const len = ((whole.endMs - whole.startMs) * p.reduce((m, w) => m + weight(w), 0)) / total;
      spans.push({ startMs: t, endMs: t + len });
      t += len;
    }
  }

  const out: RawWord[] = [];
  phrases.forEach((p, i) => {
    const span = spans[i]!;
    const total = p.reduce((n, w) => n + weight(w), 0);
    let t = span.startMs;
    for (const w of p) {
      out.push({ text: w.replace(/^[\p{P}]+|[\p{P}]+$/gu, '') || w, startMs: Math.round(t) });
      t += ((span.endMs - span.startMs) * weight(w)) / total;
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// Engines
// ---------------------------------------------------------------------------

export const PIPER_DIR = path.join(REPO_ROOT, 'tools', 'piper');
const PIPER_EXE = path.join(PIPER_DIR, 'piper', process.platform === 'win32' ? 'piper.exe' : 'piper');

function runPiper(model: string, text: string, wav: string, lengthScale: number): Promise<void> {
  const modelFile = path.join(PIPER_DIR, 'voices', `${model}.onnx`);
  if (!existsSync(PIPER_EXE) || !existsSync(modelFile)) {
    throw new Error(`Piper or voice "${model}" is missing in tools/piper. See docs/GROWTH_TEST_PLAN.md (Voices) to download it.`);
  }
  return new Promise((resolve, reject) => {
    const p = spawn(PIPER_EXE, ['--model', modelFile, '--output_file', wav, '--length_scale', lengthScale.toFixed(3), '--sentence_silence', '0.12'], {
      windowsHide: true,
    });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 && existsSync(wav) ? resolve() : reject(new Error(`Piper failed (${code}): ${err.trim().split('\n').slice(-3).join(' ')}`))));
    p.stdin.end(text, 'utf8');
  });
}

/** Measure a generated WAV and estimate its word timings from pauses (engines without word events). */
async function estimatedClip(id: string, wav: string, text: string, outDir: string): Promise<NarrationClip> {
  const durationMs = Math.round((await probe(wav)).durationSec * 1000);
  const log = await runFfmpegCapture(['-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.12', '-f', 'null', '-']);
  const words = estimateWordTimings(text, speechSegments(log, durationMs));
  writeFileSync(path.join(outDir, `${id}.words.json`), JSON.stringify({ estimated: true, words }), 'utf8');
  return { id, wav, durationMs, words, scale: 1 };
}

async function synthesizePiper(items: { id: string; text: string }[], voice: VoiceInfo, rate: number, outDir: string): Promise<NarrationClip[]> {
  const clips: NarrationClip[] = [];
  const lengthScale = 1 / Math.pow(2, rate / 10); // rate +10 -> 2x faster
  for (const item of items) {
    const wav = path.join(outDir, `${item.id}.wav`);
    await runPiper(voice.name, item.text, wav, lengthScale);
    clips.push(await estimatedClip(item.id, wav, item.text, outDir));
  }
  return clips;
}

export const KOKORO_DIR = path.join(REPO_ROOT, 'tools', 'kokoro');

/** Kokoro runs in its own process and node_modules (tools/kokoro), never imported here (D-053). */
async function synthesizeKokoro(items: { id: string; text: string }[], voice: VoiceInfo, rate: number, outDir: string): Promise<NarrationClip[]> {
  const runner = path.join(KOKORO_DIR, 'kokoro-runner.mjs');
  if (!existsSync(runner) || !existsSync(path.join(KOKORO_DIR, 'node_modules', 'kokoro-js'))) {
    throw new Error('Kokoro is not installed. Run: powershell -ExecutionPolicy Bypass -File scripts/setup-kokoro.ps1');
  }
  const requestFile = path.join(outDir, 'kokoro-request.json');
  writeFileSync(requestFile, JSON.stringify({ voice: voice.name, speed: Math.pow(2, rate / 10), items }), 'utf8');
  try {
    await execFileAsync(process.execPath, [runner, requestFile, outDir], { cwd: KOKORO_DIR, windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 20 * 60_000 });
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`Kokoro text-to-speech failed: ${(e.stderr || e.message).trim().split(/\r?\n/).slice(-3).join(' ')}`);
  }
  const clips: NarrationClip[] = [];
  for (const item of items) clips.push(await estimatedClip(item.id, path.join(outDir, `${item.id}.wav`), item.text, outDir));
  return clips;
}

async function synthesizeOneCore(items: { id: string; text: string }[], voice: VoiceInfo, rate: number, outDir: string): Promise<NarrationClip[]> {
  if (process.platform !== 'win32') throw new Error('Windows voices are only available on Windows.');
  const requestFile = path.join(outDir, 'tts-request.json');
  writeFileSync(requestFile, JSON.stringify({ voice: voice.name, rate, items }, null, 2), 'utf8');
  try {
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(REPO_ROOT, 'scripts', 'tts-onecore.ps1'), '-RequestFile', requestFile, '-OutDir', outDir],
      { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
    );
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`Windows (OneCore) text-to-speech failed: ${(e.stderr || e.message).trim().split('\n').slice(0, 4).join(' ')}`);
  }
  const clips: NarrationClip[] = [];
  for (const item of items) {
    const wav = path.join(outDir, `${item.id}.wav`);
    const raw = JSON.parse(readFileSync(path.join(outDir, `${item.id}.words.json`), 'utf8').replace(/^﻿/, '')) as { words: RawWord[] };
    const durationMs = Math.round((await probe(wav)).durationSec * 1000);
    clips.push({ id: item.id, wav, durationMs, words: raw.words.map((w) => ({ text: w.text, startMs: w.startMs })), scale: 1 });
  }
  return clips;
}

export const INDIC_TTS_DIR = path.join(REPO_ROOT, 'tools', 'indic-tts');

/** Speaker description for Indic Parler-TTS: named speaker, pace from the rate, studio-quality recording. */
export function parlerDescription(speaker: string, rate: number): string {
  const pace = rate >= 4 ? 'fast' : rate >= 1 ? 'slightly fast' : rate <= -3 ? 'slow' : 'moderate';
  return `${speaker} speaks at a ${pace} pace with a clear, expressive and friendly tone, like a storyteller explaining an interesting fact. The recording is of very high quality, with the speaker's voice sounding clear and very close up, with no background noise.`;
}

/** Indic Parler-TTS runs in its own Python process (tools/indic-tts), never imported here (D-066). */
async function synthesizeParler(items: { id: string; text: string }[], voice: VoiceInfo, rate: number, outDir: string): Promise<NarrationClip[]> {
  const py = path.join(INDIC_TTS_DIR, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  if (!existsSync(py) || !existsSync(path.join(INDIC_TTS_DIR, 'model', 'config.json'))) {
    throw new Error('Indic Parler-TTS is not installed. Run: powershell -ExecutionPolicy Bypass -File scripts/setup-indic-tts.ps1');
  }
  const requestFile = path.join(outDir, 'parler-request.json');
  writeFileSync(requestFile, JSON.stringify({ description: parlerDescription(voice.name, rate), items }), 'utf8');
  try {
    await execFileAsync(py, [path.join(REPO_ROOT, 'scripts', 'indic_parler_runner.py'), requestFile, outDir], { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 60 * 60_000 });
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`Indic Parler-TTS failed: ${(e.stderr || e.message).trim().split(/\r?\n/).slice(-3).join(' ')}`);
  }
  const clips: NarrationClip[] = [];
  for (const item of items) clips.push(await estimatedClip(item.id, path.join(outDir, `${item.id}.wav`), item.text, outDir));
  return clips;
}

/** Silence kept before the first and after the last sound of a clip when trimming (D-072). */
export const KEEP_EDGE_MS = 40;

/**
 * Part of a clip to keep: from the first speech minus a little, to the last speech plus a little.
 * Voice engines add their own silence at both ends, which made the gaps between scenes feel slow.
 */
export function trimWindow(segments: readonly Segment[], durationMs: number, keepMs = KEEP_EDGE_MS): { startMs: number; endMs: number } {
  if (segments.length === 0) return { startMs: 0, endMs: durationMs };
  const startMs = Math.max(0, Math.round(segments[0]!.startMs - keepMs));
  const endMs = Math.min(durationMs, Math.round(segments[segments.length - 1]!.endMs + keepMs));
  return endMs - startMs < 200 ? { startMs: 0, endMs: durationMs } : { startMs, endMs };
}

/** Cut a clip's leading/trailing silence in place and shift its word timings to match. */
async function trimClip(clip: NarrationClip): Promise<NarrationClip> {
  const log = await runFfmpegCapture(['-i', clip.wav, '-af', 'silencedetect=noise=-40dB:d=0.05', '-f', 'null', '-']);
  const w = trimWindow(speechSegments(log, clip.durationMs), clip.durationMs);
  if (w.startMs < 15 && clip.durationMs - w.endMs < 15) return clip;
  const tmp = clip.wav.replace(/\.wav$/i, '.trim.wav');
  await runFfmpeg(['-y', '-i', clip.wav, '-af', `atrim=start=${(w.startMs / 1000).toFixed(3)}:end=${(w.endMs / 1000).toFixed(3)},asetpts=PTS-STARTPTS`, tmp]);
  renameSync(tmp, clip.wav);
  const durationMs = Math.round((await probe(clip.wav)).durationSec * 1000);
  const words = clip.words.map((x) => ({ ...x, startMs: Math.max(0, x.startMs - w.startMs) }));
  return { ...clip, durationMs, words };
}

async function synthesizeAny(items: { id: string; text: string }[], voice: VoiceInfo, rate: number, outDir: string): Promise<NarrationClip[]> {
  if (voice.engine === 'sapi') return synthesizeSapi(items, { voice: voice.name, rate, outDir });
  if (voice.engine === 'onecore') return synthesizeOneCore(items, voice, rate, outDir);
  if (voice.engine === 'kokoro') return synthesizeKokoro(items, voice, rate, outDir);
  if (voice.engine === 'parler') return synthesizeParler(items, voice, rate, outDir);
  return synthesizePiper(items, voice, rate, outDir);
}

/** Narrate every item with the given voice (any engine), then trim each clip's edge silence. */
export async function narrate(items: { id: string; text: string }[], o: { voice: string; rate: number; outDir: string }): Promise<{ voice: VoiceInfo; clips: NarrationClip[] }> {
  const voice = resolveVoice(o.voice);
  if (items.length === 0) return { voice, clips: [] };
  mkdirSync(o.outDir, { recursive: true });
  const clips: NarrationClip[] = [];
  for (const clip of await synthesizeAny(items, voice, o.rate, o.outDir)) clips.push(await trimClip(clip));
  return { voice, clips };
}
