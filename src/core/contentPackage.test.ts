import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPackage, listPackages, validatePackage } from './contentPackage.js';
import { REPO_ROOT } from './paths.js';

const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'creator-pkg-'));
const messages = (r: { errors: { file: string; message: string }[] }) => r.errors.map((e) => `${e.file}: ${e.message}`).join('\n');

describe('createPackage', () => {
  it('creates a package that passes the draft check but fails the publish check', () => {
    const projects = tmp();
    createPackage(projects, 'new-short', { format: 'short' });
    const draft = validatePackage(projects, 'new-short', 'draft');
    expect(draft.ok, messages(draft)).toBe(true);
    const publish = validatePackage(projects, 'new-short', 'publish');
    expect(publish.ok).toBe(false);
    expect(messages(publish)).toContain('TODO');
  });

  it('creates long-form packages with a thumbnail entry', () => {
    const projects = tmp();
    createPackage(projects, 'new-long', { format: 'long' });
    const meta = JSON.parse(readFileSync(path.join(projects, 'new-long', 'metadata.json'), 'utf8'));
    expect(meta.thumbnail.file).toBe('render/thumbnail.png');
    expect(validatePackage(projects, 'new-long').ok).toBe(true);
  });

  it('never overwrites an existing package', () => {
    const projects = tmp();
    createPackage(projects, 'dup', { format: 'short' });
    expect(() => createPackage(projects, 'dup', { format: 'short' })).toThrow(/already exists/);
  });

  it('rejects unsafe content ids', () => {
    expect(() => createPackage(tmp(), '../escape', { format: 'short' })).toThrow(/Invalid content id/);
  });
});

describe('validatePackage', () => {
  it('reports a missing folder', () => {
    const r = validatePackage(tmp(), 'nope');
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain('not found');
  });

  it('reports missing files, invalid JSON and mismatched ids', () => {
    const projects = tmp();
    createPackage(projects, 'broken', { format: 'short' });
    const dir = path.join(projects, 'broken');
    writeFileSync(path.join(dir, 'storyboard.json'), '{ not json');
    const meta = JSON.parse(readFileSync(path.join(dir, 'metadata.json'), 'utf8'));
    meta.contentId = 'other-id';
    writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify(meta));
    unlinkSync(path.join(dir, 'research.md'));
    const r = validatePackage(projects, 'broken');
    const text = messages(r);
    expect(r.ok).toBe(false);
    expect(text).toContain('research.md: required file is missing');
    expect(text).toContain('storyboard.json: not valid JSON');
    expect(text).toContain('does not match folder name');
  });

  it('flags storyboard assets that are missing from the rights manifest', () => {
    const projects = tmp();
    createPackage(projects, 'assets', { format: 'short' });
    const file = path.join(projects, 'assets', 'storyboard.json');
    const sb = JSON.parse(readFileSync(file, 'utf8'));
    sb.scenes[0].assetIds = ['unknown-asset'];
    writeFileSync(file, JSON.stringify(sb));
    expect(messages(validatePackage(projects, 'assets'))).toContain('unknown-asset');
  });

  it('requires the synthetic-media flag to agree between metadata and rights manifest', () => {
    const projects = tmp();
    createPackage(projects, 'synthetic', { format: 'short' });
    const file = path.join(projects, 'synthetic', 'metadata.json');
    const meta = JSON.parse(readFileSync(file, 'utf8'));
    meta.youtube.containsSyntheticMedia = true;
    writeFileSync(file, JSON.stringify(meta));
    expect(messages(validatePackage(projects, 'synthetic'))).toContain('containsSyntheticMedia');
  });

  it('passes the publish gate only when everything is complete and reviewed', () => {
    const projects = tmp();
    createPackage(projects, 'complete', { format: 'short' });
    const dir = path.join(projects, 'complete');
    for (const f of ['brief.md', 'research.md', 'script.md', 'qa-report.md']) writeFileSync(path.join(dir, f), `# ${f}\nDone.\n`);
    const replaceTodo = (file: string, edit: (j: any) => void) => {
      const p = path.join(dir, file);
      const j = JSON.parse(readFileSync(p, 'utf8'));
      edit(j);
      writeFileSync(p, JSON.stringify(j));
    };
    replaceTodo('metadata.json', (m) => {
      m.youtube.title = 'Final title';
      m.youtube.description = 'Final description';
    });
    replaceTodo('storyboard.json', (s) => {
      s.scenes[0].narration = 'Hello';
      s.scenes[0].visual = 'Text';
    });
    replaceTodo('rights-manifest.json', (r) => {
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
    // A real 2 s 1080x1920 H.264/AAC clip, so the ffprobe media checks run for real.
    execFileSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=navy:s=1080x1920:r=30:d=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
      path.join(dir, 'render', 'short.mp4'),
    ]);

    const r = validatePackage(projects, 'complete', 'publish');
    expect(r.ok, messages(r)).toBe(true);

    // Captions running past the end of the video are rejected.
    writeFileSync(path.join(dir, 'captions.srt'), '1\n00:00:00,000 --> 00:00:09,000\nToo long\n');
    expect(messages(validatePackage(projects, 'complete', 'publish'))).toContain('after the video ends');

    // A wrong-size render is rejected.
    execFileSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=navy:s=1920x1080:r=30:d=2',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest',
      path.join(dir, 'render', 'short.mp4'),
    ]);
    expect(messages(validatePackage(projects, 'complete', 'publish'))).toContain('expected 1080x1920');
  }, 30_000);
});

describe('repository sample package', () => {
  const projects = path.join(REPO_ROOT, 'content', 'projects');

  it('passes the draft check', () => {
    const r = validatePackage(projects, 'sample-pilot-short', 'draft');
    expect(r.ok, messages(r)).toBe(true);
  });

  it('can never pass the publish gate', () => {
    const r = validatePackage(projects, 'sample-pilot-short', 'publish');
    expect(r.ok).toBe(false);
    expect(messages(r)).toContain('SAMPLE');
  });

  it('is listed', () => {
    expect(listPackages(projects).map((p) => p.contentId)).toContain('sample-pilot-short');
  });
});
