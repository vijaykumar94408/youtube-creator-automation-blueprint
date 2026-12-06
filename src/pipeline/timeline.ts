import { addEndTimes, attachDisplayText, buildCues, type RawWord } from '../captions/captions.js';
import type { Metadata } from '../core/schemas/metadata.js';
import type { Storyboard } from '../core/schemas/storyboard.js';
import { FORMAT_SIZE, pickTheme, type Timeline, type TimedWord } from '../core/timeline.js';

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

export const LEAD_IN_MS = 150;
export const TAIL_MS = 450;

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
    const sceneMs = a?.wav ? LEAD_IN_MS + a.durationMs + TAIL_MS : scene.durationSec * 1000;
    const durationInFrames = Math.max(1, Math.ceil(sceneMs / msPerFrame));
    const sceneStartMs = frame * msPerFrame;

    if (a?.wav) {
      const offset = sceneStartMs + LEAD_IN_MS;
      placements.push({ wav: a.wav, offsetMs: Math.round(offset) });
      const shifted = attachDisplayText(scene.narration, a.words).map((w) => ({ ...w, startMs: Math.round(w.startMs + offset) }));
      wordGroups.push(addEndTimes(shifted, Math.round(offset + a.durationMs)));
    }
    scenes.push({ id: scene.id, index, startFrame: frame, durationInFrames, onScreenText: scene.onScreenText ?? '', ...(images.get(scene.id)?.length ? { image: images.get(scene.id)![0], images: [...images.get(scene.id)!] } : {}) });
    frame += durationInFrames;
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
    },
    placements,
  };
}
