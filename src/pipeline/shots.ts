import type { TimelineShot, TimelineSpotlight } from '../core/timeline.js';

/**
 * Shot planning for Shorts (D-072, KB-0019 faster cuts and KB-0017 spotlight).
 *
 * Trend research (D-066) asks for a new shot every 2-3 s. A scene often has fewer pictures than that
 * needs, so a long picture is split into "punch-in" cuts: the same picture, cut to a closer framing.
 * Cut points are moved to the nearest spoken word start, so cuts land on the rhythm of the voice.
 */

/** Longest shot we aim for. */
export const MAX_SHOT_SEC = 2.6;
/** A scene is not split into shots shorter than this. */
export const MIN_SHOT_SEC = 1.2;
/** How far a cut may move to land on a word start. */
export const SNAP_SEC = 0.4;
/** No shot may become shorter than this after snapping. */
export const MIN_GAP_SEC = 0.8;
/**
 * Zoom of a punch-in cut. Kept small because our pictures are only 1024-1280 px and are already
 * enlarged about 1.9x to fill 1080x1920; more zoom would look soft.
 */
export const PUNCH_ZOOM = 1.2;
/** Zoom centres for punch-in cuts (% of the frame). Pictures are framed with the subject near the middle. */
const PUNCH_ORIGINS: readonly (readonly [number, number])[] = [
  [50, 42],
  [40, 46],
  [60, 46],
  [50, 54],
];
const MOVE_COUNT = 4;

export interface PlanShotsInput {
  files: readonly string[];
  durationInFrames: number;
  fps: number;
  sceneIndex: number;
  /** Word starts in frames from the scene start (any order). */
  wordStartFrames?: readonly number[];
  maxShotSec?: number;
  minShotSec?: number;
  /** Frames (from the scene start) where no cut may happen, e.g. the spotlight: [from, to). */
  hold?: { from: number; to: number };
}

export function planShots(o: PlanShotsInput): TimelineShot[] {
  const n = o.files.length;
  if (n === 0) return [];
  const D = o.durationInFrames;
  const maxF = Math.max(1, Math.round((o.maxShotSec ?? MAX_SHOT_SEC) * o.fps));
  const minF = Math.max(1, Math.round((o.minShotSec ?? MIN_SHOT_SEC) * o.fps));
  let m = Math.max(n, Math.ceil(D / maxF));
  if (m > n && D / m < minF) m = Math.max(n, Math.floor(D / minF));

  // Even cut points first, then each one moves to the nearest word start if that keeps every shot long enough.
  const snapF = Math.round(SNAP_SEC * o.fps);
  const minGap = Math.round(MIN_GAP_SEC * o.fps);
  const words = [...(o.wordStartFrames ?? [])].filter((w) => w > 0 && w < D).sort((a, b) => a - b);
  const cuts: number[] = [];
  for (let k = 1; k < m; k++) {
    const even = Math.round((k * D) / m);
    const nextEven = k + 1 < m ? Math.round(((k + 1) * D) / m) : D;
    const prev = cuts.length ? cuts[cuts.length - 1]! : 0;
    let best = even;
    let bestDist = Infinity;
    for (const w of words) {
      const dist = Math.abs(w - even);
      if (dist <= snapF && dist < bestDist && w - prev >= minGap && nextEven - w >= minGap) {
        best = w;
        bestDist = dist;
      }
    }
    // Never cut during the spotlight: move the cut to its end, or to its start.
    if (o.hold && best > o.hold.from && best < o.hold.to) {
      const fits = (c: number) => c - prev >= minGap && nextEven - c >= minGap;
      if (fits(o.hold.to)) best = o.hold.to;
      else if (fits(o.hold.from)) best = o.hold.from;
    }
    cuts.push(best);
  }

  const starts = [0, ...cuts];
  const ends = [...cuts, D];
  const seenPerPicture = new Map<number, number>();
  return starts.map((from, k) => {
    const pic = Math.min(n - 1, Math.floor((k * n) / m));
    const j = seenPerPicture.get(pic) ?? 0;
    seenPerPicture.set(pic, j + 1);
    const punch = j % 2 === 1;
    const origin = PUNCH_ORIGINS[(o.sceneIndex + Math.floor(j / 2)) % PUNCH_ORIGINS.length]!;
    return {
      file: o.files[pic]!,
      from,
      durationInFrames: ends[k]! - from,
      move: (o.sceneIndex + k) % MOVE_COUNT,
      zoom: punch ? PUNCH_ZOOM : 1,
      originX: punch ? origin[0] : 50,
      originY: punch ? origin[1] : 50,
    };
  });
}

/** Lengths of every shot in a timeline, in seconds (for the pace check). */
export function shotLengths(scenes: readonly { shots?: readonly TimelineShot[]; durationInFrames: number }[], fps: number): number[] {
  return scenes.flatMap((s) => (s.shots?.length ? s.shots.map((sh) => sh.durationInFrames / fps) : [s.durationInFrames / fps]));
}

/** Pace summary; `warning` is set when a shot is clearly longer than the target. */
export function paceSummary(lengths: readonly number[]): { shots: number; averageSec: number; longestSec: number; warning?: string } {
  if (lengths.length === 0) return { shots: 0, averageSec: 0, longestSec: 0 };
  const averageSec = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const longestSec = Math.max(...lengths);
  const r = { shots: lengths.length, averageSec: Number(averageSec.toFixed(2)), longestSec: Number(longestSec.toFixed(2)) };
  return longestSec > MAX_SHOT_SEC + 1
    ? { ...r, warning: `Slow shot: the longest shot is ${longestSec.toFixed(1)} s (target ${MAX_SHOT_SEC} s). Add a picture to that scene (moreImages).` }
    : r;
}

/** Spotlight settings from the storyboard (KB-0017). */
export interface SpotlightSpec {
  word?: string;
  durationSec: number;
  x: number;
  y: number;
}

/** Lower-case letters, digits and combining marks only, so "Blue!" matches "blue" (works for Hindi and Telugu too). */
export function normaliseWord(s: string): string {
  return s.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
}

/**
 * Where the spotlight starts: at the first spoken word that matches `word`, otherwise at the scene's
 * first word (or 0.3 s in). It never runs past the scene end.
 */
export function planSpotlight(
  spec: SpotlightSpec,
  words: readonly { text: string; display: string; startFrame: number }[],
  durationInFrames: number,
  fps: number,
): TimelineSpotlight {
  const target = spec.word ? normaliseWord(spec.word) : '';
  const hit = target ? words.find((w) => normaliseWord(w.text) === target || normaliseWord(w.display) === target) : undefined;
  if (target && !hit) throw new Error(`spotlight word "${spec.word}" is not in the scene's narration`);
  const start = hit ? hit.startFrame : words.length ? words[0]!.startFrame : Math.round(0.3 * fps);
  const from = Math.max(0, Math.min(start, durationInFrames - 1));
  const length = Math.max(1, Math.min(Math.round(spec.durationSec * fps), durationInFrames - from));
  return { from, durationInFrames: length, x: spec.x, y: spec.y };
}
