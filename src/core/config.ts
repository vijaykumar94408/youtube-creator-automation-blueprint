import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { z } from 'zod';
import { REPO_ROOT } from './paths.js';
import { describeSecret } from './redact.js';

/**
 * Configuration comes from (highest priority first):
 *   1. real environment variables;
 *   2. the local, git-ignored `.env.local` file in the repository root.
 * `.env.example` documents the names only. Values are never printed — see describeConfig().
 */

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalString = z.preprocess(blankToUndefined, z.string().trim().optional());

const envSchema = z.object({
  CREATOR_OUTPUT_DIR: z.preprocess(blankToUndefined, z.string().trim().default('./content')),
  CREATOR_LOG_DIR: z.preprocess(blankToUndefined, z.string().trim().default('./logs')),
  YOUTUBE_CLIENT_ID: optionalString,
  YOUTUBE_CLIENT_SECRET: optionalString,
  YOUTUBE_REDIRECT_URI: z.preprocess(
    blankToUndefined,
    z.url({ error: 'must be a full URL, for example http://localhost:8080/oauth2callback' }).optional(),
  ),
  YOUTUBE_CHANNEL_ID: z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .regex(/^UC[A-Za-z0-9_-]{22}$/, { error: 'must be a YouTube channel ID: "UC" followed by 22 characters' })
      .optional(),
  ),
  PIXABAY_API_KEY: optionalString,
  CLOUDFLARE_ACCOUNT_ID: z.preprocess(blankToUndefined, z.string().trim().regex(/^[0-9a-f]{32}$/, { error: 'must be the 32-character Cloudflare account ID' }).optional()),
  CLOUDFLARE_API_TOKEN: optionalString,
  HF_TOKEN: optionalString,
  META_APP_ID: optionalString,
  META_APP_SECRET: optionalString,
  INSTAGRAM_ACCOUNT_ID: z.preprocess(
    blankToUndefined,
    z.string().trim().regex(/^\d+$/, { error: 'must contain digits only' }).optional(),
  ),
});

export const CONFIG_KEYS = Object.keys(envSchema.shape) as (keyof typeof envSchema.shape)[];

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

export interface AppConfig {
  repoRoot: string;
  /** Absolute path of the env file that was read, or null if none was found. */
  envFile: string | null;
  contentRoot: string;
  projectsDir: string;
  logDir: string;
  youtube: { clientId?: string; clientSecret?: string; redirectUri?: string; channelId?: string };
  meta: { appId?: string; appSecret?: string; instagramAccountId?: string };
  /** Picture sources (D-061). */
  images: { pixabayKey?: string; cloudflareAccountId?: string; cloudflareToken?: string; hfToken?: string };
}

export interface LoadConfigOptions {
  repoRoot?: string;
  /** Environment to read; defaults to process.env. */
  env?: Record<string, string | undefined>;
  /** Path of the env file, or false to skip reading one. Defaults to <repoRoot>/.env.local. */
  envFile?: string | false;
}

export function loadConfig(options: LoadConfigOptions = {}): AppConfig {
  const repoRoot = options.repoRoot ?? REPO_ROOT;
  const env = options.env ?? process.env;
  const candidate = options.envFile === false ? null : (options.envFile ?? path.join(repoRoot, '.env.local'));

  let envFile: string | null = null;
  const merged: Record<string, string | undefined> = {};
  if (candidate && existsSync(candidate)) {
    const text = readFileSync(candidate, 'utf8').replace(/^﻿/, '');
    Object.assign(merged, parseEnv(text) as Record<string, string>);
    envFile = candidate;
  }
  for (const key of CONFIG_KEYS) {
    const value = env[key];
    if (value !== undefined && value !== '') merged[key] = value;
  }

  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    // Issue messages name the variable and the rule only; they never include the value.
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`));
  }
  const e = parsed.data;
  const contentRoot = path.resolve(repoRoot, e.CREATOR_OUTPUT_DIR);
  return {
    repoRoot,
    envFile,
    contentRoot,
    projectsDir: path.join(contentRoot, 'projects'),
    logDir: path.resolve(repoRoot, e.CREATOR_LOG_DIR),
    youtube: {
      clientId: e.YOUTUBE_CLIENT_ID,
      clientSecret: e.YOUTUBE_CLIENT_SECRET,
      redirectUri: e.YOUTUBE_REDIRECT_URI,
      channelId: e.YOUTUBE_CHANNEL_ID,
    },
    meta: { appId: e.META_APP_ID, appSecret: e.META_APP_SECRET, instagramAccountId: e.INSTAGRAM_ACCOUNT_ID },
    images: { pixabayKey: e.PIXABAY_API_KEY, cloudflareAccountId: e.CLOUDFLARE_ACCOUNT_ID, cloudflareToken: e.CLOUDFLARE_API_TOKEN, hfToken: e.HF_TOKEN },
  };
}

/** Printable summary of the configuration with every credential masked. */
export function describeConfig(config: AppConfig): [label: string, value: string][] {
  return [
    ['Env file', config.envFile ? path.relative(config.repoRoot, config.envFile) : 'none (.env.local not found — OK until Phase 3)'],
    ['Content root', config.contentRoot],
    ['Log directory', config.logDir],
    ['YOUTUBE_CLIENT_ID', describeSecret(config.youtube.clientId)],
    ['YOUTUBE_CLIENT_SECRET', describeSecret(config.youtube.clientSecret)],
    ['YOUTUBE_REDIRECT_URI', config.youtube.redirectUri ?? 'not set'],
    ['YOUTUBE_CHANNEL_ID', config.youtube.channelId ?? 'not set'],
    ['PIXABAY_API_KEY', describeSecret(config.images.pixabayKey)],
    ['CLOUDFLARE_ACCOUNT_ID', config.images.cloudflareAccountId ? 'set' : 'not set'],
    ['CLOUDFLARE_API_TOKEN', describeSecret(config.images.cloudflareToken)],
    ['HF_TOKEN', describeSecret(config.images.hfToken)],
    ['META_APP_ID', describeSecret(config.meta.appId)],
    ['META_APP_SECRET', describeSecret(config.meta.appSecret)],
    ['INSTAGRAM_ACCOUNT_ID', config.meta.instagramAccountId ? 'set' : 'not set'],
  ];
}
