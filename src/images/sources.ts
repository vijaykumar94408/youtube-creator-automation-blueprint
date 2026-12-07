import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '../core/config.js';
import type { RightsManifest } from '../core/schemas/rights.js';
import type { Storyboard } from '../core/schemas/storyboard.js';

/**
 * Scene pictures (D-061). Two free sources:
 *  - Pixabay photos: Pixabay Content License (commercial use, no attribution required; no identifiable
 *    people/brands used as endorsement). Search results must be cached, so every picture is stored in
 *    the package's images/ folder and never hotlinked.
 *  - AI pictures: FLUX.1-schnell (Apache-2.0) on Cloudflare Workers AI, free plan (hard stop, no billing).
 * Each picture becomes a rights-manifest asset; AI pictures are marked aiGenerated.
 * Nothing is uploaded anywhere: these are downloads only.
 */

export const IMAGES_DIR = 'images';
export const FLUX_MODEL = '@cf/black-forest-labs/flux-1-schnell';
/** Appended to every AI prompt: a clean, text-free vertical picture. */
export const AI_STYLE = 'high detail, natural light, vertical 9:16 composition, subject centred, no text, no letters, no watermark, no logo';

export type ImageSpec = NonNullable<Storyboard['scenes'][number]['image']>;
type Asset = RightsManifest['assets'][number];

export interface SceneImage {
  sceneId: string;
  /** Picture slot: the scene id for the first picture, then "<scene id>-2", "-3", ... */
  slot: string;
  /** File name inside images/. */
  file: string;
  asset: Asset;
}

interface ImageRecord {
  sceneId: string;
  file: string;
  specHash: string;
  source: 'pixabay' | 'ai';
  fetchedAt: string;
  sha256: string;
  asset: Asset;
}

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
export const specHash = (spec: ImageSpec) => sha256(JSON.stringify(spec)).slice(0, 16);

/** Full prompt sent to the model. */
export const aiPrompt = (prompt: string) => `${prompt.trim().replace(/[.\s]+$/, '')}, ${AI_STYLE}`;

export interface FetchLike {
  (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }): Promise<{
    ok: boolean;
    status: number;
    json(): Promise<unknown>;
    arrayBuffer(): Promise<ArrayBuffer>;
    text(): Promise<string>;
  }>;
}

interface PixabayHit {
  id: number;
  pageURL: string;
  tags: string;
  user: string;
  largeImageURL: string;
  imageWidth: number;
  imageHeight: number;
}

/**
 * Pixabay answers 429 ("too many requests") when calls come quickly one after another, and the block can last
 * more than a minute (seen 2026-12-07). Wait and retry, about 3.5 min in total, before giving up.
 */
export const PIXABAY_RETRY_WAITS_MS = [5_000, 15_000, 30_000, 60_000, 100_000];

async function withRetryOn429(call: () => Promise<Awaited<ReturnType<FetchLike>>>, waits: readonly number[] = PIXABAY_RETRY_WAITS_MS) {
  let res = await call();
  for (const waitMs of waits) {
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, waitMs));
    res = await call();
  }
  return res;
}

export async function fetchPixabay(key: string, query: string, pick: number, fetchFn: FetchLike = fetch as unknown as FetchLike, id?: number): Promise<{ bytes: Buffer; hit: PixabayHit }> {
  const params = new URLSearchParams({ key, q: query, image_type: 'photo', safesearch: 'true', per_page: '20', order: 'popular' });
  const search = async (orientation?: string) => {
    const p = new URLSearchParams(params);
    if (orientation) p.set('orientation', orientation);
    const res = await withRetryOn429(() => fetchFn(`https://pixabay.com/api/?${p}`));
    if (!res.ok) throw new Error(`Pixabay search failed (HTTP ${res.status}). Check PIXABAY_API_KEY in .env.local.`);
    return ((await res.json()) as { hits?: PixabayHit[] }).hits ?? [];
  };
  let hit: PixabayHit | undefined;
  if (id) {
    // An exact photo chosen by eye.
    const res = await withRetryOn429(() => fetchFn(`https://pixabay.com/api/?${new URLSearchParams({ key, id: String(id) })}`));
    if (!res.ok) throw new Error(`Pixabay lookup of photo ${id} failed (HTTP ${res.status}).`);
    hit = ((await res.json()) as { hits?: PixabayHit[] }).hits?.[0];
    if (!hit) throw new Error(`Pixabay photo ${id} was not found (removed?). Choose another photo.`);
  } else {
    // Prefer upright photos for 9:16; fall back to any orientation.
    let hits = await search('vertical');
    if (hits.length <= pick) hits = await search();
    hit = hits[pick];
  }
  if (!hit) throw new Error(`Pixabay found no photo for "${query}" (pick ${pick}). Try other search words.`);
  const img = await withRetryOn429(() => fetchFn(hit.largeImageURL));
  if (!img.ok) throw new Error(`Pixabay image download failed (HTTP ${img.status}).`);
  return { bytes: Buffer.from(await img.arrayBuffer()), hit };
}

export async function generateFlux(accountId: string, token: string, prompt: string, fetchFn: FetchLike = fetch as unknown as FetchLike): Promise<Buffer> {
  const res = await fetchFn(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${FLUX_MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: aiPrompt(prompt), steps: 6 }),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 200).replace(/\s+/g, ' ');
    const hint = res.status === 401 || res.status === 403 ? ' Check CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in .env.local.' : res.status === 429 ? ' The free daily limit is probably used up; it resets at 00:00 UTC.' : '';
    throw new Error(`Cloudflare AI image failed (HTTP ${res.status}).${hint} ${detail}`);
  }
  const body = (await res.json()) as { result?: { image?: string } };
  if (!body.result?.image) throw new Error('Cloudflare AI returned no image.');
  return Buffer.from(body.result.image, 'base64');
}

function pixabayAsset(sceneId: string, file: string, hit: PixabayHit): Asset {
  return {
    id: `img-${sceneId}`,
    type: 'image',
    file: `${IMAGES_DIR}/${file}`,
    description: `Photo for scene "${sceneId}": ${hit.tags} (Pixabay ${hit.pageURL})`,
    origin: 'licensed',
    creator: `${hit.user} (Pixabay)`,
    licence: 'Pixabay Content License',
    licenceUrl: 'https://pixabay.com/service/license-summary/',
    commercialUseAllowed: true,
    attributionRequired: false,
    aiGenerated: false,
  };
}

function aiAsset(sceneId: string, file: string, prompt: string): Asset {
  return {
    id: `img-${sceneId}`,
    type: 'image',
    file: `${IMAGES_DIR}/${file}`,
    description: `AI picture for scene "${sceneId}". Prompt: ${aiPrompt(prompt)}`,
    origin: 'ai-generated',
    creator: 'FLUX.1-schnell (Black Forest Labs) via Cloudflare Workers AI, prompted by this project',
    licence: 'Model licence Apache-2.0; output owned by this project',
    licenceUrl: 'https://huggingface.co/black-forest-labs/FLUX.1-schnell',
    commercialUseAllowed: true,
    attributionRequired: false,
    aiGenerated: true,
    notes: 'Check by eye for wrong anatomy or details before publishing.',
  };
}

/**
 * Make sure every scene with an `image` has its picture in images/. Reuses a stored picture when its
 * spec is unchanged (no network). Returns one entry per pictured scene.
 */
export async function resolveSceneImages(
  pkgDir: string,
  storyboard: Storyboard,
  config: Pick<AppConfig, 'images'>,
  o: { fetchFn?: FetchLike; onProgress?: (msg: string) => void; now?: Date } = {},
): Promise<SceneImage[]> {
  const dir = path.join(pkgDir, IMAGES_DIR);
  const manifestFile = path.join(dir, 'images.json');
  const records: ImageRecord[] = existsSync(manifestFile) ? (JSON.parse(readFileSync(manifestFile, 'utf8')) as { images: ImageRecord[] }).images : [];
  const out: SceneImage[] = [];
  let changed = false;

  const slots = storyboard.scenes.flatMap((scene) =>
    scene.image ? [{ sceneId: scene.id, slot: scene.id, spec: scene.image }, ...(scene.moreImages ?? []).map((spec, i) => ({ sceneId: scene.id, slot: `${scene.id}-${i + 2}`, spec }))] : [],
  );
  for (const { sceneId, slot, spec } of slots) {
    const file = `${slot}.jpg`;
    const hash = specHash(spec);
    const existing = records.find((r) => r.sceneId === slot);
    if (existing && existing.specHash === hash && existsSync(path.join(dir, existing.file))) {
      out.push({ sceneId, slot, file: existing.file, asset: existing.asset });
      continue;
    }
    mkdirSync(dir, { recursive: true });
    let bytes: Buffer;
    let asset: Asset;
    if (spec.source === 'pixabay') {
      const key = config.images.pixabayKey;
      if (!key) throw new Error('PIXABAY_API_KEY is not set in .env.local (see docs/IMAGES_SETUP.md).');
      o.onProgress?.(`Picture "${slot}": Pixabay photo "${spec.query}"`);
      const r = await fetchPixabay(key, spec.query, spec.pick, o.fetchFn, spec.id);
      bytes = r.bytes;
      asset = pixabayAsset(slot, file, r.hit);
    } else {
      const { cloudflareAccountId: acc, cloudflareToken: token } = config.images;
      if (!acc || !token) throw new Error('CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN are not set in .env.local (see docs/IMAGES_SETUP.md).');
      o.onProgress?.(`Picture "${slot}": AI image`);
      bytes = await generateFlux(acc, token, spec.prompt, o.fetchFn);
      asset = aiAsset(slot, file, spec.prompt);
    }
    writeFileSync(path.join(dir, file), bytes);
    const record: ImageRecord = { sceneId: slot, file, specHash: hash, source: spec.source, fetchedAt: (o.now ?? new Date()).toISOString(), sha256: sha256(bytes), asset };
    const i = records.findIndex((r) => r.sceneId === slot);
    if (i >= 0) records[i] = record;
    else records.push(record);
    changed = true;
    out.push({ sceneId, slot, file, asset });
  }
  if (changed) writeFileSync(manifestFile, `${JSON.stringify({ images: records }, null, 2)}\n`, 'utf8');
  return out;
}

/**
 * Add or refresh the img-* assets in rights-manifest.json. When a picture changed after the owner's
 * review, the review is reset, because the reviewed video is no longer the one being published.
 */
export function syncRightsManifest(pkgDir: string, images: SceneImage[]): { added: string[]; reviewReset: boolean } {
  const file = path.join(pkgDir, 'rights-manifest.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as RightsManifest;
  const added: string[] = [];
  let changed = false;
  for (const img of images) {
    const i = manifest.assets.findIndex((a) => a.id === img.asset.id);
    if (i < 0) {
      manifest.assets.push(img.asset);
      added.push(img.asset.id);
      changed = true;
    } else if (JSON.stringify(manifest.assets[i]) !== JSON.stringify(img.asset)) {
      manifest.assets[i] = img.asset;
      added.push(img.asset.id);
      changed = true;
    }
  }
  const reviewed = !!manifest.review.reviewedOn;
  const reviewReset = changed && reviewed;
  if (reviewReset) {
    manifest.review = { reviewer: null, reviewedOn: null, factualClaimsChecked: false, rightsChecked: false, captionsChecked: false, disclosureChecked: false, childSafetyChecked: false, finalRenderChecked: false };
  }
  if (images.some((i) => i.asset.aiGenerated)) manifest.disclosure.containsSyntheticMedia = true;
  if (changed) writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  return { added, reviewReset };
}
