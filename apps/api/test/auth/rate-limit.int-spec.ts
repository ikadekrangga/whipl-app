import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RateLimitService } from '../../src/common/rate-limit/rate-limit.service.js';
import { RedisService } from '../../src/infra/redis/redis.service.js';
import { testEnv } from '../../src/test/env.fixture.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

const ORIGIN = testEnv.APP_ORIGIN;
const PASSWORD = 'kopi-susu-gula-aren';
const WRONG = 'bukan-password-ini';

interface Browser {
  sid: string;
  csrf: string;
}

/** A client of one app: CSRF session plus POST helpers (optionally "via" X-Forwarded-For). */
function clientFor(t: IntegrationApp) {
  const http = () => request(t.app.getHttpServer());

  async function browser(): Promise<Browser> {
    const res = await http().get('/api/v1/auth/csrf');
    const cookie = [res.headers['set-cookie'] as string[] | string].flat()[0] ?? '';
    return {
      sid: /^whipl_sid=([^;]+)/.exec(cookie)?.[1] ?? '',
      csrf: (res.body as { csrfToken: string }).csrfToken,
    };
  }

  async function post(path: string, body: object, forwardedFor?: string) {
    const b = await browser();
    return http()
      .post(`/api/v1/auth/${path}`)
      .set({
        Origin: ORIGIN,
        Cookie: `whipl_sid=${b.sid}`,
        'X-CSRF-Token': b.csrf,
        ...(forwardedFor === undefined ? {} : { 'X-Forwarded-For': forwardedFor }),
      })
      .send(body);
  }

  return { post };
}

let emailCounter = 0;
const nextEmail = () => `rl${(emailCounter += 1)}@example.com`;

function retryAfter(res: request.Response): number {
  return Number(res.headers['retry-after']);
}

function expectRateLimited(res: request.Response, maxSeconds: number): void {
  expect(res.status).toBe(429);
  expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
  expect(res.body).toMatchObject({ code: 'rate_limited', status: 429 });
  expect(retryAfter(res)).toBeGreaterThan(0);
  expect(retryAfter(res)).toBeLessThanOrEqual(maxSeconds);
}

describe('rate limiting and lockout (API_SPECIFICATION.md §5, SECURITY_GUIDELINES.md §3)', () => {
  /** No trusted proxy (TRUSTED_PROXY_CIDRS empty): X-Forwarded-For must be ignored. */
  let direct: IntegrationApp;
  /** Behind Nginx (127.0.0.1 trusted): X-Forwarded-For names the client. */
  let proxied: IntegrationApp;
  let redis: RedisService;

  beforeAll(async () => {
    direct = await createTestApp();
    proxied = await createTestApp({ TRUSTED_PROXY_CIDRS: ['127.0.0.1/32', '::1/128'] });
    redis = direct.app.get(RedisService);
  });

  afterAll(async () => {
    await Promise.all([direct.app.close(), proxied.app.close()]);
  });

  async function register(app: IntegrationApp, email: string, forwardedFor?: string) {
    return clientFor(app).post(
      'register',
      { email, password: PASSWORD, displayName: 'Kadek' },
      forwardedFor,
    );
  }

  describe('register: 5 per hour per IP', () => {
    it('the 6th registration from the same IP gets 429, also with spoofed X-Forwarded-For', async () => {
      for (let i = 0; i < 5; i += 1) {
        // A different spoofed header each time: ignored, so all 5 count for one IP.
        expect((await register(direct, nextEmail(), `203.0.113.${i + 1}`)).status).toBe(201);
      }
      const sixth = await register(direct, nextEmail(), '198.51.100.77');
      expectRateLimited(sixth, 3600);
      expect(retryAfter(sixth)).toBeGreaterThan(3500);
    });

    it('behind a trusted proxy each client IP has its own limit', async () => {
      for (let i = 0; i < 5; i += 1) {
        expect((await register(proxied, nextEmail(), '192.0.2.10')).status).toBe(201);
      }
      expectRateLimited(await register(proxied, nextEmail(), '192.0.2.10'), 3600);
      expect((await register(proxied, nextEmail(), '192.0.2.11')).status).toBe(201);
    });
  });

  describe('login', () => {
    async function login(email: string, password: string, ip: string) {
      return clientFor(proxied).post('login', { email, password }, ip);
    }

    async function registeredEmail(): Promise<string> {
      const email = nextEmail();
      expect((await register(proxied, email, `192.0.2.${100 + emailCounter}`)).status).toBe(201);
      return email;
    }

    it('US-09 AC2: after 5 failures for one email+IP in 15 minutes the 6th attempt gets 429', async () => {
      const email = await registeredEmail();
      for (let i = 0; i < 5; i += 1) {
        expect((await login(email, WRONG, '198.51.100.1')).status).toBe(401);
      }
      // Blocked even with the right password: the limit is checked before the password.
      const sixth = await login(email, PASSWORD, '198.51.100.1');
      expectRateLimited(sixth, 15 * 60);
      expect(retryAfter(sixth)).toBeGreaterThan(14 * 60);

      // Another IP (same email) and the same IP with another email are not blocked.
      expect((await login(email, PASSWORD, '198.51.100.2')).status).toBe(200);
      expect((await login(nextEmail(), WRONG, '198.51.100.1')).status).toBe(401);
    });

    it('also limits unknown emails (no enumeration through the limiter)', async () => {
      const email = nextEmail();
      for (let i = 0; i < 5; i += 1) {
        expect((await login(email, WRONG, '198.51.100.3')).status).toBe(401);
      }
      expectRateLimited(await login(email, WRONG, '198.51.100.3'), 15 * 60);
    });

    it('a successful login resets the email+IP failure count', async () => {
      const email = await registeredEmail();
      for (let i = 0; i < 4; i += 1) await login(email, WRONG, '198.51.100.4');
      expect((await login(email, PASSWORD, '198.51.100.4')).status).toBe(200);
      for (let i = 0; i < 4; i += 1) {
        expect((await login(email, WRONG, '198.51.100.4')).status).toBe(401);
      }
    });

    it('locks the email for 1 hour after 20 failures from any IPs, and notifies once', async () => {
      const email = await registeredEmail();
      const notifications = () =>
        (proxied.rawLogs().match(/login lockout triggered/g) ?? []).length;
      const before = notifications();

      // 4 failures per IP stay under the per-IP limit; 5 IPs make 20 failures.
      for (let ip = 1; ip <= 5; ip += 1) {
        for (let i = 0; i < 4; i += 1) {
          expect((await login(email, WRONG, `203.0.113.${ip}`)).status).toBe(401);
        }
      }

      const fresh = await login(email, PASSWORD, '203.0.113.99');
      expectRateLimited(fresh, 3600);
      expect(retryAfter(fresh)).toBeGreaterThan(3500);
      expect(await redis.keys('lock:login:*')).toHaveLength(1);
      expect(notifications() - before).toBe(1);
      // The email never appears in Redis keys.
      const keys = [...(await redis.keys('rl:*')), ...(await redis.keys('lock:*'))];
      expect(keys.join(' ')).not.toContain(email);
    });
  });

  describe('RateLimitService', () => {
    it('is atomic: 20 concurrent hits with limit 5 admit exactly 5', async () => {
      const limits = direct.app.get(RateLimitService);
      const rule = { scope: 'concurrency', limit: 5, windowMs: 60_000 };
      const results = await Promise.all(
        Array.from({ length: 20 }, () => limits.hit(rule, 'same-key')),
      );
      expect(results.filter((r) => r.allowed)).toHaveLength(5);
      expect((await limits.peek(rule, 'same-key')).allowed).toBe(false);
      await limits.reset(rule, 'same-key');
      expect((await limits.peek(rule, 'same-key')).allowed).toBe(true);
    });
  });
});
