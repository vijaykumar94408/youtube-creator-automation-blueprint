import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { REPO_ROOT } from '../core/paths.js';
import { runFfmpeg } from '../media/ffmpeg.js';

/**
 * Background music from the licensed library in assets/music (D-048, D-057).
 * Only tracks listed in tracks.json can be used, and only if attribution is not required
 * or the package description carries the exact credit.
 */

export const MUSIC_DIR = path.join(REPO_ROOT, 'assets', 'music');

export const trackSchema = z.object({
  id: z.string().min(1),
  file: z.string().min(1),
  title: z.string(),
  artist: z.string(),
  mood: z.string(),
  genre: z.string().optional(),
  source: z.string(),
  licence: z.string(),
  attributionRequired: z.boolean(),
  credit: z.string().nullable().optional(),
  downloaded: z.string().optional(),
  sha256: z.string().optional(),
});
export type Track = z.infer<typeof trackSchema>;

export function loadTracks(dir = MUSIC_DIR): Track[] {
  const file = path.join(dir, 'tracks.json');
  if (!existsSync(file)) return [];
  const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) as { tracks?: unknown };
  return z.array(trackSchema).parse(raw.tracks ?? []);
}

export function findTrack(id: string, dir = MUSIC_DIR): { track: Track; file: string } {
  const track = loadTracks(dir).find((t) => t.id === id);
  if (!track) throw new Error(`Music track "${id}" is not listed in assets/music/tracks.json.`);
  const file = path.join(dir, track.file);
  if (!existsSync(file)) throw new Error(`Music file for "${id}" is missing: ${file}. Download it again (see assets/music/README.md).`);
  return { track, file };
}

/** Problems that block using this track in a video with the given description. */
export function musicProblems(track: Track, description: string): string[] {
  if (!track.attributionRequired) return [];
  if (!track.credit) return [`music "${track.id}" needs attribution but tracks.json has no credit text`];
  return description.includes(track.credit) ? [] : [`metadata.json: youtube.description must include the music credit: "${track.credit}"`];
}

/** Target loudness of the bed before mixing: roughly 15–18 dB under the narration. */
export const MUSIC_BED_LUFS = -32;

/**
 * Cut the track to the video length, fade in/out, fold to mono and bring it to a quiet, steady level.
 * The result plugs into muxFinal() in place of the generated sound bed (use bedVolume 1).
 */
export async function buildMusicBed(file: string, startSec: number, totalMs: number, out: string): Promise<void> {
  const d = totalMs / 1000;
  const fadeOut = Math.max(0, d - 2).toFixed(3);
  const filter = `atrim=0:${d.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOut}:d=2,loudnorm=I=${MUSIC_BED_LUFS}:TP=-8:LRA=11,aresample=48000`;
  await runFfmpeg(['-ss', startSec.toFixed(3), '-i', file, '-af', filter, '-ac', '1', '-c:a', 'pcm_s16le', out]);
}
