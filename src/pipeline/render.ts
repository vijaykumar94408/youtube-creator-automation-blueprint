import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { ensureBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { REPO_ROOT } from '../core/paths.js';
import type { Timeline } from '../core/timeline.js';

/**
 * Remotion rendering. Settings follow D-015 (8 GB laptop): low concurrency, optional half-scale preview.
 * The video is rendered WITHOUT audio; FFmpeg mixes and muxes audio afterwards (src/audio/mix.ts).
 */

const ENTRY = path.join(REPO_ROOT, 'src', 'video', 'index.ts');

export type Progress = (message: string) => void;

/** Reject if `promise` takes longer than `ms`, with a readable message instead of hanging forever. */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const BROWSER_DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;

/**
 * Download Chrome Headless Shell on first use (one-time, about 100 MB into node_modules).
 * Without a time limit a dropped connection made this hang for hours (seen 2026-12-03).
 */
export async function prepareBrowser(onProgress: Progress, timeoutMs = BROWSER_DOWNLOAD_TIMEOUT_MS): Promise<void> {
  await withTimeout(
    ensureBrowser({
      onBrowserDownload: () => {
        onProgress('Downloading Chrome Headless Shell for Remotion (one-time, ~100 MB)...');
        return { version: null, onProgress: () => undefined };
      },
    }),
    timeoutMs,
    `Chrome Headless Shell download did not finish within ${Math.round(timeoutMs / 60000)} minutes. ` +
      'Check the internet connection (it downloads from remotion.media) and run the command again.',
  );
}

/** `publicDir`: folder served as Remotion static files (the package's images/ folder), if any. */
export async function bundleVideo(onProgress: Progress, publicDir?: string): Promise<string> {
  let last = -1;
  return bundle({
    entryPoint: ENTRY,
    ...(publicDir ? { publicDir } : {}),
    onProgress: (p) => {
      const step = Math.floor(p / 25) * 25;
      if (step !== last) {
        last = step;
        onProgress(`Bundling video code: ${step}%`);
      }
    },
  });
}

export interface RenderVideoOptions {
  serveUrl: string;
  timeline: Timeline;
  out: string;
  /** 1 = full size, 0.5 = 540x960 preview. */
  scale: number;
  concurrency: number;
  onProgress: Progress;
}

export async function renderSilentVideo(o: RenderVideoOptions): Promise<void> {
  await renderComposition({ ...o, id: 'Short', inputProps: { timeline: o.timeline } });
}

/** Render any composition (muted) with the project's video settings. */
export async function renderComposition(o: Omit<RenderVideoOptions, 'timeline'> & { id: string; inputProps: Record<string, unknown> }): Promise<void> {
  const inputProps = o.inputProps;
  const composition = await selectComposition({ serveUrl: o.serveUrl, id: o.id, inputProps });
  let last = -1;
  await renderMedia({
    composition,
    serveUrl: o.serveUrl,
    codec: 'h264',
    outputLocation: o.out,
    inputProps,
    scale: o.scale,
    concurrency: o.concurrency,
    muted: true,
    pixelFormat: 'yuv420p',
    // Without this Remotion v4 emits full-range "yuvj420p"; bt709 gives standard TV-range yuv420p.
    colorSpace: 'bt709',
    crf: 18,
    onProgress: ({ progress }) => {
      const step = Math.floor(progress * 10) * 10;
      if (step !== last) {
        last = step;
        o.onProgress(`Rendering frames: ${step}%`);
      }
    },
  });
}

export async function renderPoster(serveUrl: string, props: { title: string; subtitle: string; image?: string; theme?: Timeline['theme'] }, out: string, scale: number): Promise<void> {
  const composition = await selectComposition({ serveUrl, id: 'Poster', inputProps: props });
  await renderStill({ composition, serveUrl, output: out, inputProps: props, scale, imageFormat: 'png' });
}
