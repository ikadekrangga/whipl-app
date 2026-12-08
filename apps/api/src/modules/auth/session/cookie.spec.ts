import { describe, expect, it } from 'vitest';

import {
  clearSessionCookie,
  readSessionCookie,
  serializeSessionCookie,
  sessionCookieName,
} from './cookie.js';

const SID = 'a'.repeat(43);
const dev = { NODE_ENV: 'development' } as const;
const prod = { NODE_ENV: 'production' } as const;

describe('session cookie', () => {
  it('uses the __Host- prefix only in production', () => {
    expect(sessionCookieName(dev)).toBe('whipl_sid');
    expect(sessionCookieName(prod)).toBe('__Host-whipl_sid');
  });

  it('serializes with HttpOnly, Secure, SameSite=Lax, Path=/ and a 30-day Max-Age', () => {
    expect(serializeSessionCookie(SID, prod)).toBe(
      `__Host-whipl_sid=${SID}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`,
    );
    expect(clearSessionCookie(dev)).toBe(
      'whipl_sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
    );
  });

  it('reads the sid from a Cookie header among other cookies', () => {
    expect(readSessionCookie(`theme=dark; whipl_sid=${SID}; x=1`, dev)).toBe(SID);
    expect(readSessionCookie(`__Host-whipl_sid=${SID}`, prod)).toBe(SID);
  });

  it('ignores missing, foreign-named and malformed values', () => {
    expect(readSessionCookie(undefined, dev)).toBeNull();
    expect(readSessionCookie(`whipl_sid=${SID}`, prod)).toBeNull();
    expect(readSessionCookie('whipl_sid=short', dev)).toBeNull();
    expect(readSessionCookie(`whipl_sid=${'a'.repeat(42)}$`, dev)).toBeNull();
    expect(readSessionCookie(`xwhipl_sid=${SID}`, dev)).toBeNull();
  });
});
