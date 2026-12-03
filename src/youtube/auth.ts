import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import type { AppConfig } from '../core/config.js';
import { loadTokens, saveTokens, type StoredTokens } from './tokenStore.js';

/**
 * Google OAuth for a Desktop app client: loopback redirect on 127.0.0.1 + PKCE.
 * The owner signs in in their own browser; Claude never sees the password or tokens.
 */

/**
 * youtube.upload  -> videos.insert, thumbnails.set
 * youtube.force-ssl -> captions.insert (required), channels/videos/captions list
 * yt-analytics.readonly -> YouTube Analytics reports (read-only; views, watch time; D-056)
 */
export const YOUTUBE_SCOPES = [
  'https://www.googleapis.com/auth/youtube.upload',
  'https://www.googleapis.com/auth/youtube.force-ssl',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];

export const SETUP_DOC = 'docs/YOUTUBE_SETUP.md';

export function requireClientConfig(config: AppConfig): { clientId: string; clientSecret: string } {
  const { clientId, clientSecret } = config.youtube;
  if (!clientId || !clientSecret) {
    throw new Error(
      `YouTube OAuth client is not configured. Put YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env.local ` +
        `(see ${SETUP_DOC}). Never paste them into chat.`,
    );
  }
  return { clientId, clientSecret };
}

function openInBrowser(url: string): void {
  if (process.platform === 'win32') execFile('rundll32', ['url.dll,FileProtocolHandler', url], { windowsHide: true });
  else execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}

function listen(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve(typeof addr === 'object' && addr ? addr.port : port);
    });
  });
}

function waitForCode(server: Server, expectedState: string, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sign-in timed out. Run youtube-login again.')), timeoutMs);
    server.on('request', (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/oauth2callback') {
        res.writeHead(404).end();
        return;
      }
      const page = (msg: string) => `<!doctype html><meta charset="utf-8"><title>creator-publisher</title><body style="font-family:sans-serif;padding:40px"><h2>${msg}</h2><p>You can close this tab and return to the terminal.</p>`;
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (url.searchParams.get('state') !== expectedState) {
        res.writeHead(400, { 'content-type': 'text/html' }).end(page('Sign-in failed: state mismatch.'));
        return; // ignore stray requests; keep waiting
      }
      clearTimeout(timer);
      if (error || !code) {
        res.writeHead(400, { 'content-type': 'text/html' }).end(page(`Sign-in was not completed (${error ?? 'no code'}).`));
        reject(new Error(`Google sign-in was not completed: ${error ?? 'no authorisation code returned'}`));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html' }).end(page('Signed in to creator-publisher.'));
      resolve(code);
    });
  });
}

export interface LoginOptions {
  openBrowser?: boolean;
  timeoutMs?: number;
  onUrl?: (url: string) => void;
}

/** Run the browser sign-in and store the tokens encrypted. Returns the granted scopes. */
export async function interactiveLogin(config: AppConfig, o: LoginOptions = {}): Promise<{ scopes: string[] }> {
  const { clientId, clientSecret } = requireClientConfig(config);
  const fixedPort = config.youtube.redirectUri ? Number(new URL(config.youtube.redirectUri).port) || 0 : 0;
  const server = createServer();
  try {
    const port = await listen(server, fixedPort);
    const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
    const client = new OAuth2Client({ clientId, clientSecret, redirectUri });
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
    const state = randomBytes(16).toString('hex');
    const url = client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: YOUTUBE_SCOPES,
      state,
      code_challenge: codeChallenge,
      code_challenge_method: CodeChallengeMethod.S256,
    });
    o.onUrl?.(url);
    if (o.openBrowser !== false) openInBrowser(url);
    const code = await waitForCode(server, state, o.timeoutMs ?? 5 * 60_000);
    const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
    if (!tokens.refresh_token) {
      throw new Error('Google did not return a refresh token. Remove the app from https://myaccount.google.com/permissions and sign in again.');
    }
    const granted = (tokens.scope ?? '').split(' ').filter(Boolean);
    const missing = YOUTUBE_SCOPES.filter((s) => !granted.includes(s));
    if (missing.length) throw new Error(`Sign-in did not grant: ${missing.join(', ')}. Run youtube-login again and allow all requested access.`);
    saveTokens({ ...tokens, client_id: clientId });
    return { scopes: granted };
  } finally {
    server.close();
  }
}

/** OAuth client with stored tokens; refreshed access tokens are saved back (encrypted). */
export function getAuthorizedClient(config: AppConfig): OAuth2Client {
  const { clientId, clientSecret } = requireClientConfig(config);
  const stored = loadTokens();
  if (!stored?.refresh_token) throw new Error('Not signed in to YouTube. Run: npm run creator -- youtube-login');
  if (stored.client_id && stored.client_id !== clientId) {
    throw new Error('Stored YouTube login belongs to a different OAuth client. Run youtube-logout, then youtube-login.');
  }
  const client = new OAuth2Client({ clientId, clientSecret });
  client.setCredentials(stored);
  client.on('tokens', (t) => {
    const merged: StoredTokens = { ...stored, ...t, refresh_token: t.refresh_token ?? stored.refresh_token, client_id: clientId };
    saveTokens(merged);
  });
  return client;
}

/** Turn Google auth errors into actionable messages (e.g. 7-day expiry in Testing mode). */
export function explainAuthError(err: unknown): Error {
  const message = (err as { message?: string })?.message ?? String(err);
  if (/invalid_grant/i.test(message)) {
    return new Error(
      'YouTube login has expired or was revoked. While the OAuth consent screen is in "Testing", Google expires logins after 7 days. ' +
        'Run: npm run creator -- youtube-login',
    );
  }
  return err instanceof Error ? err : new Error(message);
}
