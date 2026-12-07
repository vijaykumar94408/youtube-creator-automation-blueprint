import React from 'react';
import { AbsoluteFill } from 'remotion';
import { FONT_FAMILY, useFonts } from './fonts';

/**
 * Channel branding made from code (owner request 2026-12-07), in the same colours and fonts as the Shorts.
 *  - ChannelBanner: 2560x1440. Everything important sits in YouTube's safe area (the middle 1546x423),
 *    which every device shows. Desktop shows the full-width middle strip; TVs show everything.
 *  - Watermark: square, transparent PNG for "video watermark" branding (YouTube shows it small, bottom right).
 * Render: see assets/branding/README.md.
 */

export type BrandProps = {
  /** Channel name; the last word is drawn in the accent colour. */
  name: string;
  handle: string;
  tagline: string;
  topics: string[];
  languages: string;
  /** Watermark letters (1-3). */
  monogram: string;
};

export const DEFAULT_BRAND: BrandProps = {
  name: 'Learn with Vijay',
  handle: '@learnwithvian',
  tagline: 'Learn something useful in under a minute',
  topics: ['Facts', 'How it works', 'Study tricks', 'Life skills', 'Motivation'],
  languages: 'English  •  हिंदी  •  తెలుగు',
  monogram: 'VK',
};

const BG1 = '#0b1120';
const BG2 = '#312e81';
const ACCENT = '#fde047';
const PINK = 'rgba(236,72,153,0.45)';
const INDIGO = 'rgba(99,102,241,0.55)';

/** Simple line icons (stroke only), drawn in a 100x100 box. */
const Icon: React.FC<{ kind: 'bulb' | 'book' | 'globe' | 'spark' | 'play' | 'brain'; x: number; y: number; size: number; color: string; rotate?: number }> = ({
  kind,
  x,
  y,
  size,
  color,
  rotate = 0,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 100 100"
    style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, transform: `rotate(${rotate}deg)` }}
    fill="none"
    stroke={color}
    strokeWidth={5}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {kind === 'bulb' && (
      <>
        <path d="M50 12c-16 0-28 12-28 27 0 10 5 17 11 23 3 3 5 7 5 11v5h24v-5c0-4 2-8 5-11 6-6 11-13 11-23 0-15-12-27-28-27z" />
        <path d="M40 86h20M43 94h14" />
        <path d="M40 56l5-10 5 8 5-8 5 10" />
      </>
    )}
    {kind === 'book' && (
      <>
        <path d="M50 26c-10-7-24-8-38-6v58c14-2 28-1 38 6 10-7 24-8 38-6V20c-14-2-28-1-38 6z" />
        <path d="M50 26v58" />
      </>
    )}
    {kind === 'globe' && (
      <>
        <circle cx="50" cy="50" r="38" />
        <ellipse cx="50" cy="50" rx="16" ry="38" />
        <path d="M12 50h76M18 30h64M18 70h64" />
      </>
    )}
    {kind === 'spark' && <path d="M50 8l9 33 33 9-33 9-9 33-9-33-33-9 33-9z" />}
    {kind === 'play' && (
      <>
        <rect x="10" y="22" width="80" height="56" rx="14" />
        <path d="M43 37l20 13-20 13z" />
      </>
    )}
    {kind === 'brain' && (
      <>
        <path d="M46 18c-8-6-20-2-22 8-9 1-14 10-11 18-6 5-6 15 1 20-2 9 5 17 14 16 3 7 12 9 18 5V18z" />
        <path d="M54 18c8-6 20-2 22 8 9 1 14 10 11 18 6 5 6 15-1 20 2 9-5 17-14 16-3 7-12 9-18 5V18z" />
      </>
    )}
  </svg>
);

const Backdrop: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        `radial-gradient(circle at 22% 38%, ${INDIGO}, transparent 38%),` +
        `radial-gradient(circle at 80% 64%, ${PINK}, transparent 40%),` +
        `linear-gradient(160deg, ${BG1} 0%, ${BG2} 100%)`,
    }}
  />
);

function nameParts(name: string): [string, string] {
  const i = name.lastIndexOf(' ');
  return i < 0 ? ['', name] : [name.slice(0, i + 1), name.slice(i + 1)];
}

export const ChannelBanner: React.FC<BrandProps> = (p) => {
  useFonts();
  const [first, last] = nameParts(p.name);
  // Safe area: x 507-2053, y 508-931 (centre 1280, 720).
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY }}>
      <Backdrop />
      {/* Decorative icons outside the text block: left and right of the safe area (seen on desktop and TV). */}
      <Icon kind="bulb" x={250} y={640} size={150} color="rgba(253,224,71,0.55)" rotate={-10} />
      <Icon kind="book" x={420} y={820} size={120} color="rgba(255,255,255,0.35)" rotate={6} />
      <Icon kind="spark" x={130} y={860} size={70} color="rgba(253,224,71,0.45)" />
      <Icon kind="globe" x={2320} y={650} size={150} color="rgba(255,255,255,0.35)" rotate={8} />
      <Icon kind="brain" x={2150} y={840} size={120} color="rgba(253,224,71,0.5)" />
      <Icon kind="play" x={2460} y={870} size={80} color="rgba(255,255,255,0.3)" />
      <Icon kind="spark" x={2130} y={570} size={56} color="rgba(255,255,255,0.4)" />
      <Icon kind="spark" x={460} y={560} size={50} color="rgba(255,255,255,0.35)" />

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 1500 }}>
          <div style={{ color: 'white', fontWeight: 900, fontSize: 132, lineHeight: 1, letterSpacing: -3, textShadow: '0 10px 40px rgba(0,0,0,0.45)' }}>
            {first}
            <span style={{ color: ACCENT }}>{last}</span>
          </div>
          <div style={{ marginTop: 22, color: 'rgba(255,255,255,0.9)', fontWeight: 600, fontSize: 48 }}>{p.tagline}</div>
          <div style={{ marginTop: 26, display: 'flex', gap: 16 }}>
            {p.topics.map((t) => (
              <div
                key={t}
                style={{ padding: '8px 24px', borderRadius: 999, border: `3px solid ${ACCENT}`, color: ACCENT, fontWeight: 800, fontSize: 32, whiteSpace: 'nowrap' }}
              >
                {t}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 24, color: 'rgba(255,255,255,0.75)', fontWeight: 600, fontSize: 34, whiteSpace: 'pre' }}>
            {p.languages}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Transparent square logo: accent disc, dark monogram, thin white ring. */
export const Watermark: React.FC<BrandProps> = (p) => {
  useFonts();
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, alignItems: 'center', justifyContent: 'center' }}>
      <div
        style={{
          width: '92%',
          height: '92%',
          borderRadius: '50%',
          background: `linear-gradient(150deg, ${ACCENT} 0%, #facc15 100%)`,
          border: '10px solid white',
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: BG1,
          fontWeight: 900,
          fontSize: p.monogram.length > 2 ? 96 : 128,
          letterSpacing: -6,
        }}
      >
        {p.monogram}
      </div>
    </AbsoluteFill>
  );
};
