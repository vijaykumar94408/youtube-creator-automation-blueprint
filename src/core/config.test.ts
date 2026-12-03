import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, describeConfig, loadConfig } from './config.js';
import { REPO_ROOT } from './paths.js';

const tmp = () => mkdtempSync(path.join(os.tmpdir(), 'creator-config-'));

describe('loadConfig', () => {
  it('uses defaults when nothing is configured', () => {
    const root = tmp();
    const c = loadConfig({ repoRoot: root, env: {}, envFile: false });
    expect(c.contentRoot).toBe(path.join(root, 'content'));
    expect(c.projectsDir).toBe(path.join(root, 'content', 'projects'));
    expect(c.youtube.clientSecret).toBeUndefined();
    expect(c.envFile).toBeNull();
  });

  it('reads .env.local and lets real environment variables win', () => {
    const root = tmp();
    writeFileSync(path.join(root, '.env.local'), '﻿CREATOR_OUTPUT_DIR=./from-file\nYOUTUBE_CLIENT_SECRET=file-secret\n');
    const c = loadConfig({ repoRoot: root, env: { CREATOR_OUTPUT_DIR: './from-env' } });
    expect(c.contentRoot).toBe(path.join(root, 'from-env'));
    expect(c.youtube.clientSecret).toBe('file-secret');
    expect(c.envFile).toBe(path.join(root, '.env.local'));
  });

  it('accepts the repository .env.example copied unchanged', () => {
    const c = loadConfig({ repoRoot: tmp(), env: {}, envFile: path.join(REPO_ROOT, '.env.example') });
    expect(c.youtube.redirectUri).toBeUndefined();
  });

  it('treats blank values (as in .env.example) as not set', () => {
    const c = loadConfig({ repoRoot: tmp(), env: { YOUTUBE_CLIENT_ID: '', YOUTUBE_CHANNEL_ID: '  ' }, envFile: false });
    expect(c.youtube.clientId).toBeUndefined();
    expect(c.youtube.channelId).toBeUndefined();
  });

  it('rejects invalid values without echoing them', () => {
    const bad = 'not-a-channel-SECRETISH';
    try {
      loadConfig({ repoRoot: tmp(), env: { YOUTUBE_CHANNEL_ID: bad, YOUTUBE_REDIRECT_URI: 'http://localhost:PORT/x' }, envFile: false });
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ConfigError);
      const message = (err as Error).message;
      expect(message).toContain('YOUTUBE_CHANNEL_ID');
      expect(message).toContain('YOUTUBE_REDIRECT_URI');
      expect(message).not.toContain(bad);
    }
  });

  it('describeConfig masks credentials', () => {
    const c = loadConfig({
      repoRoot: tmp(),
      env: { YOUTUBE_CLIENT_ID: 'id-value', YOUTUBE_CLIENT_SECRET: 'secret-value', META_APP_SECRET: 'meta-secret' },
      envFile: false,
    });
    const printed = JSON.stringify(describeConfig(c));
    expect(printed).not.toContain('id-value');
    expect(printed).not.toContain('secret-value');
    expect(printed).not.toContain('meta-secret');
    expect(printed).toContain('set (hidden)');
  });
});
