import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { formatSrt } from '../captions/captions.js';
import type { Logger } from '../core/logger.js';
import { REPO_ROOT } from '../core/paths.js';
import { probe, runFfmpeg } from '../media/ffmpeg.js';
import {
  buildSections,
  deriveRequirements,
  findCodeFrames,
  findCommands,
  findLinks,
  findSteps,
  findTools,
  groupDemonstrations,
  measurePacing,
  findPersistentText,
  ocrLikelyReadable,
  type FrameRecord,
  type OcrLine,
  type Transcript,
} from './analyse.js';
import { dedupeFrames, defaultFrameOptions, extractFrames, type FrameOptions } from './frames.js';
import { extractExpertNotes, formatReport, type ReportData } from './report.js';
import { WHISPER_MODELS_DIR, runWorker } from './worker.js';

/**
 * Reference-video analysis (D-069): put a video in references/, then
 *   creator refs-analyse          analyse every new or changed video
 *   creator refs-watch            keep watching the folder and analyse videos as they arrive
 * Output per video: references/reports/<name>/report.md (+ analysis.json, transcript.srt, frames/).
 * Steps run one after another so only one heavy process uses RAM at a time (8 GB laptop).
 */

export const REFERENCES_DIR = path.join(REPO_ROOT, 'references');
export const REPORTS_DIR = path.join(REFERENCES_DIR, 'reports');
const VIDEO_EXT = /\.(mp4|m4v|mov|mkv|webm)$/i;

export type WhisperModel = 'tiny' | 'base' | 'small' | 'medium';

export interface AnalyseOptions {
  /** 'auto' = small when at least 1.5 GB RAM is free, otherwise base. */
  model: WhisperModel | 'auto';
  /** Spoken language code (en, hi, te...); empty = detect. */
  language?: string;
  sceneThreshold?: number;
  intervalSec?: number;
  log: Logger;
  onProgress: (message: string) => void;
}

export interface SourceStamp {
  name: string;
  sizeBytes: number;
  mtimeMs: number;
}

/** Folder name for a video's report: lower-case, safe characters only. */
export function slugFor(fileName: string): string {
  const base = path.basename(fileName).replace(VIDEO_EXT, '');
  return base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'video';
}

export function listReferenceVideos(dir = REFERENCES_DIR): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && VIDEO_EXT.test(e.name))
    .map((e) => path.join(dir, e.name))
    .sort();
}

export function stampOf(file: string): SourceStamp {
  const st = statSync(file);
  return { name: path.basename(file), sizeBytes: st.size, mtimeMs: Math.round(st.mtimeMs) };
}

export function reportDirFor(file: string, reportsDir = REPORTS_DIR): string {
  return path.join(reportsDir, slugFor(file));
}

/** 'new' = never analysed, 'changed' = file differs from the analysed one, 'done' = report is current. */
export function referenceState(file: string, reportsDir = REPORTS_DIR): 'new' | 'changed' | 'done' {
  const analysis = path.join(reportDirFor(file, reportsDir), 'analysis.json');
  if (!existsSync(analysis) || !existsSync(path.join(reportDirFor(file, reportsDir), 'report.md'))) return 'new';
  try {
    const prev = (JSON.parse(readFileSync(analysis, 'utf8')) as { source?: SourceStamp }).source;
    const now = stampOf(file);
    return prev && prev.sizeBytes === now.sizeBytes && prev.mtimeMs === now.mtimeMs ? 'done' : 'changed';
  } catch {
    return 'changed';
  }
}

export function pickModel(model: AnalyseOptions['model'], freeBytes = os.freemem()): WhisperModel {
  if (model !== 'auto') return model;
  return freeBytes >= 1.5 * 1024 ** 3 ? 'small' : 'base';
}

function pinnedVersions(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const line of readFileSync(path.join(REPO_ROOT, 'scripts', 'video-analysis-requirements.txt'), 'utf8').split(/\r?\n/)) {
      const m = /^([\w.-]+)==([\w.]+)/.exec(line.trim());
      if (m) out[m[1]!] = m[2]!;
    }
  } catch {
    /* versions are informational only */
  }
  return out;
}

/** Size of the saved frames (FFmpeg keeps the aspect ratio and caps the longest side). */
export function scaledSize(w: number, h: number, maxSide: number): { width: number; height: number } {
  const even = (n: number) => Math.round(n / 2) * 2;
  if (w >= h) {
    const width = Math.min(maxSide, w);
    return { width, height: even((h * width) / w) };
  }
  const height = Math.min(maxSide, h);
  return { width: even((w * height) / h), height };
}

export async function analyseReference(file: string, o: AnalyseOptions): Promise<{ reportFile: string; data: ReportData }> {
  const started = Date.now();
  const step = (m: string) => {
    o.log.info(m);
    o.onProgress(m);
  };
  const source = stampOf(file);
  const outDir = reportDirFor(file);
  mkdirSync(outDir, { recursive: true });

  // 1. Facts about the file.
  const info = await probe(file);
  if (!info.video) throw new Error(`${source.name} has no video stream.`);
  const { width, height, fps } = info.video;
  const durationSec = info.durationSec;
  step(`${source.name}: ${width}x${height}, ${durationSec.toFixed(1)} s, ${info.audio ? 'with' : 'no'} audio`);

  // 2. Frames: scene changes + safety interval.
  const fo: FrameOptions = { ...defaultFrameOptions(durationSec), ...(o.sceneThreshold !== undefined ? { sceneThreshold: o.sceneThreshold } : {}), ...(o.intervalSec !== undefined ? { intervalSec: o.intervalSec } : {}) };
  step(`Frames: scene threshold ${fo.sceneThreshold}, at least one every ${fo.intervalSec} s...`);
  const extracted = await extractFrames(file, outDir, fo);
  step(`Frames: ${extracted.length} picked (${extracted.filter((f) => f.sceneCut).length} scene cuts)`);

  // 3. On-screen text (and picture hashes) for every picked frame.
  const framesDir = path.join(outDir, 'frames');
  const ocrRequest = path.join(outDir, 'ocr-request.json');
  const ocrOut = path.join(outDir, 'ocr.json');
  writeFileSync(ocrRequest, JSON.stringify({ frames: extracted.map((f) => path.join(framesDir, f.file)), minScore: 0.5 }), 'utf8');
  let lastPct = -1;
  const ocr = await runWorker<{ ocr: Record<string, { hash: string | null; lines: OcrLine[] }> }>(['ocr', ocrRequest, ocrOut], ocrOut, (done, total) => {
    const pct = Math.floor((done / Math.max(1, total)) * 10) * 10;
    if (pct !== lastPct) {
      lastPct = pct;
      o.onProgress(`  reading on-screen text ${pct}%`);
    }
  });
  rmSync(ocrRequest, { force: true });
  const records: FrameRecord[] = extracted.map((f) => {
    const r = ocr.ocr[path.join(framesDir, f.file)] ?? { hash: null, lines: [] };
    return { file: f.file, t: f.t, sceneCut: f.sceneCut, sceneScore: f.sceneScore, hash: r.hash, lines: r.lines, text: r.lines.map((l) => l.text).join(' | ') };
  });

  // 4. Drop near-duplicates (same picture AND same text).
  const { kept, dropped } = dedupeFrames(records);
  for (const d of dropped) rmSync(path.join(framesDir, d.frame.file), { force: true });
  step(`Frames: ${kept.length} kept, ${dropped.length} near-duplicates removed`);

  // 5. Speech to text.
  let transcript: Transcript | null = null;
  if (info.audio) {
    const model = pickModel(o.model);
    const wav = path.join(outDir, 'audio-16k.wav');
    await runFfmpeg(['-i', path.resolve(file), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
    // Measured on this 8 GB laptop (2026-12-07): about 30 s to load, then roughly 1.5x (base) / 3.5x (small) the audio length.
    const estMin = 0.5 + (durationSec / 60) * ({ tiny: 0.8, base: 1.5, small: 3.5, medium: 9 } as const)[model];
    step(`Speech: Whisper "${model}" on CPU (estimate ${estMin < 2 ? 'about 1-2' : `about ${Math.round(estMin)}`} min)...`);
    const tOut = path.join(outDir, 'transcript.json');
    let lastShown = -1;
    const raw = await runWorker<Transcript & { durationSec: number; seconds: number }>(
      ['transcribe', wav, tOut, '--model', model, '--models-dir', WHISPER_MODELS_DIR, ...(o.language ? ['--language', o.language] : [])],
      tOut,
      (done, total) => {
        const pct = Math.floor((done / Math.max(1, total)) * 10) * 10;
        if (pct !== lastShown) {
          lastShown = pct;
          o.onProgress(`  transcribing ${pct}%`);
        }
      },
    );
    rmSync(wav, { force: true });
    transcript = { language: raw.language, languageProbability: raw.languageProbability, model: raw.model, segments: raw.segments };
    writeFileSync(path.join(outDir, 'transcript.srt'), formatSrt(raw.segments.map((s) => ({ startMs: Math.round(s.start * 1000), endMs: Math.round(s.end * 1000), text: s.text }))), 'utf8');
    step(`Speech: ${raw.segments.length} segments, language ${raw.language}, ${raw.seconds} s`);
  }

  // 6. Findings.
  const segments = transcript?.segments ?? [];
  const frameSize = scaledSize(width, height, fo.maxSide);
  const format: 'short' | 'long' = height > width && durationSec <= 180 ? 'short' : 'long';
  const tools = findTools(segments, kept);
  const commands = findCommands(kept);
  const steps = findSteps(segments, kept, tools);
  const demos = groupDemonstrations(steps);
  // Pacing uses every picked frame (before dedupe) so no scene cut is lost from the count.
  const pacing = measurePacing(records, segments, durationSec, frameSize.height);
  const data: ReportData = {
    sourceName: source.name,
    analysedAt: new Date().toISOString(),
    durationSec,
    width,
    height,
    fps,
    sizeBytes: source.sizeBytes,
    format,
    transcript,
    frames: kept,
    frameStats: { candidates: extracted.length, sceneCuts: extracted.filter((f) => f.sceneCut).length, kept: kept.length, droppedDuplicates: dropped.length, intervalSec: fo.intervalSec, sceneThreshold: fo.sceneThreshold },
    pacing,
    tools,
    commands,
    code: findCodeFrames(kept),
    links: findLinks(segments, kept),
    steps,
    demos,
    sections: buildSections(kept, segments, durationSec),
    requirements: deriveRequirements(pacing, tools, commands, demos, format),
    ocrReadable: ocrLikelyReadable(transcript?.language),
    persistentText: findPersistentText(kept),
    toolVersions: { ...pinnedVersions(), ...(transcript ? { 'whisper model': transcript.model } : {}) },
  };

  // 7. Write. Expert notes from an earlier run are kept.
  const reportFile = path.join(outDir, 'report.md');
  const notes = existsSync(reportFile) ? extractExpertNotes(readFileSync(reportFile, 'utf8')) : undefined;
  writeFileSync(reportFile, formatReport(data, notes), 'utf8');
  writeFileSync(path.join(outDir, 'analysis.json'), `${JSON.stringify({ source, frameOptions: fo, ...data, tools: data.tools.map((t) => ({ ...t, tool: t.tool.id })) }, null, 1)}\n`, 'utf8');
  rmSync(ocrOut, { force: true });
  step(`Report: ${path.relative(REPO_ROOT, reportFile)} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
  return { reportFile, data };
}

/**
 * Poll references/ and analyse each new or changed video once its size has stopped changing
 * (a copy in progress is not touched). Runs until `signal` aborts. Failures are reported once per file version.
 */
export async function watchReferences(
  o: AnalyseOptions & {
    pollMs?: number;
    signal?: AbortSignal;
    /** Files to watch (default: videos only). */
    listFiles?: () => string[];
    /** How to analyse one file (default: the video pipeline). */
    analyseFile?: (file: string) => Promise<unknown>;
    /** Extra work on every poll, e.g. new links in references/links.txt. */
    eachPoll?: () => Promise<void>;
  },
): Promise<void> {
  const list = o.listFiles ?? (() => listReferenceVideos());
  const analyse = o.analyseFile ?? ((f: string) => analyseReference(f, o));
  const pollMs = o.pollMs ?? 10_000;
  const lastSeen = new Map<string, string>();
  const failed = new Set<string>();
  mkdirSync(REFERENCES_DIR, { recursive: true });
  o.onProgress(`Watching ${path.relative(REPO_ROOT, REFERENCES_DIR)}\\ every ${pollMs / 1000} s. Press Ctrl+C to stop.`);
  while (!o.signal?.aborted) {
    if (o.eachPoll) {
      try {
        await o.eachPoll();
      } catch (err) {
        o.onProgress(`FAILED (links): ${(err as Error).message}`);
      }
    }
    for (const file of list()) {
      if (o.signal?.aborted) break;
      let key: string;
      try {
        const s = stampOf(file);
        key = `${s.sizeBytes}:${s.mtimeMs}`;
      } catch {
        continue; // removed or locked mid-copy
      }
      const stable = lastSeen.get(file) === key;
      lastSeen.set(file, key);
      if (!stable || failed.has(`${file}|${key}`) || referenceState(file) === 'done') continue;
      try {
        await analyse(file);
      } catch (err) {
        failed.add(`${file}|${key}`);
        o.log.error('reference analysis failed', { file, error: err });
        o.onProgress(`FAILED ${path.basename(file)}: ${(err as Error).message}`);
      }
    }
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, pollMs);
      o.signal?.addEventListener('abort', () => {
        clearTimeout(t);
        resolve();
      }, { once: true });
    });
  }
}
