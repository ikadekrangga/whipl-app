import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';

import { RedisService } from '../redis/redis.service.js';

/** SYSTEM_ARCHITECTURE.md §8: cache-aside entries live 10 minutes. */
export const CACHE_TTL_MS = 10 * 60_000;
/** Single-flight lock (SET NX PX 5000) held by the one request rebuilding a key. */
export const LOCK_TTL_MS = 5_000;
const WAIT_STEP_MS = 50;

/** Deletes the lock only if this request still owns it. */
const RELEASE_LOCK = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`;

/**
 * Redis cache-aside with a single-flight rebuild. Reads never fail because of Redis: when it is
 * unreachable the value is loaded from the database directly.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(private readonly redis: RedisService) {}

  /** The cached value of `key`, or `load()` stored under it. Cached data is re-validated. */
  async getOrLoad<S extends z.ZodType>(
    key: string,
    schema: S,
    load: () => Promise<z.input<S>>,
  ): Promise<z.output<S>> {
    const cached = await this.read(key, schema);
    if (cached.hit) return cached.value;

    const token = randomUUID();
    const lock = await this.attempt(() =>
      this.redis.set(`lock:${key}`, token, 'PX', LOCK_TTL_MS, 'NX'),
    );
    if (lock.ok && lock.value === 'OK') {
      try {
        // Parsed like a cache hit, so both give the same JSON (and the same ETag).
        const value = schema.parse(await load());
        await this.attempt(() => this.redis.set(key, JSON.stringify(value), 'PX', CACHE_TTL_MS));
        return value;
      } finally {
        await this.attempt(() => this.redis.eval(RELEASE_LOCK, 1, `lock:${key}`, token));
      }
    }
    if (lock.ok) {
      // Another request is rebuilding the key: wait for its value instead of hitting the DB.
      for (let waited = 0; waited < LOCK_TTL_MS; waited += WAIT_STEP_MS) {
        await sleep(WAIT_STEP_MS);
        const rebuilt = await this.read(key, schema);
        if (rebuilt.hit) return rebuilt.value;
      }
    }
    return schema.parse(await load());
  }

  /** Removes keys after a write (cache-aside invalidation). */
  async invalidate(...keys: string[]): Promise<void> {
    if (keys.length > 0) await this.attempt(() => this.redis.del(...keys));
  }

  /** Removes every key matching a glob pattern (SCAN, never KEYS). */
  async invalidatePattern(pattern: string): Promise<void> {
    await this.attempt(async () => {
      let cursor = '0';
      do {
        const [next, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
        if (keys.length > 0) await this.redis.del(...keys);
        cursor = next;
      } while (cursor !== '0');
    });
  }

  private async read<S extends z.ZodType>(
    key: string,
    schema: S,
  ): Promise<{ hit: true; value: z.output<S> } | { hit: false }> {
    const raw = await this.attempt(() => this.redis.get(key));
    if (!raw.ok || raw.value === null) return { hit: false };
    try {
      const parsed = schema.safeParse(JSON.parse(raw.value));
      if (parsed.success) return { hit: true, value: parsed.data };
    } catch {
      // Corrupt entry: fall through and rebuild it.
    }
    return { hit: false };
  }

  private async attempt<T>(
    command: () => Promise<T>,
  ): Promise<{ ok: true; value: T } | { ok: false }> {
    try {
      return { ok: true, value: await command() };
    } catch (error) {
      this.logger.warn(`cache unavailable (${error instanceof Error ? error.name : 'error'})`);
      return { ok: false };
    }
  }
}
