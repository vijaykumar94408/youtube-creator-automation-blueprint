import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTokens, hasTokens, loadTokens, saveTokens, tokenFile } from './tokenStore.js';

describe.runIf(process.platform === 'win32')('tokenStore (Windows DPAPI)', () => {
  const previous = process.env.CREATOR_TOKEN_DIR;
  beforeAll(() => {
    process.env.CREATOR_TOKEN_DIR = mkdtempSync(path.join(os.tmpdir(), 'creator-tokens-'));
  });
  afterAll(() => {
    if (previous === undefined) delete process.env.CREATOR_TOKEN_DIR;
    else process.env.CREATOR_TOKEN_DIR = previous;
  });

  it('round-trips tokens encrypted, never as plain text on disk', () => {
    const tokens = { refresh_token: '1//fake-refresh-token-for-test', access_token: 'ya29.fake', expiry_date: 123, scope: 'a b', client_id: 'cid' };
    expect(hasTokens()).toBe(false);
    saveTokens(tokens);
    expect(hasTokens()).toBe(true);
    expect(readFileSync(tokenFile()).toString('latin1')).not.toContain('fake-refresh-token');
    expect(loadTokens()).toEqual(tokens);
    expect(deleteTokens()).toBe(true);
    expect(existsSync(tokenFile())).toBe(false);
    expect(loadTokens()).toBeNull();
  }, 30_000);
});
