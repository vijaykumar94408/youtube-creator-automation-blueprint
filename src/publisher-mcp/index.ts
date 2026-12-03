#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig, type AppConfig } from '../core/config.js';
import { createLogger } from '../core/logger.js';
import { REPO_ROOT } from '../core/paths.js';
import { contentIdSchema } from '../core/schemas/common.js';
import {
  applyVisibilityChange,
  formatPreview,
  formatVisibilityPreview,
  prepareUpload,
  prepareVisibilityChange,
  setThumbnail,
  uploadApproved,
  uploadCaptions,
  videoStatus,
  type UploadResult,
} from '../youtube/publish.js';
import { openYouTube } from '../youtube/session.js';
import { hasTokens, tokenFile } from '../youtube/tokenStore.js';

/**
 * creator-publisher — local MCP server (stdio) over the official YouTube Data API v3.
 * Small, typed tool set. Uploads need the approval code from youtube_prepare_upload, which the
 * owner must confirm in chat. Sign-in is done by the owner in a terminal (youtube-login), never here.
 * stdout is the MCP channel: nothing else may print to it.
 */

const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as { version: string };
const config: AppConfig = loadConfig();
const log = createLogger({ scope: 'creator-publisher', logDir: config.logDir, console: false });

type ToolResult = { content: { type: 'text'; text: string }[]; isError?: boolean };

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] });

async function guarded(tool: string, args: unknown, fn: () => Promise<string>): Promise<ToolResult> {
  log.info('tool called', { tool, args });
  try {
    const out = await fn();
    log.info('tool finished', { tool });
    return text(out);
  } catch (err) {
    log.error('tool failed', { tool, error: err });
    return { content: [{ type: 'text', text: `Error: ${(err as Error).message}` }], isError: true };
  }
}

function describeResult(r: UploadResult): string {
  return JSON.stringify(
    {
      url: r.state.url,
      videoId: r.state.videoId,
      channelId: r.state.channelId,
      requestedPrivacy: r.state.requestedPrivacy,
      privacyStatus: r.video?.privacyStatus,
      publishAt: r.video?.publishAt,
      uploadStatus: r.video?.uploadStatus,
      processingStatus: r.video?.processingStatus,
      containsSyntheticMedia: r.video?.containsSyntheticMedia,
      captions: r.captions,
      warnings: r.warnings,
    },
    null,
    2,
  );
}

const contentId = contentIdSchema.describe('content package folder name, e.g. pilot-short-01');

const server = new McpServer({ name: 'creator-publisher', version: pkg.version });

server.registerTool(
  'youtube_auth_status',
  {
    title: 'YouTube sign-in status',
    description: 'Whether a YouTube login is stored on this computer. Does not call YouTube. Sign-in itself is done by the owner: npm run creator -- youtube-login',
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  () =>
    guarded('youtube_auth_status', {}, async () =>
      JSON.stringify(
        {
          oauthClientConfigured: Boolean(config.youtube.clientId && config.youtube.clientSecret),
          signedIn: hasTokens(),
          tokenFile: tokenFile(),
          configuredChannelId: config.youtube.channelId ?? null,
        },
        null,
        2,
      ),
    ),
);

server.registerTool(
  'youtube_list_channels',
  {
    title: 'List channels',
    description: 'Channels owned by the signed-in Google account (channels.list mine=true).',
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  () => guarded('youtube_list_channels', {}, async () => JSON.stringify(await openYouTube(config).myChannels(), null, 2)),
);

server.registerTool(
  'youtube_prepare_upload',
  {
    title: 'Prepare upload (preview only)',
    description:
      'Runs the publish gate and returns the exact upload preview (channel, file hashes, metadata, privacy) and an approval code. Uploads nothing. ' +
      'Show the full preview to the owner and wait for them to confirm this exact upload before calling youtube_upload_video.',
    inputSchema: { contentId },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  ({ contentId: id }) =>
    guarded('youtube_prepare_upload', { contentId: id }, async () => {
      const preview = await prepareUpload(openYouTube(config), { projectsDir: config.projectsDir, contentId: id, configuredChannelId: config.youtube.channelId });
      return `${formatPreview(preview)}\n\nThe owner must explicitly approve this exact upload. Then call youtube_upload_video with approvalCode ${preview.approvalCode}.`;
    }),
);

server.registerTool(
  'youtube_upload_video',
  {
    title: 'Upload video (owner-approved)',
    description:
      'Uploads a package exactly as previewed (privacy and any schedule come from metadata.json and are shown in the preview), then its SRT captions, then verifies. ' +
      'Requires the approval code from youtube_prepare_upload AND the owner’s explicit confirmation in this conversation. Refuses duplicates.',
    inputSchema: { contentId, approvalCode: z.string().regex(/^[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}$/).describe('code from youtube_prepare_upload') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  },
  ({ contentId: id, approvalCode }) =>
    guarded('youtube_upload_video', { contentId: id, approvalCode }, async () =>
      describeResult(
        await uploadApproved(openYouTube(config), { projectsDir: config.projectsDir, contentId: id, configuredChannelId: config.youtube.channelId, approvalCode }),
      ),
    ),
);

const privacy = z.enum(['public', 'unlisted', 'private']).describe('new visibility; use "private" together with publishAt to schedule');
const publishAt = z
  .string()
  .optional()
  .describe('optional schedule time with zone, e.g. 2026-12-05T18:00:00+05:30; YouTube makes the video public then (privacy must be "private")');

server.registerTool(
  'youtube_prepare_visibility_change',
  {
    title: 'Prepare visibility change (preview only)',
    description:
      'For an uploaded package: preview making it public, unlisted or private, or scheduling it (private + publishAt). Changes nothing. ' +
      'Show the preview to the owner and wait for explicit approval of this exact change before calling youtube_set_visibility.',
    inputSchema: { contentId, privacy, publishAt },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  ({ contentId: id, privacy: p, publishAt: at }) =>
    guarded('youtube_prepare_visibility_change', { contentId: id, privacy: p, publishAt: at }, async () => {
      const preview = await prepareVisibilityChange(openYouTube(config), { projectsDir: config.projectsDir, contentId: id, privacy: p, publishAt: at });
      return `${formatVisibilityPreview(preview)}\n\nThe owner must explicitly approve this exact change. Then call youtube_set_visibility with the same arguments and approvalCode ${preview.approvalCode}.`;
    }),
);

server.registerTool(
  'youtube_set_visibility',
  {
    title: 'Change visibility (owner-approved)',
    description:
      'Applies exactly the change previewed by youtube_prepare_visibility_change (same contentId, privacy, publishAt). Requires its approval code AND the owner’s explicit confirmation in this conversation.',
    inputSchema: { contentId, privacy, publishAt, approvalCode: z.string().regex(/^[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}$/) },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  ({ contentId: id, privacy: p, publishAt: at, approvalCode }) =>
    guarded('youtube_set_visibility', { contentId: id, privacy: p, publishAt: at, approvalCode }, async () =>
      describeResult(await applyVisibilityChange(openYouTube(config), { projectsDir: config.projectsDir, contentId: id, privacy: p, publishAt: at, approvalCode })),
    ),
);

server.registerTool(
  'youtube_upload_captions',
  {
    title: 'Retry captions upload',
    description: 'Uploads the package SRT to its already-uploaded video, only if no caption track was recorded. Needs owner confirmation.',
    inputSchema: { contentId },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  ({ contentId: id }) =>
    guarded('youtube_upload_captions', { contentId: id }, async () => JSON.stringify(await uploadCaptions(openYouTube(config), config.projectsDir, id), null, 2)),
);

server.registerTool(
  'youtube_set_thumbnail',
  {
    title: 'Set thumbnail (long-form)',
    description: 'Sets the custom thumbnail for an already-uploaded long-form package. Not available for Shorts. Needs owner confirmation.',
    inputSchema: { contentId },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  },
  ({ contentId: id }) =>
    guarded('youtube_set_thumbnail', { contentId: id }, async () => JSON.stringify(await setThumbnail(openYouTube(config), config.projectsDir, id), null, 2)),
);

server.registerTool(
  'youtube_get_video_status',
  {
    title: 'Video status',
    description: 'Privacy, upload/processing status, disclosure flag and caption tracks of an uploaded package. Read-only on YouTube.',
    inputSchema: { contentId },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  ({ contentId: id }) =>
    guarded('youtube_get_video_status', { contentId: id }, async () => describeResult(await videoStatus(openYouTube(config), config.projectsDir, id))),
);

await server.connect(new StdioServerTransport());
log.info('creator-publisher started', { version: pkg.version });
