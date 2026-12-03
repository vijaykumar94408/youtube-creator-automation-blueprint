import { createReadStream, statSync } from 'node:fs';
import { youtube } from '@googleapis/youtube';
import type { OAuth2Client } from 'google-auth-library';

/**
 * Small typed wrapper over the official YouTube Data API v3 (only the calls this project needs).
 * The interface lets the publish workflow be tested with a fake.
 */

export interface ChannelInfo {
  id: string;
  title: string;
  customUrl?: string;
}

export interface VideoRequest {
  snippet: { title: string; description: string; tags: string[]; categoryId: string; defaultLanguage: string; defaultAudioLanguage: string };
  status: {
    privacyStatus: PrivacyStatus;
    /** Scheduled release (ISO 8601). Only with privacyStatus "private"; YouTube makes it public at that time. */
    publishAt?: string;
    selfDeclaredMadeForKids: boolean;
    containsSyntheticMedia: boolean;
    embeddable: boolean;
  };
}

export type PrivacyStatus = 'private' | 'unlisted' | 'public';

/** Visibility change for an existing video. The other status settings are re-sent so YouTube does not reset them. */
export interface VisibilityChange {
  privacyStatus: PrivacyStatus;
  publishAt?: string;
  selfDeclaredMadeForKids: boolean;
  containsSyntheticMedia: boolean;
}

export interface VideoInfo {
  id: string;
  title: string;
  description: string;
  tags: string[];
  channelId: string;
  privacyStatus: string;
  publishAt?: string;
  uploadStatus: string;
  rejectionReason?: string;
  failureReason?: string;
  containsSyntheticMedia?: boolean;
  madeForKids?: boolean;
  processingStatus?: string;
}

export interface CaptionInfo {
  id: string;
  language: string;
  name: string;
  status?: string;
  /** "standard" = uploaded track, "asr" = YouTube's automatic captions. */
  kind?: string;
}

export interface YouTubeApi {
  myChannels(): Promise<ChannelInfo[]>;
  insertVideo(file: string, body: VideoRequest, onProgress?: (fraction: number) => void): Promise<{ id: string }>;
  setVisibility(videoId: string, change: VisibilityChange): Promise<void>;
  insertCaption(videoId: string, language: string, name: string, file: string): Promise<{ id: string }>;
  setThumbnail(videoId: string, file: string): Promise<void>;
  getVideo(videoId: string): Promise<VideoInfo | null>;
  listCaptions(videoId: string): Promise<CaptionInfo[]>;
}

export function createYouTubeApi(auth: OAuth2Client): YouTubeApi {
  const yt = youtube({ version: 'v3', auth });
  return {
    async myChannels() {
      const res = await yt.channels.list({ part: ['snippet'], mine: true });
      return (res.data.items ?? []).map((c) => ({ id: c.id ?? '', title: c.snippet?.title ?? '', customUrl: c.snippet?.customUrl ?? undefined }));
    },

    async insertVideo(file, body, onProgress) {
      const size = statSync(file).size;
      const res = await yt.videos.insert(
        {
          part: ['snippet', 'status'],
          // Subscribers are notified only when the video goes public immediately.
          notifySubscribers: body.status.privacyStatus === 'public',
          requestBody: body,
          media: { mimeType: 'video/mp4', body: createReadStream(file) },
        },
        { onUploadProgress: (e: { bytesRead: number }) => onProgress?.(Math.min(1, e.bytesRead / size)) },
      );
      if (!res.data.id) throw new Error('YouTube did not return a video id.');
      return { id: res.data.id };
    },

    async setVisibility(videoId, change) {
      // videos.update(part=status) resets any status field that is not sent, so start from the current values.
      const current = (await yt.videos.list({ part: ['status'], id: [videoId] })).data.items?.[0]?.status;
      if (!current) throw new Error(`Video ${videoId} not found on YouTube.`);
      const status: Record<string, unknown> = {
        privacyStatus: change.privacyStatus,
        selfDeclaredMadeForKids: change.selfDeclaredMadeForKids,
        containsSyntheticMedia: change.containsSyntheticMedia,
        embeddable: current.embeddable ?? true,
        license: current.license ?? 'youtube',
        publicStatsViewable: current.publicStatsViewable ?? true,
      };
      if (change.publishAt) status.publishAt = change.publishAt;
      await yt.videos.update({ part: ['status'], requestBody: { id: videoId, status } });
    },

    async insertCaption(videoId, language, name, file) {
      const res = await yt.captions.insert({
        part: ['snippet'],
        requestBody: { snippet: { videoId, language, name, isDraft: false } },
        media: { mimeType: 'application/octet-stream', body: createReadStream(file) },
      });
      if (!res.data.id) throw new Error('YouTube did not return a caption id.');
      return { id: res.data.id };
    },

    async setThumbnail(videoId, file) {
      await yt.thumbnails.set({ videoId, media: { mimeType: 'image/png', body: createReadStream(file) } });
    },

    async getVideo(videoId) {
      // processingDetails is owner-only; if YouTube refuses it, read the public parts instead of failing.
      const res = await yt.videos
        .list({ part: ['snippet', 'status', 'processingDetails'], id: [videoId] })
        .catch((err: { status?: number }) => {
          if (err?.status === 403) return yt.videos.list({ part: ['snippet', 'status'], id: [videoId] });
          throw err;
        });
      const v = res.data.items?.[0];
      if (!v) return null;
      const status = v.status as (typeof v.status & { containsSyntheticMedia?: boolean }) | undefined;
      return {
        id: v.id ?? videoId,
        title: v.snippet?.title ?? '',
        description: v.snippet?.description ?? '',
        tags: v.snippet?.tags ?? [],
        channelId: v.snippet?.channelId ?? '',
        privacyStatus: status?.privacyStatus ?? '',
        publishAt: status?.publishAt ?? undefined,
        uploadStatus: status?.uploadStatus ?? '',
        rejectionReason: status?.rejectionReason ?? undefined,
        failureReason: status?.failureReason ?? undefined,
        containsSyntheticMedia: status?.containsSyntheticMedia ?? undefined,
        madeForKids: status?.madeForKids ?? undefined,
        processingStatus: v.processingDetails?.processingStatus ?? undefined,
      };
    },

    async listCaptions(videoId) {
      const res = await yt.captions.list({ part: ['snippet'], videoId });
      return (res.data.items ?? []).map((c) => ({
        id: c.id ?? '',
        language: c.snippet?.language ?? '',
        name: c.snippet?.name ?? '',
        status: c.snippet?.status ?? undefined,
        kind: c.snippet?.trackKind ?? undefined,
      }));
    },
  };
}
