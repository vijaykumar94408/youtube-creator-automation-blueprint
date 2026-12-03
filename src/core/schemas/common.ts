import path from 'node:path';
import { z } from 'zod';

/** Folder name of a content package, e.g. `pilot-short-01`. */
export const contentIdSchema = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: 'use lowercase letters, digits and single hyphens, e.g. pilot-short-01',
  });

export const formatSchema = z.enum(['short', 'long']);
export type VideoFormat = z.infer<typeof formatSchema>;

/** BCP-47 style language code, e.g. en, en-IN, hi. */
export const languageSchema = z
  .string()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, { error: 'use a language code such as en, en-IN or hi' });

/** A path inside the content package folder (no absolute paths, no `..`). */
export const packageFileSchema = z
  .string()
  .min(1)
  .refine((p) => !path.isAbsolute(p) && !path.win32.isAbsolute(p) && !p.split(/[\\/]/).includes('..'), {
    error: 'must be a path inside the content package (no absolute paths or "..")',
  });

export const YOUTUBE_CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
