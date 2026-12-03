import { z } from 'zod';
import { contentIdSchema, formatSchema, type VideoFormat } from './common.js';

/** storyboard.json — the scene plan the renderer (Phase 2) will turn into video. */

export const ASPECT_RATIO: Record<VideoFormat, '9:16' | '16:9'> = { short: '9:16', long: '16:9' };

/** YouTube Shorts can be up to 3 minutes; re-check before relying on it. */
export const MAX_SHORT_SECONDS = 180;

export const sceneSchema = z.object({
  id: z.string().min(1),
  durationSec: z.number().positive().max(600),
  narration: z.string(),
  visual: z.string().min(1),
  onScreenText: z.string().optional(),
  /** Ids from rights-manifest.json `assets`. */
  assetIds: z.array(z.string()).default([]),
});

export const storyboardSchema = z
  .object({
    schemaVersion: z.literal(1),
    contentId: contentIdSchema,
    format: formatSchema,
    aspectRatio: z.enum(['9:16', '16:9']),
    fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]).default(30),
    targetDurationSec: z.number().positive(),
    scenes: z.array(sceneSchema).min(1),
    /**
     * Optional background music from assets/music/tracks.json (D-057). The same id must also be an asset in
     * rights-manifest.json. Without it, the build uses the generated sine-tone bed.
     */
    music: z
      .object({
        trackId: z.string().min(1),
        /** Seconds into the track to start (to skip a quiet intro). */
        startSec: z.number().min(0).default(0),
      })
      .optional(),
  })
  .superRefine((s, ctx) => {
    if (s.aspectRatio !== ASPECT_RATIO[s.format]) {
      ctx.addIssue({
        code: 'custom',
        path: ['aspectRatio'],
        message: `a ${s.format} video must be ${ASPECT_RATIO[s.format]}`,
      });
    }
    if (s.format === 'short' && s.targetDurationSec > MAX_SHORT_SECONDS) {
      ctx.addIssue({
        code: 'custom',
        path: ['targetDurationSec'],
        message: `a Short can be at most ${MAX_SHORT_SECONDS} seconds`,
      });
    }
    const seen = new Set<string>();
    s.scenes.forEach((scene, i) => {
      if (seen.has(scene.id)) ctx.addIssue({ code: 'custom', path: ['scenes', i, 'id'], message: `duplicate scene id "${scene.id}"` });
      seen.add(scene.id);
    });
  });

export type Storyboard = z.infer<typeof storyboardSchema>;

export function totalDuration(storyboard: Storyboard): number {
  return storyboard.scenes.reduce((sum, scene) => sum + scene.durationSec, 0);
}
