import { createHash, randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { z } from 'zod';

import type { UserRole } from '../../../generated/prisma/client.js';
import { RedisService } from '../../../infra/redis/redis.service.js';

// DATABASE_DESIGN.md §5 and SECURITY_GUIDELINES.md §4.
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_ABSOLUTE_MS = 30 * 24 * 60 * 60 * 1000;
/** lastSeenAt (and the idle TTL) is refreshed at most this often. */
export const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

const sessionDataSchema = z.object({
  userId: z.string().nullable(),
  role: z.enum(['learner', 'author', 'admin']).nullable(),
  createdAt: z.number().int(),
  lastSeenAt: z.number().int(),
  ip: z.string().nullable(),
  uaHash: z.string().nullable(),
});

/** What is stored in Redis under `sess:{sha256(sid)}`. Times are epoch milliseconds. */
export type SessionData = z.infer<typeof sessionDataSchema>;

/** The signed-in user, or null for an anonymous session (e.g. one holding a CSRF token). */
export type SessionOwner = { userId: string; role: UserRole } | null;

export interface ClientInfo {
  ip?: string | undefined;
  userAgent?: string | undefined;
}

export interface CreatedSession {
  /** The raw id: goes into the cookie only, never into Redis or logs. */
  sid: string;
  data: SessionData;
}

/** Stored JSON back to SessionData; null if it is corrupt or from an unknown format. */
function parseSession(raw: string): SessionData | null {
  try {
    const parsed = sessionDataSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

const sessionKey = (sidHash: string): string => `sess:${sidHash}`;
const userSessionsKey = (userId: string): string => `user_sess:${userId}`;

/**
 * Server-side sessions in Redis. Only the SHA-256 of the session id is stored, so a Redis
 * dump cannot be replayed as cookies. Every user's session hashes are indexed in
 * `user_sess:{userId}` for "log out everywhere" and revocation on password/role change.
 */
@Injectable()
export class SessionService {
  constructor(private readonly redis: RedisService) {}

  async create(owner: SessionOwner, client: ClientInfo = {}): Promise<CreatedSession> {
    const now = Date.now();
    const data: SessionData = {
      userId: owner?.userId ?? null,
      role: owner?.role ?? null,
      createdAt: now,
      lastSeenAt: now,
      ip: client.ip ?? null,
      uaHash: client.userAgent === undefined ? null : sha256(client.userAgent).slice(0, 16),
    };
    const sid = randomBytes(32).toString('base64url');
    const sidHash = sha256(sid);
    const tx = this.redis
      .multi()
      .set(sessionKey(sidHash), JSON.stringify(data), 'PX', this.ttl(data, now));
    if (data.userId !== null) {
      tx.sadd(userSessionsKey(data.userId), sidHash).pexpire(
        userSessionsKey(data.userId),
        SESSION_ABSOLUTE_MS,
      );
    }
    await tx.exec();
    return { sid, data };
  }

  /** The session, or null if unknown, malformed, idle for 7 days or older than 30 days. */
  async get(sid: string): Promise<SessionData | null> {
    const raw = await this.redis.get(sessionKey(sha256(sid)));
    if (raw === null) return null;
    const data = parseSession(raw);
    const now = Date.now();
    if (
      data === null ||
      now - data.createdAt >= SESSION_ABSOLUTE_MS ||
      now - data.lastSeenAt >= SESSION_IDLE_MS
    ) {
      await this.revoke(sid, data);
      return null;
    }
    return data;
  }

  /**
   * Marks activity: extends the idle timeout, but writes to Redis at most once per
   * SESSION_TOUCH_INTERVAL_MS. Never extends past the absolute limit.
   */
  async touch(sid: string, data: SessionData): Promise<SessionData> {
    const now = Date.now();
    if (now - data.lastSeenAt < SESSION_TOUCH_INTERVAL_MS) return data;
    const touched = { ...data, lastSeenAt: now };
    // XX: do not resurrect a session revoked in the meantime.
    await this.redis.set(
      sessionKey(sha256(sid)),
      JSON.stringify(touched),
      'PX',
      this.ttl(touched, now),
      'XX',
    );
    return touched;
  }

  /**
   * Replaces the session id (login, register, password or role change): the old id stops
   * working at once. `owner` sets the user for the new session (login from anonymous).
   * Returns null when the old session does not exist.
   */
  async rotate(
    sid: string,
    owner?: SessionOwner,
    client?: ClientInfo,
  ): Promise<CreatedSession | null> {
    const old = await this.get(sid);
    if (old === null) return null;
    await this.revoke(sid, old);
    const nextOwner =
      owner === undefined
        ? old.userId !== null && old.role !== null
          ? { userId: old.userId, role: old.role }
          : null
        : owner;
    return this.create(nextOwner, client ?? {});
  }

  /** Deletes one session (logout). */
  async revoke(sid: string, known?: SessionData | null): Promise<void> {
    const sidHash = sha256(sid);
    const data = known === undefined ? await this.read(sidHash) : known;
    const tx = this.redis.multi().del(sessionKey(sidHash));
    if (data?.userId) tx.srem(userSessionsKey(data.userId), sidHash);
    await tx.exec();
  }

  /** Deletes every session of a user (logout everywhere, password reset, role change). */
  async revokeAllForUser(userId: string): Promise<number> {
    const hashes = await this.redis.smembers(userSessionsKey(userId));
    const tx = this.redis.multi();
    for (const sidHash of hashes) tx.del(sessionKey(sidHash));
    tx.del(userSessionsKey(userId));
    await tx.exec();
    return hashes.length;
  }

  private async read(sidHash: string): Promise<SessionData | null> {
    const raw = await this.redis.get(sessionKey(sidHash));
    return raw === null ? null : parseSession(raw);
  }

  /** Redis TTL: whichever comes first, the idle or the absolute expiry. */
  private ttl(data: SessionData, now: number): number {
    return Math.max(
      1,
      Math.min(data.lastSeenAt + SESSION_IDLE_MS, data.createdAt + SESSION_ABSOLUTE_MS) - now,
    );
  }
}
