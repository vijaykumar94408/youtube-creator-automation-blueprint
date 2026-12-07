import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { addItem, findDuplicates, loadKb, mergeItems, renderViews, saveKb, similarity, updateItem, type Kb } from './kb.js';

const empty = (): Kb => ({ schemaVersion: 1, items: [] });

describe('knowledge base', () => {
  it('adds entries with ids and defaults, and refuses near-duplicates unless forced', () => {
    const kb = empty();
    const a = addItem(kb, { type: 'technology', title: 'faster-whisper for local speech to text', summary: 'CPU int8 Whisper.', tags: ['whisper', 'stt'] });
    expect(a.added?.id).toBe('KB-0001');
    expect(a.added?.status).toBe('new');
    expect(a.added?.unverified).toBe(true);
    const dup = addItem(kb, { type: 'technology', title: 'Local speech to text with faster-whisper', summary: 'same', tags: ['whisper'] });
    expect(dup.added).toBeUndefined();
    expect(dup.duplicates[0]?.item.id).toBe('KB-0001');
    const other = addItem(kb, { type: 'opportunity', title: 'Sell sticker packs on Etsy', summary: 'x', tags: ['stickers'], business: 'stickers' });
    expect(other.added?.id).toBe('KB-0002');
    expect(addItem(kb, { type: 'technology', title: 'Local speech to text with faster-whisper', summary: 'same' }, true).added?.id).toBe('KB-0003');
  });

  it('scores similarity on title words and tags, ignoring filler words', () => {
    expect(similarity({ title: 'The e-book workflow', tags: [] }, { title: 'e-book workflow', tags: [] })).toBeCloseTo(0.7);
    expect(similarity({ title: 'Sticker packs', tags: ['etsy'] }, { title: 'YouTube timers', tags: ['study'] })).toBe(0);
  });

  it('merges entries without losing sources, and hides merged ones from duplicates and views', () => {
    const kb = empty();
    addItem(kb, { type: 'idea', title: 'Study timer videos', summary: 'Long calm timers.', sources: ['D-065'], tags: ['timer'] });
    addItem(kb, { type: 'idea', title: 'Pomodoro study timer videos', summary: 'Pomodoro 25/5.', sources: ['references/reports/x/report.md 0:42'], tags: ['pomodoro'] }, true);
    const kept = mergeItems(kb, 'KB-0001', 'KB-0002');
    expect(kept.sources).toEqual(['D-065', 'references/reports/x/report.md 0:42']);
    expect(kept.details).toContain('Merged from KB-0002');
    expect(kb.items[1]!.mergedInto).toBe('KB-0001');
    expect(findDuplicates(kb, { title: 'Pomodoro study timer videos', tags: [] }).map((d) => d.item.id)).toEqual(['KB-0001']);
    expect(() => mergeItems(kb, 'KB-0001', 'KB-0002')).toThrow();
    const views = renderViews(kb);
    expect(views['ideas.md']).toContain('KB-0001 Study timer videos');
    expect(views['ideas.md']).not.toContain('### KB-0002');
    expect(views['README.md']).toContain('Merged entries: 1');
  });

  it('updates status and saves/loads a valid file', () => {
    const kb = empty();
    addItem(kb, { type: 'experiment', title: 'Indic Parler-TTS on CPU', summary: 'Too slow: 6.2 s of speech in 67 min.', business: 'youtube' });
    updateItem(kb, 'KB-0001', { status: 'failed', unverified: false, addSources: ['D-067'] });
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'kb-')), 'kb.json');
    saveKb(kb, file);
    const back = loadKb(file);
    expect(back.items[0]).toMatchObject({ status: 'failed', unverified: false, sources: ['D-067'] });
    expect(readFileSync(file, 'utf8')).toContain('"schemaVersion": 1');
    expect(() => updateItem(kb, 'KB-0001', { status: 'bogus' as never })).toThrow();
  });
});
