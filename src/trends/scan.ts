import { youtube } from '@googleapis/youtube';
import type { OAuth2Client } from 'google-auth-library';

/**
 * Trend research through the official YouTube Data API (D-055, D-058).
 * Reads public numbers only (title, views, likes, length, date). It never downloads anyone's video:
 * trends are used as topics and format signals, never as material (D-054).
 *
 * Quota (D-060): search.list = 1 call of its own 100/day bucket; videos.list = 1 unit per 50 videos (shared 10,000/day).
 */

export interface TrendQuery {
  /** Short label, e.g. "A-en". */
  key: string;
  series: string;
  language: 'en' | 'hi' | 'te';
  q: string;
}

/** Round-1 queries: each test series in each language, plus the formats the owner asked about. */
export const DEFAULT_QUERIES: TrendQuery[] = [
  { key: 'A-en', series: 'How does it work?', language: 'en', q: 'how does it work science shorts' },
  { key: 'A-hi', series: 'How does it work?', language: 'hi', q: 'science facts hindi shorts' },
  { key: 'B-en', series: 'Brain & study tricks', language: 'en', q: 'study tips memory trick shorts' },
  { key: 'B-hi', series: 'Brain & study tricks', language: 'hi', q: 'padhai kaise kare study tips hindi shorts' },
  { key: 'B-te', series: 'Brain & study tricks', language: 'te', q: 'study tips telugu shorts' },
  { key: 'C-en', series: 'Quick life skills', language: 'en', q: 'useful life skills hacks shorts' },
  { key: 'D-en', series: 'Did you know?', language: 'en', q: 'did you know facts shorts' },
  { key: 'D-hi', series: 'Did you know?', language: 'hi', q: 'amazing facts hindi shorts' },
  { key: 'D-te', series: 'Did you know?', language: 'te', q: 'telugu facts shorts' },
  { key: 'Q-en', series: 'Quote + meaning', language: 'en', q: 'motivational quotes meaning shorts' },
];

export interface TrendVideo {
  id: string;
  url: string;
  title: string;
  channel: string;
  publishedAt: string;
  durationSec: number;
  views: number;
  likes: number | null;
  comments: number | null;
  viewsPerDay: number;
  audioLanguage: string | null;
  categoryId: string | null;
  source: string;
}

export interface TrendScan {
  scannedAt: string;
  regionCode: string;
  days: number;
  /** Units of the shared 10,000/day bucket. */
  quotaUnits: number;
  /** Calls of the separate search.list bucket (100/day). */
  searchCalls?: number;
  mostPopular: TrendVideo[];
  byQuery: { query: TrendQuery; videos: TrendVideo[] }[];
}

/** ISO 8601 duration (PT1H2M3S) to seconds. */
export function parseIsoDuration(iso: string | null | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso ?? '');
  if (!m) return 0;
  const [, d, h, min, s] = m;
  return Number(d ?? 0) * 86400 + Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(s ?? 0);
}

const num = (v: string | null | undefined) => (v == null ? null : Number(v));

export async function scanTrends(
  auth: OAuth2Client,
  o: { queries?: TrendQuery[]; regionCode?: string; days?: number; perQuery?: number; now?: Date } = {},
): Promise<TrendScan> {
  const yt = youtube({ version: 'v3', auth });
  const now = o.now ?? new Date();
  const regionCode = o.regionCode ?? 'IN';
  const days = o.days ?? 30;
  const perQuery = o.perQuery ?? 15;
  const queries = o.queries ?? DEFAULT_QUERIES;
  let quotaUnits = 0;
  let searchCalls = 0;

  const details = async (ids: string[], source: string): Promise<TrendVideo[]> => {
    const out: TrendVideo[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const res = await yt.videos.list({ part: ['snippet', 'contentDetails', 'statistics'], id: ids.slice(i, i + 50), maxResults: 50 });
      quotaUnits += 1;
      for (const v of res.data.items ?? []) out.push(toTrendVideo(v, source, now));
    }
    return out;
  };

  const popular = await yt.videos.list({ part: ['snippet', 'contentDetails', 'statistics'], chart: 'mostPopular', regionCode, maxResults: 50 });
  quotaUnits += 1;
  const mostPopular = (popular.data.items ?? []).map((v) => toTrendVideo(v, 'mostPopular', now));

  const publishedAfter = new Date(now.getTime() - days * 86_400_000).toISOString();
  const byQuery: TrendScan['byQuery'] = [];
  for (const query of queries) {
    const res = await yt.search.list({
      part: ['id'], q: query.q, type: ['video'], videoDuration: 'short', order: 'viewCount',
      regionCode, relevanceLanguage: query.language, publishedAfter, maxResults: perQuery,
    });
    searchCalls += 1;
    const ids = (res.data.items ?? []).map((i) => i.id?.videoId).filter((id): id is string => !!id);
    const videos = ids.length ? await details(ids, `search:${query.key}`) : [];
    byQuery.push({ query, videos: videos.sort((a, b) => b.views - a.views) });
  }
  return { scannedAt: now.toISOString(), regionCode, days, quotaUnits, searchCalls, mostPopular, byQuery };
}

function toTrendVideo(v: import('@googleapis/youtube').youtube_v3.Schema$Video, source: string, now: Date): TrendVideo {
  const publishedAt = v.snippet?.publishedAt ?? now.toISOString();
  const ageDays = Math.max(1, (now.getTime() - Date.parse(publishedAt)) / 86_400_000);
  const views = Number(v.statistics?.viewCount ?? 0);
  return {
    id: v.id ?? '',
    url: `https://www.youtube.com/watch?v=${v.id}`,
    title: v.snippet?.title ?? '',
    channel: v.snippet?.channelTitle ?? '',
    publishedAt,
    durationSec: parseIsoDuration(v.contentDetails?.duration),
    views,
    likes: num(v.statistics?.likeCount),
    comments: num(v.statistics?.commentCount),
    viewsPerDay: Math.round(views / ageDays),
    audioLanguage: v.snippet?.defaultAudioLanguage ?? v.snippet?.defaultLanguage ?? null,
    categoryId: v.snippet?.categoryId ?? null,
    source,
  };
}

export interface FormatSignals {
  count: number;
  medianDurationSec: number;
  medianViews: number;
  /** Share of titles (0–1) with each feature. */
  question: number;
  number: number;
  emoji: number;
  hashtagShorts: number;
  medianTitleWords: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
};

/** Simple, explainable signals from the titles and lengths of the top Shorts. */
export function formatSignals(videos: TrendVideo[]): FormatSignals {
  const shorts = videos.filter((v) => v.durationSec > 0 && v.durationSec <= 180);
  const share = (re: RegExp) => (shorts.length ? Number((shorts.filter((v) => re.test(v.title)).length / shorts.length).toFixed(2)) : 0);
  return {
    count: shorts.length,
    medianDurationSec: median(shorts.map((v) => v.durationSec)),
    medianViews: median(shorts.map((v) => v.views)),
    question: share(/[?？]/),
    number: share(/\d/),
    emoji: share(/\p{Extended_Pictographic}/u),
    hashtagShorts: share(/#shorts/i),
    medianTitleWords: median(shorts.map((v) => v.title.replace(/#\S+/g, '').trim().split(/\s+/).filter(Boolean).length)),
  };
}

export function formatTrendReport(scan: TrendScan, top = 5): string {
  const lines: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-IN');
  lines.push(`# Trend scan — ${scan.scannedAt.slice(0, 10)} (region ${scan.regionCode}, last ${scan.days} days)`, '');
  lines.push('Public numbers from the YouTube Data API. No videos were downloaded; these are topic and format signals only (D-054).', '');
  lines.push(`Quota used: ${scan.quotaUnits} shared units${scan.searchCalls != null ? ` + ${scan.searchCalls} search calls (own 100/day bucket)` : ''}.`, '');

  const cats = new Map<string, number>();
  for (const v of scan.mostPopular) cats.set(v.categoryId ?? '?', (cats.get(v.categoryId ?? '?') ?? 0) + 1);
  lines.push('## Most popular in India right now', '');
  lines.push(`Categories (id: count): ${[...cats].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}: ${n}`).join(', ')}`, '');
  for (const v of scan.mostPopular.slice(0, 10)) lines.push(`- ${v.title} — ${v.channel}, ${fmt(v.views)} views, ${v.durationSec}s (${v.url})`);
  lines.push('');

  lines.push('## Our series: what the top Shorts look like', '');
  lines.push('| Query | Shorts | Median length | Median views | Question title | Number in title | Emoji | Median title words |', '|---|---|---|---|---|---|---|---|');
  for (const { query, videos } of scan.byQuery) {
    const s = formatSignals(videos);
    lines.push(`| ${query.key} ${query.series} (${query.language}) | ${s.count} | ${s.medianDurationSec}s | ${fmt(s.medianViews)} | ${Math.round(s.question * 100)}% | ${Math.round(s.number * 100)}% | ${Math.round(s.emoji * 100)}% | ${s.medianTitleWords} |`);
  }
  lines.push('');
  for (const { query, videos } of scan.byQuery) {
    lines.push(`### ${query.key}: ${query.series} (${query.language}) — "${query.q}"`, '');
    for (const v of videos.slice(0, top)) lines.push(`- ${fmt(v.views)} views (${fmt(v.viewsPerDay)}/day), ${v.durationSec}s — ${v.title} — ${v.channel} (${v.url})`);
    lines.push('');
  }
  return `${lines.join('\n')}\n`;
}
