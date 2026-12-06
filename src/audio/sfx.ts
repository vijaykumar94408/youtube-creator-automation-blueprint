import { writeFileSync } from 'node:fs';
import { SAMPLE_RATE, wavBytes } from './plinks.js';

/**
 * Transition sound effects synthesised in code (no samples, no licence needed), D-066:
 * a soft rising "blip" at each picture change. Research (2026-12-05): subtle effects at transitions.
 * 2026-12-06: the first version was a noise "whoosh"; the owner heard it as an annoying "shh", so it is now
 * a pure tone (no noise at all, nothing above about 2 kHz).
 */

export function synthBlip(lengthSec = 0.22, seed = 1): Float32Array {
  const n = Math.round(lengthSec * SAMPLE_RATE);
  const out = new Float32Array(n);
  // Slight pitch variation per cut so repeated blips do not sound identical.
  const base = [392, 440, 494, 523][seed % 4]!;
  let phase = 0;
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const f = base * (1 + 0.5 * t); // gentle upward glide
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const env = Math.min(1, t / 0.04) * Math.exp(-4.5 * t);
    out[k] = 0.35 * env * (Math.sin(phase) + 0.2 * Math.sin(2 * phase));
  }
  return out;
}

/** A track of blips starting just before the given times (ms), as a 48 kHz mono WAV. */
export function synthSfxTrack(timesMs: readonly number[], durationMs: number): Float32Array {
  const n = Math.ceil((durationMs / 1000) * SAMPLE_RATE);
  const out = new Float32Array(n);
  timesMs.forEach((ms, i) => {
    const w = synthBlip(0.22, i + 1);
    const start = Math.round((ms / 1000) * SAMPLE_RATE) - Math.round(0.03 * SAMPLE_RATE);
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
