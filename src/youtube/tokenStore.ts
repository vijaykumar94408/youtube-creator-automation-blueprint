import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REPO_ROOT } from '../core/paths.js';

/**
 * OAuth token storage, outside the repository, encrypted with Windows DPAPI (current user only).
 * Default location: %LOCALAPPDATA%\creator-publisher\youtube-oauth.bin
 * Never logged, never printed, never committed.
 */

const SCRIPT = path.join(REPO_ROOT, 'scripts', 'dpapi.ps1');

export interface StoredTokens {
  refresh_token?: string | null;
  access_token?: string | null;
  expiry_date?: number | null;
  scope?: string;
  token_type?: string | null;
  /** Which OAuth client issued the tokens (client id only — not secret on its own, but kept here). */
  client_id?: string;
}

export function tokenFile(): string {
  const base = process.env.CREATOR_TOKEN_DIR || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'creator-publisher');
  return path.join(base, 'youtube-oauth.bin');
}

function dpapi(mode: 'protect' | 'unprotect', file: string, input?: string): string {
  if (process.platform !== 'win32') throw new Error('Encrypted token storage currently requires Windows (DPAPI).');
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Mode', mode, '-Path', file], {
    input,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

export function hasTokens(): boolean {
  return existsSync(tokenFile());
}

export function saveTokens(tokens: StoredTokens): void {
  dpapi('protect', tokenFile(), JSON.stringify(tokens));
}

export function loadTokens(): StoredTokens | null {
  const file = tokenFile();
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(dpapi('unprotect', file)) as StoredTokens;
  } catch {
    throw new Error(`Stored YouTube login at ${file} could not be decrypted (different Windows user or corrupted). Run: npm run creator -- youtube-logout, then youtube-login.`);
  }
}

export function deleteTokens(): boolean {
  const file = tokenFile();
  if (!existsSync(file)) return false;
  rmSync(file, { force: true });
  return true;
}
