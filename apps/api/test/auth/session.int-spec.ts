// SessionService against a real Redis (TASKS.md T4.1). Time-based rules use a fake Date;
// Redis TTLs run on real time and are checked separately with PTTL.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { inject } from 'vitest';

import { RedisService } from '../../src/infra/redis/redis.service.js';
import {
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
  SESSION_TOUCH_INTERVAL_MS,
  SessionService,
} from '../../src/modules/auth/session/session.service.js';
import { testEnv } from '../../src/test/env.fixture.js';

const USER = { userId: '0193a1b2-0000-7000-8000-000000000001', role: 'learner' as const };
const OTHER = { userId: '0193a1b2-0000-7000-8000-000000000002', role: 'author' as const };
const DAY = 24 * 60 * 60 * 1000;

describe('SessionService (real Redis)', () => {
  let redis: RedisService;
  let sessions: SessionService;

  beforeAll(() => {
    redis = new RedisService({ ...testEnv, REDIS_URL: inject('redisUrl') });
    sessions = new SessionService(redis);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await redis.flushdb();
  });

  afterAll(async () => {
    await redis.onApplicationShutdown();
  });

  async function allKeys(): Promise<string[]> {
    const keys: string[] = [];
    let cursor = '0';
    do {
      const [next, batch] = await redis.scan(cursor, 'COUNT', 100);
      cursor = next;
      keys.push(...batch);
    } while (cursor !== '0');
    return keys;
  }

  it('creates a 256-bit sid and stores only its hash (SCAN shows no raw sid)', async () => {
    const { sid } = await sessions.create(USER, { ip: '203.0.113.7', userAgent: 'Firefox' });
    const other = await sessions.create(null);
    expect(sid).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const keys = await allKeys();
    expect(keys.sort()).toEqual(
      [
        expect.stringMatching(/^sess:[0-9a-f]{64}$/),
        expect.stringMatching(/^sess:[0-9a-f]{64}$/),
        `user_sess:${USER.userId}`,
      ].sort(),
    );
    for (const key of keys) {
      expect(key).not.toContain(sid);
      expect(key).not.toContain(other.sid);
      const value =
        (await redis.type(key)) === 'set'
          ? (await redis.smembers(key)).join(',')
          : await redis.get(key);
      expect(value).not.toContain(sid);
      expect(value).not.toContain('Firefox'); // user agent is stored hashed
    }
    await expect(sessions.get(sid)).resolves.toMatchObject({ ...USER, ip: '203.0.113.7' });
    await expect(sessions.get(other.sid)).resolves.toMatchObject({ userId: null, role: null });
  });

  it('sets the Redis TTL to the 7-day idle timeout', async () => {
    const { sid } = await sessions.create(USER);
    const [key] = (await allKeys()).filter((k) => k.startsWith('sess:'));
    const ttl = await redis.pttl(key ?? '');
    expect(ttl).toBeGreaterThan(SESSION_IDLE_MS - 10_000);
    expect(ttl).toBeLessThanOrEqual(SESSION_IDLE_MS);
    await expect(sessions.get(sid)).resolves.not.toBeNull();
  });

  it('rotate issues a new sid and deletes the old one', async () => {
    const anonymous = await sessions.create(null);
    const rotated = await sessions.rotate(anonymous.sid, USER);
    expect(rotated).not.toBeNull();
    expect(rotated?.sid).not.toBe(anonymous.sid);
    await expect(sessions.get(anonymous.sid)).resolves.toBeNull();
    await expect(sessions.get(rotated?.sid ?? '')).resolves.toMatchObject(USER);
    // The user index holds exactly the new session.
    await expect(redis.scard(`user_sess:${USER.userId}`)).resolves.toBe(1);

    // Rotating again keeps the owner when none is given.
    const again = await sessions.rotate(rotated?.sid ?? '');
    await expect(sessions.get(again?.sid ?? '')).resolves.toMatchObject(USER);
    await expect(sessions.get(rotated?.sid ?? '')).resolves.toBeNull();
    await expect(sessions.rotate(anonymous.sid)).resolves.toBeNull();
  });

  it('revoke deletes one session; revokeAllForUser deletes every session of that user only', async () => {
    const a = await sessions.create(USER);
    const b = await sessions.create(USER);
    const c = await sessions.create(USER);
    const otherUser = await sessions.create(OTHER);

    await sessions.revoke(a.sid);
    await expect(sessions.get(a.sid)).resolves.toBeNull();
    await expect(redis.scard(`user_sess:${USER.userId}`)).resolves.toBe(2);

    await expect(sessions.revokeAllForUser(USER.userId)).resolves.toBe(2);
    await expect(sessions.get(b.sid)).resolves.toBeNull();
    await expect(sessions.get(c.sid)).resolves.toBeNull();
    await expect(redis.exists(`user_sess:${USER.userId}`)).resolves.toBe(0);
    await expect(sessions.get(otherUser.sid)).resolves.toMatchObject(OTHER);
  });

  it('touch writes at most once per 5 minutes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { sid, data } = await sessions.create(USER);

    vi.setSystemTime(Date.now() + SESSION_TOUCH_INTERVAL_MS - 1_000);
    const early = await sessions.touch(sid, data);
    expect(early).toBe(data);
    await expect(sessions.get(sid)).resolves.toMatchObject({ lastSeenAt: data.lastSeenAt });

    vi.setSystemTime(Date.now() + 2_000);
    const touched = await sessions.touch(sid, data);
    expect(touched.lastSeenAt).toBe(Date.now());
    await expect(sessions.get(sid)).resolves.toMatchObject({ lastSeenAt: Date.now() });
  });

  it('rejects a session idle for 7 days', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { sid } = await sessions.create(USER);
    vi.setSystemTime(Date.now() + SESSION_IDLE_MS);
    await expect(sessions.get(sid)).resolves.toBeNull();
    await expect(redis.scard(`user_sess:${USER.userId}`)).resolves.toBe(0);
  });

  it('rejects a session past the 30-day absolute limit even when it stays active', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { sid } = await sessions.create(USER);
    const start = Date.now();
    // Active every 6 days: never idle for 7 days.
    for (let day = 6; day < 30; day += 6) {
      vi.setSystemTime(start + day * DAY);
      const data = await sessions.get(sid);
      expect(data, `day ${day}`).not.toBeNull();
      if (data) await sessions.touch(sid, data);
    }
    vi.setSystemTime(start + SESSION_ABSOLUTE_MS);
    await expect(sessions.get(sid)).resolves.toBeNull();
    // The rejected session is removed, not just ignored.
    expect((await allKeys()).filter((key) => key.startsWith('sess:'))).toEqual([]);
  });

  it('never extends the Redis TTL beyond the absolute limit', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { sid, data } = await sessions.create(USER);
    vi.setSystemTime(data.createdAt + SESSION_ABSOLUTE_MS - DAY);
    await sessions.touch(sid, data);
    const [key] = (await allKeys()).filter((k) => k.startsWith('sess:'));
    // One day left of the absolute limit, not 7 days of idle time.
    expect(await redis.pttl(key ?? '')).toBeLessThanOrEqual(DAY);
  });

  it('treats a corrupt stored value as no session', async () => {
    const { sid } = await sessions.create(USER);
    const [key] = (await allKeys()).filter((k) => k.startsWith('sess:'));
    await redis.set(key ?? '', '{not json');
    await expect(sessions.get(sid)).resolves.toBeNull();
    await expect(redis.exists(key ?? '')).resolves.toBe(0);
  });
});
