/**
 * Timeline types shared by the Node pipeline and the Remotion video code.
 * IMPORTANT: keep this file free of imports — it is compiled by two different TypeScript setups
 * (NodeNext for the CLI, bundler resolution for Remotion in src/video).
 */

export interface TimedWord {
  /** Word as reported by the speech engine (no punctuation). */
  text: string;
  /** Word as it appears in the script, including punctuation, for display. */
  display: string;
  startMs: number;
  endMs: number;
}

export interface CaptionCue {
  /** 1-based, as in SRT files. */
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  words: TimedWord[];
}

export interface TimelineScene {
  id: string;
  index: number;
  startFrame: number;
  durationInFrames: number;
  onScreenText: string;
  /** Picture file name inside the package's images/ folder (served as a Remotion static file). */
  image?: string;
  /** All pictures of the scene in order (first = image); the scene cuts between them evenly. */
  images?: string[];
  /** Planned shots (D-072). When present, the video uses these instead of cutting `images` evenly. */
  shots?: TimelineShot[];
  /** Short zoom-and-darken moment on the surprise of the scene (D-072). */
  spotlight?: TimelineSpotlight;
}

/** One continuous shot inside a scene: a picture and its framing. */
export interface TimelineShot {
  file: string;
  /** Frames from the scene start. */
  from: number;
  durationInFrames: number;
  /** Which slow camera move (Ken Burns) the shot uses. */
  move: number;
  /** Extra zoom for a "punch-in" cut on the same picture (1 = normal framing). */
  zoom: number;
  /** Zoom centre in % of the frame. */
  originX: number;
  originY: number;
}

/** Spotlight: zoom towards (x, y) and darken around it, for a moment. */
export interface TimelineSpotlight {
  /** Frames from the scene start. */
  from: number;
  durationInFrames: number;
  /** Focus point in % of the frame. */
  x: number;
  y: number;
}

/** Colours of one video, so that videos do not all look the same (D-061). */
export interface Theme {
  name: string;
  bg1: string;
  bg2: string;
  glow1: string;
  glow2: string;
  /** Highlight colour: active caption word, progress bar, title accents. */
  accent: string;
}

export const THEMES: Theme[] = [
  { name: 'indigo', bg1: '#0b1120', bg2: '#312e81', glow1: 'rgba(99,102,241,0.55)', glow2: 'rgba(236,72,153,0.40)', accent: '#fde047' },
  { name: 'ocean', bg1: '#021a2b', bg2: '#035c74', glow1: 'rgba(34,211,238,0.45)', glow2: 'rgba(59,130,246,0.40)', accent: '#facc15' },
  { name: 'forest', bg1: '#06200f', bg2: '#14532d', glow1: 'rgba(74,222,128,0.40)', glow2: 'rgba(250,204,21,0.30)', accent: '#fde68a' },
  { name: 'sunset', bg1: '#2a0a12', bg2: '#7c2d12', glow1: 'rgba(251,146,60,0.50)', glow2: 'rgba(244,63,94,0.40)', accent: '#fef08a' },
  { name: 'violet', bg1: '#140a26', bg2: '#4c1d95', glow1: 'rgba(168,85,247,0.50)', glow2: 'rgba(56,189,248,0.35)', accent: '#a3e635' },
  { name: 'teal', bg1: '#04201e', bg2: '#115e59', glow1: 'rgba(45,212,191,0.45)', glow2: 'rgba(251,191,36,0.30)', accent: '#fb923c' },
];

/** Stable theme per content id, or by name. */
export function pickTheme(contentId: string, name?: string): Theme {
  const named = name ? THEMES.find((t) => t.name === name) : undefined;
  if (named) return named;
  let h = 0;
  for (const ch of contentId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return THEMES[h % THEMES.length]!;
}

export interface Timeline {
  contentId: string;
  format: 'short' | 'long';
  title: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  durationMs: number;
  scenes: TimelineScene[];
  cues: CaptionCue[];
  theme?: Theme;
  /** Step progress bar (D-073). */
  steps?: TimelineSteps;
}

/** Step bar labels and the frames where the current step changes. */
export interface TimelineSteps {
  labels: string[];
  /** Sorted by frame; `step` is 1-based. */
  marks: { frame: number; step: number }[];
}

export const FORMAT_SIZE: Record<'short' | 'long', { width: number; height: number }> = {
  short: { width: 1080, height: 1920 },
  long: { width: 1920, height: 1080 },
};
