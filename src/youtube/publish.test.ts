import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { createPackage } from '../core/contentPackage.js';
import type { Metadata } from '../core/schemas/metadata.js';
import type { CaptionInfo, ChannelInfo, VideoInfo, VideoRequest, YouTubeApi } from './api.js';
import {
  buildVideoRequest,
  computeApprovalCode,
  formatPreview,
  prepareUpload,
  PublishBlockedError,
  readState,
  selectChannel,
  uploadApproved,
  uploadCaptions,
  videoStatus,
} from './publish.js';

const CHANNEL: ChannelInfo = { id: 'UC' + 'a'.repeat(22), title: 'Test channel' };

/** In-memory YouTube: records every call; can be told to fail captions or report a forced privacy. */
class FakeYouTube implements YouTubeApi {
  calls: string[] = [];
  inserted: { file: string; body: VideoRequest }[] = [];
  failCaptions = false;
  forcedPrivacy: string | undefined;
  channels: ChannelInfo[] = [CHANNEL];
  private captions: CaptionInfo[] = [];

  async myChannels() {
    this.calls.push('channels.list');
    return this.channels;
  }
  async insertVideo(file: string, body: VideoRequest, onProgress?: (f: number) => void) {
    this.calls.push('videos.insert');
    this.inserted.push({ file, body });
    onProgress?.(1);
    return { id: 'vid123' };
  }
  async insertCaption(_videoId: string, language: string, name: string) {
    this.calls.push('captions.insert');
    if (this.failCaptions) throw new Error('quotaExceeded');
    this.captions.push({ id: 'cap1', language, name, status: 'serving' });
    return { id: 'cap1' };
  }
  async setThumbnail() {
    this.calls.push('thumbnails.set');
  }
  async getVideo(id: string): Promise<VideoInfo> {
    this.calls.push('videos.list');
    const body = this.inserted[0]!.body;
    return {
      id,
      title: body.snippet.title,
      description: body.snippet.description,
      tags: body.snippet.tags,
      channelId: CHANNEL.id,
      privacyStatus: this.forcedPrivacy ?? body.status.privacyStatus,
      uploadStatus: 'uploaded',
      containsSyntheticMedia: body.status.containsSyntheticMedia,
      madeForKids: body.status.selfDeclaredMadeForKids,
      processingStatus: 'processing',
    };
  }
  async listCaptions() {
    this.calls.push('captions.list');
    return this.captions;
  }
}

let template: string;

/** Build one publish-ready short package (real ffmpeg clip) and copy it per test. */
function makePublishable(projects: string, id: string, editMeta?: (m: any) => void): string {
  createPackage(projects, id, { format: 'short' });
  const dir = path.join(projects, id);
  for (const f of ['brief.md', 'research.md', 'script.md', 'qa-report.md']) writeFileSync(path.join(dir, f), `# ${f}\nDone.\n`);
  const edit = (file: string, fn: (j: any) => void) => {
    const p = path.join(dir, file);
    const j = JSON.parse(readFileSync(p, 'utf8'));
    fn(j);
    writeFileSync(p, JSON.stringify(j));
  };
  edit('metadata.json', (m) => {
    m.youtube.title = 'Final title';
    m.youtube.description = 'Final description';
    m.youtube.tags = ['desk', 'tips'];
    editMeta?.(m);
  });
  edit('storyboard.json', (s) => {
    s.scenes[0].narration = 'Hello';
    s.scenes[0].visual = 'Text';
  });
  edit('rights-manifest.json', (r) => {
    r.script.author = 'Owner';
    r.narration.permissionConfirmed = true;
    r.disclosure.rationale = 'Owner voice, no synthetic media';
    r.review = {
      reviewer: 'Owner',
      reviewedOn: '2026-12-03',
      factualClaimsChecked: true,
      rightsChecked: true,
      captionsChecked: true,
      disclosureChecked: true,
      childSafetyChecked: true,
      finalRenderChecked: true,
    };
  });
  writeFileSync(path.join(dir, 'narration.wav'), 'fake-audio');
  writeFileSync(path.join(dir, 'captions.srt'), '1\n00:00:00,000 --> 00:00:02,000\nHello\n');
  mkdirSync(path.join(dir, 'render'));
  writeFileSync(path.join(dir, 'render', 'short.mp4'), readFileSync(template));
  return dir;
}

beforeAll(() => {
  template = path.join(mkdtempSync(path.join(os.tmpdir(), 'creator-yt-tpl-')), 'short.mp4');
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'lavfi', '-i', 'color=c=navy:s=1080x1920:r=30:d=2',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
    template,
  ]);
}, 30_000);

const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'creator-yt-'));

function meta(over: Partial<Metadata['youtube']> = {}): Metadata {
  return {
    schemaVersion: 1,
    contentId: 'x',
    format: 'short',
    sample: false,
    youtube: {
      title: 'T',
      description: 'D',
      tags: ['a'],
      categoryId: '22',
      defaultLanguage: 'en',
      privacyStatus: 'unlisted',
      madeForKids: false,
      containsSyntheticMedia: true,
      ...over,
    },
    captions: { file: 'captions.srt', language: 'en', name: '', burnedIn: true },
  };
}

describe('buildVideoRequest', () => {
  it('maps metadata to the videos.insert body', () => {
    const r = buildVideoRequest(meta());
    expect(r.snippet).toEqual({ title: 'T', description: 'D', tags: ['a'], categoryId: '22', defaultLanguage: 'en', defaultAudioLanguage: 'en' });
    expect(r.status).toEqual({ privacyStatus: 'unlisted', selfDeclaredMadeForKids: false, containsSyntheticMedia: true, embeddable: true });
  });

  it('refuses public and scheduled uploads', () => {
    expect(() => buildVideoRequest(meta({ privacyStatus: 'public' }))).toThrow(PublishBlockedError);
    expect(() => buildVideoRequest(meta({ privacyStatus: 'private', publishAt: '2027-01-01T10:00:00+05:30' }))).toThrow(/publishAt/);
  });
});

describe('selectChannel', () => {
  const other = { id: 'UC' + 'b'.repeat(22), title: 'Other' };
  it('uses the only channel when nothing is configured', () => {
    expect(selectChannel([CHANNEL], meta())).toBe(CHANNEL);
  });
  it('requires the configured channel to be owned by the account', () => {
    expect(selectChannel([CHANNEL, other], meta(), other.id)).toBe(other);
    expect(() => selectChannel([CHANNEL], meta(), other.id)).toThrow(/does not own/);
    expect(() => selectChannel([CHANNEL, other], meta())).toThrow(/several channels/);
    expect(() => selectChannel([], meta())).toThrow(/no YouTube channel/);
  });
  it('rejects a metadata target that disagrees with .env.local', () => {
    expect(() => selectChannel([CHANNEL, other], meta({ targetChannelId: CHANNEL.id }), other.id)).toThrow(/differs/);
  });
});

describe('approval code', () => {
  it('changes when anything approved changes', () => {
    const base = {
      contentId: 'x',
      format: 'short' as const,
      channel: CHANNEL,
      video: { file: 'render/short.mp4', sha256: 'aa', bytes: 1 },
      captions: null,
      thumbnail: null,
      request: buildVideoRequest(meta()),
    };
    const code = computeApprovalCode(base);
    expect(code).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(computeApprovalCode(base)).toBe(code);
    expect(computeApprovalCode({ ...base, video: { ...base.video, sha256: 'ab' } })).not.toBe(code);
    expect(computeApprovalCode({ ...base, channel: { ...CHANNEL, id: 'UC' + 'c'.repeat(22) } })).not.toBe(code);
    expect(computeApprovalCode({ ...base, request: buildVideoRequest(meta({ privacyStatus: 'private' })) })).not.toBe(code);
    expect(computeApprovalCode({ ...base, request: buildVideoRequest(meta({ title: 'T2' })) })).not.toBe(code);
  });
});

describe('upload workflow (fake YouTube)', () => {
  it('refuses packages that fail the publish gate, without calling YouTube', async () => {
    const projects = tmp();
    createPackage(projects, 'draft-only', { format: 'short' });
    const yt = new FakeYouTube();
    await expect(prepareUpload(yt, { projectsDir: projects, contentId: 'draft-only' })).rejects.toThrow(/publish gate/);
    expect(yt.calls).toEqual([]);
  });

  it('previews without uploading, then uploads only with the matching code', async () => {
    const projects = tmp();
    const dir = makePublishable(projects, 'good');
    const yt = new FakeYouTube();
    const preview = await prepareUpload(yt, { projectsDir: projects, contentId: 'good' });
    expect(yt.calls).toEqual(['channels.list']);
    expect(preview.request.status.privacyStatus).toBe('unlisted');
    expect(preview.captions?.file).toBe('captions.srt');
    const text = formatPreview(preview);
    expect(text).toContain('Final title');
    expect(text).toContain(preview.approvalCode);

    await expect(uploadApproved(yt, { projectsDir: projects, contentId: 'good', approvalCode: '0000-0000-0000' })).rejects.toThrow(/does not match/);
    expect(yt.calls).not.toContain('videos.insert');

    const result = await uploadApproved(yt, { projectsDir: projects, contentId: 'good', approvalCode: preview.approvalCode.toLowerCase() });
    expect(yt.calls.filter((c) => c === 'videos.insert')).toHaveLength(1);
    expect(yt.calls).toContain('captions.insert');
    expect(yt.calls).not.toContain('thumbnails.set');
    expect(yt.inserted[0]!.body.snippet.title).toBe('Final title');
    expect(result.state.url).toBe('https://www.youtube.com/watch?v=vid123');
    expect(result.warnings).toEqual([]);
    expect(result.captions).toHaveLength(1);

    const saved = readState(dir)!;
    expect(saved.videoId).toBe('vid123');
    expect(saved.captions).toMatchObject({ id: 'cap1' });
    expect(saved.lastStatus?.privacyStatus).toBe('unlisted');
  }, 30_000);

  it('never uploads the same package twice', async () => {
    const projects = tmp();
    makePublishable(projects, 'once');
    const yt = new FakeYouTube();
    const { approvalCode } = await prepareUpload(yt, { projectsDir: projects, contentId: 'once' });
    await uploadApproved(yt, { projectsDir: projects, contentId: 'once', approvalCode });
    await expect(uploadApproved(yt, { projectsDir: projects, contentId: 'once', approvalCode })).rejects.toThrow(/already uploaded/);
    expect(yt.calls.filter((c) => c === 'videos.insert')).toHaveLength(1);
  }, 30_000);

  it('rejects a code once the file changed after the preview', async () => {
    const projects = tmp();
    const dir = makePublishable(projects, 'changed');
    const yt = new FakeYouTube();
    const { approvalCode } = await prepareUpload(yt, { projectsDir: projects, contentId: 'changed' });
    writeFileSync(path.join(dir, 'captions.srt'), '1\n00:00:00,000 --> 00:00:01,500\nHello again\n');
    await expect(uploadApproved(yt, { projectsDir: projects, contentId: 'changed', approvalCode })).rejects.toThrow(/does not match/);
    expect(yt.calls).not.toContain('videos.insert');
  }, 30_000);

  it('keeps the upload recorded when captions fail, and allows a caption retry', async () => {
    const projects = tmp();
    const dir = makePublishable(projects, 'capfail');
    const yt = new FakeYouTube();
    yt.failCaptions = true;
    const { approvalCode } = await prepareUpload(yt, { projectsDir: projects, contentId: 'capfail' });
    const result = await uploadApproved(yt, { projectsDir: projects, contentId: 'capfail', approvalCode });
    expect(result.warnings.join('\n')).toMatch(/captions failed/);
    expect(readState(dir)?.captions).toMatchObject({ error: 'quotaExceeded' });

    yt.failCaptions = false;
    const state = await uploadCaptions(yt, projects, 'capfail');
    expect(state.captions).toMatchObject({ id: 'cap1' });
    await expect(uploadCaptions(yt, projects, 'capfail')).rejects.toThrow(/already uploaded/);
  }, 30_000);

  it('reports when YouTube locks the upload to private', async () => {
    const projects = tmp();
    makePublishable(projects, 'locked');
    const yt = new FakeYouTube();
    yt.forcedPrivacy = 'private';
    const { approvalCode } = await prepareUpload(yt, { projectsDir: projects, contentId: 'locked' });
    const result = await uploadApproved(yt, { projectsDir: projects, contentId: 'locked', approvalCode });
    expect(result.warnings.join('\n')).toMatch(/unaudited/);
    const status = await videoStatus(yt, projects, 'locked');
    expect(status.video?.privacyStatus).toBe('private');
  }, 30_000);

  it('refuses a public package before calling YouTube', async () => {
    const projects = tmp();
    makePublishable(projects, 'public-one', (m) => (m.youtube.privacyStatus = 'public'));
    const yt = new FakeYouTube();
    await expect(prepareUpload(yt, { projectsDir: projects, contentId: 'public-one' })).rejects.toThrow(/Public upload/);
    expect(yt.calls).toEqual([]);
  }, 30_000);

  it('status needs a recorded upload', async () => {
    const projects = tmp();
    makePublishable(projects, 'never');
    await expect(videoStatus(new FakeYouTube(), projects, 'never')).rejects.toThrow(/has not been uploaded/);
    expect(existsSync(path.join(projects, 'never', 'publish'))).toBe(false);
  }, 30_000);
});
