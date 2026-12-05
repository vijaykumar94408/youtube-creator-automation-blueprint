/**
 * Deterministic "ball in a circle" simulation for satisfying Shorts (D-064).
 * Shared by the Node pipeline (bounce times -> sound) and the Remotion video (positions -> frames),
 * so picture and sound always match. IMPORTANT: keep this file free of imports (two TS setups use it).
 */

export interface BounceParams {
  fps: number;
  durationSec: number;
  /** Arena: a circle in 1080x1920 space. */
  arena: { cx: number; cy: number; r: number };
  ball: { x: number; y: number; vx: number; vy: number; r: number };
  gravity: number;
  /** Radius added to the ball at each bounce. */
  growPerBounce: number;
  /** Velocity multiplier at each bounce (1 = no energy loss). */
  restitution: number;
  /** Stop growing (and end the story) when the ball fills this share of the arena. */
  maxFill: number;
  /** Simulation steps per frame (accuracy). */
  substeps: number;
}

export interface BounceFrame {
  x: number;
  y: number;
  r: number;
  bounces: number;
}

export interface BounceResult {
  frames: BounceFrame[];
  /** Times of the bounces, in ms from the start. */
  bounceMs: number[];
  /** Frame at which the ball reached maxFill, or null. */
  finishFrame: number | null;
}

export const DEFAULT_BOUNCE: BounceParams = {
  fps: 30,
  durationSec: 40,
  arena: { cx: 540, cy: 960, r: 430 },
  ball: { x: 540, y: 700, vx: 260, vy: 0, r: 22 },
  gravity: 1500,
  growPerBounce: 4,
  restitution: 1.0,
  maxFill: 0.92,
  substeps: 8,
};

/** Frames for the final "fill" (about 0.4 s at 30 fps). */
export const FILL_FRAMES = 12;

export function simulateBounce(p: BounceParams): BounceResult {
  const frames: BounceFrame[] = [];
  const bounceMs: number[] = [];
  let { x, y, vx, vy, r } = p.ball;
  let bounces = 0;
  let finishFrame: number | null = null;
  let fx = 0;
  let fy = 0;
  let fr = 0;
  const total = Math.round(p.durationSec * p.fps);
  const dt = 1 / (p.fps * p.substeps);
  const maxR = p.arena.r * p.maxFill;

  for (let f = 0; f < total; f++) {
    if (finishFrame !== null) {
      // Finish: ease to the centre and grow until the ball touches the ring all round (no gap).
      const k = Math.min(1, (f - finishFrame) / FILL_FRAMES);
      const e = 1 - Math.pow(1 - k, 3);
      frames.push({ x: fx + (p.arena.cx - fx) * e, y: fy + (p.arena.cy - fy) * e, r: fr + (p.arena.r - fr) * e, bounces });
      continue;
    }
    frames.push({ x, y, r, bounces });
    for (let s = 0; s < p.substeps; s++) {
      vy += p.gravity * dt;
      x += vx * dt;
      y += vy * dt;
      const dx = x - p.arena.cx;
      const dy = y - p.arena.cy;
      const dist = Math.hypot(dx, dy);
      const limit = p.arena.r - r;
      if (dist > limit && dist > 0) {
        const nx = dx / dist;
        const ny = dy / dist;
        // Put the ball back on the wall, then reflect the velocity across the wall's normal.
        x = p.arena.cx + nx * limit;
        y = p.arena.cy + ny * limit;
        const dot = vx * nx + vy * ny;
        if (dot > 0) {
          vx = (vx - 2 * dot * nx) * p.restitution;
          vy = (vy - 2 * dot * ny) * p.restitution;
          bounces++;
          bounceMs.push(Math.round(((f + (s + 1) / p.substeps) / p.fps) * 1000));
          r = Math.min(maxR, r + p.growPerBounce);
          // Keep the bigger ball inside the wall.
          x = p.arena.cx + nx * (p.arena.r - r);
          y = p.arena.cy + ny * (p.arena.r - r);
          if (r >= maxR) {
            finishFrame = f + 1;
            fx = x;
            fy = y;
            fr = r;
            break;
          }
        }
      }
    }
  }
  return { frames, bounceMs, finishFrame };
}

/** Pentatonic note frequencies (Hz) for the bounce "plinks", rising as the ball grows. */
export function bounceNote(index: number): number {
  const scale = [0, 2, 4, 7, 9];
  const octave = Math.floor(index / scale.length) % 3;
  const semis = scale[index % scale.length]! + 12 * octave;
  return 440 * Math.pow(2, (semis - 9) / 12); // starts at C5-ish
}
