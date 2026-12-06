import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { youtube } from '@googleapis/youtube';
import type { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import type { PrivacyStatus } from './api.js';
import { readState } from './publish.js';

/**
 * Channel playlists (D-062), kept in content/playlists.json (committed):
 *   which playlists should exist and which content packages belong in each.
 * `youtube-playlists` compares that file with YouTube and shows a plan (create playlist / add video) with an
 * approval code; nothing changes on YouTube until the owner approves that exact plan.
 * Quota (shared 10,000/day): playlists.insert 50, playlistItems.insert 50, list calls 1.
 */

export const PLAYLISTS_FILE = 'playlists.json';

export const playlistSpecSchema = z.object({
  key: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1).max(150),
  description: z.string().max(5000).default(''),
  privacy: z.enum(['public', 'unlisted', 'private']).default('public'),
  /** Content ids (folders in content/projects) whose uploaded video belongs in this playlist. */
  contentIds: z.array(z.string()).default([]),
  /** Filled in after the playlist is created. */
  youtubeId: z.string().optional(),
});
export const playlistsFileSchema = z.object({ schemaVersion: z.literal(1), playlists: z.array(playlistSpecSchema) });
export type PlaylistSpec = z.infer<typeof playlistSpecSchema>;
export type PlaylistsFile = z.infer<typeof playlistsFileSchema>;

export interface PlaylistApi {
  listMyPlaylists(): Promise<{ id: string; title: string }[]>;
  createPlaylist(title: string, description: string, privacy: PrivacyStatus): Promise<{ id: string }>;
  listPlaylistVideoIds(playlistId: string): Promise<string[]>;
  addToPlaylist(playlistId: string, videoId: string): Promise<void>;
}

export function createPlaylistApi(auth: OAuth2Client): PlaylistApi {
  const yt = youtube({ version: 'v3', auth });
  return {
    async listMyPlaylists() {
      const out: { id: string; title: string }[] = [];
      let pageToken: string | undefined;
      do {
        const res = await yt.playlists.list({ part: ['snippet'], mine: true, maxResults: 50, pageToken });
        for (const p of res.data.items ?? []) out.push({ id: p.id ?? '', title: p.snippet?.title ?? '' });
        pageToken = res.data.nextPageToken ?? undefined;
      } while (pageToken);
      return out;
    },
    async createPlaylist(title, description, privacy) {
      const res = await yt.playlists.insert({ part: ['snippet', 'status'], requestBody: { snippet: { title, description }, status: { privacyStatus: privacy } } });
      if (!res.data.id) throw new Error('YouTube did not return a playlist id.');
      return { id: res.data.id };
    },
    async listPlaylistVideoIds(playlistId) {
      const out: string[] = [];
      let pageToken: string | undefined;
      do {
        const res = await yt.playlistItems.list({ part: ['contentDetails'], playlistId, maxResults: 50, pageToken });
        for (const i of res.data.items ?? []) if (i.contentDetails?.videoId) out.push(i.contentDetails.videoId);
        pageToken = res.data.nextPageToken ?? undefined;
      } while (pageToken);
      return out;
    },
    async addToPlaylist(playlistId, videoId) {
      await yt.playlistItems.insert({ part: ['snippet'], requestBody: { snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } } });
    },
  };
}

export function readPlaylists(contentRoot: string): PlaylistsFile {
  const file = path.join(contentRoot, PLAYLISTS_FILE);
  if (!existsSync(file)) return { schemaVersion: 1, playlists: [] };
  return playlistsFileSchema.parse(JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')));
}

function writePlaylists(contentRoot: string, data: PlaylistsFile): void {
  writeFileSync(path.join(contentRoot, PLAYLISTS_FILE), `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

export type PlaylistAction =
  | { kind: 'create'; key: string; title: string; privacy: PrivacyStatus }
  | { kind: 'add'; key: string; playlistTitle: string; contentId: string; videoId: string; videoTitle: string };

export interface PlaylistPlan {
  actions: PlaylistAction[];
  /** Content ids listed in playlists.json that are not uploaded yet (skipped, not an error). */
  notUploaded: string[];
  /** Uploaded but not public: skipped so a public playlist does not expose an unlisted/private video. */
  notPublic: string[];
  quotaUnits: number;
  approvalCode: string;
}

/** Compare playlists.json with YouTube. Reads only. */
export async function planPlaylists(api: PlaylistApi, contentRoot: string, projectsDir: string): Promise<PlaylistPlan> {
  const data = readPlaylists(contentRoot);
  const existing = await api.listMyPlaylists();
  const actions: PlaylistAction[] = [];
  const notUploaded = new Set<string>();
  const notPublic = new Set<string>();
  for (const p of data.playlists) {
    const found = p.youtubeId ? existing.find((e) => e.id === p.youtubeId) : existing.find((e) => e.title === p.title);
    const inList = found ? new Set(await api.listPlaylistVideoIds(found.id)) : new Set<string>();
    const adds: PlaylistAction[] = [];
    for (const contentId of p.contentIds) {
      const state = readState(path.join(projectsDir, contentId));
      if (!state) {
        notUploaded.add(contentId);
        continue;
      }
      if (inList.has(state.videoId)) continue;
      const privacy = state.lastStatus?.privacyStatus ?? state.requestedPrivacy;
      if (p.privacy === 'public' && privacy !== 'public') {
        notPublic.add(contentId);
        continue;
      }
      const meta = JSON.parse(readFileSync(path.join(projectsDir, contentId, 'metadata.json'), 'utf8')) as { youtube: { title: string } };
      adds.push({ kind: 'add', key: p.key, playlistTitle: p.title, contentId, videoId: state.videoId, videoTitle: meta.youtube.title });
    }
    // Never create an empty playlist (owner choice 2026-12-05): create it together with its first video.
    if (!found && adds.length) actions.push({ kind: 'create', key: p.key, title: p.title, privacy: p.privacy });
    actions.push(...adds);
  }
  const approvalCode = codeFor(actions);
  return { actions, notUploaded: [...notUploaded], notPublic: [...notPublic], quotaUnits: actions.length * 50, approvalCode };
}

function codeFor(actions: PlaylistAction[]): string {
  const h = createHash('sha256').update(JSON.stringify(actions)).digest('hex').toUpperCase();
  return `${h.slice(0, 4)}-${h.slice(4, 8)}-${h.slice(8, 12)}`;
}

export function formatPlaylistPlan(plan: PlaylistPlan): string {
  if (!plan.actions.length) return 'Playlists are up to date. Nothing to change.';
  const lines = ['Playlist changes (nothing has been changed yet):'];
  for (const a of plan.actions) {
    lines.push(a.kind === 'create' ? `  + create playlist "${a.title}" (${a.privacy})` : `  + add "${a.videoTitle}" (${a.videoId}) to "${a.playlistTitle}"`);
  }
  if (plan.notPublic.length) lines.push(`  (not public yet, skipped so the playlist does not reveal them: ${plan.notPublic.join(', ')})`);
  if (plan.notUploaded.length) lines.push(`  (not uploaded yet, skipped: ${plan.notUploaded.join(', ')})`);
  lines.push(`  Quota: about ${plan.quotaUnits} units of the shared 10,000/day.`, '', `Approval code: ${plan.approvalCode}`);
  return lines.join('\n');
}

/** Apply exactly the approved plan. Re-plans first; if anything changed the code no longer matches. */
export async function applyPlaylists(api: PlaylistApi, contentRoot: string, projectsDir: string, approvalCode: string): Promise<string[]> {
  const plan = await planPlaylists(api, contentRoot, projectsDir);
  if (plan.approvalCode !== approvalCode.trim().toUpperCase()) {
    throw new Error(`Approval code does not match the current plan (${plan.approvalCode}). Show the plan again and get approval for it.`);
  }
  const data = readPlaylists(contentRoot);
  const existing = await api.listMyPlaylists();
  const done: string[] = [];
  for (const a of plan.actions) {
    const spec = data.playlists.find((p) => p.key === a.key)!;
    if (a.kind === 'create') {
      const { id } = await api.createPlaylist(spec.title, spec.description, spec.privacy);
      spec.youtubeId = id;
      writePlaylists(contentRoot, data);
      done.push(`created "${spec.title}" https://www.youtube.com/playlist?list=${id}`);
    } else {
      const id = spec.youtubeId ?? existing.find((e) => e.title === spec.title)?.id;
      if (!id) throw new Error(`Playlist "${spec.title}" has no id.`);
      if (!spec.youtubeId) {
        spec.youtubeId = id;
        writePlaylists(contentRoot, data);
      }
      await api.addToPlaylist(id, a.videoId);
      done.push(`added ${a.contentId} to "${spec.title}"`);
    }
  }
  return done;
}
