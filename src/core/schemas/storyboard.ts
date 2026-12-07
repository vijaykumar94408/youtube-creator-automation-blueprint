import { z } from 'zod';
import { contentIdSchema, formatSchema, type VideoFormat } from './common.js';

/** storyboard.json — the scene plan the renderer (Phase 2) will turn into video. */

export const ASPECT_RATIO: Record<VideoFormat, '9:16' | '16:9'> = { short: '9:16', long: '16:9' };

/** YouTube Shorts can be up to 3 minutes; re-check before relying on it. */
export const MAX_SHORT_SECONDS = 180;

export const imageSpecSchema = z.discriminatedUnion('source', [
  /** Real photo from Pixabay: search words in English; `pick` chooses among the results (0 = first). */
  z.object({
    source: z.literal('pixabay'),
    query: z.string().min(2),
    pick: z.number().int().min(0).max(19).default(0),
    /** Exact Pixabay photo id (checked by eye). When set, `query`/`pick` are only notes. */
    id: z.number().int().positive().optional(),
  }),
  /** AI picture (FLUX.1-schnell on Cloudflare Workers AI): describe the picture, not the text. */
  z.object({ source: z.literal('ai'), prompt: z.string().min(10) }),
]);

export const sceneSchema = z.object({
  id: z.string().min(1),
  durationSec: z.number().positive().max(600),
  narration: z.string(),
  visual: z.string().min(1),
  onScreenText: z.string().optional(),
  /** Ids from rights-manifest.json `assets`. */
  assetIds: z.array(z.string()).default([]),
  /**
   * Picture shown full-screen behind this scene (D-061). Fetched once into images/<scene id>.jpg and
   * recorded in rights-manifest.json as asset "img-<scene id>". Delete the file to fetch a new one.
   */
  image: imageSpecSchema.optional(),
  /**
   * Extra pictures for the same scene (D-066): the scene cuts between `image` and these evenly, so a long
   * sentence still gets a new picture every 2-3 s. Saved as images/<scene id>-2.jpg, -3, -4.
   */
  moreImages: z.array(imageSpecSchema).max(3).optional(),
  /**
   * Spotlight on the surprise moment (D-072): the picture zooms towards (x, y) and the edges go dark for
   * a moment. Starts on the spoken `word` (first match in this scene's narration), or on the scene's
   * first word. Use it once or twice per Short, on the reveal, not on every scene.
   */
  spotlight: z
    .object({
      word: z.string().min(1).optional(),
      durationSec: z.number().min(0.5).max(1.5).default(1.2),
      /** Focus point in % of the frame (50, 45 = middle, a little above centre). */
      x: z.number().min(10).max(90).default(50),
      y: z.number().min(15).max(70).default(45),
    })
    .optional(),
  /** Which step of the storyboard's `steps` bar this scene is about (1 = first). Later scenes keep it (D-073). */
  step: z.number().int().min(1).max(5).optional(),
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
     * Code-made satisfying loop instead of narrated scenes (D-064). Built with `build-loop`, not `build-short`.
     * The scenes still describe the video for review; the simulation decides the real length.
     */
    loop: z
      .object({
        kind: z.literal('bounce'),
        hook: z.string().min(1),
        finish: z.string().min(1),
        hueStart: z.number().min(0).max(360).default(200),
        durationSec: z.number().min(10).max(60).default(40),
        growPerBounce: z.number().min(0.5).max(20).default(4),
        gravity: z.number().min(200).max(5000).default(1500),
        ballVx: z.number().min(-2000).max(2000).default(260),
        ballRadius: z.number().min(5).max(120).default(22),
      })
      .optional(),
    /** Long study timer (Pomodoro) made with FFmpeg only (D-065). Built with `build-timer`. */
    timer: z
      .object({
        focusMin: z.number().int().min(1).max(120),
        breakMin: z.number().int().min(1).max(60),
        cycles: z.number().int().min(1).max(12),
        trackIds: z.array(z.string().min(1)).min(1),
        colors: z.tuple([z.string().regex(/^[0-9a-fA-F]{6}$/), z.string().regex(/^[0-9a-fA-F]{6}$/)]),
      })
      .optional(),
    /**
     * Speaking rate for this video, -10 (slow) to 10 (fast); +2 is about 15% faster. Default for Shorts: +2
     * (D-072). `build-short --rate` overrides it.
     */
    voiceRate: z.number().int().min(-10).max(10).optional(),
    /**
     * Step progress bar for how-to and list Shorts (D-073, KB-0030): 2-5 short labels shown at the top,
     * e.g. ["Setup", "Tools", "Style", "Edit"]. Scenes mark their step with `step`; the bar appears from
     * the first such scene, done steps are filled and the current one lights up.
     */
    steps: z.array(z.string().trim().min(1).max(14)).min(2).max(5).optional(),
    /** Colour theme name (src/core/timeline.ts THEMES); default = picked from the content id. */
    theme: z.enum(['indigo', 'ocean', 'forest', 'sunset', 'violet', 'teal']).optional(),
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
    const stepped = s.scenes.filter((scene) => scene.step !== undefined);
    if (stepped.length && !s.steps) ctx.addIssue({ code: 'custom', path: ['steps'], message: 'scenes use "step" but the storyboard has no "steps" labels' });
    if (s.steps && !stepped.length) ctx.addIssue({ code: 'custom', path: ['steps'], message: '"steps" is set but no scene has a "step"' });
    s.scenes.forEach((scene, i) => {
      if (s.steps && scene.step !== undefined && scene.step > s.steps.length) {
        ctx.addIssue({ code: 'custom', path: ['scenes', i, 'step'], message: `step ${scene.step} does not exist (there are ${s.steps.length} steps)` });
      }
    });
    const spotlights = s.scenes.filter((scene) => scene.spotlight).length;
    if (spotlights > 2) {
      ctx.addIssue({ code: 'custom', path: ['scenes'], message: `${spotlights} scenes have a spotlight; use it at most twice so the reveal stays special` });
    }
  });

export type Storyboard = z.infer<typeof storyboardSchema>;

export function totalDuration(storyboard: Storyboard): number {
  return storyboard.scenes.reduce((sum, scene) => sum + scene.durationSec, 0);
}
