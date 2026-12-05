import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CaptionCue, Theme } from '../core/timeline';

/**
 * Visual building blocks for the vertical Short (designed in 1080x1920 space).
 * Layout respects Shorts safe areas: nothing important in the top ~8%, bottom ~25% or right edge,
 * where the YouTube player overlays its buttons and title.
 */

export const DEFAULT_THEME: Theme = {
  name: 'indigo', bg1: '#0b1120', bg2: '#312e81', glow1: 'rgba(99,102,241,0.55)', glow2: 'rgba(236,72,153,0.40)', accent: '#fde047',
};

/** Slowly drifting colour glows over a dark gradient, in the video's theme. Cheap to render (no CSS blur). */
export const Background: React.FC<{ theme?: Theme }> = ({ theme = DEFAULT_THEME }) => {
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
          `radial-gradient(circle at ${x1}% ${y1}%, ${theme.glow1}, transparent 42%),` +
          `radial-gradient(circle at ${x2}% ${y2}%, ${theme.glow2}, transparent 46%),` +
          `linear-gradient(160deg, ${theme.bg1} 0%, ${theme.bg2} 100%)`,
      }}
    />
  );
};

/** Ken Burns moves, chosen per scene so consecutive scenes move differently. */
const MOVES = [
  { from: [1.08, 0, 0], to: [1.22, -2, -3] },
  { from: [1.22, 3, 2], to: [1.08, -2, 0] },
  { from: [1.1, -3, 0], to: [1.2, 3, -2] },
  { from: [1.18, 0, 3], to: [1.08, 0, -3] },
] as const;

/**
 * Full-screen picture behind a scene: fades/zooms in, keeps moving slowly (Ken Burns), and is darkened
 * at the top and bottom so the title and captions stay readable.
 */
export const SceneImage: React.FC<{ file: string; index: number; durationInFrames: number; hook: boolean }> = ({ file, index, durationInFrames, hook }) => {
  const frame = useCurrentFrame();
  const move = MOVES[index % MOVES.length]!;
  const p = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const scale = interpolate(p, [0, 1], [move.from[0], move.to[0]]);
  const x = interpolate(p, [0, 1], [move.from[1], move.to[1]]);
  const y = interpolate(p, [0, 1], [move.from[2], move.to[2]]);
  const fadeIn = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: 'clamp' });
  // The hook opens with a quick "punch-in" to grab attention in the first second.
  const punch = hook ? interpolate(frame, [0, 10], [1.25, 1], { extrapolateRight: 'clamp' }) : 1;
  return (
    <AbsoluteFill style={{ opacity: fadeIn, overflow: 'hidden' }}>
      <Img
        src={staticFile(file)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale * punch}) translate(${x}%, ${y}%)` }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.05) 32%, rgba(0,0,0,0.05) 52%, rgba(0,0,0,0.65) 78%, rgba(0,0,0,0.8) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

/** Thin progress bar along the top edge. */
export const ProgressBar: React.FC<{ color?: string }> = ({ color = DEFAULT_THEME.accent }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return <div style={{ position: 'absolute', top: 0, left: 0, height: 12, width: `${(100 * (frame + 1)) / durationInFrames}%`, background: color }} />;
};

function titleSize(text: string, withImage: boolean): number {
  const base = text.length <= 12 ? 132 : text.length <= 22 ? 108 : 88;
  return withImage ? Math.round(base * 0.85) : base;
}

/**
 * The scene's on-screen text: springs in, gently floats, fades out at the end of the scene.
 * Over a picture it sits high up on a dark card with an accent bar, so the picture stays visible.
 */
export const SceneTitle: React.FC<{ text: string; durationInFrames: number; withImage?: boolean; accent?: string }> = ({
  text,
  durationInFrames,
  withImage = false,
  accent = DEFAULT_THEME.accent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!text) return null;
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const exit = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const float = Math.sin(frame / 18) * 6;
  const card: React.CSSProperties = withImage
    ? { background: 'rgba(2,6,23,0.62)', borderRadius: 32, padding: '28px 40px', borderLeft: `14px solid ${accent}` }
    : {};
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: withImage ? 250 : 520 }}>
      <div
        style={{
          maxWidth: 920,
          textAlign: 'center',
          color: 'white',
          fontWeight: 800,
          fontSize: titleSize(text, withImage),
          lineHeight: 1.08,
          letterSpacing: -1,
          textShadow: '0 8px 30px rgba(0,0,0,0.45)',
          opacity: enter * exit,
          transform: `translateY(${(1 - enter) * 70 + float}px) scale(${0.88 + 0.12 * enter})`,
          ...card,
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

/** Burned-in captions: the active cue, with the word being spoken highlighted. */
/** A thick black outline made of shadows (renders reliably in headless Chrome), plus a soft drop shadow. */
const OUTLINE = [
  ...Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * 2 * Math.PI;
    return `${(9 * Math.cos(a)).toFixed(1)}px ${(9 * Math.sin(a)).toFixed(1)}px 0 #000`;
  }),
  '0 10px 28px rgba(0,0,0,0.6)',
].join(', ');

export const Captions: React.FC<{ cues: CaptionCue[]; accent?: string }> = ({ cues, accent = DEFAULT_THEME.accent }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ms = (frame / fps) * 1000;
  const cue = cues.find((c) => ms >= c.startMs && ms < c.endMs);
  if (!cue) return null;
  // Trend style (D-066): heavy white words with a black outline, no box; the spoken word pops in the accent colour.
  const appear = interpolate(ms - cue.startMs, [0, 90], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: 1150 }}>
      <div
        style={{
          maxWidth: 920,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          columnGap: 38,
          textAlign: 'center',
          fontWeight: 900,
          fontSize: 104,
          lineHeight: 1.12,
          letterSpacing: -1,
          textTransform: 'uppercase',
          opacity: appear,
          transform: `scale(${0.85 + 0.15 * appear})`,
          textShadow: OUTLINE,
        }}
      >
        {cue.words.map((w, i) => {
          const active = ms >= w.startMs && ms < w.endMs;
          const pop = active ? interpolate(ms - w.startMs, [0, 80, 160], [1, 1.14, 1.08], { extrapolateRight: 'clamp' }) : 1;
          return (
            <span key={i} style={{ display: 'inline-block', color: active ? accent : 'white', transform: `scale(${pop})` }}>
              {w.display}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
