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
}

export const FORMAT_SIZE: Record<'short' | 'long', { width: number; height: number }> = {
  short: { width: 1080, height: 1920 },
  long: { width: 1920, height: 1080 },
};
