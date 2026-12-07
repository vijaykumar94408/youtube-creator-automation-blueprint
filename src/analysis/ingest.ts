import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { probe, runFfmpeg } from '../media/ffmpeg.js';
import { findLinks, findSteps, findTools, groupDemonstrations, type FrameRecord, type OcrLine, type Segment, type ToolMention } from './analyse.js';
import { analyseReference, pickModel, reportDirFor, REFERENCES_DIR, REPORTS_DIR, stampOf, type AnalyseOptions } from './references.js';
import { EXPERT_NOTES_HEADING, extractExpertNotes } from './report.js';
import { WHISPER_MODELS_DIR, runWorker } from './worker.js';

/**
 * Knowledge ingestion for every kind of reference (D-071). Videos keep their own pipeline (references.ts, D-069);
 * this file adds audio, images/screenshots, PDFs, text/Markdown and links (references/links.txt).
 * Every source gets references/reports/<name>/report.md with the same "Expert notes" section that Claude fills.
 * Nothing is downloaded from YouTube or Instagram (D-058); web pages are read once, no crawling.
 */

export type SourceKind = 'video' | 'audio' | 'image' | 'pdf' | 'text';

const KINDS: [SourceKind, RegExp][] = [
  ['video', /\.(mp4|m4v|mov|mkv|webm)$/i],
  ['audio', /\.(mp3|wav|m4a|aac|ogg|opus|flac|wma)$/i],
  ['image', /\.(png|jpe?g|webp|bmp)$/i],
  ['pdf', /\.pdf$/i],
  ['text', /\.(md|markdown|txt)$/i],
];

export const LINKS_FILE = 'links.txt';

/** Kind of a file in references/, or null for files the ingester skips (README.md, links.txt, others). */
export function kindOf(file: string): SourceKind | null {
  const name = path.basename(file);
  if (/^readme\.md$/i.test(name) || name.toLowerCase() === LINKS_FILE) return null;
  return KINDS.find(([, re]) => re.test(name))?.[0] ?? null;
}

// ------------------------------------------------------------------------------------------ text helpers

/** Split text into paragraph segments; `start` is the location number (line, page or second). */
export function paragraphs(text: string, location: (lineNo: number) => number): Segment[] {
  const out: Segment[] = [];
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let buf: string[] = [];
  let startLine = 0;
  const flush = (endLine: number) => {
    const t = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (t) out.push({ start: location(startLine), end: location(endLine), text: t });
    buf = [];
  };
  lines.forEach((line, i) => {
    if (!line.trim()) flush(i);
    else {
      if (!buf.length) startLine = i;
      buf.push(line.trim());
    }
  });
  flush(lines.length);
  return out;
}

/** Lines as OCR-style "frames" so the video helpers (commands, code) work on documents too. */
export function textAsFrames(segments: readonly Segment[]): FrameRecord[] {
  return segments.map((s, i) => ({
    file: '', t: s.start, sceneCut: false, sceneScore: 0, hash: null, text: s.text,
    lines: s.text.split(/\s{2,}|(?<=[.;])\s+(?=[A-Z$>])/).map((l, k): OcrLine => ({ text: l.trim(), score: 1, box: [0, i * 10 + k, 0, 0] })),
  }));
}

const PRICE_RE = /(?:[$€£₹]\s?\d|\d\s?(?:usd|inr|rs\.?)\b|\bfree (?:tier|plan|trial|credits?|quota)\b|\bper (?:month|year|image|minute|request)\b|\/mo\b|\bpricing\b|\bsubscription\b|\bpaid plan\b|\bcredits?\b|\brate limit|\bquota\b)/i;
const INTEGRATION_RE = /\b(?:MCP(?: server)?|API(?: key)?s?|webhooks?|SDK|plugins?|extensions?|AI agents?|sub-?agents?|workflow|automation|n8n|zapier|integration|OAuth)\b/;
const PROMPT_RE = /(?:\bprompt\b\s*[:=]|^\s*(?:act as|you are an?|generate|create an?|write an?)\b.{20,})/i;
const RISK_RE = /\b(?:copyright|licen[cs]e|terms of (?:service|use)|policy|policies|banned|strike|demoneti[sz]|ban|illegal|privacy|trademark|DMCA|fair use|royalt(?:y|ies)|commercial use)\b/i;

export interface KeyLine {
  loc: number;
  text: string;
}

const pick = (segments: readonly Segment[], re: RegExp, max = 40): KeyLine[] =>
  segments.filter((s) => re.test(s.text)).slice(0, max).map((s) => ({ loc: s.start, text: s.text.length > 400 ? `${s.text.slice(0, 399)}…` : s.text }));

export interface KnowledgeFindings {
  tools: ToolMention[];
  links: { loc: number; text: string }[];
  steps: { loc: number; action: string; text: string }[];
  demos: { start: number; end: number; steps: number }[];
  pricing: KeyLine[];
  integrations: KeyLine[];
  prompts: KeyLine[];
  risks: KeyLine[];
  words: number;
}

export function findKnowledge(segments: readonly Segment[]): KnowledgeFindings {
  const frames = textAsFrames(segments);
  const tools = findTools(segments, []);
  const steps = findSteps(segments, frames, tools);
  return {
    tools,
    links: findLinks(segments, []).map((l) => ({ loc: l.t, text: l.text })),
    steps: steps.map((s) => ({ loc: s.t, action: s.action, text: s.text })),
    demos: groupDemonstrations(steps, 3).map((d) => ({ start: d.start, end: d.end, steps: d.steps.length })),
    pricing: pick(segments, PRICE_RE),
    integrations: pick(segments, INTEGRATION_RE),
    prompts: pick(segments, PROMPT_RE, 20),
    risks: pick(segments, RISK_RE),
    words: segments.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0),
  };
}

// ------------------------------------------------------------------------------------------ report

export interface KnowledgeReport {
  title: string;
  kind: SourceKind | 'link';
  origin: string;
  /** How a location number is shown: "0:42", "p. 3", "line 12". */
  locUnit: 'time' | 'page' | 'line';
  facts: [string, string][];
  findings: KnowledgeFindings;
  /** Extracted text, shown (shortened) in the report; full text in content.txt (local only). */
  segments: Segment[];
  notes: string[];
  images?: string[];
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();

export function locLabel(loc: number, unit: KnowledgeReport['locUnit']): string {
  if (unit === 'page') return `p. ${loc}`;
  if (unit === 'line') return `line ${loc}`;
  const s = Math.max(0, Math.floor(loc));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatKnowledgeReport(r: KnowledgeReport, keepExpertNotes?: string): string {
  const L: string[] = [];
  const at = (loc: number) => locLabel(loc, r.locUnit);
  const f = r.findings;
  L.push(`# Knowledge report: ${r.title}`, '');
  L.push('> **Study use only.** Ideas and facts from this source are checked and rewritten before use; nothing is copied into our products (D-058). Findings below are automatic keyword matches; **unverified** until Claude or the owner checks them.', '');
  L.push('| Item | Value |', '|---|---|');
  L.push(`| Kind | ${r.kind} |`, `| Source | ${cell(r.origin)} |`);
  for (const [k, v] of r.facts) L.push(`| ${cell(k)} | ${cell(v)} |`);
  L.push('');
  for (const n of r.notes) L.push(`> ${n}`, '');

  L.push('## 1. Summary (automatic)', '');
  L.push(`- ${f.words} words of text extracted.`);
  L.push(`- Tools named: ${f.tools.length ? f.tools.map((t) => t.tool.name).join(', ') : 'none from the catalog (src/analysis/knowledge.ts)'}.`);
  L.push(`- ${f.steps.length} instruction-like line(s), ${f.demos.length} step-by-step block(s); ${f.links.length} link(s).`);
  L.push(`- ${f.pricing.length} line(s) about pricing/limits, ${f.integrations.length} about APIs/MCP/agents/automation, ${f.prompts.length} prompt-like line(s), ${f.risks.length} about copyright/policy/licences.`, '');

  L.push('## 2. Tools and services', '');
  if (!f.tools.length) L.push('None from the catalog.', '');
  for (const tm of f.tools) {
    L.push(`### ${tm.tool.name} (${tm.tool.category})`, '');
    L.push(`- **What it is:** ${tm.tool.what}`, `- **Cost (general, re-check):** ${tm.tool.cost}`, `- **In this project:** ${tm.tool.ourEquivalent}`);
    for (const s of tm.speech.slice(0, 3)) L.push(`  - ${at(s.t)}: "${s.text.length > 220 ? `${s.text.slice(0, 219)}…` : s.text}"`);
    L.push('');
  }

  const section = (title: string, lines: readonly KeyLine[], empty: string) => {
    L.push(title, '');
    if (!lines.length) L.push(empty, '');
    else {
      for (const l of lines) L.push(`- ${at(l.loc)}: ${l.text}`);
      L.push('');
    }
  };
  section('## 3. APIs, MCP servers, plugins, agents and automation', f.integrations, 'None found.');
  section('## 4. Pricing, free tiers and limits (unverified: check the vendor page)', f.pricing, 'None found.');
  section('## 5. Prompts and settings shown', f.prompts, 'None found.');
  section('## 6. Copyright, licence and platform-policy mentions', f.risks, 'None found. Still check rights before using any idea.');

  L.push('## 7. Steps and workflow (automatic)', '');
  if (!f.steps.length) L.push('No instruction-like lines found.', '');
  else {
    for (const s of f.steps.slice(0, 60)) L.push(`- ${at(s.loc)} **${s.action}**: ${s.text.length > 240 ? `${s.text.slice(0, 239)}…` : s.text}`);
    L.push('');
  }
  if (f.links.length) {
    L.push('## 8. Links', '', ...f.links.slice(0, 60).map((l) => `- ${at(l.loc)}: ${l.text}`), '');
  }
  if (r.images?.length) L.push('## Pictures', '', ...r.images.map((i) => `![${i}](${i})`), '');

  L.push('## Extracted text', '');
  if (!r.segments.length) L.push('No text could be extracted.', '');
  else {
    L.push('<details><summary>Show the extracted text (first 400 paragraphs; full text in content.txt, local only)</summary>', '');
    for (const s of r.segments.slice(0, 400)) L.push(`- \`${at(s.start)}\` ${s.text}`);
    L.push('', '</details>', '');
  }

  L.push(EXPERT_NOTES_HEADING, '');
  L.push(keepExpertNotes?.trim() || 'Not written yet. In Claude Code, ask: "analyse reference <name>" (skill `analyse-reference`). Claude reads this report (and the pictures or page), checks the facts, researches newer or free alternatives, and writes the knowledge-base entries. This section is kept when the analysis is re-run.');
  L.push('');
  return L.join('\n');
}

// ------------------------------------------------------------------------------------------ per kind

export interface IngestResult {
  reportFile: string;
  kind: SourceKind | 'link';
}

function writeReport(outDir: string, r: KnowledgeReport, meta: Record<string, unknown>): string {
  mkdirSync(outDir, { recursive: true });
  const reportFile = path.join(outDir, 'report.md');
  const notes = existsSync(reportFile) ? extractExpertNotes(readFileSync(reportFile, 'utf8')) : undefined;
  writeFileSync(reportFile, formatKnowledgeReport(r, notes), 'utf8');
  writeFileSync(path.join(outDir, 'content.txt'), r.segments.map((s) => s.text).join('\n\n'), 'utf8');
  writeFileSync(path.join(outDir, 'analysis.json'), `${JSON.stringify({ ...meta, kind: r.kind, title: r.title, findings: { ...r.findings, tools: r.findings.tools.map((t) => t.tool.id) } }, null, 1)}\n`, 'utf8');
  return reportFile;
}

export async function analyseAudio(file: string, outDir: string, o: AnalyseOptions): Promise<IngestResult> {
  const info = await probe(file);
  if (!info.audio) throw new Error(`${path.basename(file)} has no audio stream.`);
  mkdirSync(outDir, { recursive: true });
  const wav = path.join(outDir, 'audio-16k.wav');
  await runFfmpeg(['-i', path.resolve(file), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const model = pickModel(o.model);
  o.onProgress(`Speech: Whisper "${model}" on ${info.durationSec.toFixed(0)} s of audio...`);
  const tOut = path.join(outDir, 'transcript.json');
  const raw = await runWorker<{ language: string; languageProbability: number; segments: Segment[] }>(
    ['transcribe', wav, tOut, '--model', model, '--models-dir', WHISPER_MODELS_DIR, ...(o.language ? ['--language', o.language] : [])], tOut);
  rmSync(wav, { force: true });
  const r: KnowledgeReport = {
    title: path.basename(file), kind: 'audio', origin: `references/${path.basename(file)}`, locUnit: 'time',
    facts: [['Length', `${info.durationSec.toFixed(1)} s`], ['Speech', `${raw.language} (${Math.round(raw.languageProbability * 100)}%), Whisper "${model}"`]],
    findings: findKnowledge(raw.segments), segments: raw.segments, notes: [],
  };
  return { reportFile: writeReport(outDir, r, { source: stampOf(file) }), kind: 'audio' };
}

export async function analyseImage(file: string, outDir: string): Promise<IngestResult> {
  mkdirSync(outDir, { recursive: true });
  const req = path.join(outDir, 'ocr-request.json');
  const out = path.join(outDir, 'ocr.json');
  writeFileSync(req, JSON.stringify({ frames: [path.resolve(file)], minScore: 0.5 }), 'utf8');
  const res = await runWorker<{ ocr: Record<string, { lines: OcrLine[] }> }>(['ocr', req, out], out);
  rmSync(req, { force: true });
  rmSync(out, { force: true });
  const lines = Object.values(res.ocr)[0]?.lines ?? [];
  // Rebuild reading order: rows top to bottom, then left to right.
  const sorted = [...lines].sort((a, b) => (Math.abs(a.box[1] - b.box[1]) < 12 ? a.box[0] - b.box[0] : a.box[1] - b.box[1]));
  const segments: Segment[] = sorted.map((l, i) => ({ start: i + 1, end: i + 1, text: l.text }));
  const rel = path.relative(outDir, path.resolve(file)).split(path.sep).join('/');
  const r: KnowledgeReport = {
    title: path.basename(file), kind: 'image', origin: `references/${path.basename(file)}`, locUnit: 'line',
    facts: [['Text lines read', String(lines.length)]],
    findings: findKnowledge(segments), segments,
    notes: ['OCR reads Latin and Chinese script only. Diagrams, charts and UI layout are not understood automatically: Claude looks at the picture (Expert notes).'],
    images: [rel],
  };
  return { reportFile: writeReport(outDir, r, { source: stampOf(file) }), kind: 'image' };
}

export async function analysePdf(file: string, outDir: string, o: Pick<AnalyseOptions, 'onProgress'>): Promise<IngestResult> {
  mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, 'pdf.json');
  const res = await runWorker<{ pages: { page: number; text: string; method: string }[]; pageCount: number; ocrPages: number[]; title: string; author: string }>(
    ['pdf', path.resolve(file), out, '--pages-dir', path.join(outDir, 'pages')], out, (d, t) => { if (d === t) o.onProgress(`  ${t} page(s) read`); });
  rmSync(out, { force: true });
  // PDF text has no blank lines between paragraphs, so every line is its own entry (located by page).
  const segments: Segment[] = res.pages.flatMap((p) =>
    p.text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length > 1).map((text) => ({ start: p.page, end: p.page, text })),
  );
  const r: KnowledgeReport = {
    title: res.title || path.basename(file), kind: 'pdf', origin: `references/${path.basename(file)}`, locUnit: 'page',
    facts: [['Pages', String(res.pageCount)], ['Author (metadata)', res.author || '-'], ['Pages read with OCR (scanned)', res.ocrPages.length ? res.ocrPages.join(', ') : 'none']],
    findings: findKnowledge(segments), segments, notes: [],
  };
  return { reportFile: writeReport(outDir, r, { source: stampOf(file) }), kind: 'pdf' };
}

export function analyseText(file: string, outDir: string): IngestResult {
  const text = readFileSync(file, 'utf8');
  const segments = paragraphs(text, (line) => line + 1);
  const r: KnowledgeReport = {
    title: path.basename(file), kind: 'text', origin: `references/${path.basename(file)}`, locUnit: 'line',
    facts: [['Lines', String(text.split(/\r?\n/).length)]], findings: findKnowledge(segments), segments, notes: [],
  };
  return { reportFile: writeReport(outDir, r, { source: stampOf(file) }), kind: 'text' };
}

// ------------------------------------------------------------------------------------------ links

export interface LinkEntry {
  url: string;
  note: string;
}

/** references/links.txt: one URL per line, optional "# note" after it; blank lines and lines starting with # are ignored. */
export function parseLinks(text: string): LinkEntry[] {
  const out: LinkEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = /^(https?:\/\/\S+)\s*(?:#\s*(.*))?$/i.exec(line);
    if (m?.[1]) out.push({ url: m[1], note: m[2]?.trim() ?? '' });
  }
  return out;
}

export function linkSlug(url: string): string {
  const u = new URL(url);
  const id = u.hostname.includes('youtu') ? (u.searchParams.get('v') ?? u.pathname.split('/').filter(Boolean).pop() ?? '') : u.pathname;
  return `link-${`${u.hostname.replace(/^www\./, '')}-${id}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70)}`;
}

export function linkPlatform(url: string): 'youtube' | 'instagram' | 'web' {
  const h = new URL(url).hostname.toLowerCase();
  if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(h)) return 'youtube';
  if (/(^|\.)instagram\.com$/.test(h)) return 'instagram';
  return 'web';
}

/** Readable text from HTML: drops scripts, styles, navigation and markup. */
export function htmlToText(html: string): { title: string; text: string } {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]?.trim() ?? '';
  const body = html
    .replace(/<(head|script|style|noscript|svg|nav|footer|header|form|title)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|pre|blockquote)>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ');
  const decode = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
  const text = decode(body).split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { title: decode(title), text };
}

type FetchText = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string>; headers?: { get(name: string): string | null } }>;

export async function analyseLink(entry: LinkEntry, outDir: string, fetchFn: FetchText = fetch as unknown as FetchText): Promise<IngestResult> {
  const platform = linkPlatform(entry.url);
  const notes: string[] = [];
  let title = entry.url;
  let text = '';
  const facts: [string, string][] = [['Platform', platform], ...(entry.note ? [['Owner note', entry.note] as [string, string]] : [])];
  if (platform === 'youtube') {
    // Official public oEmbed endpoint: title and channel only. The video itself is never downloaded (D-058).
    const res = await fetchFn(`https://www.youtube.com/oembed?${new URLSearchParams({ url: entry.url, format: 'json' })}`);
    if (res.ok) {
      const j = JSON.parse(await res.text()) as { title?: string; author_name?: string; author_url?: string };
      title = j.title ?? title;
      facts.push(['Channel', `${j.author_name ?? '?'} (${j.author_url ?? ''})`]);
      text = j.title ?? '';
    } else facts.push(['oEmbed', `HTTP ${res.status} (private, removed or not embeddable?)`]);
    notes.push('YouTube videos are not downloaded (D-058). This report has only the public title and channel. Claude reads the public page (description, chapters) when writing Expert notes; to analyse the video frames and speech, the owner can add a file they have the right to use to references/.');
  } else if (platform === 'instagram') {
    notes.push('Instagram pages need a login, so this link cannot be read automatically and nothing is downloaded. Add a screenshot, a screen recording you are allowed to keep, or a short note about the reel to references/.');
  } else {
    const res = await fetchFn(entry.url);
    facts.push(['HTTP', String(res.status)]);
    if (!res.ok) notes.push(`The page could not be read (HTTP ${res.status}).`);
    else {
      const type = res.headers?.get('content-type') ?? '';
      const body = await res.text();
      if (/html/i.test(type) || /<html/i.test(body.slice(0, 2000))) {
        const page = htmlToText(body);
        text = page.text;
        if (page.title) title = page.title;
      } else text = body;
      if (text.length > 300_000) text = text.slice(0, 300_000);
      notes.push('Page read once (no crawling). Pages built by JavaScript may show little text; Claude can open the page when writing Expert notes.');
    }
  }
  const segments = paragraphs(text, (line) => line + 1);
  const r: KnowledgeReport = { title, kind: 'link', origin: entry.url, locUnit: 'line', facts, findings: findKnowledge(segments), segments, notes };
  return { reportFile: writeReport(outDir, r, { url: entry.url, note: entry.note }), kind: 'link' };
}

/** Links in references/links.txt that have no report yet. */
export function pendingLinks(refsDir = REFERENCES_DIR, reportsDir = REPORTS_DIR): LinkEntry[] {
  const f = path.join(refsDir, LINKS_FILE);
  if (!existsSync(f)) return [];
  return parseLinks(readFileSync(f, 'utf8')).filter((l) => !existsSync(path.join(reportsDir, linkSlug(l.url), 'report.md')));
}

// ------------------------------------------------------------------------------------------ dispatch

/** Every file in references/ that the ingester understands (top level only). */
export function listReferenceFiles(dir = REFERENCES_DIR): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && kindOf(e.name) !== null)
    .map((e) => path.join(dir, e.name))
    .sort();
}

/** Analyse one file of any supported kind into references/reports/<name>/. */
export async function ingestFile(file: string, o: AnalyseOptions): Promise<IngestResult> {
  const kind = kindOf(file);
  const outDir = reportDirFor(file);
  o.onProgress(`${path.basename(file)} (${kind ?? 'unsupported'})`);
  switch (kind) {
    case 'video':
      return { reportFile: (await analyseReference(file, o)).reportFile, kind };
    case 'audio':
      return analyseAudio(file, outDir, o);
    case 'image':
      return analyseImage(file, outDir);
    case 'pdf':
      return analysePdf(file, outDir, o);
    case 'text':
      return analyseText(file, outDir);
    default:
      throw new Error(`${path.basename(file)}: unsupported file type. Supported: video, audio, image, PDF, .md/.txt, and links in references/${LINKS_FILE}.`);
  }
}

/** Read every link in references/links.txt that has no report yet. */
export async function ingestPendingLinks(o: Pick<AnalyseOptions, 'onProgress'>, force = false): Promise<IngestResult[]> {
  const f = path.join(REFERENCES_DIR, LINKS_FILE);
  const links = force && existsSync(f) ? parseLinks(readFileSync(f, 'utf8')) : pendingLinks();
  const out: IngestResult[] = [];
  for (const l of links) {
    o.onProgress(`Link: ${l.url}`);
    const outDir = path.join(REPORTS_DIR, linkSlug(l.url));
    try {
      out.push(await analyseLink(l, outDir));
    } catch (err) {
      // Write a short report so the watcher does not retry every poll; refs-analyse --force tries again.
      mkdirSync(outDir, { recursive: true });
      writeFileSync(path.join(outDir, 'report.md'), `# Knowledge report: ${l.url}\n\nCould not read this link: ${(err as Error).message}\n\nRetry with \`npm.cmd run creator -- refs-analyse --force\`.\n`, 'utf8');
      o.onProgress(`  FAILED: ${(err as Error).message}`);
    }
  }
  return out;
}
