import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * CSRF token bound to the session (SECURITY_GUIDELINES.md §9): HMAC-SHA256 of the session
 * id with CSRF_SECRET. Nothing is stored; a new session id (login) yields a new token.
 */
export function csrfTokenFor(sid: string, secret: string): string {
  return createHmac('sha256', secret).update(sid).digest('base64url');
}

/** Constant-time comparison of a submitted token with the session's token. */
export function isValidCsrfToken(token: string, sid: string, secret: string): boolean {
  const expected = Buffer.from(csrfTokenFor(sid, secret));
  const actual = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
