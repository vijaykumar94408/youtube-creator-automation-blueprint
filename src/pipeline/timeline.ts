import { addEndTimes, attachDisplayText, buildCues, type RawWord } from '../captions/captions.js';
import type { Metadata } from '../core/schemas/metadata.js';
import type { Storyboard } from '../core/schemas/storyboard.js';
import { FORMAT_SIZE, pickTheme, type Timeline, type TimedWord } from '../core/timeline.js';
import { planShots, planSpotlight } from './shots.js';

/**
 * Turn the storyboard + synthesized narration into a frame-accurate timeline.
 * Scene length is driven by the real narration length (lead-in + speech + tail), so captions and
 * visuals stay in sync even when the voice is faster or slower than the storyboard estimate.
 */

export interface SceneAudio {
  sceneId: string;
  /** Absent for scenes without narration. */
  wav?: string;
  durationMs: number;
  /** Calibrated word starts, relative to the start of this scene's WAV. */
  words: RawWord[];
}

export interface AudioPlacement {
  wav: string;
  offsetMs: number;
}

/**
 * Silence before and after each scene's voice. Kept short (D-072, owner 2026-12-07: "the voice has lag");
 * the voice clips themselves are trimmed of engine silence, so the gap between scenes is about 0.22 s.
 */
export const LEAD_IN_MS = 50;
export const TAIL_MS = 120;
/** Extra hold after the last scene, so the video does not end on the last syllable. */
export const END_HOLD_MS = 700;

export function buildTimeline(
  storyboard: Storyboard,
  metadata: Metadata,
  audio: readonly SceneAudio[],
  /** Scene id -> picture file name in images/. */
  images: ReadonlyMap<string, readonly string[]> = new Map(),
): { timeline: Timeline; placements: AudioPlacement[] } {
  const fps = storyboard.fps;
  const msPerFrame = 1000 / fps;
  const byScene = new Map(audio.map((a) => [a.sceneId, a]));
  const placements: AudioPlacement[] = [];
  const wordGroups: TimedWord[][] = [];
  const scenes: Timeline['scenes'] = [];

  let frame = 0;
  storyboard.scenes.forEach((scene, index) => {
    const a = byScene.get(scene.id);
    const isLast = index === storyboard.scenes.length - 1;
    const sceneMs = a?.wav ? LEAD_IN_MS + a.durationMs + TAIL_MS + (isLast ? END_HOLD_MS : 0) : scene.durationSec * 1000;
    const durationInFrames = Math.max(1, Math.ceil(sceneMs / msPerFrame));
    const sceneStartMs = frame * msPerFrame;

    // Word starts in frames from the scene start: cuts snap to them and the spotlight starts on one.
    let sceneWords: { text: string; display: string; startFrame: number }[] = [];
    if (a?.wav) {
      const offset = sceneStartMs + LEAD_IN_MS;
      placements.push({ wav: a.wav, offsetMs: Math.round(offset) });
      const shifted = attachDisplayText(scene.narration, a.words).map((w) => ({ ...w, startMs: Math.round(w.startMs + offset) }));
      wordGroups.push(addEndTimes(shifted, Math.round(offset + a.durationMs)));
      sceneWords = shifted.map((w) => ({ text: w.text, display: w.display, startFrame: Math.round((w.startMs - sceneStartMs) / msPerFrame) }));
    }
    const files = images.get(scene.id) ?? [];
    const spotlight = scene.spotlight ? planSpotlight(scene.spotlight, sceneWords, durationInFrames, fps) : undefined;
    const shots = planShots({
      files,
      durationInFrames,
      fps,
      sceneIndex: index,
      wordStartFrames: sceneWords.map((w) => w.startFrame),
      ...(spotlight ? { hold: { from: spotlight.from, to: spotlight.from + spotlight.durationInFrames } } : {}),
    });
    scenes.push({
      id: scene.id,
      index,
      startFrame: frame,
      durationInFrames,
      onScreenText: scene.onScreenText ?? '',
      ...(files.length ? { image: files[0], images: [...files], shots } : {}),
      ...(spotlight ? { spotlight } : {}),
    });
    frame += durationInFrames;
  });

  // Step bar (D-073): a mark wherever a scene starts a different step.
  const marks: { frame: number; step: number }[] = [];
  storyboard.scenes.forEach((scene, i) => {
    if (scene.step !== undefined && marks.at(-1)?.step !== scene.step) marks.push({ frame: scenes[i]!.startFrame, step: scene.step });
  });

  const size = FORMAT_SIZE[storyboard.format];
  return {
    timeline: {
      contentId: storyboard.contentId,
      format: storyboard.format,
      title: metadata.youtube.title,
      width: size.width,
      height: size.height,
      fps,
      durationInFrames: frame,
      durationMs: Math.round(frame * msPerFrame),
      scenes,
      cues: buildCues(wordGroups),
      theme: pickTheme(storyboard.contentId, storyboard.theme),
      ...(storyboard.steps && marks.length ? { steps: { labels: [...storyboard.steps], marks } } : {}),
    },
    placements,
  };
}
