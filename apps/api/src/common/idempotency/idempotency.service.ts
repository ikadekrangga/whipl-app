import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

import { Injectable, Logger } from '@nestjs/common';
import type { z } from 'zod';

import { RedisService } from '../../infra/redis/redis.service.js';
import { AppError } from '../errors/app-error.js';

/** API_SPECIFICATION.md §1: an Idempotency-Key is remembered for 24 hours. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;
const PENDING = 'pending';
const WAIT_STEP_MS = 50;
const WAIT_STEPS = 100;

/**
 * Runs `work` once per (scope, key): a repeat gets the stored result of the first call. A
 * repeat that arrives while the first is still running waits for it. Keys are hashed, so
 * nothing the client sent appears in Redis as is.
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly redis: RedisService) {}

  async run<S extends z.ZodType>(
    scope: string,
    key: string | undefined,
    schema: S,
    work: () => Promise<z.output<S>>,
  ): Promise<z.output<S>> {
    if (key === undefined) return work();
    const redisKey = `idem:${scope}:${createHash('sha256').update(key).digest('hex')}`;

    for (let step = 0; step < WAIT_STEPS; step += 1) {
      let claimed: string | null;
      let stored: string | null = null;
      try {
        claimed = await this.redis.set(redisKey, PENDING, 'PX', IDEMPOTENCY_TTL_MS, 'NX');
        if (claimed === null) stored = await this.redis.get(redisKey);
      } catch (error) {
        // Without Redis the request still succeeds, only without deduplication.
        this.logger.warn(`idempotency unavailable (${(error as Error).name})`);
        return work();
      }
      if (claimed !== null) return this.first(redisKey, schema, work);
      if (stored !== null && stored !== PENDING) return schema.parse(JSON.parse(stored));
      // Still pending, or the first attempt failed and released the key: try again.
      await sleep(WAIT_STEP_MS);
    }
    throw new AppError('conflict', { detail: 'Permintaan yang sama masih diproses.' });
  }

  private async first<S extends z.ZodType>(
    redisKey: string,
    schema: S,
    work: () => Promise<z.output<S>>,
  ): Promise<z.output<S>> {
    let result: z.output<S>;
    try {
      result = await work();
    } catch (error) {
      // A failed request may be retried with the same key.
      await this.redis.del(redisKey).catch(() => undefined);
      throw error;
    }
    await this.redis
      .set(redisKey, JSON.stringify(schema.parse(result)), 'PX', IDEMPOTENCY_TTL_MS)
      .catch(() => undefined);
    return result;
  }
}
