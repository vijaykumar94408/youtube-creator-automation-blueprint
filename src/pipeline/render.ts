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

/** Download Chrome Headless Shell on first use (one-time, into node_modules). */
export async function prepareBrowser(onProgress: Progress): Promise<void> {
  await ensureBrowser({
    onBrowserDownload: () => {
      onProgress('Downloading Chrome Headless Shell for Remotion (one-time)...');
      return { version: null, onProgress: () => undefined };
    },
  });
}

export async function bundleVideo(onProgress: Progress): Promise<string> {
  let last = -1;
  return bundle({
    entryPoint: ENTRY,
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
  const inputProps = { timeline: o.timeline };
  const composition = await selectComposition({ serveUrl: o.serveUrl, id: 'Short', inputProps });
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

export async function renderPoster(serveUrl: string, props: { title: string; subtitle: string }, out: string, scale: number): Promise<void> {
  const composition = await selectComposition({ serveUrl, id: 'Poster', inputProps: props });
  await renderStill({ composition, serveUrl, output: out, inputProps: props, scale, imageFormat: 'png' });
}
