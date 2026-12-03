import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Absolute path of the repository root.
 * This file lives in `src/core` (tests) or `dist/core` (built CLI), so the root is two levels up.
 * Using it (instead of the current directory) lets `creator` work from any folder.
 */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
