import { writeFileSync } from 'node:fs';
import { SAMPLE_RATE, wavBytes } from './plinks.js';

/**
 * Transition sound effects synthesised in code (no samples, no licence needed), D-066:
 * a soft "whoosh" (noise with a rising-then-falling filter sweep) at each scene change.
 * Research (2026-12-05): 3-5 subtle effects per 30 s, placed at transitions.
 */

/** Deterministic pseudo-random numbers, so every build sounds the same. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export function synthWhoosh(lengthSec = 0.45, seed = 1): Float32Array {
  const n = Math.round(lengthSec * SAMPLE_RATE);
  const out = new Float32Array(n);
  const rand = rng(seed);
  let low = 0;
  let band = 0;
  for (let k = 0; k < n; k++) {
    const t = k / n;
    // Cut-off sweeps up then down; envelope swells then fades (centred a little before the cut).
    const cutoff = 300 + 5000 * Math.sin(Math.PI * t) ** 2;
    const a = Math.min(1, (2 * Math.PI * cutoff) / SAMPLE_RATE);
    const noise = rand() * 2 - 1;
    low += a * (noise - low);
    band += a * (low - band);
    const env = Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 2;
    out[k] = 0.5 * env * (low - band * 0.6);
  }
  return out;
}

/** A track of whooshes centred on the given times (ms), as a 48 kHz mono WAV. */
export function synthSfxTrack(timesMs: readonly number[], durationMs: number): Float32Array {
  const n = Math.ceil((durationMs / 1000) * SAMPLE_RATE);
  const out = new Float32Array(n);
  timesMs.forEach((ms, i) => {
    const w = synthWhoosh(0.45, i + 1);
    const start = Math.round((ms / 1000) * SAMPLE_RATE) - Math.round(w.length * 0.6);
    for (let k = 0; k < w.length; k++) {
      const j = start + k;
      if (j >= 0 && j < n) out[j]! += w[k]!;
    }
  });
  return out;
}

export function writeSfxTrack(timesMs: readonly number[], durationMs: number, out: string): void {
  writeFileSync(out, wavBytes(synthSfxTrack(timesMs, durationMs)));
}
