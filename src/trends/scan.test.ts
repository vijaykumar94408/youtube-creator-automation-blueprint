import { describe, expect, it } from 'vitest';
import { formatSignals, parseIsoDuration, type TrendVideo } from './scan.js';

const v = (title: string, durationSec: number, views: number): TrendVideo => ({
  id: 'x', url: '', title, channel: 'c', publishedAt: '2026-12-01T00:00:00Z', durationSec, views,
  likes: null, comments: null, viewsPerDay: 0, audioLanguage: null, categoryId: null, source: 't',
});

describe('trend scan helpers', () => {
  it('parses ISO 8601 durations', () => {
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('PT1M5S')).toBe(65);
    expect(parseIsoDuration('PT1H')).toBe(3600);
    expect(parseIsoDuration('P1DT1S')).toBe(86401);
    expect(parseIsoDuration('bad')).toBe(0);
    expect(parseIsoDuration(undefined)).toBe(0);
  });

  it('summarises title and length signals of Shorts only', () => {
    const s = formatSignals([
      v('Why is the sky blue? #shorts', 30, 100),
      v('3 facts you did not know 🤯', 50, 300),
      v('A long video', 900, 1_000_000),
    ]);
    expect(s.count).toBe(2);
    expect(s.medianDurationSec).toBe(40);
    expect(s.medianViews).toBe(200);
    expect(s.question).toBe(0.5);
    expect(s.number).toBe(0.5);
    expect(s.emoji).toBe(0.5);
    expect(s.hashtagShorts).toBe(0.5);
  });
});
