import { describe, expect, it } from 'vitest';
import { describeSecret, REDACTED, redact } from './redact.js';

describe('redact', () => {
  it('replaces secret-looking keys at any depth', () => {
    const out = redact({
      title: 'ok',
      clientSecret: 'abc',
      nested: { refresh_token: 'x', list: [{ password: 'p', name: 'n' }] },
    });
    expect(out).toEqual({
      title: 'ok',
      clientSecret: REDACTED,
      nested: { refresh_token: REDACTED, list: [{ password: REDACTED, name: 'n' }] },
    });
  });

  it('keeps ordinary ids such as contentId', () => {
    expect(redact({ contentId: 'pilot-01' })).toEqual({ contentId: 'pilot-01' });
  });

  it('describeSecret never returns the value', () => {
    expect(describeSecret('very-secret')).toBe('set (hidden)');
    expect(describeSecret(undefined)).toBe('not set');
  });
});
