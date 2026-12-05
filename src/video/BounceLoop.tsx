import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { simulateBounce, type BounceParams } from '../core/bounce';
import { FONT_FAMILY, useFonts } from './fonts';

export type BounceLoopProps = {
  params: BounceParams;
  /** Question shown at the start, e.g. "Will it fill the circle?" */
  hook: string;
  /** Text shown when the ball fills the circle. */
  finish: string;
  /** Colour wheel start (0–360) so each video looks different. */
  hueStart: number;
};

const TRAIL = 28;

/** A growing ball bouncing inside a glowing ring, with a fading rainbow trail and a bounce counter. */
export const BounceLoop: React.FC<BounceLoopProps> = ({ params, hook, finish, hueStart }) => {
  useFonts();
  const frame = useCurrentFrame();
  const sim = useMemo(() => simulateBounce(params), [params]);
  const now = sim.frames[Math.min(frame, sim.frames.length - 1)]!;
  const { cx, cy, r: R } = params.arena;
  const hue = (b: number) => (hueStart + b * 9) % 360;
  const finished = sim.finishFrame !== null && frame >= sim.finishFrame;
  const sinceFinish = sim.finishFrame !== null ? frame - sim.finishFrame : -1;
  // A short pulse of the ring on each bounce.
  const lastBounceFrame = (() => {
    let f = frame;
    while (f > 0 && sim.frames[f]!.bounces === now.bounces) f--;
    return f;
  })();
  const pulse = now.bounces > 0 ? interpolate(frame - lastBounceFrame, [0, 6], [1, 0], { extrapolateRight: 'clamp' }) : 0;
  const hookOpacity = interpolate(frame, [0, 6, params.fps * 3, params.fps * 3 + 10], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const flash = sinceFinish >= 0 ? interpolate(sinceFinish, [0, 4, 20], [0, 0.7, 0], { extrapolateRight: 'clamp' }) : 0;

  const trail = [];
  for (let i = TRAIL; i >= 1; i--) {
    const f = sim.frames[frame - i];
    if (!f) continue;
    trail.push(
      <circle key={i} cx={f.x} cy={f.y} r={f.r * (1 - i / (TRAIL * 1.6))} fill={`hsla(${hue(f.bounces)}, 95%, 60%, ${0.5 * (1 - i / TRAIL)})`} />,
    );
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#05060a', fontFamily: FONT_FAMILY }}>
      <svg width={1080} height={1920} viewBox="0 0 1080 1920">
        <defs>
          <radialGradient id="ballGrad" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="white" stopOpacity="0.9" />
            <stop offset="35%" stopColor={`hsl(${hue(now.bounces)}, 95%, 62%)`} />
            <stop offset="100%" stopColor={`hsl(${hue(now.bounces) + 30}, 90%, 38%)`} />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r={R + 18} fill="none" stroke={`hsla(${hue(now.bounces)}, 90%, 60%, ${0.15 + 0.35 * pulse})`} strokeWidth={30 + 20 * pulse} />
        <circle cx={cx} cy={cy} r={R + 4} fill="none" stroke={`hsl(${hue(now.bounces)}, 90%, ${70 + 20 * pulse}%)`} strokeWidth={8} />
        {trail}
        <circle cx={now.x} cy={now.y} r={now.r} fill="url(#ballGrad)" />
      </svg>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: 250 }}>
        <div style={{ color: 'white', fontSize: 84, fontWeight: 800, textAlign: 'center', maxWidth: 940, opacity: hookOpacity, textShadow: '0 6px 30px rgba(0,0,0,0.6)' }}>{hook}</div>
      </AbsoluteFill>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: 1480 }}>
        <div style={{ color: `hsl(${hue(now.bounces)}, 95%, 70%)`, fontSize: 64, fontWeight: 800, letterSpacing: 2 }}>BOUNCES {now.bounces}</div>
        {finished ? (
          <div style={{ marginTop: 24, color: 'white', fontSize: 76, fontWeight: 800, textAlign: 'center', maxWidth: 940, opacity: interpolate(sinceFinish, [0, 8], [0, 1], { extrapolateRight: 'clamp' }) }}>
            {finish}
          </div>
        ) : null}
      </AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: 'white', opacity: flash }} />
    </AbsoluteFill>
  );
};
