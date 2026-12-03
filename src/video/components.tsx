import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CaptionCue } from '../core/timeline';

/**
 * Visual building blocks for the vertical Short (designed in 1080x1920 space).
 * Layout respects Shorts safe areas: nothing important in the top ~8%, bottom ~25% or right edge,
 * where the YouTube player overlays its buttons and title.
 */

/** Slowly drifting colour glows over a dark gradient. Cheap to render (no CSS blur). */
export const Background: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const x1 = 30 + 18 * Math.sin(t * 0.35);
  const y1 = 28 + 10 * Math.cos(t * 0.3);
  const x2 = 68 + 16 * Math.cos(t * 0.3);
  const y2 = 70 + 10 * Math.sin(t * 0.4);
  return (
    <AbsoluteFill
      style={{
        background:
          `radial-gradient(circle at ${x1}% ${y1}%, rgba(99,102,241,0.55), transparent 42%),` +
          `radial-gradient(circle at ${x2}% ${y2}%, rgba(236,72,153,0.40), transparent 46%),` +
          'linear-gradient(160deg, #0b1120 0%, #1e1b4b 55%, #312e81 100%)',
      }}
    />
  );
};

/** Thin progress bar along the top edge. */
export const ProgressBar: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, height: 12, width: `${(100 * (frame + 1)) / durationInFrames}%`, background: '#fde047' }} />
  );
};

function titleSize(text: string): number {
  if (text.length <= 12) return 132;
  if (text.length <= 22) return 108;
  return 88;
}

/** The scene's on-screen text: springs in, gently floats, fades out at the end of the scene. */
export const SceneTitle: React.FC<{ text: string; durationInFrames: number }> = ({ text, durationInFrames }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!text) return null;
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const exit = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const float = Math.sin(frame / 18) * 6;
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: 520 }}>
      <div
        style={{
          maxWidth: 900,
          textAlign: 'center',
          color: 'white',
          fontWeight: 800,
          fontSize: titleSize(text),
          lineHeight: 1.08,
          letterSpacing: -1,
          textShadow: '0 8px 30px rgba(0,0,0,0.45)',
          opacity: enter * exit,
          transform: `translateY(${(1 - enter) * 70 + float}px) scale(${0.88 + 0.12 * enter})`,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

/** Burned-in captions: the active cue, with the word being spoken highlighted. */
export const Captions: React.FC<{ cues: CaptionCue[] }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const cue = cues.find((c) => ms >= c.startMs && ms < c.endMs);
  if (!cue) return null;
  const appear = interpolate(ms - cue.startMs, [0, 120], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: 1180 }}>
      <div
        style={{
          maxWidth: 900,
          padding: '22px 36px',
          borderRadius: 28,
          background: 'rgba(2,6,23,0.72)',
          textAlign: 'center',
          fontWeight: 600,
          fontSize: 66,
          lineHeight: 1.25,
          opacity: appear,
          transform: `scale(${0.96 + 0.04 * appear})`,
        }}
      >
        {cue.words.map((w, i) => {
          const active = ms >= w.startMs && ms < w.endMs;
          const spoken = ms >= w.startMs;
          return (
            <span key={i} style={{ color: active ? '#fde047' : spoken ? 'white' : 'rgba(255,255,255,0.75)' }}>
              {w.display}
              {i < cue.words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
