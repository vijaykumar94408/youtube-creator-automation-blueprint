import { describe, expect, it } from 'vitest';
import { bounceNote, DEFAULT_BOUNCE, simulateBounce } from './bounce.js';

describe('bounce simulation', () => {
  it('is deterministic, stays inside the arena and grows to the finish', () => {
    const a = simulateBounce(DEFAULT_BOUNCE);
    const b = simulateBounce(DEFAULT_BOUNCE);
    expect(a.bounceMs).toEqual(b.bounceMs);
    expect(a.frames).toHaveLength(DEFAULT_BOUNCE.fps * DEFAULT_BOUNCE.durationSec);
    const { cx, cy, r } = DEFAULT_BOUNCE.arena;
    for (const f of a.frames) expect(Math.hypot(f.x - cx, f.y - cy) + f.r).toBeLessThanOrEqual(r + 0.5);
    expect(a.bounceMs.length).toBeGreaterThan(20);
    for (let i = 1; i < a.bounceMs.length; i++) expect(a.bounceMs[i]).toBeGreaterThanOrEqual(a.bounceMs[i - 1]!);
    console.log(`bounces=${a.bounceMs.length} finishFrame=${a.finishFrame} (${a.finishFrame ? (a.finishFrame / 30).toFixed(1) : '-'} s)`);
  });

  it('ends with the ball filling the whole circle (centred, touching the ring all round)', () => {
    const a = simulateBounce(DEFAULT_BOUNCE);
    const last = a.frames[a.frames.length - 1]!;
    const { cx, cy, r } = DEFAULT_BOUNCE.arena;
    expect(a.finishFrame).not.toBeNull();
    expect(last.x).toBeCloseTo(cx, 3);
    expect(last.y).toBeCloseTo(cy, 3);
    expect(last.r).toBeCloseTo(r, 3);
  });

  it('plays a rising pentatonic scale', () => {
    expect(bounceNote(0)).toBeCloseTo(261.63, 1);
    expect(bounceNote(5)).toBeCloseTo(523.25, 1);
  });
});
