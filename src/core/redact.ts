/**
 * Helpers that keep secrets out of logs and terminal output.
 * Rule from docs/SECURITY_AND_APPROVAL.md: log only WHETHER a credential is configured, never its value.
 */

const SECRET_KEY =
  /(secret|token|password|passwd|api[_-]?key|private[_-]?key|refresh|authorization|cookie|credential|client[_-]?id|app[_-]?id)/i;

export const REDACTED = '[REDACTED]';

/** True when an object key name looks like it holds a secret. */
export function isSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

/** Safe, human-readable status for a secret value. Never returns the value itself. */
export function describeSecret(value: string | undefined): 'set (hidden)' | 'not set' {
  return value ? 'set (hidden)' : 'not set';
}

/** Deep copy of `value` with every secret-looking key replaced by [REDACTED]. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[nested too deep]';
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) {
      out[key] = isSecretKey(key) ? REDACTED : redact(inner, depth + 1);
    }
    return out;
  }
  return value;
}
