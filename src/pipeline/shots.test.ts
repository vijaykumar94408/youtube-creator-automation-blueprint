import { describe, expect, it } from 'vitest';
import { MAX_SHOT_SEC, MIN_GAP_SEC, normaliseWord, paceSummary, planShots, planSpotlight, PUNCH_ZOOM, shotLengths } from './shots.js';

const fps = 30;

describe('planShots', () => {
  it('splits a long single-picture scene into punch-in cuts no longer than the target', () => {
    const shots = planShots({ files: ['a.jpg'], durationInFrames: Math.round(6.6 * fps), fps, sceneIndex: 0 });
    expect(shots.length).toBe(3);
    expect(shots.every((s) => s.file === 'a.jpg')).toBe(true);
    expect(shots.map((s) => s.zoom)).toEqual([1, PUNCH_ZOOM, 1]);
    expect(Math.max(...shots.map((s) => s.durationInFrames / fps))).toBeLessThanOrEqual(MAX_SHOT_SEC);
    // Shots cover the scene with no gap or overlap.
    expect(shots[0]!.from).toBe(0);
    shots.slice(1).forEach((s, i) => expect(s.from).toBe(shots[i]!.from + shots[i]!.durationInFrames));
    expect(shots.at(-1)!.from + shots.at(-1)!.durationInFrames).toBe(Math.round(6.6 * fps));
    // Consecutive shots use different camera moves.
    shots.slice(1).forEach((s, i) => expect(s.move).not.toBe(shots[i]!.move));
  });

  it('keeps every picture and adds no extra cuts when the pictures are already fast enough', () => {
    const shots = planShots({ files: ['a.jpg', 'b.jpg', 'c.jpg'], durationInFrames: 7 * fps, fps, sceneIndex: 2 });
    expect(shots.map((s) => s.file)).toEqual(['a.jpg', 'b.jpg', 'c.jpg']);
    expect(shots.every((s) => s.zoom === 1)).toBe(true);
  });

  it('moves cuts onto nearby word starts but never makes a shot too short', () => {
    const D = 5 * fps; // 2 shots, even cut at frame 75
    const snapped = planShots({ files: ['a.jpg', 'b.jpg'], durationInFrames: D, fps, sceneIndex: 0, wordStartFrames: [10, 68, 120] });
    expect(snapped[1]!.from).toBe(68);
    const tooFar = planShots({ files: ['a.jpg', 'b.jpg'], durationInFrames: D, fps, sceneIndex: 0, wordStartFrames: [40, 110] });
    expect(tooFar[1]!.from).toBe(75);
    const short = planShots({ files: ['a.jpg', 'b.jpg'], durationInFrames: 2 * fps, fps, sceneIndex: 0, wordStartFrames: [20] });
    expect(short[1]!.from).toBe(30); // 20 would leave a 0.67 s first shot
    expect(Math.round(MIN_GAP_SEC * fps)).toBeGreaterThan(20);
  });

  it('returns no shots for a scene without pictures and does not over-split very short scenes', () => {
    expect(planShots({ files: [], durationInFrames: 200, fps, sceneIndex: 0 })).toEqual([]);
    expect(planShots({ files: ['a.jpg'], durationInFrames: Math.round(2.9 * fps), fps, sceneIndex: 0 }).length).toBe(2);
    expect(planShots({ files: ['a.jpg'], durationInFrames: Math.round(2.0 * fps), fps, sceneIndex: 0 }).length).toBe(1);
  });
});

describe('pace', () => {
  it('measures shots and warns only about clearly slow ones', () => {
    const lengths = shotLengths(
      [
        { durationInFrames: 150, shots: [{ file: 'a', from: 0, durationInFrames: 75, move: 0, zoom: 1, originX: 50, originY: 50 }, { file: 'a', from: 75, durationInFrames: 75, move: 1, zoom: 1.2, originX: 50, originY: 42 }] },
        { durationInFrames: 60 },
      ],
      fps,
    );
    expect(lengths).toEqual([2.5, 2.5, 2]);
    expect(paceSummary(lengths).warning).toBeUndefined();
    expect(paceSummary([2, 4.4]).warning).toMatch(/4.4 s/);
  });
});

describe('planSpotlight', () => {
  const words = [
    { text: 'the', display: 'The', startFrame: 5 },
    { text: 'sky', display: 'sky', startFrame: 12 },
    { text: 'is', display: 'is', startFrame: 20 },
    { text: 'blue', display: 'BLUE!', startFrame: 26 },
  ];
  it('starts on the chosen word, ignoring case and punctuation', () => {
    expect(planSpotlight({ word: 'Blue', durationSec: 1.2, x: 50, y: 45 }, words, 120, fps)).toEqual({ from: 26, durationInFrames: 36, x: 50, y: 45 });
    expect(normaliseWord('नीला!')).toBe('नीला');
  });
  it('defaults to the first word, stays inside the scene, and rejects a missing word', () => {
    expect(planSpotlight({ durationSec: 1.5, x: 40, y: 50 }, words, 30, fps)).toEqual({ from: 5, durationInFrames: 25, x: 40, y: 50 });
    expect(() => planSpotlight({ word: 'green', durationSec: 1, x: 50, y: 45 }, words, 120, fps)).toThrow(/green/);
  });
});

describe('planShots with a spotlight', () => {
  it('moves a cut out of the spotlight window', () => {
    const shots = planShots({ files: ['a.jpg', 'b.jpg'], durationInFrames: 150, fps, sceneIndex: 0, hold: { from: 60, to: 96 } });
    expect(shots[1]!.from).toBe(96);
    const early = planShots({ files: ['a.jpg', 'b.jpg'], durationInFrames: 150, fps, sceneIndex: 0, hold: { from: 50, to: 140 } });
    expect(early[1]!.from).toBe(50);
  });
});
