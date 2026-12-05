import { describe, expect, it } from 'vitest';
import type { TimedWord } from '../core/timeline.js';
import { addEndTimes, attachDisplayText, buildCues, checkCues, formatSrt, parseSrt, srtTime } from './captions.js';

const tw = (display: string, startMs: number, endMs: number): TimedWord => ({ text: display.replace(/[^\w']/g, ''), display, startMs, endMs });

describe('attachDisplayText', () => {
  it('restores punctuation and apostrophes from the script', () => {
    const words = [
      { text: 'Messy', startMs: 0 },
      { text: 'desk', startMs: 400 },
      { text: 'Give', startMs: 1500 },
      { text: "doesn't", startMs: 2000 },
    ];
    const out = attachDisplayText("Messy desk? Give it what doesn't.", words);
    expect(out.map((w) => w.display)).toEqual(['Messy', 'desk?', 'Give it what', "doesn't."]);
  });

  it('keeps the engine spelling when a word is not found (e.g. numbers read aloud)', () => {
    const out = attachDisplayText('Wait 20 seconds', [
      { text: 'Wait', startMs: 0 },
      { text: 'twenty', startMs: 300 },
      { text: 'seconds', startMs: 600 },
    ]);
    expect(out.map((w) => w.display)).toEqual(['Wait 20', 'twenty', 'seconds']);
  });
});

describe('addEndTimes', () => {
  it('ends each word at the next start, capped through long pauses and at the clip end', () => {
    const out = addEndTimes(
      [
        { text: 'a', display: 'a', startMs: 0 },
        { text: 'b', display: 'b,', startMs: 300 },
        { text: 'c', display: 'c', startMs: 3000 },
      ],
      3500,
      900,
    );
    expect(out.map((w) => [w.startMs, w.endMs])).toEqual([
      [0, 300],
      [300, 1200],
      [3000, 3500],
    ]);
  });
});

describe('buildCues', () => {
  it('breaks after punctuation and on length, never across groups, and numbers cues', () => {
    const cues = buildCues([
      [tw('Messy', 0, 400), tw('desk?', 400, 900), tw('Give', 1500, 1700), tw('me', 1700, 1900), tw('twenty', 1900, 2300), tw('seconds.', 2300, 2900)],
      [tw('Next', 4000, 4300)],
    ]);
    expect(cues.map((c) => c.text)).toEqual(['Messy desk?', 'Give me twenty', 'seconds.', 'Next']);
    expect(cues.map((c) => c.index)).toEqual([1, 2, 3, 4]);
  });

  it('holds a cue into a gap but never overlaps the next cue', () => {
    const cues = buildCues([[tw('One.', 0, 500), tw('Two.', 600, 1000)]], { maxChars: 28, maxWords: 5, maxDurationMs: 2500, holdMs: 400 });
    expect(cues[0]!.endMs).toBe(600);
    expect(cues[1]!.endMs).toBe(1400);
  });

  it('limits cue length', () => {
    const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((w, i) => tw(w, i * 200, i * 200 + 200));
    const cues = buildCues([words]);
    expect(cues.every((c) => c.words.length <= 3 && c.text.length <= 22)).toBe(true);
  });
});

describe('SRT', () => {
  it('formats times', () => {
    expect(srtTime(0)).toBe('00:00:00,000');
    expect(srtTime(3_723_456)).toBe('01:02:03,456');
  });

  it('round-trips through parseSrt (including CRLF and BOM)', () => {
    const srt = formatSrt([
      { startMs: 250, endMs: 1900, text: 'Messy desk?' },
      { startMs: 1904, endMs: 3904, text: 'Give me twenty seconds.' },
    ]);
    const parsed = parseSrt(`﻿${srt.replace(/\n/g, '\r\n')}`);
    expect(parsed).toEqual([
      { index: 1, startMs: 250, endMs: 1900, text: 'Messy desk?' },
      { index: 2, startMs: 1904, endMs: 3904, text: 'Give me twenty seconds.' },
    ]);
    expect(checkCues(parsed, 5000)).toEqual([]);
  });

  it('reports malformed files and timing problems', () => {
    expect(() => parseSrt('1\nnot a time\nHi')).toThrow(/malformed|bad SRT time/);
    const problems = checkCues(
      [
        { index: 1, startMs: 0, endMs: 1000, text: 'a' },
        { index: 2, startMs: 900, endMs: 800, text: 'b' },
        { index: 4, startMs: 2000, endMs: 9000, text: 'c' },
      ],
      5000,
    );
    expect(problems.join('\n')).toMatch(/overlaps/);
    expect(problems.join('\n')).toMatch(/ends before it starts/);
    expect(problems.join('\n')).toMatch(/numbered 4/);
    expect(problems.join('\n')).toMatch(/after the video ends/);
  });
});
