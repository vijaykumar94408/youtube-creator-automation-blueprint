import { execFileSync } from 'node:child_process';

/** Machine checks used by `creator doctor`. Read-only: nothing is installed or changed. */

export interface ToolCheck {
  name: string;
  required: boolean;
  found: boolean;
  detail: string;
  fix?: string;
}

function firstLine(cmd: string, args: string[]): string | undefined {
  try {
    const out = execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15_000, windowsHide: true });
    return out.split(/\r?\n/)[0]?.trim();
  } catch {
    return undefined;
  }
}

export const MIN_NODE_MAJOR = 22;

export function checkEnvironment(): ToolCheck[] {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const ffmpeg = firstLine('ffmpeg', ['-hide_banner', '-version']);
  const ffprobe = firstLine('ffprobe', ['-hide_banner', '-version']);
  const git = firstLine('git', ['--version']);
  return [
    {
      name: 'Node.js',
      required: true,
      found: nodeMajor >= MIN_NODE_MAJOR,
      detail: `${process.version}${nodeMajor >= MIN_NODE_MAJOR ? '' : ` (need ${MIN_NODE_MAJOR}+)`}`,
      fix: 'winget install OpenJS.NodeJS.LTS',
    },
    {
      name: 'FFmpeg',
      required: true,
      found: Boolean(ffmpeg),
      detail: ffmpeg ?? 'not found on PATH',
      fix: 'winget install Gyan.FFmpeg.Essentials, then open a new terminal',
    },
    {
      name: 'ffprobe',
      required: true,
      found: Boolean(ffprobe),
      detail: ffprobe ?? 'not found on PATH',
      fix: 'installed together with FFmpeg; open a new terminal',
    },
    { name: 'Git', required: true, found: Boolean(git), detail: git ?? 'not found on PATH', fix: 'winget install Git.Git' },
  ];
}
