import { describe, expect, it } from 'vitest';

import { csrfTokenFor, isValidCsrfToken } from './csrf-token.js';

const SECRET = 's'.repeat(32);
const SID = 'a'.repeat(43);

describe('CSRF token', () => {
  it('is bound to the session id and the secret', () => {
    const token = csrfTokenFor(SID, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isValidCsrfToken(token, SID, SECRET)).toBe(true);
    expect(isValidCsrfToken(token, 'b'.repeat(43), SECRET)).toBe(false);
    expect(isValidCsrfToken(token, SID, 'x'.repeat(32))).toBe(false);
  });

  it('rejects empty, truncated and padded tokens', () => {
    const token = csrfTokenFor(SID, SECRET);
    for (const candidate of ['', token.slice(1), `${token}=`]) {
      expect(isValidCsrfToken(candidate, SID, SECRET)).toBe(false);
    }
  });
});
