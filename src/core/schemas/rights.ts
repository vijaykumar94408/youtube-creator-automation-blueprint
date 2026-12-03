import { z } from 'zod';
import { contentIdSchema, packageFileSchema } from './common.js';

/**
 * rights-manifest.json — the source/licence record required by docs/SECURITY_AND_APPROVAL.md.
 * If rights are unclear, the package must not be published.
 */

export const assetSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, { error: 'use lowercase letters, digits, - or _' }),
    type: z.enum(['image', 'video', 'music', 'sfx', 'voice', 'font', 'other']),
    file: packageFileSchema.optional(),
    description: z.string().min(1),
    origin: z.enum(['original', 'owner-recorded', 'generated-by-code', 'ai-generated', 'licensed', 'public-domain']),
    creator: z.string().min(1),
    licence: z.string().min(1),
    licenceUrl: z.url().optional(),
    commercialUseAllowed: z.boolean(),
    attributionRequired: z.boolean(),
    attributionText: z.string().optional(),
    aiGenerated: z.boolean(),
    notes: z.string().optional(),
  })
  .superRefine((a, ctx) => {
    if (a.attributionRequired && !a.attributionText?.trim()) {
      ctx.addIssue({ code: 'custom', path: ['attributionText'], message: 'required when attributionRequired is true' });
    }
    if (a.origin === 'ai-generated' && !a.aiGenerated) {
      ctx.addIssue({ code: 'custom', path: ['aiGenerated'], message: 'must be true when origin is "ai-generated"' });
    }
  });

export const rightsManifestSchema = z.object({
  schemaVersion: z.literal(1),
  contentId: contentIdSchema,
  script: z.object({
    origin: z.enum(['original', 'licensed', 'commissioned', 'public-domain']),
    author: z.string().min(1),
    notes: z.string().optional(),
  }),
  narration: z.object({
    method: z.enum(['owner-recording', 'windows-builtin-tts', 'piper-tts', 'none', 'other']),
    voiceName: z.string().optional(),
    /** Owner confirmed the right to use this voice (own voice, or a voice whose licence allows it). */
    permissionConfirmed: z.boolean(),
    notes: z.string().optional(),
  }),
  assets: z
    .array(assetSchema)
    .default([])
    .superRefine((assets, ctx) => {
      const seen = new Set<string>();
      assets.forEach((a, i) => {
        if (seen.has(a.id)) ctx.addIssue({ code: 'custom', path: [i, 'id'], message: `duplicate asset id "${a.id}"` });
        seen.add(a.id);
      });
    }),
  disclosure: z.object({
    /** Must match metadata.youtube.containsSyntheticMedia. */
    containsSyntheticMedia: z.boolean(),
    rationale: z.string().min(1),
  }),
  review: z.object({
    reviewer: z.string().min(1).nullable(),
    reviewedOn: z.iso.date().nullable(),
    factualClaimsChecked: z.boolean(),
    rightsChecked: z.boolean(),
    captionsChecked: z.boolean(),
    disclosureChecked: z.boolean(),
    childSafetyChecked: z.boolean(),
    finalRenderChecked: z.boolean(),
  }),
});

export type RightsManifest = z.infer<typeof rightsManifestSchema>;
export type Asset = z.infer<typeof assetSchema>;
