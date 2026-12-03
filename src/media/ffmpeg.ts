import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

/** Thin wrappers around the FFmpeg/ffprobe command-line tools (must be on PATH — see `creator doctor`). */

const execFileAsync = promisify(execFile);

export async function runFfmpeg(args: string[]): Promise<void> {
  try {
    await execFileAsync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], {
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`ffmpeg failed: ${(e.stderr || e.message).trim().split('\n').slice(-5).join('\n')}`);
  }
}

/** Run FFmpeg at info log level and return stderr (for filters that report measurements, e.g. loudnorm). */
export async function runFfmpegCapture(args: string[]): Promise<string> {
  try {
    const { stderr } = await execFileAsync('ffmpeg', ['-hide_banner', '-loglevel', 'info', '-y', ...args], {
      windowsHide: true,
      maxBuffer: 32 * 1024 * 1024,
    });
    return stderr;
  } catch (err) {
    const e = err as { stderr?: string; message: string };
    throw new Error(`ffmpeg failed: ${(e.stderr || e.message).trim().split('\n').slice(-5).join('\n')}`);
  }
}

export interface ProbeResult {
  durationSec: number;
  sizeBytes: number;
  video?: { codec: string; width: number; height: number; fps: number; pixFmt: string };
  audio?: { codec: string; sampleRate: number; channels: number };
}

interface RawProbe {
  format?: { duration?: string; size?: string };
  streams?: {
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    r_frame_rate?: string;
    pix_fmt?: string;
    sample_rate?: string;
    channels?: number;
  }[];
}

export function parseProbe(raw: RawProbe): ProbeResult {
  const v = raw.streams?.find((s) => s.codec_type === 'video');
  const a = raw.streams?.find((s) => s.codec_type === 'audio');
  const fps = (() => {
    const [n, d] = (v?.r_frame_rate ?? '0/1').split('/').map(Number);
    return d ? (n ?? 0) / d : 0;
  })();
  return {
    durationSec: Number(raw.format?.duration ?? 0),
    sizeBytes: Number(raw.format?.size ?? 0),
    ...(v ? { video: { codec: v.codec_name ?? '', width: v.width ?? 0, height: v.height ?? 0, fps, pixFmt: v.pix_fmt ?? '' } } : {}),
    ...(a ? { audio: { codec: a.codec_name ?? '', sampleRate: Number(a.sample_rate ?? 0), channels: a.channels ?? 0 } } : {}),
  };
}

const PROBE_ARGS = (file: string) => ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file];

/** Synchronous probe (used by the publish gate). Throws if ffprobe is missing or the file is unreadable. */
export function probeSync(file: string): ProbeResult {
  const out = execFileSync('ffprobe', PROBE_ARGS(file), { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  return parseProbe(JSON.parse(out) as RawProbe);
}

export async function probe(file: string): Promise<ProbeResult> {
  const { stdout } = await execFileAsync('ffprobe', PROBE_ARGS(file), { windowsHide: true });
  return parseProbe(JSON.parse(stdout) as RawProbe);
}

export interface RenderExpectation {
  width: number;
  height: number;
  fps: number;
  /** Expected duration; checked with a tolerance of 0.25 s when given. */
  durationSec?: number;
}

/** Problems with a final render: codec, size, frame rate, audio, duration. Empty list = OK. */
export function checkRender(p: ProbeResult, expect: RenderExpectation): string[] {
  const problems: string[] = [];
  if (!p.video) problems.push('no video stream');
  else {
    if (p.video.codec !== 'h264') problems.push(`video codec is ${p.video.codec}, expected h264`);
    if (p.video.width !== expect.width || p.video.height !== expect.height) {
      problems.push(`video is ${p.video.width}x${p.video.height}, expected ${expect.width}x${expect.height}`);
    }
    if (Math.abs(p.video.fps - expect.fps) > 0.01) problems.push(`frame rate is ${p.video.fps}, expected ${expect.fps}`);
    if (p.video.pixFmt !== 'yuv420p') problems.push(`pixel format is ${p.video.pixFmt}, expected yuv420p`);
  }
  if (!p.audio) problems.push('no audio stream');
  else {
    if (p.audio.codec !== 'aac') problems.push(`audio codec is ${p.audio.codec}, expected aac`);
    if (p.audio.sampleRate !== 48000) problems.push(`audio sample rate is ${p.audio.sampleRate}, expected 48000`);
  }
  if (expect.durationSec !== undefined && Math.abs(p.durationSec - expect.durationSec) > 0.25) {
    problems.push(`duration is ${p.durationSec.toFixed(2)}s, expected about ${expect.durationSec.toFixed(2)}s`);
  }
  return problems;
}
