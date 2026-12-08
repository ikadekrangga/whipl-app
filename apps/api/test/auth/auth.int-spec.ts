import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { RedisService } from '../../src/infra/redis/redis.service.js';
import { testEnv } from '../../src/test/env.fixture.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

const ORIGIN = testEnv.APP_ORIGIN;
const PASSWORD = 'kopi-susu-gula-aren';

/** A browser: keeps the session cookie (Secure cookies are sent by hand) and the CSRF token. */
interface Browser {
  sid: string | null;
  csrf: string;
  /** Client IP, sent as X-Forwarded-For through the trusted proxy (own rate-limit bucket). */
  ip?: string;
}

function sidFrom(res: request.Response): string | null | undefined {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  const cookie = [header ?? []].flat().find((value) => value.startsWith('whipl_sid='));
  if (cookie === undefined) return undefined; // cookie unchanged
  const value = /^whipl_sid=([^;]*)/.exec(cookie)?.[1] ?? '';
  return value === '' ? null : value;
}

describe('auth endpoints (API_SPECIFICATION.md §4.2)', () => {
  let t: IntegrationApp;
  let redis: RedisService;
  let emailCounter = 0;
  let browserCounter = 0;
  const nextEmail = () => `pengguna${(emailCounter += 1)}@example.com`;

  beforeAll(async () => {
    // Requests arrive "through Nginx", so each browser has its own IP and the
    // per-IP limits of T4.3 do not couple the tests (rate-limit.int-spec.ts covers them).
    t = await createTestApp({ TRUSTED_PROXY_CIDRS: ['127.0.0.1/32', '::1/128'] });
    redis = t.app.get(RedisService);
  });

  afterAll(async () => {
    await t.app.close();
  });

  const http = () => request(t.app.getHttpServer());

  /** GET /auth/csrf, like the web app does before its first form. */
  async function openBrowser(): Promise<Browser> {
    const res = await http().get('/api/v1/auth/csrf');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    browserCounter += 1;
    return {
      sid: sidFrom(res) ?? null,
      csrf: (res.body as { csrfToken: string }).csrfToken,
      ip: `10.0.${Math.floor(browserCounter / 250)}.${(browserCounter % 250) + 1}`,
    };
  }

  async function refreshCsrf(browser: Browser): Promise<void> {
    const res = await http().get('/api/v1/auth/csrf').set('Cookie', `whipl_sid=${browser.sid}`);
    browser.csrf = (res.body as { csrfToken: string }).csrfToken;
  }

  /** POST as the browser; the session cookie follows Set-Cookie like a real browser. */
  async function post(
    browser: Browser,
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<request.Response> {
    let req = http()
      .post(`/api/v1/auth/${path}`)
      .set({
        Origin: ORIGIN,
        'X-CSRF-Token': browser.csrf,
        ...(browser.ip === undefined ? {} : { 'X-Forwarded-For': browser.ip }),
        ...headers,
      });
    if (browser.sid !== null) req = req.set('Cookie', `whipl_sid=${browser.sid}`);
    const res = await (body === undefined ? req : req.send(body));
    const sid = sidFrom(res);
    if (sid !== undefined) browser.sid = sid;
    return res;
  }

  const me = (sid: string | null) => {
    const req = http().get('/api/v1/auth/me');
    return sid === null ? req : req.set('Cookie', `whipl_sid=${sid}`);
  };

  async function registered(email = nextEmail()): Promise<{ browser: Browser; email: string }> {
    const browser = await openBrowser();
    const res = await post(browser, 'register', {
      email,
      password: PASSWORD,
      displayName: 'Kadek',
    });
    expect(res.status).toBe(201);
    await refreshCsrf(browser);
    return { browser, email };
  }

  async function auditActions(action: string): Promise<number> {
    return t.prisma.auditLog.count({ where: { action } });
  }

  describe('register (US-09 AC1)', () => {
    it('creates the account, starts a new session and sets an HttpOnly; Secure; SameSite=Lax cookie', async () => {
      const browser = await openBrowser();
      const anonymousSid = browser.sid;
      expect(anonymousSid).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const res = await post(browser, 'register', {
        email: '  Kadek@Example.COM ',
        password: PASSWORD,
        displayName: ' Kadek ',
      });

      expect(res.status).toBe(201);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.body).toEqual({
        user: {
          id: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
          email: 'kadek@example.com',
          displayName: 'Kadek',
          role: 'learner',
          createdAt: expect.any(String) as unknown,
        },
      });
      const cookie = [res.headers['set-cookie'] as string[] | string].flat()[0] ?? '';
      expect(cookie).toMatch(/^whipl_sid=[A-Za-z0-9_-]{43}; /);
      for (const attribute of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) {
        expect(cookie.split('; ')).toContain(attribute);
      }

      // Session fixation: the anonymous id is replaced and no longer works.
      expect(browser.sid).not.toBe(anonymousSid);
      expect((await me(browser.sid)).body).toEqual(res.body);
      expect((await me(anonymousSid)).status).toBe(401);

      const user = await t.prisma.user.findUniqueOrThrow({ where: { email: 'kadek@example.com' } });
      expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
      expect(await auditActions('auth.register')).toBeGreaterThanOrEqual(1);
    });

    it('answers 409 with a neutral message for a registered email (any letter case)', async () => {
      const { email } = await registered();
      const browser = await openBrowser();
      const res = await post(browser, 'register', {
        email: email.toUpperCase(),
        password: PASSWORD,
        displayName: 'Kadek',
      });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({
        code: 'conflict',
        detail: 'Tidak dapat mendaftar dengan email ini.',
      });
    });

    it('rejects a common password with 422 on the password field', async () => {
      const browser = await openBrowser();
      const res = await post(browser, 'register', {
        email: nextEmail(),
        password: 'QwertyUiop',
        displayName: 'Kadek',
      });
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toMatch(/^application\/problem\+json/);
      expect(res.body).toMatchObject({
        code: 'validation_failed',
        errors: [{ path: 'password', message: 'Password ini terlalu umum. Pilih password lain.' }],
      });
    });

    it('rejects invalid input with 422 and a field list', async () => {
      const browser = await openBrowser();
      const res = await post(browser, 'register', { email: 'x', password: 'pendek' });
      expect(res.status).toBe(422);
      const paths = (res.body as { errors: { path: string }[] }).errors.map((e) => e.path);
      expect(paths).toEqual(expect.arrayContaining(['email', 'password', 'displayName']));
    });
  });

  describe('CSRF and Origin (SECURITY_GUIDELINES.md §9)', () => {
    const body = () => ({ email: nextEmail(), password: PASSWORD, displayName: 'Kadek' });

    it('403 csrf_invalid without the X-CSRF-Token header', async () => {
      const browser = await openBrowser();
      const res = await post(browser, 'register', body(), { 'X-CSRF-Token': '' });
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ code: 'csrf_invalid' });
    });

    it('403 for a token of another session and without any session', async () => {
      const victim = await openBrowser();
      const attacker = await openBrowser();
      const res = await post(victim, 'register', body(), { 'X-CSRF-Token': attacker.csrf });
      expect(res.status).toBe(403);

      const noSession = { sid: null, csrf: victim.csrf };
      expect((await post(noSession, 'register', body())).status).toBe(403);
    });

    it('403 for a foreign or missing Origin, even with a valid token', async () => {
      const browser = await openBrowser();
      const foreign = await post(browser, 'register', body(), { Origin: 'https://evil.example' });
      expect(foreign.status).toBe(403);
      expect(foreign.body).toMatchObject({ code: 'csrf_invalid' });

      const missing = await http()
        .post('/api/v1/auth/register')
        .set({ Cookie: `whipl_sid=${browser.sid}`, 'X-CSRF-Token': browser.csrf })
        .send(body());
      expect(missing.status).toBe(403);
    });

    it('GET /auth/csrf keeps an existing session and returns the same token', async () => {
      const browser = await openBrowser();
      const res = await http().get('/api/v1/auth/csrf').set('Cookie', `whipl_sid=${browser.sid}`);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(res.body).toEqual({ csrfToken: browser.csrf });
    });
  });

  describe('login', () => {
    it('signs in with a new session id and records the login', async () => {
      const { email } = await registered();
      const browser = await openBrowser();
      const before = browser.sid;

      const res = await post(browser, 'login', { email: email.toUpperCase(), password: PASSWORD });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ user: { email, role: 'learner' } });
      expect(browser.sid).not.toBe(before);
      expect((await me(browser.sid)).status).toBe(200);
      expect((await me(before)).status).toBe(401);
      const user = await t.prisma.user.findUniqueOrThrow({ where: { email } });
      expect(user.lastLoginAt).not.toBeNull();
      expect(
        await t.prisma.auditLog.count({
          where: { action: 'auth.login_success', actorId: user.id },
        }),
      ).toBe(1);
    });

    it('answers wrong password and unknown email identically (401 invalid_credentials)', async () => {
      const { email } = await registered();
      const browser = await openBrowser();
      const wrong = await post(browser, 'login', { email, password: 'salah-password-ini' });
      const unknown = await post(browser, 'login', {
        email: 'tidak-ada@example.com',
        password: 'salah-password-ini',
      });

      for (const res of [wrong, unknown]) {
        expect(res.status).toBe(401);
        expect(res.headers['set-cookie']).toBeUndefined();
      }
      const strip = (body: object) => ({ ...body, requestId: undefined });
      expect(strip(wrong.body as object)).toEqual(strip(unknown.body as object));
      expect(wrong.body).toMatchObject({
        code: 'invalid_credentials',
        detail: 'Email atau password salah.',
      });

      // Failed logins are audited asynchronously.
      await expect
        .poll(() => t.prisma.auditLog.findMany({ where: { action: 'auth.login_failed' } }))
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({ metadata: { email, reason: 'wrong_password' } }),
            expect.objectContaining({
              actorId: null,
              metadata: { email: 'tidak-ada@example.com', reason: 'unknown_email' },
            }),
          ]),
        );
    });

    it('403 account_disabled for a disabled account, only with the right password', async () => {
      const { email } = await registered();
      await t.prisma.user.update({ where: { email }, data: { status: 'disabled' } });
      const browser = await openBrowser();

      const right = await post(browser, 'login', { email, password: PASSWORD });
      expect(right.status).toBe(403);
      expect(right.body).toMatchObject({ code: 'account_disabled' });

      const wrong = await post(browser, 'login', { email, password: 'salah-password-ini' });
      expect(wrong.status).toBe(401);
    });

    it('takes the same time for a registered and an unknown email (< 50 ms, mean of 20)', async () => {
      const { email } = await registered();
      const browser = await openBrowser();
      const attempt = async (address: string): Promise<number> => {
        // 41 failures exceed the login limits on purpose: clear the counters (unmeasured).
        const counters = [...(await redis.keys('rl:*')), ...(await redis.keys('lock:*'))];
        if (counters.length > 0) await redis.del(...counters);
        const started = performance.now();
        const res = await post(browser, 'login', {
          email: address,
          password: 'salah-password-ini',
        });
        expect(res.status).toBe(401);
        return performance.now() - started;
      };
      // Warm-up, then interleave so load changes affect both sides equally.
      await attempt(email);
      await attempt('pemanasan@example.com');
      const known: number[] = [];
      const unknown: number[] = [];
      for (let i = 0; i < 20; i += 1) {
        known.push(await attempt(email));
        unknown.push(await attempt(`tidak-terdaftar-${i}@example.com`));
      }
      const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
      expect(Math.abs(mean(known) - mean(unknown))).toBeLessThan(50);
    }, 60_000);
  });

  describe('logout (US-09 AC3), logout-all and me', () => {
    it('deletes the session in Redis, clears the cookie, and the old cookie stops working', async () => {
      const { browser } = await registered();
      const oldSid = browser.sid;
      const keysBefore = await redis.keys('sess:*');

      const res = await post(browser, 'logout');

      expect(res.status).toBe(204);
      const cookie = [res.headers['set-cookie'] as string[] | string].flat()[0] ?? '';
      expect(cookie).toMatch(/^whipl_sid=; .*Max-Age=0/);
      expect(await redis.keys('sess:*')).toHaveLength(keysBefore.length - 1);
      const after = await me(oldSid);
      expect(after.status).toBe(401);
      expect(after.body).toMatchObject({ code: 'unauthenticated' });
      expect(await auditActions('auth.logout')).toBeGreaterThanOrEqual(1);
    });

    it('logout-all revokes every session of the user', async () => {
      const { browser: first, email } = await registered();
      const second = await openBrowser();
      expect((await post(second, 'login', { email, password: PASSWORD })).status).toBe(200);
      await refreshCsrf(second);

      const firstSid = first.sid;
      const secondSid = second.sid;
      expect((await post(second, 'logout-all')).status).toBe(204);

      expect((await me(firstSid)).status).toBe(401);
      expect((await me(secondSid)).status).toBe(401);
      expect(await auditActions('auth.logout_all')).toBeGreaterThanOrEqual(1);
    });

    it('logout and me need a signed-in session (401)', async () => {
      const browser = await openBrowser();
      expect((await post(browser, 'logout')).status).toBe(401);
      expect((await me(browser.sid)).status).toBe(401);
      expect((await me(null)).status).toBe(401);
    });

    it('me answers 401 and drops the session once the account is disabled', async () => {
      const { browser, email } = await registered();
      await t.prisma.user.update({ where: { email }, data: { status: 'disabled' } });
      const res = await me(browser.sid);
      expect(res.status).toBe(401);
      expect(sidFrom(res)).toBeNull();
    });
  });
});
