import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

/**
 * Frame selection for reference-video analysis (D-069).
 *
 * One FFmpeg pass picks a frame when
 *   (a) the picture changes a lot (scene-change score above the threshold), or
 *   (b) nothing was picked for `intervalSec` seconds (safety net for slow screen recordings,
 *       where typing or a menu opening changes too few pixels to count as a "scene").
 * Near-duplicates are removed later, using both a picture hash and the on-screen text,
 * so a frame where only the typed text changed is kept.
 */

const execFileAsync = promisify(execFile);

export interface FrameOptions {
  /** 0..1, FFmpeg scene score; 0.3 catches hard cuts, lower catches more soft changes. */
  sceneThreshold: number;
  /** Pick a frame at least this often, even without a scene change. */
  intervalSec: number;
  /** Ignore scene cuts closer than this to the previous picked frame (flashes, glitches). */
  minGapSec: number;
  /** Longest side of the saved frames in pixels (smaller = less RAM and faster OCR). */
  maxSide: number;
}

export interface ExtractedFrame {
  /** 1-based index in extraction order. */
  index: number;
  /** File name inside the frames folder. */
  file: string;
  /** Time in the source video, seconds. */
  t: number;
  /** FFmpeg scene-change score (0..1). */
  sceneScore: number;
  /** True when picked because the picture changed (not only because of the interval). */
  sceneCut: boolean;
}

/** Safety-net interval: 2 s for a Short, growing for long videos so a 1-hour video stays near 200 frames. */
export function pickInterval(durationSec: number): number {
  return Math.min(20, Math.max(2, Math.round(durationSec / 180)));
}

export function defaultFrameOptions(durationSec: number): FrameOptions {
  return { sceneThreshold: 0.3, intervalSec: pickInterval(durationSec), minGapSec: 0.5, maxSide: 1280 };
}

/** FFmpeg filter graph text (video only). Quotes keep the commas inside expressions literal. */
export function frameFilter(o: FrameOptions): string {
  const select =
    `isnan(prev_selected_t)` +
    `+gt(scene,${o.sceneThreshold})*gte(t-prev_selected_t,${o.minGapSec})` +
    `+gte(t-prev_selected_t,${o.intervalSec})`;
  const scale = `scale='if(gte(iw,ih),min(${o.maxSide},iw),-2)':'if(gte(iw,ih),-2,min(${o.maxSide},ih))':flags=bicubic`;
  return `[0:v]${scale},select='${select}',metadata=mode=print:file=frames.txt[v]`;
}

/**
 * Parse the `metadata=print` file: one block per picked frame,
 *   frame:0    pts:0       pts_time:0
 *   lavfi.scene_score=0.000000
 */
export function parseFrameMetadata(text: string, sceneThreshold: number): ExtractedFrame[] {
  const frames: ExtractedFrame[] = [];
  for (const line of text.split(/\r?\n/)) {
    const head = /pts_time:([-\d.e+]+)/.exec(line);
    if (head) {
      const n = frames.length + 1;
      frames.push({ index: n, file: frameFileName(n), t: Number(head[1]), sceneScore: 0, sceneCut: false });
      continue;
    }
    const score = /lavfi\.scene_score=([\d.e+-]+)/.exec(line);
    const last = frames[frames.length - 1];
    if (score && last) {
      last.sceneScore = Number(score[1]);
      last.sceneCut = last.index > 1 && last.sceneScore > sceneThreshold;
    }
  }
  return frames;
}

export const frameFileName = (n: number) => `f${String(n).padStart(5, '0')}.jpg`;

/** Run the single FFmpeg pass. `outDir` gets frames/ and frames.txt. Paths stay relative (cwd = outDir), which avoids filter escaping on Windows. */
export async function extractFrames(source: string, outDir: string, o: FrameOptions): Promise<ExtractedFrame[]> {
  const framesDir = path.join(outDir, 'frames');
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });
  const filterFile = path.join(outDir, 'frames-filter.txt');
  writeFileSync(filterFile, frameFilter(o), 'utf8');
  try {
    await execFileAsync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', path.resolve(source), '-/filter_complex', 'frames-filter.txt',
        '-map', '[v]', '-fps_mode', 'vfr', '-q:v', '3', 'frames/f%05d.jpg'],
      { cwd: outDir, windowsHide: true, maxBuffer: 32 * 1024 * 1024 },
    );
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`ffmpeg frame extraction failed: ${(e.stderr || e.message).trim().split('\n').slice(-5).join('\n')}`);
  }
  const frames = parseFrameMetadata(readFileSync(path.join(outDir, 'frames.txt'), 'utf8'), o.sceneThreshold);
  const files = new Set(readdirSync(framesDir));
  rmSync(filterFile, { force: true });
  return frames.filter((f) => files.has(f.file));
}

/** Number of differing bits between two 64-bit hex hashes. */
export function hamming(a: string, b: string): number {
  let x = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  while (x) {
    n += Number(x & 1n);
    x >>= 1n;
  }
  return n;
}

/** Word-set similarity of two texts (0..1); two empty texts count as equal. */
export function textSimilarity(a: string, b: string): number {
  const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const A = words(a);
  const B = words(b);
  if (!A.size && !B.size) return 1;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  return common / (A.size + B.size - common);
}

export interface FrameForDedupe {
  file: string;
  sceneCut: boolean;
  hash: string | null;
  text: string;
}

/**
 * Decide which frames to keep. A frame is dropped only when it looks like the last kept frame
 * (hash distance <= maxHashDistance) AND shows the same on-screen text (similarity >= minTextSimilarity)
 * AND is not a scene cut. So small visual changes that carry new text are never lost.
 */
export function dedupeFrames<T extends FrameForDedupe>(frames: readonly T[], maxHashDistance = 6, minTextSimilarity = 0.85): { kept: T[]; dropped: { frame: T; sameAs: string }[] } {
  const kept: T[] = [];
  const dropped: { frame: T; sameAs: string }[] = [];
  for (const f of frames) {
    const last = kept[kept.length - 1];
    const same =
      last !== undefined &&
      !f.sceneCut &&
      f.hash !== null &&
      last.hash !== null &&
      hamming(f.hash, last.hash) <= maxHashDistance &&
      textSimilarity(f.text, last.text) >= minTextSimilarity;
    if (same) dropped.push({ frame: f, sameAs: last.file });
    else kept.push(f);
  }
  return { kept, dropped };
}
