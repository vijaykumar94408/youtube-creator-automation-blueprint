import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { z } from 'zod';
import { contentIdSchema, type VideoFormat } from './schemas/common.js';
import { metadataSchema, type Metadata } from './schemas/metadata.js';
import { rightsManifestSchema, type RightsManifest } from './schemas/rights.js';
import { storyboardSchema, totalDuration, type Storyboard } from './schemas/storyboard.js';
import { templateFiles } from './templates.js';
import { FORMAT_SIZE } from './timeline.js';
import { checkCues, parseSrt } from '../captions/captions.js';
import { checkRender, probeSync } from '../media/ffmpeg.js';

/**
 * A content package is one folder per video: content/projects/<content-id>/.
 * Two checks:
 *   draft   — planning files exist and their JSON is valid and consistent.
 *   publish — everything above, plus media, captions, QA and a complete human review.
 *             This is the gate that Phase 3 upload code must call before any upload.
 */

export type Stage = 'draft' | 'publish';

export interface Issue {
  file: string;
  message: string;
}

export interface ValidationReport {
  contentId: string;
  dir: string;
  stage: Stage;
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
}

export const DRAFT_FILES = [
  'brief.md',
  'research.md',
  'script.md',
  'storyboard.json',
  'metadata.json',
  'rights-manifest.json',
] as const;

export const NARRATION_FILES = ['narration.wav', 'narration.mp3', 'narration.m4a', 'narration.flac'] as const;

const PLACEHOLDER = /\bTODO\b/;

export function packageDir(projectsDir: string, contentId: string): string {
  return path.join(projectsDir, contentId);
}

function readJson<T>(dir: string, file: string, schema: z.ZodType<T>, errors: Issue[]): T | undefined {
  const full = path.join(dir, file);
  if (!existsSync(full)) return undefined;
  let raw: unknown;
  try {
    // Strip a UTF-8 BOM, which Windows Notepad may add.
    raw = JSON.parse(readFileSync(full, 'utf8').replace(/^﻿/, ''));
  } catch (err) {
    errors.push({ file, message: `not valid JSON: ${(err as Error).message}` });
    return undefined;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push({ file, message: `${issue.path.join('.') || '(root)'}: ${issue.message}` });
    }
    return undefined;
  }
  return result.data;
}

function nonEmptyFile(full: string): boolean {
  return existsSync(full) && statSync(full).isFile() && statSync(full).size > 0;
}

export function validatePackage(projectsDir: string, contentId: string, stage: Stage = 'draft'): ValidationReport {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const dir = packageDir(projectsDir, contentId);
  const report = (): ValidationReport => ({ contentId, dir, stage, ok: errors.length === 0, errors, warnings });

  const id = contentIdSchema.safeParse(contentId);
  if (!id.success) {
    errors.push({ file: '(content id)', message: id.error.issues[0]?.message ?? 'invalid content id' });
    return report();
  }
  if (!existsSync(dir)) {
    errors.push({ file: '(folder)', message: `package folder not found: ${dir}` });
    return report();
  }

  for (const file of DRAFT_FILES) {
    if (!existsSync(path.join(dir, file))) errors.push({ file, message: 'required file is missing' });
  }

  const metadata: Metadata | undefined = readJson(dir, 'metadata.json', metadataSchema, errors);
  const storyboard: Storyboard | undefined = readJson(dir, 'storyboard.json', storyboardSchema, errors);
  const rights: RightsManifest | undefined = readJson(dir, 'rights-manifest.json', rightsManifestSchema, errors);

  // Cross-file consistency.
  for (const [file, doc] of [
    ['metadata.json', metadata],
    ['storyboard.json', storyboard],
    ['rights-manifest.json', rights],
  ] as const) {
    if (doc && doc.contentId !== contentId) {
      errors.push({ file, message: `contentId "${doc.contentId}" does not match folder name "${contentId}"` });
    }
  }
  if (metadata && storyboard && metadata.format !== storyboard.format) {
    errors.push({ file: 'storyboard.json', message: `format "${storyboard.format}" differs from metadata.json "${metadata.format}"` });
  }
  if (metadata && rights && metadata.youtube.containsSyntheticMedia !== rights.disclosure.containsSyntheticMedia) {
    errors.push({
      file: 'metadata.json',
      message: 'youtube.containsSyntheticMedia must match rights-manifest.json disclosure.containsSyntheticMedia',
    });
  }
  if (storyboard && rights) {
    const assetIds = new Set(rights.assets.map((a) => a.id));
    for (const scene of storyboard.scenes) {
      for (const assetId of scene.assetIds) {
        if (!assetIds.has(assetId)) {
          errors.push({ file: 'storyboard.json', message: `scene "${scene.id}" uses asset "${assetId}", which is not in rights-manifest.json` });
        }
      }
    }
  }
  if (storyboard) {
    const total = totalDuration(storyboard);
    if (Math.abs(total - storyboard.targetDurationSec) > storyboard.targetDurationSec * 0.1) {
      warnings.push({
        file: 'storyboard.json',
        message: `scene durations add up to ${total}s but targetDurationSec is ${storyboard.targetDurationSec}s`,
      });
    }
  }
  if (rights) {
    for (const asset of rights.assets) {
      if (asset.file && !existsSync(path.join(dir, asset.file))) {
        (stage === 'publish' ? errors : warnings).push({ file: 'rights-manifest.json', message: `asset "${asset.id}" file not found: ${asset.file}` });
      }
    }
  }

  if (stage === 'publish') checkPublishGate(dir, metadata, storyboard, rights, errors, warnings);
  return report();
}

function checkPublishGate(
  dir: string,
  metadata: Metadata | undefined,
  storyboard: Storyboard | undefined,
  rights: RightsManifest | undefined,
  errors: Issue[],
  warnings: Issue[],
): void {
  if (metadata?.sample) {
    errors.push({ file: 'metadata.json', message: 'this is a SAMPLE package; samples can never be published' });
  }

  for (const file of [...DRAFT_FILES, 'qa-report.md']) {
    const full = path.join(dir, file);
    if (existsSync(full) && PLACEHOLDER.test(readFileSync(full, 'utf8'))) {
      errors.push({ file, message: 'still contains TODO placeholders' });
    }
  }
  if (!existsSync(path.join(dir, 'qa-report.md'))) errors.push({ file: 'qa-report.md', message: 'required for publishing' });

  if (rights && rights.narration.method !== 'none' && !NARRATION_FILES.some((f) => nonEmptyFile(path.join(dir, f)))) {
    errors.push({ file: 'narration', message: `no narration file found (${NARRATION_FILES.join(', ')})` });
  }

  if (metadata) {
    if (!nonEmptyFile(path.join(dir, metadata.captions.file))) {
      errors.push({ file: metadata.captions.file, message: 'caption file is missing or empty' });
    }
    const render = `render/${metadata.format}.mp4`;
    const renderPath = path.join(dir, render);
    let renderDurationMs: number | undefined;
    if (!nonEmptyFile(renderPath)) errors.push({ file: render, message: 'final render is missing' });
    else {
      // Media checks (ffprobe): codec, size, frame rate, pixel format, audio.
      try {
        const p = probeSync(renderPath);
        renderDurationMs = p.durationSec * 1000;
        for (const problem of checkRender(p, { ...FORMAT_SIZE[metadata.format], fps: storyboard?.fps ?? 30 })) {
          errors.push({ file: render, message: problem });
        }
      } catch (err) {
        errors.push({ file: render, message: `could not inspect with ffprobe: ${(err as Error).message.split('\n')[0]}` });
      }
    }
    // Caption timing: numbering, overlaps, nothing after the end of the video.
    const captionsPath = path.join(dir, metadata.captions.file);
    if (nonEmptyFile(captionsPath)) {
      try {
        for (const problem of checkCues(parseSrt(readFileSync(captionsPath, 'utf8')), renderDurationMs)) {
          errors.push({ file: metadata.captions.file, message: problem });
        }
      } catch (err) {
        errors.push({ file: metadata.captions.file, message: (err as Error).message });
      }
    }
    if (metadata.format === 'long' && !metadata.thumbnail) {
      errors.push({ file: 'metadata.json', message: 'long-form videos need a thumbnail' });
    }
    if (metadata.thumbnail && !nonEmptyFile(path.join(dir, metadata.thumbnail.file))) {
      errors.push({ file: metadata.thumbnail.file, message: 'thumbnail file is missing' });
    }
    if (metadata.youtube.privacyStatus === 'public') {
      warnings.push({ file: 'metadata.json', message: 'privacy is "public": this needs separate, explicit owner approval at upload time' });
    }
  }

  if (rights) {
    for (const asset of rights.assets) {
      if (!asset.commercialUseAllowed) {
        errors.push({ file: 'rights-manifest.json', message: `asset "${asset.id}" does not allow commercial use` });
      }
    }
    if (!rights.narration.permissionConfirmed) {
      errors.push({ file: 'rights-manifest.json', message: 'narration.permissionConfirmed must be true' });
    }
    const r = rights.review;
    if (!r.reviewer || !r.reviewedOn) errors.push({ file: 'rights-manifest.json', message: 'human review: reviewer and reviewedOn are required' });
    const checks = [
      'factualClaimsChecked',
      'rightsChecked',
      'captionsChecked',
      'disclosureChecked',
      'childSafetyChecked',
      'finalRenderChecked',
    ] as const;
    for (const check of checks) {
      if (!r[check]) errors.push({ file: 'rights-manifest.json', message: `human review: ${check} is not confirmed` });
    }
  }
}

export interface LoadedPackage {
  dir: string;
  metadata: Metadata;
  storyboard: Storyboard;
  rights: RightsManifest;
}

/** Load a package for production. Throws a readable error listing problems if the draft check fails. */
export function loadPackage(projectsDir: string, contentId: string): LoadedPackage {
  const report = validatePackage(projectsDir, contentId, 'draft');
  if (!report.ok) {
    throw new Error(`Package "${contentId}" fails the draft check:\n${report.errors.map((e) => `  - ${e.file}: ${e.message}`).join('\n')}`);
  }
  const errors: Issue[] = [];
  const dir = report.dir;
  const metadata = readJson(dir, 'metadata.json', metadataSchema, errors);
  const storyboard = readJson(dir, 'storyboard.json', storyboardSchema, errors);
  const rights = readJson(dir, 'rights-manifest.json', rightsManifestSchema, errors);
  if (!metadata || !storyboard || !rights) throw new Error(`Package "${contentId}" could not be read.`);
  return { dir, metadata, storyboard, rights };
}

export interface CreatePackageOptions {
  format: VideoFormat;
  language?: string;
  sample?: boolean;
}

/** Create a new package from templates. Refuses to touch an existing folder. Returns the folder path. */
export function createPackage(projectsDir: string, contentId: string, options: CreatePackageOptions): string {
  const id = contentIdSchema.safeParse(contentId);
  if (!id.success) throw new Error(`Invalid content id "${contentId}": ${id.error.issues[0]?.message ?? 'invalid'}`);
  const dir = packageDir(projectsDir, contentId);
  if (existsSync(dir)) throw new Error(`Package "${contentId}" already exists at ${dir}. Nothing was overwritten.`);

  mkdirSync(dir, { recursive: true });
  const files = templateFiles({
    contentId,
    format: options.format,
    language: options.language ?? 'en',
    sample: options.sample ?? false,
  });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(dir, name), content, { encoding: 'utf8', flag: 'wx' });
  }
  return dir;
}

export interface PackageSummary {
  contentId: string;
  format: VideoFormat | 'unknown';
  sample: boolean;
  title: string;
}

export function listPackages(projectsDir: string): PackageSummary[] {
  if (!existsSync(projectsDir)) return [];
  return readdirSync(projectsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d): PackageSummary => {
      const parsed = (() => {
        try {
          return metadataSchema.safeParse(
            JSON.parse(readFileSync(path.join(projectsDir, d.name, 'metadata.json'), 'utf8').replace(/^﻿/, '')),
          );
        } catch {
          return undefined;
        }
      })();
      const m = parsed?.success ? parsed.data : undefined;
      return { contentId: d.name, format: m?.format ?? 'unknown', sample: m?.sample ?? false, title: m?.youtube.title ?? '(metadata invalid or missing)' };
    })
    .sort((a, b) => a.contentId.localeCompare(b.contentId));
}
