import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlaylists, planPlaylists, type PlaylistApi } from './playlists.js';

function setup() {
  const root = mkdtempSync(path.join(tmpdir(), 'pl-'));
  const projects = path.join(root, 'projects');
  for (const [id, videoId] of [['a', 'VID_A'], ['b', 'VID_B']] as const) {
    mkdirSync(path.join(projects, id, 'publish'), { recursive: true });
    writeFileSync(path.join(projects, id, 'metadata.json'), JSON.stringify({ youtube: { title: `Title ${id}` } }));
    writeFileSync(path.join(projects, id, 'publish', 'youtube.json'), JSON.stringify({ videoId, requestedPrivacy: 'public' }));
  }
  writeFileSync(
    path.join(root, 'playlists.json'),
    JSON.stringify({ schemaVersion: 1, playlists: [{ key: 'facts', title: 'Did you know?', contentIds: ['a', 'b', 'not-yet'] }] }),
  );
  return { root, projects };
}

function fakeApi(): PlaylistApi & { items: Map<string, string[]>; created: string[] } {
  const items = new Map<string, string[]>();
  const lists: { id: string; title: string }[] = [];
  const created: string[] = [];
  return {
    items,
    created,
    async listMyPlaylists() { return lists; },
    async createPlaylist(title) { const id = `PL${lists.length}`; lists.push({ id, title }); items.set(id, []); created.push(title); return { id }; },
    async listPlaylistVideoIds(id) { return items.get(id) ?? []; },
    async addToPlaylist(id, videoId) { items.get(id)!.push(videoId); },
  };
}

describe('playlists', () => {
  it('plans, applies only with the matching code, and is idempotent', async () => {
    const { root, projects } = setup();
    const api = fakeApi();
    const plan = await planPlaylists(api, root, projects);
    expect(plan.actions.map((a) => a.kind)).toEqual(['create', 'add', 'add']);
    expect(plan.notUploaded).toEqual(['not-yet']);
    expect(plan.notPublic).toEqual([]);
    await expect(applyPlaylists(api, root, projects, 'AAAA-BBBB-CCCC')).rejects.toThrow(/does not match/);
    expect(api.created).toEqual([]);

    const done = await applyPlaylists(api, root, projects, plan.approvalCode);
    expect(done).toHaveLength(3);
    expect(api.items.get('PL0')).toEqual(['VID_A', 'VID_B']);
    expect(JSON.parse(readFileSync(path.join(root, 'playlists.json'), 'utf8')).playlists[0].youtubeId).toBe('PL0');
    expect((await planPlaylists(api, root, projects)).actions).toEqual([]);
  });

  it('never creates an empty playlist', async () => {
    const { root, projects } = setup();
    writeFileSync(
      path.join(root, 'playlists.json'),
      JSON.stringify({ schemaVersion: 1, playlists: [{ key: 'later', title: 'Later', contentIds: ['not-yet'] }, { key: 'facts', title: 'Did you know?', contentIds: ['a'] }] }),
    );
    const plan = await planPlaylists(fakeApi(), root, projects);
    expect(plan.actions.map((a) => `${a.kind}:${a.key}`)).toEqual(['create:facts', 'add:facts']);
  });
});
