import type { CaptionCue, TimedWord } from '../core/timeline.js';

/**
 * Caption building from word timings: group words into short cues, write/read SRT, and validate.
 * The same cues drive the burned-in captions (Remotion) and the separate captions.srt upload.
 */

export interface RawWord {
  text: string;
  startMs: number;
}

/**
 * Attach the script's own spelling and punctuation to each spoken word, e.g. "desk" -> "desk?".
 * Words that cannot be found in the text keep the engine's spelling.
 */
export function attachDisplayText(text: string, words: readonly RawWord[]): (RawWord & { display: string })[] {
  const positions: number[] = [];
  let cursor = 0;
  for (const w of words) {
    const at = text.indexOf(w.text, cursor);
    positions.push(at);
    if (at >= 0) cursor = at + w.text.length;
  }
  return words.map((w, k) => {
    const start = positions[k] ?? -1;
    if (start < 0) return { ...w, display: w.text };
    let end = text.length;
    for (let j = k + 1; j < positions.length; j++) {
      const next = positions[j] ?? -1;
      if (next >= 0) {
        end = next;
        break;
      }
    }
    // Keep a leading opening quote/bracket out of the previous word; trim surrounding spaces.
    return { ...w, display: text.slice(start, end).trim() || w.text };
  });
}

/** Give every word an end time: the next word's start, capped so words do not linger through pauses. */
export function addEndTimes(
  words: readonly (RawWord & { display: string })[],
  clipEndMs: number,
  maxWordMs = 900,
): TimedWord[] {
  return words.map((w, k) => {
    const next = words[k + 1]?.startMs ?? clipEndMs;
    const end = Math.min(next, w.startMs + maxWordMs, clipEndMs);
    return { text: w.text, display: w.display, startMs: w.startMs, endMs: Math.max(end, w.startMs + 1) };
  });
}

export interface CueOptions {
  maxChars: number;
  maxWords: number;
  maxDurationMs: number;
  /** Extend a cue's end up to this long into a following gap, for readability. */
  holdMs: number;
}

/** Short, punchy cues: 2-3 words at a time (2026-12-05 trend research, D-066). */
export const SHORT_CUE_OPTIONS: CueOptions = { maxChars: 22, maxWords: 3, maxDurationMs: 1800, holdMs: 250 };

const BREAK_AFTER = /[.,!?;:—–]["')\]]?$/;

/** Group timed words into caption cues. Cues never span `groups` (e.g. scenes). */
export function buildCues(groups: readonly (readonly TimedWord[])[], opts: CueOptions = SHORT_CUE_OPTIONS): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const words of groups) {
    let current: TimedWord[] = [];
    const flush = () => {
      if (current.length === 0) return;
      const first = current[0]!;
      const last = current[current.length - 1]!;
      cues.push({ index: 0, startMs: first.startMs, endMs: last.endMs, text: current.map((w) => w.display).join(' '), words: current });
      current = [];
    };
    for (const w of words) {
      if (current.length > 0) {
        const text = [...current.map((c) => c.display), w.display].join(' ');
        const tooLong = text.length > opts.maxChars || current.length >= opts.maxWords;
        const tooSlow = w.endMs - current[0]!.startMs > opts.maxDurationMs;
        if (tooLong || tooSlow) flush();
      }
      current.push(w);
      if (BREAK_AFTER.test(w.display)) flush();
    }
    flush();
  }
  // Hold each cue a little into the following gap, without overlapping the next cue.
  cues.sort((a, b) => a.startMs - b.startMs);
  cues.forEach((cue, i) => {
    cue.index = i + 1;
    const nextStart = cues[i + 1]?.startMs ?? Number.POSITIVE_INFINITY;
    cue.endMs = Math.min(Math.max(cue.endMs, Math.min(cue.endMs + opts.holdMs, nextStart)), nextStart);
  });
  return cues;
}

export function srtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const milli = total % 1000;
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(milli, 3)}`;
}

export function formatSrt(cues: readonly Pick<CaptionCue, 'startMs' | 'endMs' | 'text'>[]): string {
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.startMs)} --> ${srtTime(c.endMs)}\n${c.text}\n`).join('\n');
}

export interface SrtCue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
}

const TIME = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/;

function parseTime(value: string): number {
  const m = TIME.exec(value.trim());
  if (!m) throw new Error(`bad SRT time "${value}"`);
  return ((Number(m[1]) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 + Number(m[4]);
}

/** Parse an SRT file. Throws with a readable message on malformed blocks. */
export function parseSrt(content: string): SrtCue[] {
  const blocks = content.replace(/^﻿/, '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
  if (blocks.length === 1 && blocks[0] === '') return [];
  return blocks.map((block, i) => {
    const lines = block.split('\n');
    const index = Number(lines[0]);
    const timing = lines[1]?.split('-->');
    if (!Number.isInteger(index) || !timing || timing.length !== 2) throw new Error(`SRT block ${i + 1} is malformed`);
    const text = lines.slice(2).join('\n').trim();
    if (!text) throw new Error(`SRT block ${i + 1} has no text`);
    return { index, startMs: parseTime(timing[0]!), endMs: parseTime(timing[1]!), text };
  });
}

/** Problems with caption timing, e.g. overlaps or cues past the end of the video. */
export function checkCues(cues: readonly SrtCue[], videoDurationMs?: number): string[] {
  const problems: string[] = [];
  if (cues.length === 0) problems.push('caption file has no cues');
  cues.forEach((c, i) => {
    if (c.index !== i + 1) problems.push(`cue ${i + 1}: numbered ${c.index}`);
    if (c.endMs <= c.startMs) problems.push(`cue ${c.index}: ends before it starts`);
    const prev = cues[i - 1];
    if (prev && c.startMs < prev.endMs) problems.push(`cue ${c.index}: overlaps cue ${prev.index}`);
    if (videoDurationMs !== undefined && c.endMs > videoDurationMs + 50) {
      problems.push(`cue ${c.index}: ends at ${srtTime(c.endMs)}, after the video ends (${srtTime(videoDurationMs)})`);
    }
  });
  return problems;
}
