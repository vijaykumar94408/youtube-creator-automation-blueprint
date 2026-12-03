import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { RawWord } from '../captions/captions.js';
import { REPO_ROOT } from '../core/paths.js';
import { probe } from '../media/ffmpeg.js';

/**
 * Narration with the built-in Windows voices (D-014: owner recording -> Windows voice -> Piper).
 * Runs scripts/tts-windows.ps1 (offline, no install) and calibrates the word timings it reports.
 */

const execFileAsync = promisify(execFile);
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'tts-windows.ps1');

export const DEFAULT_VOICE = 'Microsoft Zira Desktop';

function powershell(args: string[]) {
  if (process.platform !== 'win32') throw new Error('Windows voices are only available on Windows.');
  return execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...args], {
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
}

export async function listWindowsVoices(): Promise<{ name: string; culture: string; gender: string }[]> {
  const { stdout } = await powershell(['-ListVoices']);
  return JSON.parse(stdout.trim()) as { name: string; culture: string; gender: string }[];
}

interface RawWordsFile {
  endMarkMs: number;
  words: { text: string; startMs: number }[];
}

/**
 * SAPI reports word positions in its own time base (about 1.38x real time for Zira).
 * An end bookmark gives the same time base for the end of the speech; scale everything so that
 * the bookmark lands on the real WAV duration.
 */
export function calibrateWords(raw: RawWordsFile, wavDurationMs: number): { words: RawWord[]; scale: number } {
  let scale = raw.endMarkMs > 0 ? wavDurationMs / raw.endMarkMs : 1;
  if (!(scale > 0.4 && scale < 1.6)) scale = 1; // implausible -> do not distort
  return {
    scale,
    words: raw.words.map((w) => ({ text: w.text, startMs: Math.round(w.startMs * scale) })),
  };
}

export interface NarrationClip {
  id: string;
  wav: string;
  durationMs: number;
  words: RawWord[];
  scale: number;
}

export async function synthesize(
  items: { id: string; text: string }[],
  options: { voice: string; rate: number; outDir: string },
): Promise<NarrationClip[]> {
  if (items.length === 0) return [];
  mkdirSync(options.outDir, { recursive: true });
  const requestFile = path.join(options.outDir, 'tts-request.json');
  writeFileSync(requestFile, JSON.stringify({ voice: options.voice, rate: options.rate, items }, null, 2), 'utf8');
  try {
    await powershell(['-RequestFile', requestFile, '-OutDir', options.outDir]);
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`Windows text-to-speech failed: ${(e.stderr || e.message).trim().split('\n').slice(0, 4).join(' ')}`);
  }
  const clips: NarrationClip[] = [];
  for (const item of items) {
    const wav = path.join(options.outDir, `${item.id}.wav`);
    const raw = JSON.parse(readFileSync(path.join(options.outDir, `${item.id}.words.json`), 'utf8').replace(/^﻿/, '')) as RawWordsFile;
    const durationMs = Math.round((await probe(wav)).durationSec * 1000);
    const { words, scale } = calibrateWords(raw, durationMs);
    clips.push({ id: item.id, wav, durationMs, words, scale });
  }
  return clips;
}
