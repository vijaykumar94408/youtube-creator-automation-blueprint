import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadPackage, validatePackage, type Issue } from '../core/contentPackage.js';
import type { Metadata } from '../core/schemas/metadata.js';
import type { CaptionInfo, ChannelInfo, VideoInfo, VideoRequest, YouTubeApi } from './api.js';

/**
 * Upload workflow with a hard approval gate.
 *
 *   1. preview  -> shows the exact channel, files (sha256), metadata and privacy, plus an approval code.
 *   2. upload   -> only with that code. The code is a hash of everything in the preview, so any change
 *                  to the video, captions, metadata, privacy or channel produces a different code.
 *
 * Phase 3 limits (D-031): never public, never scheduled. The package must pass the publish gate.
 * A per-package state file (publish/youtube.json) is written right after videos.insert so a retry
 * can never upload the same package twice.
 */

export const STATE_FILE = path.join('publish', 'youtube.json');

export interface FileRef {
  file: string;
  sha256: string;
  bytes: number;
}

export interface UploadPreview {
  contentId: string;
  format: Metadata['format'];
  channel: ChannelInfo;
  video: FileRef;
  captions: (FileRef & { language: string; name: string }) | null;
  thumbnail: FileRef | null;
  request: VideoRequest;
  approvalCode: string;
  notes: string[];
}

export interface PublishState {
  platform: 'youtube';
  contentId: string;
  videoId: string;
  channelId: string;
  url: string;
  approvalCode: string;
  videoSha256: string;
  requestedPrivacy: string;
  uploadedAt: string;
  captions?: { id: string; language: string; uploadedAt: string } | { error: string; at: string };
  thumbnail?: { setAt: string } | { error: string; at: string };
  lastStatus?: { checkedAt: string; privacyStatus: string; uploadStatus: string; processingStatus?: string };
}

export class PublishBlockedError extends Error {
  constructor(
    message: string,
    readonly reasons: string[] = [],
  ) {
    super(reasons.length ? `${message}\n${reasons.map((r) => `  - ${r}`).join('\n')}` : message);
    this.name = 'PublishBlockedError';
  }
}

function fileRef(dir: string, rel: string): FileRef {
  const full = path.join(dir, rel);
  const data = readFileSync(full);
  return { file: rel.replace(/\\/g, '/'), sha256: createHash('sha256').update(data).digest('hex'), bytes: statSync(full).size };
}

/** Map package metadata to a videos.insert body. Refuses anything Phase 3 does not allow. */
export function buildVideoRequest(metadata: Metadata): VideoRequest {
  const y = metadata.youtube;
  if (y.privacyStatus === 'public') {
    throw new PublishBlockedError('Public upload is not enabled. Set youtube.privacyStatus to "unlisted" or "private" (D-007, D-031).');
  }
  if (y.publishAt) throw new PublishBlockedError('Scheduled release (publishAt) is not enabled yet (D-031). Remove youtube.publishAt.');
  return {
    snippet: {
      title: y.title,
      description: y.description,
      tags: y.tags,
      categoryId: y.categoryId,
      defaultLanguage: y.defaultLanguage,
      defaultAudioLanguage: y.defaultLanguage,
    },
    status: {
      privacyStatus: y.privacyStatus,
      selfDeclaredMadeForKids: y.madeForKids,
      containsSyntheticMedia: y.containsSyntheticMedia,
      embeddable: true,
    },
  };
}

/** Deterministic code over everything the owner approves. Short enough to type, long enough not to collide by accident. */
export function computeApprovalCode(p: Omit<UploadPreview, 'approvalCode' | 'notes'>): string {
  const material = JSON.stringify({
    contentId: p.contentId,
    channelId: p.channel.id,
    video: p.video.sha256,
    captions: p.captions ? [p.captions.sha256, p.captions.language, p.captions.name] : null,
    thumbnail: p.thumbnail?.sha256 ?? null,
    request: p.request,
  });
  const hex = createHash('sha256').update(material).digest('hex').slice(0, 12).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

export function statePath(dir: string): string {
  return path.join(dir, STATE_FILE);
}

export function readState(dir: string): PublishState | null {
  const file = statePath(dir);
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) as PublishState;
}

function writeState(dir: string, state: PublishState): void {
  mkdirSync(path.dirname(statePath(dir)), { recursive: true });
  writeFileSync(statePath(dir), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
}

/** Pick the upload channel: the signed-in account must own exactly the expected channel. */
export function selectChannel(channels: ChannelInfo[], metadata: Metadata, configuredChannelId?: string): ChannelInfo {
  if (channels.length === 0) throw new PublishBlockedError('The signed-in Google account has no YouTube channel.');
  const wanted = metadata.youtube.targetChannelId ?? configuredChannelId;
  if (metadata.youtube.targetChannelId && configuredChannelId && metadata.youtube.targetChannelId !== configuredChannelId) {
    throw new PublishBlockedError(
      `metadata.youtube.targetChannelId (${metadata.youtube.targetChannelId}) differs from YOUTUBE_CHANNEL_ID in .env.local (${configuredChannelId}).`,
    );
  }
  if (wanted) {
    const match = channels.find((c) => c.id === wanted);
    if (!match) throw new PublishBlockedError(`Signed-in account does not own channel ${wanted}. Signed-in channels: ${channels.map((c) => c.id).join(', ')}.`);
    return match;
  }
  if (channels.length > 1) throw new PublishBlockedError('The account has several channels. Set YOUTUBE_CHANNEL_ID in .env.local.');
  return channels[0]!;
}

export interface PrepareOptions {
  projectsDir: string;
  contentId: string;
  configuredChannelId?: string;
}

/** Build the exact preview. Throws PublishBlockedError if the package may not be uploaded. */
export async function prepareUpload(api: YouTubeApi, o: PrepareOptions): Promise<UploadPreview> {
  const gate = validatePackage(o.projectsDir, o.contentId, 'publish');
  if (!gate.ok) {
    throw new PublishBlockedError(
      `Package "${o.contentId}" does not pass the publish gate:`,
      gate.errors.map((e: Issue) => `${e.file}: ${e.message}`),
    );
  }
  const { dir, metadata } = loadPackage(o.projectsDir, o.contentId);
  const existing = readState(dir);
  if (existing) {
    throw new PublishBlockedError(
      `Package "${o.contentId}" was already uploaded as ${existing.url} (${STATE_FILE}). Refusing a duplicate upload.`,
    );
  }
  const request = buildVideoRequest(metadata);
  const channel = selectChannel(await api.myChannels(), metadata, o.configuredChannelId);
  const video = fileRef(dir, `render/${metadata.format}.mp4`);
  const captions = existsSync(path.join(dir, metadata.captions.file))
    ? { ...fileRef(dir, metadata.captions.file), language: metadata.captions.language, name: metadata.captions.name }
    : null;
  const thumbnail = metadata.thumbnail ? fileRef(dir, metadata.thumbnail.file) : null;

  const notes: string[] = [];
  if (metadata.format === 'short' && thumbnail) {
    notes.push('Custom thumbnails cannot be set for Shorts through the API; the thumbnail file will be ignored.');
  }
  notes.push(
    'Uploads from an unaudited Google Cloud project are locked to private by YouTube until the project passes an API audit. ' +
      'If that happens the video stays private; nothing else is affected (docs/YOUTUBE_SETUP.md).',
  );
  notes.push('Quota cost: videos.insert ≈1600 units, captions.insert ≈400, thumbnails.set ≈50 (default 10,000/day).');

  const base = { contentId: o.contentId, format: metadata.format, channel, video, captions, thumbnail: metadata.format === 'short' ? null : thumbnail, request };
  return { ...base, approvalCode: computeApprovalCode(base), notes };
}

export interface UploadResult {
  state: PublishState;
  video: VideoInfo | null;
  captions: CaptionInfo[];
  warnings: string[];
}

export interface UploadOptions extends PrepareOptions {
  approvalCode: string;
  onProgress?: (fraction: number) => void;
  now?: () => Date;
}

/** Upload exactly what the owner approved. Refuses if anything changed since the preview. */
export async function uploadApproved(api: YouTubeApi, o: UploadOptions): Promise<UploadResult> {
  const preview = await prepareUpload(api, o);
  const given = o.approvalCode.trim().toUpperCase();
  if (given !== preview.approvalCode) {
    throw new PublishBlockedError(
      `Approval code ${given || '(empty)'} does not match the current preview (${preview.approvalCode}). ` +
        'Something changed (file, metadata, channel or privacy) or the code was mistyped. Show the preview again and re-approve.',
    );
  }
  const now = o.now ?? (() => new Date());
  const { dir } = loadPackage(o.projectsDir, o.contentId);
  const { id: videoId } = await api.insertVideo(path.join(dir, preview.video.file), preview.request, o.onProgress);

  const state: PublishState = {
    platform: 'youtube',
    contentId: o.contentId,
    videoId,
    channelId: preview.channel.id,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    approvalCode: preview.approvalCode,
    videoSha256: preview.video.sha256,
    requestedPrivacy: preview.request.status.privacyStatus,
    uploadedAt: now().toISOString(),
  };
  writeState(dir, state); // written before anything else can fail: duplicate guard

  const warnings: string[] = [];
  if (preview.captions) {
    try {
      const cap = await api.insertCaption(videoId, preview.captions.language, preview.captions.name, path.join(dir, preview.captions.file));
      state.captions = { id: cap.id, language: preview.captions.language, uploadedAt: now().toISOString() };
    } catch (err) {
      state.captions = { error: (err as Error).message, at: now().toISOString() };
      warnings.push(`Video uploaded, but captions failed: ${(err as Error).message}. Retry with youtube-captions.`);
    }
    writeState(dir, state);
  }
  if (preview.thumbnail) {
    try {
      await api.setThumbnail(videoId, path.join(dir, preview.thumbnail.file));
      state.thumbnail = { setAt: now().toISOString() };
    } catch (err) {
      state.thumbnail = { error: (err as Error).message, at: now().toISOString() };
      warnings.push(`Thumbnail failed: ${(err as Error).message}. Retry with youtube-thumbnail.`);
    }
    writeState(dir, state);
  }

  const result = await refreshStatus(api, dir, state, now);
  return { ...result, warnings: [...warnings, ...result.warnings] };
}

async function refreshStatus(api: YouTubeApi, dir: string, state: PublishState, now: () => Date): Promise<UploadResult> {
  const warnings: string[] = [];
  const video = await api.getVideo(state.videoId);
  const captions = video ? await api.listCaptions(state.videoId) : [];
  if (!video) {
    warnings.push(`YouTube does not list video ${state.videoId} (still processing, or removed).`);
  } else {
    state.lastStatus = {
      checkedAt: now().toISOString(),
      privacyStatus: video.privacyStatus,
      uploadStatus: video.uploadStatus,
      processingStatus: video.processingStatus,
    };
    writeState(dir, state);
    if (video.privacyStatus && video.privacyStatus !== state.requestedPrivacy) {
      warnings.push(
        `Requested "${state.requestedPrivacy}" but YouTube reports "${video.privacyStatus}". ` +
          'For an unaudited API project YouTube locks uploads to private; see docs/YOUTUBE_SETUP.md.',
      );
    }
    if (video.rejectionReason) warnings.push(`Rejected: ${video.rejectionReason}`);
    if (video.failureReason) warnings.push(`Upload failed: ${video.failureReason}`);
  }
  return { state, video, captions, warnings };
}

function requireState(projectsDir: string, contentId: string): { dir: string; state: PublishState; metadata: Metadata } {
  const { dir, metadata } = loadPackage(projectsDir, contentId);
  const state = readState(dir);
  if (!state) throw new PublishBlockedError(`Package "${contentId}" has not been uploaded (${STATE_FILE} missing).`);
  return { dir, state, metadata };
}

/** Status of an uploaded package (read-only on YouTube; updates the local state file). */
export async function videoStatus(api: YouTubeApi, projectsDir: string, contentId: string, now: () => Date = () => new Date()): Promise<UploadResult> {
  const { dir, state } = requireState(projectsDir, contentId);
  return refreshStatus(api, dir, state, now);
}

/** Retry caption upload for an already-uploaded package (only if no caption track was recorded). */
export async function uploadCaptions(api: YouTubeApi, projectsDir: string, contentId: string, now: () => Date = () => new Date()): Promise<PublishState> {
  const { dir, state, metadata } = requireState(projectsDir, contentId);
  if (state.captions && 'id' in state.captions) throw new PublishBlockedError(`Captions already uploaded (track ${state.captions.id}).`);
  const file = path.join(dir, metadata.captions.file);
  if (!existsSync(file)) throw new PublishBlockedError(`Caption file ${metadata.captions.file} is missing.`);
  const cap = await api.insertCaption(state.videoId, metadata.captions.language, metadata.captions.name, file);
  state.captions = { id: cap.id, language: metadata.captions.language, uploadedAt: now().toISOString() };
  writeState(dir, state);
  return state;
}

/** Set the custom thumbnail for an uploaded long-form package. */
export async function setThumbnail(api: YouTubeApi, projectsDir: string, contentId: string, now: () => Date = () => new Date()): Promise<PublishState> {
  const { dir, state, metadata } = requireState(projectsDir, contentId);
  if (metadata.format === 'short') throw new PublishBlockedError('Custom thumbnails cannot be set for Shorts through the API.');
  if (!metadata.thumbnail) throw new PublishBlockedError('metadata.json has no thumbnail.');
  await api.setThumbnail(state.videoId, path.join(dir, metadata.thumbnail.file));
  state.thumbnail = { setAt: now().toISOString() };
  writeState(dir, state);
  return state;
}

/** Human-readable preview for the terminal / MCP response. */
export function formatPreview(p: UploadPreview): string {
  const r = p.request;
  const lines = [
    `Upload preview — ${p.contentId} (${p.format})`,
    `  Channel:        ${p.channel.title} (${p.channel.id})`,
    `  Video file:     ${p.video.file}  ${(p.video.bytes / 1_048_576).toFixed(2)} MB  sha256 ${p.video.sha256.slice(0, 16)}…`,
    `  Captions:       ${p.captions ? `${p.captions.file} (${p.captions.language}${p.captions.name ? `, "${p.captions.name}"` : ''})` : 'none'}`,
    `  Thumbnail:      ${p.thumbnail ? p.thumbnail.file : 'none'}`,
    `  Title:          ${r.snippet.title}`,
    `  Description:    ${r.snippet.description.split('\n').join('\n                  ')}`,
    `  Tags:           ${r.snippet.tags.join(', ') || '(none)'}`,
    `  Category:       ${r.snippet.categoryId}   Language: ${r.snippet.defaultLanguage}`,
    `  Privacy:        ${r.status.privacyStatus}`,
    `  Made for kids:  ${r.status.selfDeclaredMadeForKids ? 'yes' : 'no'}`,
    `  Altered/synthetic content disclosure: ${r.status.containsSyntheticMedia ? 'yes' : 'no'}`,
    `  Notify subscribers: no`,
    '',
    ...p.notes.map((n) => `  Note: ${n}`),
    '',
    `  Approval code:  ${p.approvalCode}`,
  ];
  return lines.join('\n');
}
