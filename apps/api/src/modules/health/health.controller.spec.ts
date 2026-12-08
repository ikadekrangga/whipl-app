import { Reflector } from '@nestjs/core';
import type { FastifyReply } from 'fastify';
import { describe, expect, it, vi } from 'vitest';

import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import { HealthController, READY_CHECK_TIMEOUT_MS } from './health.controller.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { HealthRepository } from './health.repository.js';

const up = async (): Promise<void> => undefined;

function controllerWith(
  ping: () => Promise<void>,
  redisPing: () => Promise<unknown> = async () => 'PONG',
): HealthController {
  return new HealthController({ ping } as HealthRepository, { ping: redisPing } as RedisService);
}

function fakeReply(): FastifyReply & { statusCode?: number } {
  const reply = {
    status(code: number) {
      reply.statusCode = code;
      return reply;
    },
  } as FastifyReply & { statusCode?: number };
  return reply;
}

describe('HealthController', () => {
  it('live() reports ok', () => {
    expect(controllerWith(up).live()).toEqual({ status: 'ok' });
  });

  it('live() and ready() are marked @Public()', () => {
    const controller = controllerWith(up);
    const reflector = new Reflector();
    expect(reflector.get<boolean>(IS_PUBLIC_KEY, controller.live)).toBe(true);
    expect(reflector.get<boolean>(IS_PUBLIC_KEY, controller.ready)).toBe(true);
  });

  it('ready() is ok when the database and Redis answer', async () => {
    const reply = fakeReply();
    await expect(controllerWith(up).ready(reply)).resolves.toEqual({
      status: 'ok',
      checks: { database: 'ok', redis: 'ok' },
    });
    expect(reply.statusCode).toBeUndefined();
  });

  it('ready() is degraded with 503 when the connection fails', async () => {
    const reply = fakeReply();
    const failing = controllerWith(() => Promise.reject(new Error('connect ECONNREFUSED')));
    await expect(failing.ready(reply)).resolves.toEqual({
      status: 'degraded',
      checks: { database: 'fail', redis: 'ok' },
    });
    expect(reply.statusCode).toBe(503);
  });

  it('ready() is degraded with 503 when Redis fails', async () => {
    const reply = fakeReply();
    const failing = controllerWith(up, () => Promise.reject(new Error('ECONNREFUSED')));
    await expect(failing.ready(reply)).resolves.toEqual({
      status: 'degraded',
      checks: { database: 'ok', redis: 'fail' },
    });
    expect(reply.statusCode).toBe(503);
  });

  it('ready() treats a database that does not answer in time as down', async () => {
    vi.useFakeTimers();
    try {
      const reply = fakeReply();
      const hanging = controllerWith(() => new Promise<void>(() => undefined));
      const result = hanging.ready(reply);
      await vi.advanceTimersByTimeAsync(READY_CHECK_TIMEOUT_MS);
      await expect(result).resolves.toMatchObject({ checks: { database: 'fail' } });
      expect(reply.statusCode).toBe(503);
    } finally {
      vi.useRealTimers();
    }
  });
});
