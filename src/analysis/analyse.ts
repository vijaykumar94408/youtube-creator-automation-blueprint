import { TOOLS, toolPattern, type ToolInfo } from './knowledge.js';

/**
 * Turns the raw transcript + per-frame OCR into structured findings (D-069): tools, commands, code on screen,
 * links, step-by-step demonstrations, sections, pacing numbers and implementation requirements.
 * Pure functions (no files, no processes) so they are unit-tested. All findings are heuristics: the report
 * says so, and a human or Claude (analyse-reference skill) confirms them against the frames.
 */

export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface OcrLine {
  text: string;
  score: number;
  /** x0, y0, x1, y1 in frame pixels. */
  box: [number, number, number, number];
}

export interface FrameRecord {
  file: string;
  t: number;
  sceneCut: boolean;
  sceneScore: number;
  hash: string | null;
  lines: OcrLine[];
  /** All OCR lines joined with " | ". */
  text: string;
}

export interface Transcript {
  language: string;
  languageProbability: number;
  model: string;
  segments: Segment[];
}

export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The kept frame shown at time t (the last frame at or before t). */
export function frameAt(frames: readonly FrameRecord[], t: number): FrameRecord | undefined {
  let best: FrameRecord | undefined;
  for (const f of frames) {
    if (f.t <= t + 0.25) best = f;
    else break;
  }
  return best ?? frames[0];
}

// ---------------------------------------------------------------------------------------------- tools

export interface ToolMention {
  tool: ToolInfo;
  speech: { t: number; text: string }[];
  screen: { t: number; file: string; text: string }[];
  firstT: number;
}

export function findTools(segments: readonly Segment[], frames: readonly FrameRecord[], catalog: readonly ToolInfo[] = TOOLS): ToolMention[] {
  const out: ToolMention[] = [];
  for (const tool of catalog) {
    const re = toolPattern(tool);
    const test = (s: string) => {
      re.lastIndex = 0;
      return re.test(s);
    };
    const speech = segments.filter((s) => test(s.text)).map((s) => ({ t: s.start, text: s.text }));
    const screen: ToolMention['screen'] = [];
    let lastLine = '';
    for (const f of frames) {
      const line = f.lines.find((l) => test(l.text));
      if (line && norm(line.text) !== lastLine) {
        screen.push({ t: f.t, file: f.file, text: line.text });
        lastLine = norm(line.text);
      }
    }
    if (speech.length || screen.length) out.push({ tool, speech, screen, firstT: Math.min(speech[0]?.t ?? Infinity, screen[0]?.t ?? Infinity) });
  }
  return out.sort((a, b) => b.speech.length + b.screen.length - (a.speech.length + a.screen.length) || a.firstT - b.firstT);
}

// ---------------------------------------------------------------------------------------------- commands, code, links

const CLI = 'npm|npx|pnpm|yarn|pip3?|python3?|py|node|git|gh|ffmpeg|ffprobe|winget|choco|scoop|docker|curl|wget|cd|mkdir|code|brew|apt(?:-get)?|uv|ollama|whisper|remotion|claude|set-executionpolicy';
const COMMAND_RE = new RegExp(`^(?:PS [A-Za-z]:[^>]*>\\s*|\\$\\s+|>\\s*|C:\\\\[^>]*>\\s*)?((?:${CLI})\\s+\\S.*)$`, 'i');

export interface Finding {
  t: number;
  file: string;
  text: string;
}

/** Shell commands visible on screen (OCR), first time each one appears. */
export function findCommands(frames: readonly FrameRecord[]): Finding[] {
  const seen = new Set<string>();
  const out: Finding[] = [];
  for (const f of frames) {
    for (const l of f.lines) {
      const m = COMMAND_RE.exec(l.text.trim());
      if (!m?.[1]) continue;
      const cmd = m[1].trim();
      if (cmd.split(/\s+/).length < 2 || seen.has(norm(cmd))) continue;
      seen.add(norm(cmd));
      out.push({ t: f.t, file: f.file, text: cmd });
    }
  }
  return out;
}

const CODE_LINE = /[{};]\s*$|=>|\w\(.*\)|^\s*(import|from|const|let|var|def|class|function|return|export|async|await|if|for)\b/;

/** Frames that show source code (at least 3 code-like OCR lines). */
export function findCodeFrames(frames: readonly FrameRecord[]): (Finding & { lines: string[] })[] {
  return frames
    .map((f) => ({ f, code: f.lines.map((l) => l.text).filter((s) => CODE_LINE.test(s)) }))
    .filter(({ code }) => code.length >= 3)
    .map(({ f, code }) => ({ t: f.t, file: f.file, text: code.join('\n'), lines: code }));
}

const URL_RE = /\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|org|io|ai|dev|net|app|co|in|so|gg|tv|me|ly|xyz|tech)(?:\/[^\s|,)]*)?/gi;

export function findLinks(segments: readonly Segment[], frames: readonly FrameRecord[]): (Finding & { source: 'speech' | 'screen' })[] {
  const seen = new Set<string>();
  const out: (Finding & { source: 'speech' | 'screen' })[] = [];
  const add = (t: number, file: string, text: string, source: 'speech' | 'screen') => {
    for (const m of text.matchAll(URL_RE)) {
      const url = m[0].replace(/[.]+$/, '');
      if (/^\d+(\.\d+)+$/.test(url) || seen.has(url.toLowerCase())) continue;
      seen.add(url.toLowerCase());
      out.push({ t, file, text: url, source });
    }
  };
  for (const f of frames) for (const l of f.lines) add(f.t, f.file, l.text, 'screen');
  for (const s of segments) add(s.start, '', s.text, 'speech');
  return out.sort((a, b) => a.t - b.t);
}

// ---------------------------------------------------------------------------------------------- demonstrations

const ACTION_RE =
  /\b(click|tap|open|select|choose|drag|drop|type|paste|copy|press|go to|navigate|install|download|run|upload|export|import|create|add|set|enable|turn on|change|adjust|apply|save|render|generate|prompt|write|enter|connect|sign in|log in|search|crop|trim|cut|split|duplicate|record)\b/i;

export interface Step {
  t: number;
  text: string;
  action: string;
  frame?: string;
  /** Short on-screen labels near this moment (likely buttons/menus). */
  uiLabels: string[];
  tools: string[];
}

/** Spoken instructions ("click Export", "now open settings") linked to the frame on screen at that moment. */
export function findSteps(segments: readonly Segment[], frames: readonly FrameRecord[], tools: readonly ToolMention[]): Step[] {
  const steps: Step[] = [];
  for (const s of segments) {
    const m = ACTION_RE.exec(s.text);
    if (!m) continue;
    const f = frameAt(frames, s.start + 0.5);
    const uiLabels = (f?.lines ?? [])
      .map((l) => l.text.trim())
      .filter((t) => t.length >= 2 && t.split(/\s+/).length <= 3 && /\p{L}/u.test(t))
      .slice(0, 8);
    const toolNames = tools
      .filter((tm) => tm.speech.some((x) => Math.abs(x.t - s.start) < 0.01) || tm.screen.some((x) => f && x.file === f.file))
      .map((tm) => tm.tool.name);
    steps.push({ t: s.start, text: s.text, action: m[1]!.toLowerCase(), ...(f ? { frame: f.file } : {}), uiLabels, tools: toolNames });
  }
  return steps;
}

export interface Demonstration {
  start: number;
  end: number;
  steps: Step[];
  tools: string[];
}

/** Steps closer than `gapSec` to each other form one demonstration (a worked example). */
export function groupDemonstrations(steps: readonly Step[], gapSec = 25, minSteps = 2): Demonstration[] {
  const groups: Step[][] = [];
  for (const s of steps) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    if (g && last && s.t - last.t <= gapSec) g.push(s);
    else groups.push([s]);
  }
  return groups
    .filter((g) => g.length >= minSteps)
    .map((g) => ({ start: g[0]!.t, end: g[g.length - 1]!.t, steps: g, tools: [...new Set(g.flatMap((s) => s.tools))] }));
}

// ---------------------------------------------------------------------------------------------- sections

export interface Section {
  start: number;
  end: number;
  frames: string[];
  sceneCuts: number;
  speech: string;
  screenText: string[];
}

/** Split the video into readable sections at scene cuts, each at least `minSec` long. */
export function buildSections(frames: readonly FrameRecord[], segments: readonly Segment[], durationSec: number, minSec = Math.max(10, durationSec / 20)): Section[] {
  const starts: number[] = [0];
  for (const f of frames) if (f.sceneCut && f.t - starts[starts.length - 1]! >= minSec && durationSec - f.t >= minSec / 2) starts.push(f.t);
  return starts.map((start, i) => {
    const end = starts[i + 1] ?? durationSec;
    const inside = frames.filter((f) => f.t >= start && f.t < end);
    const seen = new Set<string>();
    const screenText: string[] = [];
    for (const f of inside) {
      for (const l of f.lines) {
        const k = norm(l.text);
        if (k.length < 2 || seen.has(k)) continue;
        seen.add(k);
        screenText.push(l.text);
      }
    }
    return {
      start,
      end,
      frames: inside.map((f) => f.file),
      sceneCuts: inside.filter((f) => f.sceneCut).length,
      speech: segments.filter((s) => s.start >= start && s.start < end).map((s) => s.text).join(' '),
      screenText,
    };
  });
}

// ---------------------------------------------------------------------------------------------- pacing

export interface Pacing {
  durationSec: number;
  shots: number;
  avgShotSec: number;
  cutsPerMinute: number;
  firstSpeechSec: number | null;
  words: number;
  wordsPerMinute: number;
  /** Share of kept frames with any readable on-screen text. */
  onScreenTextShare: number;
  /** Burned-in captions likely: short text lines in the lower-middle band that repeat the spoken words. */
  burnedInCaptionsLikely: boolean;
}

export function measurePacing(frames: readonly FrameRecord[], segments: readonly Segment[], durationSec: number, frameHeight: number): Pacing {
  const cuts = frames.filter((f) => f.sceneCut).length;
  const shots = cuts + 1;
  const words = segments.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);
  const spoken = new Set(segments.flatMap((s) => s.text.toLowerCase().split(/[^\p{L}\p{N}']+/u)).filter((w) => w.length > 2));
  // Captions, two ways: (a) the text repeats the spoken words; (b) by position only, for scripts the OCR cannot
  // read (e.g. Thai, Hindi): a short line in the caption band whose text changes from frame to frame.
  let captionFrames = 0;
  let bandFrames = 0;
  let bandChanges = 0;
  let prevBand: string | undefined;
  for (const f of frames) {
    const inBand = f.lines.filter((l) => {
      const mid = (l.box[1] + l.box[3]) / 2 / Math.max(1, frameHeight);
      return mid > 0.35 && mid < 0.92 && l.text.split(/\s+/).length <= 6;
    });
    const hit = inBand.some((l) => {
      const ws = l.text.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 2);
      return ws.length > 0 && ws.filter((w) => spoken.has(w)).length / ws.length >= 0.6;
    });
    if (hit) captionFrames++;
    const band = inBand.map((l) => norm(l.text)).join(' ');
    if (band) {
      bandFrames++;
      if (prevBand !== undefined && band !== prevBand) bandChanges++;
    }
    prevBand = band || prevBand;
  }
  const byPosition = frames.length >= 4 && bandFrames / frames.length >= 0.5 && bandChanges / Math.max(1, bandFrames - 1) >= 0.6 && segments.length > 0;
  const minutes = Math.max(durationSec, 1) / 60;
  return {
    durationSec,
    shots,
    avgShotSec: durationSec / shots,
    cutsPerMinute: cuts / minutes,
    firstSpeechSec: segments[0]?.start ?? null,
    words,
    wordsPerMinute: words / minutes,
    onScreenTextShare: frames.length ? frames.filter((f) => f.lines.length > 0).length / frames.length : 0,
    burnedInCaptionsLikely: (frames.length > 0 && captionFrames / frames.length >= 0.3) || byPosition,
  };
}

// ---------------------------------------------------------------------------------------------- OCR reliability, watermarks

/** Spoken languages whose script the bundled RapidOCR models read (Latin letters and Chinese). */
const OCR_READABLE = new Set(['en', 'zh', 'es', 'fr', 'de', 'it', 'pt', 'nl', 'id', 'ms', 'tl', 'sw', 'da', 'sv', 'no', 'fi', 'pl', 'cs', 'ro', 'hr', 'tr', 'vi']);

/** False when the video is probably captioned in a script the OCR cannot read, so on-screen text will be garbled. */
export function ocrLikelyReadable(language: string | undefined): boolean {
  return !language || OCR_READABLE.has(language);
}

/** Text that stays in about the same place in many frames: a watermark, channel handle or logo. */
export function findPersistentText(frames: readonly FrameRecord[], minShare = 0.25): { text: string; frames: number; firstT: number }[] {
  const counts = new Map<string, { text: string; frames: number; firstT: number; box: OcrLine['box'] }>();
  for (const f of frames) {
    const seen = new Set<string>();
    for (const l of f.lines) {
      const k = norm(l.text);
      if (k.length < 3 || seen.has(k)) continue;
      seen.add(k);
      const c = counts.get(k);
      const near = c && Math.abs(c.box[0] - l.box[0]) < 40 && Math.abs(c.box[1] - l.box[1]) < 40;
      if (!c) counts.set(k, { text: l.text, frames: 1, firstT: f.t, box: l.box });
      else if (near) c.frames++;
    }
  }
  const min = Math.max(3, Math.ceil(frames.length * minShare));
  return [...counts.values()].filter((c) => c.frames >= min).map(({ text, frames: n, firstT }) => ({ text, frames: n, firstT }));
}

// ---------------------------------------------------------------------------------------------- requirements

export interface Requirement {
  id: string;
  area: string;
  requirement: string;
  evidence: string;
  /** How this repository stands today. */
  status: string;
}

/** Concrete, checkable requirements derived from what the reference does, mapped to this repository. */
export function deriveRequirements(p: Pacing, tools: readonly ToolMention[], commands: readonly Finding[], demos: readonly Demonstration[], format: 'short' | 'long'): Requirement[] {
  const reqs: Requirement[] = [];
  const add = (area: string, requirement: string, evidence: string, status: string) =>
    reqs.push({ id: `REQ-${String(reqs.length + 1).padStart(2, '0')}`, area, requirement, evidence, status });

  if (p.shots > 1) {
    add('Pacing', `Change the shot about every ${p.avgShotSec.toFixed(1)} s (${p.cutsPerMinute.toFixed(0)} cuts per minute).`,
      `${p.shots} shots detected by scene-change detection.`,
      format === 'short' ? 'D-066 spec is a cut every 2-3 s; Shorts use moreImages (up to 4 pictures per scene).' : 'Long videos: timer/device-test formats are single-shot by design.');
  }
  if (p.firstSpeechSec !== null) {
    add('Hook', `Start speaking within ${Math.max(0.5, p.firstSpeechSec).toFixed(1)} s.`, `First speech at ${fmtTime(p.firstSpeechSec)} (${p.firstSpeechSec.toFixed(2)} s).`, 'D-066: hook in the first second; storyboard scene 1 is the hook.');
  }
  if (p.words > 0) {
    add('Voice pace', `Narration at about ${Math.round(p.wordsPerMinute)} words per minute.`, `${p.words} words in ${fmtTime(p.durationSec)}.`, 'Narrator rate is set per voice (build-short --rate).');
  }
  if (p.burnedInCaptionsLikely) {
    add('Captions', 'Burned-in captions that repeat the spoken words.', 'Short text lines in the lower-middle area match the transcript.', 'Done: word-highlight captions (src/video/components.tsx), SHORT_CUE_OPTIONS 3 words.');
  } else if (p.onScreenTextShare > 0.3) {
    add('On-screen text', 'Text labels or titles on screen for much of the video.', `${Math.round(p.onScreenTextShare * 100)}% of frames have readable text.`, 'Remotion components can add titles/labels per scene.');
  }
  for (const tm of tools.slice(0, 12)) {
    add('Tool', `${tm.tool.name}: decide whether to reproduce this step and with which free tool.`,
      `${tm.speech.length} spoken / ${tm.screen.length} on-screen mention(s), first at ${fmtTime(tm.firstT)}. Cost: ${tm.tool.cost}`,
      tm.tool.ourEquivalent);
  }
  if (commands.length) {
    add('Commands', `Check the ${commands.length} command(s) shown on screen before running any (verify versions and licences; never run blindly).`, commands.slice(0, 3).map((c) => c.text).join(' ; '), 'Run in PowerShell; install only after stating why (CLAUDE.md).');
  }
  for (const d of demos.slice(0, 6)) {
    add('Workflow', `Reproduce the demonstration at ${fmtTime(d.start)}-${fmtTime(d.end)} (${d.steps.length} steps${d.tools.length ? `, ${d.tools.join(', ')}` : ''}) as a scripted step if it fits the pipeline.`,
      d.steps.slice(0, 2).map((s) => `"${s.text}"`).join(' '), 'Not implemented; needs owner decision.');
  }
  add('Rights', 'Use the reference for ideas and specs only: no frames, audio, music, text or characters copied into our videos.', 'Reference video supplied by the owner.', 'D-058: never download or reuse other creators\' videos; rights-manifest per package.');
  return reqs;
}
