import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyseLink, analyseText, findKnowledge, formatKnowledgeReport, htmlToText, kindOf, linkPlatform, linkSlug, locLabel, paragraphs, parseLinks } from './ingest.js';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'ingest-'));

describe('knowledge ingestion', () => {
  it('recognises source kinds and skips README/links files', () => {
    expect(kindOf('a/clip.MP4')).toBe('video');
    expect(kindOf('voice.m4a')).toBe('audio');
    expect(kindOf('shot.PNG')).toBe('image');
    expect(kindOf('guide.pdf')).toBe('pdf');
    expect(kindOf('notes.md')).toBe('text');
    expect(kindOf('README.md')).toBeNull();
    expect(kindOf('links.txt')).toBeNull();
    expect(kindOf('archive.zip')).toBeNull();
  });

  it('splits text into located paragraphs and finds tools, pricing, integrations, prompts and risks', () => {
    const text = [
      '# Sticker business with AI',
      '',
      'Open Canva and click Create design.',
      'Then export the PNG.',
      '',
      'Midjourney costs $10 per month; the free tier has 25 credits.',
      '',
      'Connect the Etsy API with an n8n workflow and an MCP server.',
      '',
      'Prompt: cute cat sticker, white border, vector style',
      '',
      'Check the licence: commercial use of AI art may break copyright rules.',
    ].join('\n');
    const segs = paragraphs(text, (line) => line + 1);
    expect(segs[1]).toMatchObject({ start: 3, text: 'Open Canva and click Create design. Then export the PNG.' });
    const k = findKnowledge(segs);
    expect(k.tools.map((t) => t.tool.id)).toEqual(expect.arrayContaining(['canva', 'midjourney', 'n8n']));
    expect(k.pricing.map((p) => p.loc)).toEqual([6]);
    expect(k.integrations.map((p) => p.loc)).toEqual([8]);
    expect(k.prompts.map((p) => p.loc)).toEqual([10]);
    expect(k.risks.map((p) => p.loc)).toEqual([12]);
    expect(k.steps[0]?.action).toBe('open');
  });

  it('writes a text report and keeps expert notes', () => {
    const dir = tmp();
    const src = path.join(dir, 'idea.md');
    writeFileSync(src, 'Use OBS to record.\n\nFree, open source.\n', 'utf8');
    const out = path.join(dir, 'report');
    const { reportFile } = analyseText(src, out);
    const first = readFileSync(reportFile, 'utf8');
    expect(first).toContain('# Knowledge report: idea.md');
    expect(first).toContain('OBS Studio');
    writeFileSync(reportFile, first.replace(/Not written yet\.[^\n]*/, 'Checked: OBS 31 is current.'), 'utf8');
    analyseText(src, out);
    expect(readFileSync(reportFile, 'utf8')).toContain('Checked: OBS 31 is current.');
    expect(readFileSync(path.join(out, 'content.txt'), 'utf8')).toContain('Use OBS to record.');
  });

  it('parses links.txt and classifies platforms', () => {
    const links = parseLinks('# my links\nhttps://www.youtube.com/watch?v=abc123  # editing idea\n\nnot a link\nhttps://example.com/post\n');
    expect(links).toEqual([{ url: 'https://www.youtube.com/watch?v=abc123', note: 'editing idea' }, { url: 'https://example.com/post', note: '' }]);
    expect(linkSlug('https://www.youtube.com/watch?v=abc123')).toBe('link-youtube-com-abc123');
    expect(linkSlug('https://youtu.be/abc123')).toBe('link-youtu-be-abc123');
    expect(linkPlatform('https://www.instagram.com/reel/x/')).toBe('instagram');
    expect(linkPlatform('https://m.youtube.com/shorts/x')).toBe('youtube');
    expect(linkPlatform('https://blog.example.org/')).toBe('web');
  });

  it('extracts readable text from HTML', () => {
    const { title, text } = htmlToText('<html><head><title>Tips &amp; tricks</title><style>p{}</style></head><body><nav>menu</nav><h1>Title</h1><p>First&nbsp;para.</p><script>x()</script><p>Second &#39;quoted&#39;.</p></body></html>');
    expect(title).toBe('Tips & tricks');
    expect(text).toBe("Title\n\nFirst para.\n\nSecond 'quoted'.");
  });

  it('reads links without downloading videos: YouTube via oEmbed, Instagram not at all, web pages once', async () => {
    const calls: string[] = [];
    const fake = async (url: string) => {
      calls.push(url);
      if (url.startsWith('https://www.youtube.com/oembed')) return { ok: true, status: 200, text: async () => JSON.stringify({ title: 'Edit faster', author_name: 'Some Channel' }) };
      return { ok: true, status: 200, text: async () => '<html><title>Guide</title><p>Use Remotion and FFmpeg.</p></html>', headers: { get: () => 'text/html' } };
    };
    const yt = await analyseLink({ url: 'https://www.youtube.com/watch?v=abc', note: '' }, path.join(tmp(), 'yt'), fake);
    expect(readFileSync(yt.reportFile, 'utf8')).toContain('Edit faster');
    const ig = await analyseLink({ url: 'https://www.instagram.com/reel/xyz/', note: 'sticker idea' }, path.join(tmp(), 'ig'), fake);
    expect(readFileSync(ig.reportFile, 'utf8')).toContain('need a login');
    const web = await analyseLink({ url: 'https://example.com/guide', note: '' }, path.join(tmp(), 'web'), fake);
    expect(readFileSync(web.reportFile, 'utf8')).toContain('Remotion');
    expect(calls).toEqual([expect.stringContaining('oembed'), 'https://example.com/guide']);
  });

  it('labels locations by unit and formats an empty report', () => {
    expect(locLabel(75, 'time')).toBe('1:15');
    expect(locLabel(3, 'page')).toBe('p. 3');
    expect(locLabel(12, 'line')).toBe('line 12');
    const md = formatKnowledgeReport({ title: 't', kind: 'image', origin: 'o', locUnit: 'line', facts: [], findings: findKnowledge([]), segments: [], notes: [] });
    expect(md).toContain('No text could be extracted.');
  });
});
