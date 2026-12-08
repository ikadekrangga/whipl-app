import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';

import { RATE_LIMIT_KEY, RateLimit, type RateLimitOptions } from './rate-limit.decorator.js';
import { byEmailAndIp, byIp, byUser, hashEmail } from './rate-limit.keys.js';
import { rateLimited } from './rate-limit.service.js';

const req = (patch: object) => ({ ip: '192.0.2.1', ...patch }) as unknown as FastifyRequest;

describe('rate-limit keys', () => {
  it('byEmailAndIp normalises the email and never puts it in the key in plain text', () => {
    const key = byEmailAndIp(req({ body: { email: ' Kadek@Example.com ' } }));
    expect(key).toBe(`${hashEmail('kadek@example.com')}:192.0.2.1`);
    expect(key).not.toContain('kadek');
  });

  it('byEmailAndIp falls back to the IP without a valid email', () => {
    expect(byEmailAndIp(req({ body: undefined }))).toBe('192.0.2.1');
    expect(byEmailAndIp(req({ body: { email: 'x' } }))).toBe('192.0.2.1');
  });

  it('byIp uses request.ip; byUser skips anonymous requests', () => {
    expect(byIp(req({}))).toBe('192.0.2.1');
    expect(byUser(req({ session: { userId: 'u1' } }))).toBe('u1');
    expect(byUser(req({ session: { userId: null } }))).toBeNull();
  });
});

describe('@RateLimit', () => {
  it('stacks several rules on one handler', () => {
    class Controller {
      @RateLimit('per-ip', 10, 60_000, byIp)
      @RateLimit('per-user', 60, 60_000, byUser)
      handler(): void {}
    }
    const rules = Reflect.getMetadata(
      RATE_LIMIT_KEY,
      Controller.prototype.handler,
    ) as RateLimitOptions[];
    expect(rules.map((rule) => [rule.scope, rule.limit])).toEqual([
      ['per-user', 60],
      ['per-ip', 10],
    ]);
  });
});

describe('rateLimited', () => {
  it('is a 429 with Retry-After in whole seconds (at least 1)', () => {
    expect(rateLimited(59_001).headers).toEqual({ 'Retry-After': '60' });
    expect(rateLimited(0).headers).toEqual({ 'Retry-After': '1' });
    expect(rateLimited(1).status).toBe(429);
  });
});
