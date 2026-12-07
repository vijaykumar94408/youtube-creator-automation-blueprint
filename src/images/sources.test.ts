import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Storyboard } from '../core/schemas/storyboard.js';
import { PIXABAY_RETRY_WAITS_MS, aiPrompt, fetchPixabay, resolveSceneImages, syncRightsManifest, type FetchLike } from './sources.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

function fakeFetch(calls: string[]): FetchLike {
  return async (url, init) => {
    calls.push(url);
    const json = async () => {
      if (url.startsWith('https://pixabay.com/api/')) {
        return { hits: [{ id: 1, pageURL: 'https://pixabay.com/photos/octopus-1/', tags: 'octopus, sea', user: 'diver', largeImageURL: 'https://cdn.pixabay.test/1.jpg', imageWidth: 800, imageHeight: 1200 }] };
      }
      expect(JSON.parse(init!.body!).prompt).toContain('no text');
      return { result: { image: JPEG.toString('base64') } };
    };
    return { ok: true, status: 200, json, text: async () => '', arrayBuffer: async () => JPEG.buffer.slice(JPEG.byteOffset, JPEG.byteOffset + JPEG.length) };
  };
}

const storyboard = {
  schemaVersion: 1, contentId: 'pics', format: 'short', aspectRatio: '9:16', fps: 30, targetDurationSec: 6,
  scenes: [
    { id: 'hook', durationSec: 3, narration: 'x', visual: 'v', assetIds: [], image: { source: 'pixabay', query: 'octopus', pick: 0 } },
    { id: 'idea', durationSec: 3, narration: 'y', visual: 'v', assetIds: [], image: { source: 'ai', prompt: 'a cartoon brain lifting weights' } },
    { id: 'plain', durationSec: 3, narration: 'z', visual: 'v', assetIds: [] },
  ],
} as Storyboard;

const config = { images: { pixabayKey: 'k', cloudflareAccountId: '0'.repeat(32), cloudflareToken: 't' } };

describe('scene pictures', () => {
  it('waits and retries when Pixabay answers 429 (too many requests)', async () => {
    vi.useFakeTimers();
    try {
      let refusals = 2;
      const ok = fakeFetch([]);
      const flaky: FetchLike = async (url, init) => {
        if (url.startsWith('https://cdn.pixabay.test/') && refusals-- > 0) return { ok: false, status: 429, json: async () => ({}), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
        return ok(url, init);
      };
      const pending = fetchPixabay('k', 'octopus', 0, flaky);
      await vi.advanceTimersByTimeAsync(PIXABAY_RETRY_WAITS_MS[0]! + PIXABAY_RETRY_WAITS_MS[1]!);
      const { bytes } = await pending;
      expect(bytes.length).toBe(4);
      expect(refusals).toBe(-1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fetches once, records licences, and reuses stored pictures', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pics-'));
    const calls: string[] = [];
    const images = await resolveSceneImages(dir, storyboard, config, { fetchFn: fakeFetch(calls) });
    expect(images.map((i) => [i.sceneId, i.asset.origin, i.asset.aiGenerated])).toEqual([
      ['hook', 'licensed', false],
      ['idea', 'ai-generated', true],
    ]);
    expect(existsSync(path.join(dir, 'images', 'hook.jpg'))).toBe(true);
    expect(calls.some((u) => u.includes('orientation=vertical'))).toBe(true);

    const again: string[] = [];
    await resolveSceneImages(dir, storyboard, config, { fetchFn: fakeFetch(again) });
    expect(again).toEqual([]); // cached
  });

  it('explains missing keys', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pics-'));
    await expect(resolveSceneImages(dir, storyboard, { images: {} })).rejects.toThrow(/PIXABAY_API_KEY/);
  });

  it('adds picture assets to the rights manifest and resets an earlier review', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pics-'));
    const manifest = {
      schemaVersion: 1, contentId: 'pics', script: { origin: 'original', author: 'a' }, narration: { method: 'none', permissionConfirmed: true }, assets: [],
      disclosure: { containsSyntheticMedia: false, rationale: 'r' },
      review: { reviewer: 'Owner', reviewedOn: '2026-12-05', factualClaimsChecked: true, rightsChecked: true, captionsChecked: true, disclosureChecked: true, childSafetyChecked: true, finalRenderChecked: true },
    };
    writeFileSync(path.join(dir, 'rights-manifest.json'), JSON.stringify(manifest));
    const asset = { id: 'img-idea', type: 'image', file: 'images/idea.jpg', description: 'd', origin: 'ai-generated', creator: 'c', licence: 'l', commercialUseAllowed: true, attributionRequired: false, aiGenerated: true } as const;
    const r = syncRightsManifest(dir, [{ sceneId: 'idea', file: 'idea.jpg', asset }]);
    expect(r).toEqual({ added: ['img-idea'], reviewReset: true });
    const saved = JSON.parse(readFileSync(path.join(dir, 'rights-manifest.json'), 'utf8'));
    expect(saved.review.reviewedOn).toBeNull();
    expect(saved.disclosure.containsSyntheticMedia).toBe(true);
    expect(syncRightsManifest(dir, [{ sceneId: 'idea', file: 'idea.jpg', asset }])).toEqual({ added: [], reviewReset: false });
  });

  it('builds a text-free prompt', () => {
    expect(aiPrompt('An octopus.  ')).toMatch(/^An octopus, .*no text/);
  });
});
