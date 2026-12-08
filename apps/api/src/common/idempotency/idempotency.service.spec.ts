import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { RedisService } from '../../infra/redis/redis.service.js';
import { IdempotencyService } from './idempotency.service.js';

const schema = z.object({ id: z.string() });

function fakeRedis(store = new Map<string, string>()) {
  return {
    store,
    set: vi.fn((key: string, value: string, ...flags: unknown[]) => {
      if (flags.includes('NX') && store.has(key)) return Promise.resolve(null);
      store.set(key, value);
      return Promise.resolve('OK');
    }),
    get: vi.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    del: vi.fn((key: string) => Promise.resolve(store.delete(key) ? 1 : 0)),
  };
}

const serviceWith = (redis: unknown) => new IdempotencyService(redis as RedisService);

describe('IdempotencyService', () => {
  it('runs work once per key and replays the stored result', async () => {
    const service = serviceWith(fakeRedis());
    const work = vi.fn(() => Promise.resolve({ id: 'a' }));
    await expect(service.run('s', 'k', schema, work)).resolves.toEqual({ id: 'a' });
    await expect(service.run('s', 'k', schema, work)).resolves.toEqual({ id: 'a' });
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('runs every time without a key', async () => {
    const service = serviceWith(fakeRedis());
    const work = vi.fn(() => Promise.resolve({ id: 'a' }));
    await service.run('s', undefined, schema, work);
    await service.run('s', undefined, schema, work);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('releases the key when work fails, so a retry runs again', async () => {
    const redis = fakeRedis();
    const service = serviceWith(redis);
    await expect(
      service.run('s', 'k', schema, () => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
    expect(redis.store.size).toBe(0);
    await expect(
      service.run('s', 'k', schema, () => Promise.resolve({ id: 'b' })),
    ).resolves.toEqual({ id: 'b' });
  });

  it('still runs the work when Redis is down', async () => {
    const service = serviceWith({ set: () => Promise.reject(new Error('down')) });
    await expect(
      service.run('s', 'k', schema, () => Promise.resolve({ id: 'c' })),
    ).resolves.toEqual({ id: 'c' });
  });
});
