import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { REPO_ROOT } from '../core/paths.js';

/**
 * Persistent knowledge base (D-071): one Git-tracked JSON file (knowledge/kb.json) plus generated Markdown views,
 * so ideas, technologies, experiments, costs and results survive across Claude sessions and accounts.
 * Entries are added by the owner or by Claude after analysing a reference (skill analyse-reference) or a test.
 * Near-duplicates are detected on add and can be merged; nothing is ever deleted (merged entries stay as pointers).
 */

export const KB_DIR = path.join(REPO_ROOT, 'knowledge');
export const KB_FILE = path.join(KB_DIR, 'kb.json');

export const KB_TYPES = ['idea', 'opportunity', 'technology', 'workflow', 'improvement', 'experiment', 'test', 'cost'] as const;
export const KB_STATUSES = ['new', 'evaluating', 'approved', 'in-progress', 'implemented', 'parked', 'rejected', 'failed'] as const;
/** Business modules (docs/BACKLOG.md B-4). "platform" = shared engine; "youtube"/"instagram" = channel work. */
export const KB_BUSINESSES = ['platform', 'youtube', 'instagram', 'news', 'ebook', 'stickers', 'print-on-demand', 'templates', 'affiliate', 'social-marketing', 'other'] as const;

export const kbItemSchema = z.object({
  id: z.string().regex(/^KB-\d{4}$/),
  type: z.enum(KB_TYPES),
  title: z.string().min(3).max(140),
  summary: z.string().min(1),
  details: z.string().optional(),
  status: z.enum(KB_STATUSES),
  business: z.enum(KB_BUSINESSES),
  tags: z.array(z.string()),
  /** Evidence: report paths with timestamps/pages, URLs, decision ids (D-0xx), test names. */
  sources: z.array(z.string()),
  related: z.array(z.string()),
  /** Known cost / free-tier limit, or "0". */
  cost: z.string().optional(),
  /** true when not yet checked against official docs or a test. */
  unverified: z.boolean(),
  createdAt: z.iso.date(),
  updatedAt: z.iso.date(),
  /** Set when this entry was merged into another one. */
  mergedInto: z.string().optional(),
});
export type KbItem = z.infer<typeof kbItemSchema>;

export const kbSchema = z.object({ schemaVersion: z.literal(1), items: z.array(kbItemSchema) });
export type Kb = z.infer<typeof kbSchema>;

export type KbInput = Omit<KbItem, 'id' | 'createdAt' | 'updatedAt' | 'status' | 'business' | 'tags' | 'sources' | 'related' | 'unverified'> &
  Partial<Pick<KbItem, 'status' | 'business' | 'tags' | 'sources' | 'related' | 'unverified'>>;

const today = () => new Date().toISOString().slice(0, 10);

export function loadKb(file = KB_FILE): Kb {
  if (!existsSync(file)) return { schemaVersion: 1, items: [] };
  return kbSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
}

export function saveKb(kb: Kb, file = KB_FILE): void {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(kbSchema.parse(kb), null, 2)}\n`, 'utf8');
}

const STOP = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'from', 'is', 'are', 'how', 'use', 'using', 'via', 'our', 'your', 'new', 'into', 'as', 'at']);
const words = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w)));

/** 0..1 similarity of two entries: title words (weight 0.7) and tags (0.3). */
export function similarity(a: Pick<KbItem, 'title' | 'tags'>, b: Pick<KbItem, 'title' | 'tags'>): number {
  const j = (x: Set<string>, y: Set<string>) => {
    if (!x.size && !y.size) return 0;
    let c = 0;
    for (const w of x) if (y.has(w)) c++;
    return c / (x.size + y.size - c);
  };
  const tagsA = new Set(a.tags.map((t) => t.toLowerCase()));
  const tagsB = new Set(b.tags.map((t) => t.toLowerCase()));
  return 0.7 * j(words(a.title), words(b.title)) + 0.3 * j(tagsA, tagsB);
}

export const DUPLICATE_THRESHOLD = 0.45;

/** Live (not merged) entries that look like the candidate, most similar first. */
export function findDuplicates(kb: Kb, candidate: Pick<KbItem, 'title' | 'tags'> & { id?: string }, threshold = DUPLICATE_THRESHOLD): { item: KbItem; score: number }[] {
  return kb.items
    .filter((i) => !i.mergedInto && i.id !== candidate.id)
    .map((item) => ({ item, score: similarity(item, candidate) }))
    .filter((x) => x.score >= threshold)
    .sort((a, b) => b.score - a.score);
}

export function nextId(kb: Kb): string {
  const n = kb.items.reduce((m, i) => Math.max(m, Number(i.id.slice(3))), 0) + 1;
  return `KB-${String(n).padStart(4, '0')}`;
}

/** Add an entry. Returns the duplicates instead of adding when there are any, unless `force`. */
export function addItem(kb: Kb, input: KbInput, force = false): { added?: KbItem; duplicates: { item: KbItem; score: number }[] } {
  const draft = { tags: [], ...input };
  const duplicates = findDuplicates(kb, draft);
  if (duplicates.length && !force) return { duplicates };
  const item = kbItemSchema.parse({
    status: 'new', business: 'platform', sources: [], related: [], unverified: true, ...input,
    tags: [...new Set((input.tags ?? []).map((t) => t.toLowerCase()))],
    id: nextId(kb), createdAt: today(), updatedAt: today(),
  });
  kb.items.push(item);
  return { added: item, duplicates };
}

/** Merge `dropId` into `keepId`: sources, tags, related and details are combined; the dropped entry points to the kept one. */
export function mergeItems(kb: Kb, keepId: string, dropId: string): KbItem {
  const keep = kb.items.find((i) => i.id === keepId);
  const drop = kb.items.find((i) => i.id === dropId);
  if (!keep || !drop) throw new Error(`Unknown id: ${!keep ? keepId : dropId}`);
  if (keep === drop || drop.mergedInto) throw new Error(`${dropId} cannot be merged (same entry or already merged).`);
  keep.sources = [...new Set([...keep.sources, ...drop.sources])];
  keep.tags = [...new Set([...keep.tags, ...drop.tags])];
  keep.related = [...new Set([...keep.related, ...drop.related])].filter((r) => r !== keep.id && r !== drop.id);
  if (drop.details || drop.summary !== keep.summary) keep.details = [keep.details, `Merged from ${drop.id} (${drop.title}): ${drop.summary}${drop.details ? `\n${drop.details}` : ''}`].filter(Boolean).join('\n\n');
  keep.unverified = keep.unverified && drop.unverified;
  keep.updatedAt = today();
  drop.mergedInto = keep.id;
  drop.updatedAt = today();
  return keep;
}

export function updateItem(kb: Kb, id: string, patch: Partial<Pick<KbItem, 'status' | 'summary' | 'details' | 'cost' | 'unverified' | 'business'>> & { addSources?: string[]; addTags?: string[]; addRelated?: string[] }): KbItem {
  const item = kb.items.find((i) => i.id === id);
  if (!item) throw new Error(`Unknown id: ${id}`);
  const { addSources, addTags, addRelated, ...rest } = patch;
  Object.assign(item, rest);
  if (addSources) item.sources = [...new Set([...item.sources, ...addSources])];
  if (addTags) item.tags = [...new Set([...item.tags, ...addTags.map((t) => t.toLowerCase())])];
  if (addRelated) item.related = [...new Set([...item.related, ...addRelated])];
  item.updatedAt = today();
  kbItemSchema.parse(item);
  return item;
}

// ------------------------------------------------------------------------------------------ Markdown views

const VIEW: Record<(typeof KB_TYPES)[number], { file: string; title: string }> = {
  idea: { file: 'ideas.md', title: 'Ideas' },
  opportunity: { file: 'opportunities.md', title: 'Business opportunities' },
  technology: { file: 'technologies.md', title: 'Technologies and tool comparisons' },
  workflow: { file: 'workflows.md', title: 'Automation workflows' },
  improvement: { file: 'improvements.md', title: 'Improvements (implemented and pending)' },
  experiment: { file: 'experiments.md', title: 'Experiments (including failed ones)' },
  test: { file: 'test-results.md', title: 'Test results' },
  cost: { file: 'costs.md', title: 'Costs and actual performance' },
};

const STATUS_ORDER: Record<string, number> = { 'in-progress': 0, approved: 1, evaluating: 2, new: 3, implemented: 4, parked: 5, failed: 6, rejected: 7 };
const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

function itemBlock(i: KbItem): string[] {
  return [
    `### ${i.id} ${i.title}`,
    '',
    `**Status:** ${i.status} · **Business:** ${i.business}${i.unverified ? ' · **unverified**' : ''}${i.cost ? ` · **Cost:** ${i.cost}` : ''}${i.tags.length ? ` · Tags: ${i.tags.join(', ')}` : ''}`,
    '',
    i.summary,
    ...(i.details ? ['', i.details] : []),
    ...(i.sources.length ? ['', `Sources: ${i.sources.join('; ')}`] : []),
    ...(i.related.length ? ['', `Related: ${i.related.join(', ')}`] : []),
    '',
  ];
}

/** Markdown files in knowledge/: README.md (index) and one view per type. Returns file name -> content. */
export function renderViews(kb: Kb): Record<string, string> {
  const live = kb.items.filter((i) => !i.mergedInto);
  const out: Record<string, string> = {};
  for (const type of KB_TYPES) {
    const items = live.filter((i) => i.type === type).sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) || a.id.localeCompare(b.id));
    out[VIEW[type].file] = [`# ${VIEW[type].title}`, '', '_Generated from knowledge/kb.json by `creator kb-render`. Do not edit by hand; use the kb-* commands._', '', ...(items.length ? items.flatMap(itemBlock) : ['None yet.', ''])].join('\n');
  }
  const pending = live.filter((i) => ['new', 'evaluating', 'approved', 'in-progress'].includes(i.status));
  out['README.md'] = [
    '# Knowledge base',
    '',
    'Permanent, Git-tracked memory of this project (D-071). Source of truth: `kb.json`. The Markdown files are generated views.',
    '',
    '- Add: `npm.cmd run creator -- kb-add --type idea --title "..." --summary "..." [--business youtube] [--tags a,b] [--source "..."]`, or `kb-add --file entries.json` (Claude uses this after analysing a reference).',
    '- Find: `kb-list [--type idea] [--status new] [--business ebook] [--search text]`; duplicates: `kb-dupes`; merge: `kb-merge KB-0001 KB-0007`.',
    '- Change status: `kb-set KB-0001 --status approved`.',
    '',
    '| Type | Entries | View |',
    '|---|---|---|',
    ...KB_TYPES.map((t) => `| ${t} | ${live.filter((i) => i.type === t).length} | [${VIEW[t].file}](${VIEW[t].file}) |`),
    '',
    `## Open items (${pending.length})`,
    '',
    '| ID | Type | Business | Status | Title |',
    '|---|---|---|---|---|',
    ...pending.sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9)).map((i) => `| ${i.id} | ${i.type} | ${i.business} | ${i.status} | ${esc(i.title)} |`),
    '',
    `Merged entries: ${kb.items.length - live.length}. Total: ${kb.items.length}.`,
    '',
  ].join('\n');
  return out;
}

export function writeViews(kb: Kb, dir = KB_DIR): string[] {
  mkdirSync(dir, { recursive: true });
  const views = renderViews(kb);
  for (const [name, content] of Object.entries(views)) writeFileSync(path.join(dir, name), content, 'utf8');
  return Object.keys(views);
}
