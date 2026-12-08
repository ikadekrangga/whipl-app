import { randomBytes } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { RedisService } from '../../infra/redis/redis.service.js';
import { AppError } from '../errors/app-error.js';

/** One sliding-window rule: at most `limit` events per `windowMs` for each key. */
export interface RateLimitRule {
  /** Names the counter, e.g. `register`; the Redis key is `rl:{scope}:{key}`. */
  scope: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Events in the window, including this one when it was counted. */
  count: number;
  /** When `allowed` is false: ms until the oldest event leaves the window. */
  retryAfterMs: number;
}

// Sliding window in a sorted set (score = event time in ms). One atomic script so
// concurrent requests on several api replicas cannot both take the last slot. Time comes
// from Redis (TIME), so replicas with skewed clocks share one timeline.
// KEYS[1] = counter, ARGV = windowMs, limit, member ('' = peek: check without counting).
const SLIDING_WINDOW = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
if count >= limit then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return {0, count, tonumber(oldest[2]) + window - now}
end
if ARGV[3] ~= '' then
  redis.call('ZADD', KEYS[1], now, ARGV[3])
  redis.call('PEXPIRE', KEYS[1], window)
  count = count + 1
end
return {1, count, 0}
`;

const counterKey = (rule: RateLimitRule, key: string): string => `rl:${rule.scope}:${key}`;

/** The 429 error with `Retry-After` in whole seconds (API_SPECIFICATION.md §2, §5). */
export function rateLimited(retryAfterMs: number): AppError {
  return new AppError('rate_limited', {
    detail: 'Terlalu banyak percobaan. Coba lagi nanti.',
    headers: { 'Retry-After': String(Math.max(1, Math.ceil(retryAfterMs / 1000))) },
  });
}

/** Sliding-window counters in Redis (SYSTEM_ARCHITECTURE.md §10.2). */
@Injectable()
export class RateLimitService {
  constructor(private readonly redis: RedisService) {}

  /** Counts one event if the limit allows it. */
  hit(rule: RateLimitRule, key: string): Promise<RateLimitResult> {
    return this.run(rule, key, `${Date.now()}-${randomBytes(6).toString('base64url')}`);
  }

  /** Whether one more event would be allowed, without counting it. */
  peek(rule: RateLimitRule, key: string): Promise<RateLimitResult> {
    return this.run(rule, key, '');
  }

  /** Counts one event, or throws 429 when the limit is reached. */
  async consume(rule: RateLimitRule, key: string): Promise<void> {
    const result = await this.hit(rule, key);
    if (!result.allowed) throw rateLimited(result.retryAfterMs);
  }

  async reset(rule: RateLimitRule, key: string): Promise<void> {
    await this.redis.del(counterKey(rule, key));
  }

  private async run(rule: RateLimitRule, key: string, member: string): Promise<RateLimitResult> {
    const reply = (await this.redis.eval(
      SLIDING_WINDOW,
      1,
      counterKey(rule, key),
      rule.windowMs,
      rule.limit,
      member,
    )) as [number, number, number];
    return { allowed: reply[0] === 1, count: reply[1], retryAfterMs: reply[2] };
  }
}
