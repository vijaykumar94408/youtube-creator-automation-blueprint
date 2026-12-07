import { describe, expect, it } from 'vitest';
import { checkLoudness, parseLoudnormJson } from '../audio/mix.js';
import { calibrateWords } from '../audio/windowsTts.js';
import { metadataSchema } from '../core/schemas/metadata.js';
import { storyboardSchema } from '../core/schemas/storyboard.js';
import { checkRender, parseProbe } from '../media/ffmpeg.js';
import { withTimeout } from './render.js';
import { buildTimeline, END_HOLD_MS, LEAD_IN_MS, TAIL_MS } from './timeline.js';

describe('calibrateWords', () => {
  it('rescales SAPI positions so the end bookmark matches the real WAV length', () => {
    // Measured on this machine: Zira reports ~1.378x real time.
    const { words, scale } = calibrateWords({ endMarkMs: 8990, words: [{ text: 'old', startMs: 6957 }] }, 6524);
    expect(scale).toBeCloseTo(0.7257, 3);
    expect(words[0]!.startMs).toBe(5049); // real pause end measured with silencedetect: 5051 ms
  });

  it('does not distort timings when the bookmark is missing or implausible', () => {
    expect(calibrateWords({ endMarkMs: -1, words: [{ text: 'a', startMs: 100 }] }, 1000).scale).toBe(1);
    expect(calibrateWords({ endMarkMs: 100, words: [] }, 10_000).scale).toBe(1);
  });
});

describe('buildTimeline', () => {
  const storyboard = storyboardSchema.parse({
    schemaVersion: 1,
    contentId: 't',
    format: 'short',
    aspectRatio: '9:16',
    targetDurationSec: 5,
    scenes: [
      { id: 'a', durationSec: 2, narration: 'Hello there.', visual: 'x', onScreenText: 'Hi' },
      { id: 'b', durationSec: 1.5, narration: '', visual: 'silent' },
      { id: 'c', durationSec: 2, narration: 'Bye now.', visual: 'x' },
    ],
  });
  const metadata = metadataSchema.parse({
    schemaVersion: 1,
    contentId: 't',
    format: 'short',
    youtube: { title: 'T', description: '', categoryId: '22', defaultLanguage: 'en', madeForKids: false, containsSyntheticMedia: true },
    captions: { language: 'en', burnedIn: true },
  });
  const { timeline, placements } = buildTimeline(storyboard, metadata, [
    { sceneId: 'a', wav: 'a.wav', durationMs: 1000, words: [{ text: 'Hello', startMs: 50 }, { text: 'there', startMs: 400 }] },
    { sceneId: 'c', wav: 'c.wav', durationMs: 800, words: [{ text: 'Bye', startMs: 30 }, { text: 'now', startMs: 300 }] },
  ]);

  it('sizes narrated scenes from the audio and silent scenes from the storyboard', () => {
    const framesA = Math.ceil((LEAD_IN_MS + 1000 + TAIL_MS) / (1000 / 30));
    // The last scene also holds a moment after the voice ends.
    expect(timeline.scenes.map((s) => s.durationInFrames)).toEqual([framesA, 45, Math.ceil((LEAD_IN_MS + 800 + TAIL_MS + END_HOLD_MS) / (1000 / 30))]);
    expect(timeline.scenes.map((s) => s.startFrame)).toEqual([0, framesA, framesA + 45]);
    expect(timeline.width).toBe(1080);
    expect(timeline.height).toBe(1920);
  });

  it('places audio and caption words at the scene offset plus lead-in', () => {
    const framesA = Math.ceil((LEAD_IN_MS + 1000 + TAIL_MS) / (1000 / 30));
    const cStart = Math.round(((framesA + 45) * 1000) / 30 + LEAD_IN_MS);
    expect(placements).toEqual([
      { wav: 'a.wav', offsetMs: LEAD_IN_MS },
      { wav: 'c.wav', offsetMs: cStart },
    ]);
    expect(timeline.cues.map((c) => c.text)).toEqual(['Hello there.', 'Bye now.']);
    expect(timeline.cues[0]!.words[0]!.startMs).toBe(LEAD_IN_MS + 50);
    expect(timeline.cues[1]!.startMs).toBe(cStart + 30);
    expect(timeline.cues[1]!.endMs).toBeLessThanOrEqual(timeline.durationMs);
  });
});

describe('withTimeout', () => {
  it('passes through a fast result and rejects a slow one with the given message', async () => {
    await expect(withTimeout(Promise.resolve(7), 1000, 'slow')).resolves.toBe(7);
    await expect(withTimeout(new Promise(() => undefined), 20, 'download stalled')).rejects.toThrow('download stalled');
  });
});

describe('loudness', () => {
  it('parses the loudnorm JSON block from FFmpeg output', () => {
    const stderr = `[Parsed_loudnorm_0 @ 0x1]\n{\n\t"input_i" : "-20.87",\n\t"input_tp" : "-2.26",\n\t"input_lra" : "3.30",\n\t"input_thresh" : "-31.0",\n\t"target_offset" : "1.82"\n}\n`;
    expect(parseLoudnormJson(stderr)).toMatchObject({ input_i: '-20.87', input_tp: '-2.26' });
    expect(() => parseLoudnormJson('no json here')).toThrow(/did not report/);
  });

  it('accepts -14 LUFS with headroom, rejects quiet or clipping mixes', () => {
    expect(checkLoudness({ integratedLufs: -14.0, truePeakDb: -1.5 })).toEqual([]);
    expect(checkLoudness({ integratedLufs: -15.8, truePeakDb: -4.4 })[0]).toMatch(/-15.8 LUFS/);
    expect(checkLoudness({ integratedLufs: -14, truePeakDb: -0.2 })[0]).toMatch(/true peak/);
  });
});

describe('checkRender', () => {
  const good = parseProbe({
    format: { duration: '26.866', size: '1000' },
    streams: [
      { codec_type: 'video', codec_name: 'h264', width: 1080, height: 1920, r_frame_rate: '30/1', pix_fmt: 'yuv420p' },
      { codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 },
    ],
  });

  it('accepts a correct Short render', () => {
    expect(checkRender(good, { width: 1080, height: 1920, fps: 30, durationSec: 26.87 })).toEqual([]);
  });

  it('reports every mismatch', () => {
    const bad = { ...good, durationSec: 20, video: { ...good.video!, width: 1920, height: 1080, pixFmt: 'yuvj420p' }, audio: undefined };
    const problems = checkRender(bad, { width: 1080, height: 1920, fps: 30, durationSec: 26.87 }).join('\n');
    expect(problems).toMatch(/1920x1080, expected 1080x1920/);
    expect(problems).toMatch(/yuvj420p/);
    expect(problems).toMatch(/no audio stream/);
    expect(problems).toMatch(/duration/);
  });
});

describe('step bar (D-073)', () => {
  const base = {
    schemaVersion: 1,
    contentId: 's',
    format: 'short',
    aspectRatio: '9:16',
    targetDurationSec: 6,
  };
  const scene = (id: string, step?: number) => ({ id, durationSec: 1, narration: '', visual: 'x', ...(step ? { step } : {}) });
  const metadata = metadataSchema.parse({
    schemaVersion: 1,
    contentId: 's',
    format: 'short',
    youtube: { title: 'S', description: '', categoryId: '22', defaultLanguage: 'en', madeForKids: false, containsSyntheticMedia: true },
    captions: { language: 'en', burnedIn: true },
  });

  it('marks the frame where each new step starts; scenes without a step keep the last one', () => {
    const sb = storyboardSchema.parse({ ...base, steps: ['Setup', 'Tools', 'Edit'], scenes: [scene('hook'), scene('a', 1), scene('b', 2), scene('b2', 2), scene('c', 3), scene('close')] });
    const { timeline } = buildTimeline(sb, metadata, []);
    expect(timeline.steps).toEqual({ labels: ['Setup', 'Tools', 'Edit'], marks: [{ frame: 30, step: 1 }, { frame: 60, step: 2 }, { frame: 120, step: 3 }] });
  });

  it('rejects steps without labels, labels without steps, and unknown step numbers', () => {
    expect(storyboardSchema.safeParse({ ...base, scenes: [scene('a', 1)] }).success).toBe(false);
    expect(storyboardSchema.safeParse({ ...base, steps: ['A', 'B'], scenes: [scene('a')] }).success).toBe(false);
    expect(storyboardSchema.safeParse({ ...base, steps: ['A', 'B'], scenes: [scene('a', 3)] }).success).toBe(false);
    expect(storyboardSchema.safeParse({ ...base, steps: ['A', 'B'], scenes: [scene('a', 2)] }).success).toBe(true);
  });
});
