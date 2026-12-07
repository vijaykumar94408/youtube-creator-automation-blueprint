import { describe, expect, it } from 'vitest';
import { defaultVoiceFor, estimateWordTimings, KEEP_EDGE_MS, resolveVoice, speechSegments, trimWindow, VOICES } from './narrator.js';

describe('voice catalogue', () => {
  it('resolves ids, and bare names as classic Windows voices', () => {
    expect(resolveVoice('Microsoft Zira Desktop').engine).toBe('sapi');
    expect(resolveVoice('onecore:Microsoft Kalpana').language).toBe('hi-IN');
    expect(resolveVoice('piper:te_IN-venkatesh-medium').credit).toMatch(/CC BY 4.0/);
    expect(() => resolveVoice('piper:hi_IN-pratham-medium')).toThrow(/approved list/);
  });

  it('picks a default voice per language', () => {
    expect(defaultVoiceFor('hi')).toBe('onecore:Microsoft Kalpana');
    expect(defaultVoiceFor('te-IN')).toBe('piper:te_IN-padmavathi-medium');
    expect(defaultVoiceFor('en')).toBe('kokoro:af_heart');
  });

  it('requires a credit exactly for the CC BY voices', () => {
    expect(VOICES.filter((v) => v.credit).map((v) => v.engine)).toEqual(['piper', 'piper']);
  });
});

describe('speechSegments', () => {
  it('turns silencedetect output into speech spans', () => {
    const log = [
      '[silencedetect @ 0x1] silence_start: 0',
      '[silencedetect @ 0x1] silence_end: 0.2 | silence_duration: 0.2',
      '[silencedetect @ 0x1] silence_start: 1.5',
      '[silencedetect @ 0x1] silence_end: 1.9 | silence_duration: 0.4',
      '[silencedetect @ 0x1] silence_start: 3.1',
    ].join('\n');
    expect(speechSegments(log, 3300)).toEqual([
      { startMs: 200, endMs: 1500 },
      { startMs: 1900, endMs: 3100 },
    ]);
  });
});

describe('estimateWordTimings', () => {
  it('aligns phrases to the longest pauses and shares time by word length', () => {
    const words = estimateWordTimings('నమస్కారం! ఈ రోజు మనం నేర్చుకుందాం.', [
      { startMs: 100, endMs: 900 },
      { startMs: 1300, endMs: 1500 },
      { startMs: 1550, endMs: 3000 },
    ]);
    expect(words.map((w) => w.text)).toEqual(['నమస్కారం', 'ఈ', 'రోజు', 'మనం', 'నేర్చుకుందాం']);
    expect(words[0]!.startMs).toBe(100);
    expect(words[1]!.startMs).toBe(1300); // second phrase starts after the longest pause
    for (let i = 1; i < words.length; i++) expect(words[i]!.startMs).toBeGreaterThan(words[i - 1]!.startMs);
    expect(words[words.length - 1]!.startMs).toBeLessThan(3000);
  });

  it('falls back to sharing the whole span when there are too few pauses', () => {
    const words = estimateWordTimings('One two. Three four.', [{ startMs: 0, endMs: 2000 }]);
    // Weights: One 3, two 3 | Three 5, four 4 -> phrase 1 gets 6/15 of 2000 ms = 800 ms.
    expect(words.map((w) => w.startMs)).toEqual([0, 400, 800, 1467]);
  });

  it('handles empty input', () => {
    expect(estimateWordTimings('', [{ startMs: 0, endMs: 10 }])).toEqual([]);
    expect(estimateWordTimings('Hi', [])).toEqual([]);
  });
});

describe('trimWindow', () => {
  it('keeps speech plus a little edge, dropping engine silence at both ends', () => {
    expect(trimWindow([{ startMs: 300, endMs: 1200 }, { startMs: 1400, endMs: 2100 }], 2600)).toEqual({ startMs: 300 - KEEP_EDGE_MS, endMs: 2100 + KEEP_EDGE_MS });
  });
  it('leaves silent or near-empty clips alone', () => {
    expect(trimWindow([], 1500)).toEqual({ startMs: 0, endMs: 1500 });
    expect(trimWindow([{ startMs: 500, endMs: 560 }], 1500)).toEqual({ startMs: 0, endMs: 1500 });
  });
});
