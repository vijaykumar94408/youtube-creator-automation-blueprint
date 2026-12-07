import {
  fmtTime,
  type Demonstration,
  type Finding,
  type FrameRecord,
  type Pacing,
  type Requirement,
  type Section,
  type Step,
  type ToolMention,
  type Transcript,
} from './analyse.js';

/** Markdown report for one reference video (D-069). Frame links are relative to the report folder. */

export interface ReportData {
  sourceName: string;
  analysedAt: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  sizeBytes: number;
  format: 'short' | 'long';
  transcript: Transcript | null;
  frames: FrameRecord[];
  frameStats: { candidates: number; sceneCuts: number; kept: number; droppedDuplicates: number; intervalSec: number; sceneThreshold: number };
  pacing: Pacing;
  tools: ToolMention[];
  commands: Finding[];
  code: (Finding & { lines: string[] })[];
  links: (Finding & { source: 'speech' | 'screen' })[];
  steps: Step[];
  demos: Demonstration[];
  sections: Section[];
  requirements: Requirement[];
  /** False when on-screen text is in a script the OCR cannot read (text below is then unreliable). */
  ocrReadable: boolean;
  persistentText: { text: string; frames: number; firstT: number }[];
  toolVersions: Record<string, string>;
}

export const EXPERT_NOTES_HEADING = '## Expert notes';

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
const quote = (s: string, max = 220) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const frameLink = (file: string | undefined, t: number) => (file ? `[${fmtTime(t)}](frames/${file})` : fmtTime(t));
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function formatReport(d: ReportData, keepExpertNotes?: string): string {
  const L: string[] = [];
  const push = (...lines: string[]) => L.push(...lines);
  const p = d.pacing;

  push(`# Reference analysis: ${d.sourceName}`, '');
  push('> **Study use only.** This video belongs to its creator. Use it for ideas, structure and specs. Do not copy its frames, audio, music, script or characters into our videos (D-058). Findings below are automatic; check them against the frames before acting on them.', '');

  push('| Item | Value |', '|---|---|');
  push(`| File | \`references/${cell(d.sourceName)}\` (${(d.sizeBytes / 1024 / 1024).toFixed(1)} MB) |`);
  push(`| Length | ${fmtTime(d.durationSec)} (${d.durationSec.toFixed(1)} s) |`);
  push(`| Picture | ${d.width}x${d.height}, ${d.fps.toFixed(2)} fps, ${d.format === 'short' ? 'vertical / Short' : 'horizontal / long-form'} |`);
  push(`| Speech | ${d.transcript ? `${d.transcript.language} (confidence ${pct(d.transcript.languageProbability)}), ${d.transcript.segments.length} segments, Whisper "${d.transcript.model}"` : 'no audio track'} |`);
  push(`| Frames | ${d.frameStats.candidates} picked (scene threshold ${d.frameStats.sceneThreshold}, safety interval ${d.frameStats.intervalSec} s) -> ${d.frameStats.kept} kept, ${d.frameStats.droppedDuplicates} near-duplicates removed, ${d.frameStats.sceneCuts} scene cuts |`);
  push(`| Analysed | ${d.analysedAt} |`, '');
  if (!d.ocrReadable) push(`> **On-screen text is not reliable for this video.** The speech is "${d.transcript?.language ?? '?'}" and the OCR reads only Latin and Chinese script, so captions in this language appear as garbled letters. Text position and caption timing are still used; read the frames for the real text.`, '');

  // 1. Summary
  push('## 1. Summary', '');
  push(`- **Structure:** ${p.shots} shot(s), about ${p.avgShotSec.toFixed(1)} s per shot (${p.cutsPerMinute.toFixed(1)} cuts/min).`);
  if (p.firstSpeechSec !== null) push(`- **Hook:** first words at ${p.firstSpeechSec.toFixed(1)} s; about ${Math.round(p.wordsPerMinute)} words/min.`);
  push(`- **On-screen text:** in ${pct(p.onScreenTextShare)} of frames${p.burnedInCaptionsLikely ? '; burned-in captions likely' : ''}.`);
  push(`- **Tools seen or named:** ${d.tools.length ? d.tools.slice(0, 8).map((t) => t.tool.name).join(', ') : 'none from the catalog'}.`);
  push(`- **Demonstrations:** ${d.demos.length} step-by-step block(s), ${d.steps.length} instruction(s) in total.`);
  push(`- **On screen:** ${d.commands.length} command(s), ${d.code.length} frame(s) with code, ${d.links.length} link(s).`, '');

  // 2. Pacing
  push('## 2. Pacing and structure', '');
  push('| Measure | This video | Our Shorts spec (D-066) |', '|---|---|---|');
  push(`| Average shot length | ${p.avgShotSec.toFixed(1)} s | 2-3 s |`);
  push(`| First speech | ${p.firstSpeechSec === null ? '-' : `${p.firstSpeechSec.toFixed(1)} s`} | within 1 s |`);
  push(`| Words per minute | ${Math.round(p.wordsPerMinute)} | about 150-180 |`);
  push(`| Length | ${d.durationSec.toFixed(0)} s | 20-35 s (Shorts) |`);
  push(`| Burned-in captions | ${p.burnedInCaptionsLikely ? 'likely' : 'not detected'} | yes, 3-word word-highlight |`, '');

  // 3. Tools
  push('## 3. Tools identified', '');
  if (!d.tools.length) push('No tool from `src/analysis/knowledge.ts` was named or shown. Add tools to that catalog if the video uses others.', '');
  else {
    push('| Tool | Category | First seen | Spoken | On screen |', '|---|---|---|---|---|');
    for (const tm of d.tools) push(`| ${tm.tool.name} | ${tm.tool.category} | ${fmtTime(tm.firstT)} | ${tm.speech.length} | ${tm.screen.length} |`);
    push('');
    for (const tm of d.tools) {
      push(`### ${tm.tool.name}`, '');
      push(`- **What it is:** ${tm.tool.what}`);
      push(`- **Cost (general, re-check before use):** ${tm.tool.cost}`);
      push(`- **In this project:** ${tm.tool.ourEquivalent}`);
      const examples = [
        ...tm.speech.slice(0, 3).map((s) => `  - ${fmtTime(s.t)} (spoken): "${quote(s.text)}"`),
        ...tm.screen.slice(0, 3).map((s) => `  - ${frameLink(s.file, s.t)} (on screen): \`${cell(quote(s.text, 120))}\``),
      ];
      if (examples.length) push('- **Examples in the video:**', ...examples);
      push('');
    }
  }

  // 4. Demonstrations
  push('## 4. Demonstrations (step by step)', '');
  if (!d.demos.length) push('No step-by-step demonstration found in the speech (no run of instructions such as "click", "open", "type").', '');
  d.demos.forEach((demo, i) => {
    push(`### Demonstration ${i + 1}: ${fmtTime(demo.start)}-${fmtTime(demo.end)}${demo.tools.length ? ` (${demo.tools.join(', ')})` : ''}`, '');
    demo.steps.forEach((s, k) => {
      push(`${k + 1}. ${frameLink(s.frame, s.t)} **${s.action}**: "${quote(s.text)}"${s.uiLabels.length ? `  \n   On screen: ${s.uiLabels.map((u) => `\`${cell(u)}\``).join(', ')}` : ''}`);
    });
    push('');
  });

  // 5. Commands, code, links
  push('## 5. Commands, code and links on screen', '');
  if (d.commands.length) {
    push('Commands (as read by OCR; check every character before running):', '', '```text');
    for (const c of d.commands) push(`${c.text}    # ${fmtTime(c.t)} ${c.file}`);
    push('```', '');
  }
  for (const c of d.code.slice(0, 10)) push(`Code at ${frameLink(c.file, c.t)}:`, '', '```text', ...c.lines.slice(0, 25), '```', '');
  if (d.links.length) {
    push('| Time | Link | Source |', '|---|---|---|');
    for (const l of d.links.slice(0, 40)) push(`| ${frameLink(l.file || undefined, l.t)} | ${cell(l.text)} | ${l.source} |`);
    push('');
  }
  if (d.persistentText.length) {
    push('Text that stays on screen (watermark, handle or logo; never copy it):', '');
    for (const p of d.persistentText) push(`- \`${cell(p.text)}\` in ${p.frames} frames, from ${fmtTime(p.firstT)}`);
    push('');
  }
  if (!d.commands.length && !d.code.length && !d.links.length && !d.persistentText.length) push('None found.', '');

  // 6. Timeline
  push('## 6. Timeline', '');
  for (const s of d.sections) {
    push(`### ${fmtTime(s.start)}-${fmtTime(s.end)} (${s.frames.length} frame(s), ${s.sceneCuts} cut(s))`, '');
    if (s.frames[0]) push(`![frame at ${fmtTime(s.start)}](frames/${s.frames[0]})`, '');
    if (s.speech) push(`**Said:** ${quote(s.speech, 900)}`, '');
    if (s.screenText.length) push(`**On screen:** ${s.screenText.slice(0, 15).map((t) => `\`${cell(quote(t, 80))}\``).join(' · ')}`, '');
    const more = s.frames.slice(1, 9);
    if (more.length) push(`Other frames: ${more.map((f) => `[${f}](frames/${f})`).join(', ')}`, '');
  }

  // 7. Requirements
  push('## 7. Applicable implementation requirements', '');
  push('Derived automatically; the owner decides which ones to adopt.', '');
  push('| ID | Area | Requirement | Evidence | Status in this repo |', '|---|---|---|---|---|');
  for (const r of d.requirements) push(`| ${r.id} | ${r.area} | ${cell(r.requirement)} | ${cell(r.evidence)} | ${cell(r.status)} |`);
  push('');

  // 8. Transcript
  push('## 8. Transcript', '');
  if (!d.transcript?.segments.length) push('No speech found.', '');
  else {
    push('<details><summary>Show the full timestamped transcript</summary>', '');
    for (const s of d.transcript.segments) push(`- \`${fmtTime(s.start)}\` ${s.text}`);
    push('', '</details>', '');
  }

  // 9. Method
  push('## 9. Method and limits', '');
  push(`- Frames: FFmpeg scene-change detection plus a frame at least every ${d.frameStats.intervalSec} s, so slow screen recordings are covered. A frame is dropped only if both its picture hash and its on-screen text match the previous frame.`);
  push('- Speech: faster-whisper on CPU (int8) with voice-activity detection. Names, numbers and technical words can be misheard.');
  push('- On-screen text: RapidOCR (Latin and Chinese scripts). Hindi/Telugu text on screen is not read.');
  push('- Tools, steps, commands and requirements come from keyword rules; they can miss things or give false matches. Check the linked frames.');
  push(`- Versions: ${Object.entries(d.toolVersions).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');

  push(EXPERT_NOTES_HEADING, '');
  push(keepExpertNotes?.trim() || 'Not written yet. In Claude Code, ask: "analyse reference <name>" (skill `analyse-reference`). Claude reads this report and the frames, then explains the techniques in depth here. This section is kept when the analysis is re-run.');
  push('');
  return L.join('\n');
}

/** Text after the "## Expert notes" heading of an existing report, unless it is still the placeholder. */
export function extractExpertNotes(existing: string): string | undefined {
  const i = existing.indexOf(`\n${EXPERT_NOTES_HEADING}`);
  if (i < 0) return undefined;
  const body = existing.slice(i + EXPERT_NOTES_HEADING.length + 1).trim();
  return !body || body.startsWith('Not written yet.') ? undefined : body;
}
