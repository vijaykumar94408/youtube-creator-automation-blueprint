import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findTrack, loadTracks, musicProblems, type Track } from './music.js';

const base: Track = {
  id: 'calm-1', file: 'lib/calm-1.mp3', title: 'Calm', artist: 'A', mood: 'calm',
  source: 'YouTube Audio Library', licence: 'Attribution not required', attributionRequired: false, credit: null,
};

describe('music library', () => {
  it('loads tracks.json and finds a listed file', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'music-'));
    writeFileSync(path.join(dir, 'tracks.json'), JSON.stringify({ tracks: [base] }));
    expect(loadTracks(dir).map((t) => t.id)).toEqual(['calm-1']);
    expect(() => findTrack('calm-1', dir)).toThrow(/missing/);
    expect(() => findTrack('nope', dir)).toThrow(/not listed/);
  });

  it('requires the exact credit only for tracks that need attribution', () => {
    expect(musicProblems(base, 'anything')).toEqual([]);
    const credited = { ...base, attributionRequired: true, credit: 'Music: Calm by A' };
    expect(musicProblems(credited, 'Desc\nMusic: Calm by A')).toEqual([]);
    expect(musicProblems(credited, 'Desc')).toHaveLength(1);
    expect(musicProblems({ ...credited, credit: null }, 'Desc')[0]).toMatch(/no credit/);
  });

  it('every track in the project library is attribution-free (D-057)', () => {
    for (const t of loadTracks()) expect(t.attributionRequired).toBe(false);
  });
});
