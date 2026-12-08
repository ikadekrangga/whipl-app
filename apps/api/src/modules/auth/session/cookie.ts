import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Env } from '../../../infra/config/env.schema.js';
import { SESSION_ABSOLUTE_MS } from './session.service.js';

/** 256-bit id in base64url (crypto.randomBytes(32)): always 43 characters. */
const SID_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const ENC_ALGO = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function cookieEncryptionKey(): Buffer {
  const secret = process.env.SESSION_COOKIE_SECRET ?? process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error('Missing SESSION_COOKIE_SECRET (or SESSION_SECRET) for session cookie protection');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

function encodeProtectedSid(sid: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ENC_ALGO, cookieEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(sid, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decodeProtectedSid(token: string): string | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length <= IV_LENGTH + AUTH_TAG_LENGTH) return null;
    const iv = raw.subarray(0, IV_LENGTH);
    const tag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const encrypted = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv(ENC_ALGO, cookieEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    const sid = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    return SID_PATTERN.test(sid) ? sid : null;
  } catch {
    return null;
  }
}

/** SECURITY_GUIDELINES.md §4: `__Host-` prefix in production (Secure, Path=/, no Domain). */
export function sessionCookieName(env: Pick<Env, 'NODE_ENV'>): string {
  return env.NODE_ENV === 'production' ? '__Host-whipl_sid' : 'whipl_sid';
}

function serialize(name: string, value: string, maxAgeSeconds: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/** Set-Cookie value for a new session id; lives as long as the absolute session limit. */
export function serializeSessionCookie(sid: string, env: Pick<Env, 'NODE_ENV'>): string {
  return serialize(sessionCookieName(env), encodeProtectedSid(sid), SESSION_ABSOLUTE_MS / 1000);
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
    return decodeProtectedSid(value);
  }
  return null;
}
