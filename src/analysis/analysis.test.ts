import { describe, expect, it } from 'vitest';
import {
  buildSections,
  deriveRequirements,
  findCodeFrames,
  findCommands,
  findLinks,
  findPersistentText,
  ocrLikelyReadable,
  findSteps,
  findTools,
  fmtTime,
  groupDemonstrations,
  measurePacing,
  type FrameRecord,
  type Segment,
} from './analyse.js';
import { dedupeFrames, frameFilter, hamming, parseFrameMetadata, pickInterval, textSimilarity } from './frames.js';
import { TOOLS, toolPattern } from './knowledge.js';
import { pickModel, scaledSize, slugFor } from './references.js';
import { extractExpertNotes, formatReport, type ReportData } from './report.js';

const frame = (t: number, lines: string[], extra: Partial<FrameRecord> = {}): FrameRecord => ({
  file: `f${String(Math.round(t * 10)).padStart(5, '0')}.jpg`,
  t,
  sceneCut: false,
  sceneScore: 0,
  hash: '0000000000000000',
  lines: lines.map((text, i) => ({ text, score: 0.9, box: [100, 1300 + i * 60, 900, 1350 + i * 60] })),
  text: lines.join(' | '),
  ...extra,
});

describe('frame selection', () => {
  it('parses FFmpeg metadata blocks and marks scene cuts', () => {
    const txt = 'frame:0    pts:0       pts_time:0\nlavfi.scene_score=0.000000\nframe:1    pts:51200   pts_time:2.002\nlavfi.scene_score=0.012\nframe:2    pts:90000   pts_time:3.52\nlavfi.scene_score=0.640000\n';
    const f = parseFrameMetadata(txt, 0.3);
    expect(f.map((x) => [x.file, x.t, x.sceneCut])).toEqual([
      ['f00001.jpg', 0, false],
      ['f00002.jpg', 2.002, false],
      ['f00003.jpg', 3.52, true],
    ]);
  });

  it('uses scene changes plus a safety interval, with the expression quoted', () => {
    const g = frameFilter({ sceneThreshold: 0.25, intervalSec: 4, minGapSec: 0.5, maxSide: 1280 });
    expect(g).toContain("select='isnan(prev_selected_t)+gt(scene,0.25)*gte(t-prev_selected_t,0.5)+gte(t-prev_selected_t,4)'");
    expect(g).toContain('metadata=mode=print:file=frames.txt');
    expect(pickInterval(30)).toBe(2);
    expect(pickInterval(3600)).toBe(20);
  });

  it('keeps frames whose picture is similar but whose text changed', () => {
    const a = frame(0, ['npm run']);
    const b = frame(2, ['npm run']); // same picture, same text -> dropped
    const c = frame(4, ['npm run build --watch']); // same picture hash, new text -> kept
    const d = frame(6, ['npm run build --watch'], { sceneCut: true }); // scene cut -> always kept
    const { kept, dropped } = dedupeFrames([a, b, c, d]);
    expect(kept.map((f) => f.t)).toEqual([0, 4, 6]);
    expect(dropped[0]?.sameAs).toBe(a.file);
    expect(hamming('ff', '0f')).toBe(4);
    expect(textSimilarity('a b c', 'a b c')).toBe(1);
  });
});

describe('findings', () => {
  const segments: Segment[] = [
    { start: 0.4, end: 3, text: 'Stop editing like this.' },
    { start: 3, end: 6, text: 'First open CapCut and click Auto captions.' },
    { start: 6, end: 9, text: 'Then select the text and change the font.' },
    { start: 60, end: 63, text: 'Now export it, and I made the voice with ElevenLabs.' },
    { start: 64, end: 66, text: 'Let me resolve this premiere of my channel.' },
  ];
  const frames = [
    frame(0, ['STOP EDITING']),
    frame(3, ['CapCut', 'Auto captions', 'Export'], { sceneCut: true }),
    frame(6, ['Font', 'Style'], { sceneCut: true }),
    frame(20, ['PS C:\\Users\\me> npm install remotion', 'visit capcut.com/tools']),
    frame(30, ['import { a } from "b";', 'const x = f(1);', 'export default x;', 'return x;']),
  ];

  it('finds tools in speech and on screen, without common-word false matches', () => {
    const tools = findTools(segments, frames);
    const names = tools.map((t) => t.tool.id);
    expect(names).toContain('capcut');
    expect(names).toContain('elevenlabs');
    expect(names).not.toContain('davinci'); // "resolve"
    expect(names).not.toContain('premiere'); // "premiere of my channel"
    expect(tools.find((t) => t.tool.id === 'capcut')!.screen.length).toBeGreaterThan(0);
    for (const t of TOOLS) expect(() => toolPattern(t)).not.toThrow();
  });

  it('reads commands, code and links from on-screen text', () => {
    expect(findCommands(frames).map((c) => c.text)).toEqual(['npm install remotion']);
    expect(findCodeFrames(frames)).toHaveLength(1);
    expect(findLinks(segments, frames).map((l) => l.text)).toEqual(['capcut.com/tools']);
  });

  it('turns spoken instructions into steps and demonstrations', () => {
    const tools = findTools(segments, frames);
    const steps = findSteps(segments, frames, tools);
    expect(steps.map((s) => s.action)).toEqual(['open', 'select', 'export']);
    expect(steps[0]!.uiLabels).toContain('Auto captions');
    expect(steps[0]!.tools).toContain('CapCut');
    const demos = groupDemonstrations(steps);
    expect(demos).toHaveLength(1);
    expect(demos[0]!.steps).toHaveLength(2);
  });

  it('measures pacing and detects burned-in captions', () => {
    const capFrames = [frame(0, ['STOP EDITING']), frame(1, ['LIKE THIS'], { sceneCut: true }), frame(2, ['OPEN CAPCUT'], { sceneCut: true })];
    const p = measurePacing(capFrames, segments.slice(0, 2), 30, 1920);
    expect(p.shots).toBe(3);
    expect(p.avgShotSec).toBe(10);
    expect(p.firstSpeechSec).toBe(0.4);
    expect(p.burnedInCaptionsLikely).toBe(true);
    const reqs = deriveRequirements(p, findTools(segments, frames), findCommands(frames), [], 'short');
    expect(reqs.map((r) => r.area)).toEqual(expect.arrayContaining(['Pacing', 'Hook', 'Captions', 'Tool', 'Commands', 'Rights']));
    expect(reqs[0]!.id).toBe('REQ-01');
  });

  it('detects captions by position when the OCR cannot read the script, and finds watermarks', () => {
    const garbled = ['inuunnnay', 'nenlcuneg', 'CRUIaCUaR', 'bnesinjel', 'nayieluuc', 'nauTwilaa'].map((text, i) =>
      frame(i * 2, [text, 'FRESHSTORY']),
    );
    // all lines sit at y 1300-1410 of 1920 (caption band); text changes every frame
    const p = measurePacing(garbled, [{ start: 0, end: 12, text: 'เทียนที่กำลังละลาย' }], 12, 1920);
    expect(p.burnedInCaptionsLikely).toBe(true);
    expect(ocrLikelyReadable('th')).toBe(false);
    expect(ocrLikelyReadable('en')).toBe(true);
    expect(findPersistentText(garbled).map((x) => x.text)).toEqual(['FRESHSTORY']);
  });

  it('builds sections at scene cuts with a minimum length', () => {
    const s = buildSections(frames, segments, 70, 10);
    expect(s.map((x) => x.start)).toEqual([0]); // cuts at 3 s and 6 s are closer than 10 s
    expect(buildSections(frames, segments, 70, 2).map((x) => x.start)).toEqual([0, 3, 6]);
  });
});

describe('report and helpers', () => {
  it('formats times, slugs, frame size and model choice', () => {
    expect(fmtTime(75)).toBe('1:15');
    expect(fmtTime(3725)).toBe('1:02:05');
    expect(slugFor('My Video (Final) #2.MP4')).toBe('my-video-final-2');
    expect(scaledSize(1080, 1920, 1280)).toEqual({ width: 720, height: 1280 });
    expect(scaledSize(1920, 1080, 1280)).toEqual({ width: 1280, height: 720 });
    expect(pickModel('auto', 4 * 1024 ** 3)).toBe('small');
    expect(pickModel('auto', 1024 ** 3)).toBe('base');
    expect(pickModel('base')).toBe('base');
  });

  it('writes a report and keeps expert notes on re-run', () => {
    const frames = [frame(0, ['Hello'])];
    const pacing = measurePacing(frames, [], 10, 1280);
    const data: ReportData = {
      sourceName: 'clip.mp4', analysedAt: '2026-12-07T00:00:00Z', durationSec: 10, width: 1080, height: 1920, fps: 30, sizeBytes: 1024,
      format: 'short', transcript: null, frames,
      frameStats: { candidates: 1, sceneCuts: 0, kept: 1, droppedDuplicates: 0, intervalSec: 2, sceneThreshold: 0.3 },
      pacing, tools: [], commands: [], code: [], links: [], steps: [], demos: [], sections: buildSections(frames, [], 10),
      requirements: deriveRequirements(pacing, [], [], [], 'short'), ocrReadable: false, persistentText: [{ text: 'HANDLE', frames: 5, firstT: 0 }], toolVersions: { 'faster-whisper': '1.2.1' },
    };
    const first = formatReport(data);
    expect(first).toContain('# Reference analysis: clip.mp4');
    expect(first).toContain('Study use only');
    expect(first).toContain('On-screen text is not reliable');
    expect(first).toContain('`HANDLE` in 5 frames');
    expect(extractExpertNotes(first)).toBeUndefined();
    const edited = `${first.trimEnd().replace(/Not written yet\.[^\n]*$/, '')}My notes about the hook.\n`;
    expect(extractExpertNotes(edited)).toBe('My notes about the hook.');
    expect(formatReport(data, extractExpertNotes(edited))).toContain('My notes about the hook.');
  });
});
