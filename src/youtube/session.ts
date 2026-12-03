import type { AppConfig } from '../core/config.js';
import { createYouTubeApi, type YouTubeApi } from './api.js';
import { explainAuthError, getAuthorizedClient } from './auth.js';

/** Signed-in YouTube API for the configured OAuth client. Auth errors become actionable messages. */
export function openYouTube(config: AppConfig): YouTubeApi {
  const api = createYouTubeApi(getAuthorizedClient(config));
  const wrapped = {} as YouTubeApi;
  for (const key of Object.keys(api) as (keyof YouTubeApi)[]) {
    const fn = api[key] as (...args: unknown[]) => Promise<unknown>;
    (wrapped as unknown as Record<string, unknown>)[key] = async (...args: unknown[]) => {
      try {
        return await fn(...args);
      } catch (err) {
        throw explainAuthError(err);
      }
    };
  }
  return wrapped;
}
