import { z } from 'zod';
import { contentIdSchema, formatSchema, languageSchema, packageFileSchema, YOUTUBE_CHANNEL_ID } from './common.js';

/**
 * metadata.json — everything needed to describe the upload.
 * Field names map to the YouTube Data API v3 `videos` resource in Phase 3:
 *   youtube.title/description/tags/categoryId/defaultLanguage -> snippet.*
 *   youtube.privacyStatus/publishAt                           -> status.*
 *   youtube.madeForKids                                       -> status.selfDeclaredMadeForKids
 *   youtube.containsSyntheticMedia                            -> status.containsSyntheticMedia (re-verify in Phase 3)
 * Limits below follow YouTube's documented rules; re-check them in Phase 3.
 */

const noAngleBrackets = (s: string) => !/[<>]/.test(s);

/** Approximation of YouTube's tag budget: tags with spaces count as quoted, plus one comma between tags. */
export function youtubeTagsLength(tags: readonly string[]): number {
  if (tags.length === 0) return 0;
  return tags.reduce((sum, tag) => sum + tag.length + (tag.includes(' ') ? 2 : 0), 0) + (tags.length - 1);
}

export const PRIVACY_STATUSES = ['private', 'unlisted', 'public'] as const;

export const youtubeMetadataSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1)
      .max(100, { error: 'YouTube titles are limited to 100 characters' })
      .refine(noAngleBrackets, { error: 'YouTube titles cannot contain < or >' }),
    description: z
      .string()
      .refine((s) => Buffer.byteLength(s, 'utf8') <= 5000, { error: 'YouTube descriptions are limited to 5000 bytes' })
      .refine(noAngleBrackets, { error: 'YouTube descriptions cannot contain < or >' }),
    tags: z
      .array(z.string().trim().min(1))
      .default([])
      .refine((tags) => youtubeTagsLength(tags) <= 500, { error: 'YouTube tags are limited to about 500 characters in total' }),
    categoryId: z.string().regex(/^\d+$/, { error: 'use a numeric YouTube category id, e.g. "22"' }),
    defaultLanguage: languageSchema,
    /** Pilot default is unlisted (docs/DECISIONS.md D-007). Public needs separate explicit approval. */
    privacyStatus: z.enum(PRIVACY_STATUSES).default('unlisted'),
    /** Scheduled release time (ISO 8601 with offset). YouTube only honours it for private videos. */
    publishAt: z.iso.datetime({ offset: true }).optional(),
    madeForKids: z.boolean(),
    containsSyntheticMedia: z.boolean(),
    targetChannelId: z.string().regex(YOUTUBE_CHANNEL_ID, { error: 'must be "UC" followed by 22 characters' }).optional(),
  })
  .superRefine((y, ctx) => {
    if (y.publishAt && y.privacyStatus !== 'private') {
      ctx.addIssue({
        code: 'custom',
        path: ['publishAt'],
        message: 'a scheduled publishAt requires privacyStatus "private" (YouTube makes it public at that time)',
      });
    }
  });

export const metadataSchema = z.object({
  schemaVersion: z.literal(1),
  contentId: contentIdSchema,
  format: formatSchema,
  /** Sample/test packages can never pass the publish gate. */
  sample: z.boolean().default(false),
  youtube: youtubeMetadataSchema,
  captions: z.object({
    file: packageFileSchema.default('captions.srt'),
    language: languageSchema,
    /** Caption track name shown on YouTube; empty = default track. */
    name: z.string().default(''),
    burnedIn: z.boolean(),
  }),
  thumbnail: z.object({ file: packageFileSchema }).optional(),
});

export type Metadata = z.infer<typeof metadataSchema>;
