import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../core/paths.js';

/** Runs scripts/video_analysis_worker.py inside the tools/video-analysis venv (D-069). */

export const ANALYSIS_DIR = path.join(REPO_ROOT, 'tools', 'video-analysis');
export const ANALYSIS_PYTHON = path.join(ANALYSIS_DIR, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const WHISPER_MODELS_DIR = path.join(ANALYSIS_DIR, 'models');
const WORKER = path.join(REPO_ROOT, 'scripts', 'video_analysis_worker.py');

export const SETUP_HINT = 'Run once: powershell -ExecutionPolicy Bypass -File scripts\\setup-video-analysis.ps1';

export function analysisToolsInstalled(): boolean {
  return existsSync(ANALYSIS_PYTHON);
}

/** Run one worker subcommand; `onProgress` gets (done, total) from the worker's PROGRESS lines. Returns the parsed output JSON. */
export function runWorker<T>(args: string[], outFile: string, onProgress?: (done: number, total: number) => void): Promise<T> {
  if (!analysisToolsInstalled()) return Promise.reject(new Error(`Video analysis tools are not installed. ${SETUP_HINT}`));
  return new Promise((resolve, reject) => {
    const child = spawn(ANALYSIS_PYTHON, [WORKER, ...args], {
      windowsHide: true,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', HF_HUB_DISABLE_TELEMETRY: '1', HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_SYMLINKS_WARNING: '1' },
    });
    let errTail = '';
    let buf = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const m = /^PROGRESS (\d+)\/(\d+)/.exec(line);
        if (m) onProgress?.(Number(m[1]), Number(m[2]));
        else if (line.trim()) errTail = `${errTail}\n${line}`.slice(-3000);
      }
    });
    child.stdout.resume();
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(`video analysis worker "${args[0]}" failed (exit ${code}):${errTail.split('\n').slice(-6).join('\n')}`));
      try {
        resolve(JSON.parse(readFileSync(outFile, 'utf8')) as T);
      } catch (e) {
        reject(new Error(`worker output unreadable: ${(e as Error).message}`));
      }
    });
  });
}
