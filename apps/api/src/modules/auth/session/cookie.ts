import type { Env } from '../../../infra/config/env.schema.js';
import { SESSION_ABSOLUTE_MS } from './session.service.js';

/** 256-bit id in base64url (crypto.randomBytes(32)): always 43 characters. */
const SID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** SECURITY_GUIDELINES.md §4: `__Host-` prefix in production (Secure, Path=/, no Domain). */
export function sessionCookieName(env: Pick<Env, 'NODE_ENV'>): string {
  return env.NODE_ENV === 'production' ? '__Host-whipl_sid' : 'whipl_sid';
}

function serialize(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/** Set-Cookie value for a new session id; lives as long as the absolute session limit. */
export function serializeSessionCookie(sid: string, env: Pick<Env, 'NODE_ENV'>): string {
  return serialize(sessionCookieName(env), sid, SESSION_ABSOLUTE_MS / 1000);
}

/** Set-Cookie value that deletes the session cookie in the browser. */
export function clearSessionCookie(env: Pick<Env, 'NODE_ENV'>): string {
  return serialize(sessionCookieName(env), '', 0);
}

/** The session id from a Cookie header, or null when absent or malformed. */
export function readSessionCookie(
  header: string | undefined,
  env: Pick<Env, 'NODE_ENV'>,
): string | null {
  if (header === undefined) return null;
  const name = sessionCookieName(env);
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    return SID_PATTERN.test(value) ? value : null;
  }
  return null;
}
