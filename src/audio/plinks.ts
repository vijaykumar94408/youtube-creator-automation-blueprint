import { writeFileSync } from 'node:fs';
import { bounceNote } from '../core/bounce.js';

/**
 * Bounce "plinks" synthesised in code (no samples, no licence needed): one soft bell-like tone per bounce,
 * rising along a pentatonic scale. Written as a 48 kHz mono 16-bit WAV that plugs into muxFinal() as the
 * "narration" track.
 */

export const SAMPLE_RATE = 48000;

export function synthPlinks(bounceMs: readonly number[], durationMs: number): Float32Array {
  const n = Math.ceil((durationMs / 1000) * SAMPLE_RATE);
  const out = new Float32Array(n);
  const len = Math.round(0.7 * SAMPLE_RATE);
  bounceMs.forEach((ms, i) => {
    const start = Math.round((ms / 1000) * SAMPLE_RATE);
    const f = bounceNote(i);
    for (let k = 0; k < len && start + k < n; k++) {
      const t = k / SAMPLE_RATE;
      const env = Math.min(1, t / 0.003) * Math.exp(-t / 0.16);
      out[start + k]! += 0.3 * env * (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(2 * Math.PI * 2 * f * t) + 0.1 * Math.sin(2 * Math.PI * 3 * f * t));
    }
  });
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 0.9) for (let k = 0; k < n; k++) out[k]! *= 0.9 / peak;
  return out;
}

export function wavBytes(samples: Float32Array, sampleRate = SAMPLE_RATE): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

export function writePlinks(bounceMs: readonly number[], durationMs: number, out: string): void {
  writeFileSync(out, wavBytes(synthPlinks(bounceMs, durationMs)));
}
