import { createHash } from 'node:crypto';

import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createLogger } from '../../src/infra/logger/logger.js';
import { testEnv } from '../../src/test/env.fixture.js';
import {
  CLEANUP_PATTERN,
  CLEANUP_RESET_TOKENS,
  MAINTENANCE_QUEUE,
  type RunningWorker,
  startWorker,
} from '../../src/worker-runtime.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';
import { emailsTo, SMTP_URL, waitForEmail } from '../setup/mailpit.js';

const ORIGIN = testEnv.APP_ORIGIN;
const PASSWORD = 'kopi-susu-gula-aren';
const NEW_PASSWORD = 'teh-tarik-pakai-es';
// Mailpit keeps mail between local runs: every address is unique to this run.
const RUN = Date.now().toString(36);
let counter = 0;
const nextEmail = () => `reset-${RUN}-${(counter += 1)}@example.com`;
const nextIp = () => `198.18.${Math.floor(counter / 200)}.${(counter % 200) + 1}`;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function tokenFrom(text: string): string {
  const match = new RegExp(`${ORIGIN}/reset-password\\?token=([A-Za-z0-9_-]+)`).exec(text);
  if (match?.[1] === undefined) throw new Error('no reset link in email');
  return match[1];
}

describe('password reset (US-10, SECURITY_GUIDELINES.md §3)', () => {
  let t: IntegrationApp;
  let worker: RunningWorker;
  const workerLines: string[] = [];
  const tokensSeen: string[] = [];

  beforeAll(async () => {
    t = await createTestApp({
      TRUSTED_PROXY_CIDRS: ['127.0.0.1/32', '::1/128'],
      SMTP_URL,
    });
    worker = await startWorker(
      t.env,
      createLogger(t.env, { write: (line: string) => void workerLines.push(line) }),
    );
  });

  afterAll(async () => {
    await worker.close();
    await t.app.close();
  });

  const http = () => request(t.app.getHttpServer());

  /** POST with a fresh CSRF session, as a browser behind Nginx from `ip`. */
  async function post(path: string, body: object, ip = nextIp()) {
    const csrf = await http().get('/api/v1/auth/csrf');
    const cookie = [csrf.headers['set-cookie'] as string[] | string].flat()[0] ?? '';
    const sid = /^whipl_sid=([^;]+)/.exec(cookie)?.[1] ?? '';
    const res = await http()
      .post(`/api/v1/auth/${path}`)
      .set({
        Origin: ORIGIN,
        Cookie: `whipl_sid=${sid}`,
        'X-CSRF-Token': (csrf.body as { csrfToken: string }).csrfToken,
        'X-Forwarded-For': ip,
      })
      .send(body);
    const next = /whipl_sid=([^;]+)/.exec(
      [res.headers['set-cookie'] as string[] | string | undefined].flat()[0] ?? '',
    )?.[1];
    return { res, sid: next ?? sid };
  }

  const me = (sid: string) => http().get('/api/v1/auth/me').set('Cookie', `whipl_sid=${sid}`);

  async function registered(): Promise<string> {
    const email = nextEmail();
    const { res } = await post('register', { email, password: PASSWORD, displayName: 'Kadek' });
    expect(res.status).toBe(201);
    return email;
  }

  /** forgot → the token from the n-th email that arrives. */
  async function requestToken(email: string, nth = 1): Promise<string> {
    const { res } = await post('password/forgot', { email });
    expect(res.status).toBe(202);
    const token = tokenFrom((await waitForEmail(email, nth)).Text);
    tokensSeen.push(token);
    return token;
  }

  it('AC1: forgot answers 202 with the same message for any email; only real accounts get mail', async () => {
    const email = await registered();
    const unknown = nextEmail();

    const known = await post('password/forgot', { email: email.toUpperCase() });
    const missing = await post('password/forgot', { email: unknown });

    for (const { res } of [known, missing]) {
      expect(res.status).toBe(202);
      expect(res.headers['cache-control']).toBe('no-store');
    }
    expect(known.res.body).toEqual(missing.res.body);
    expect(known.res.body).toEqual({
      message: 'Jika email tersebut terdaftar, tautan reset password sudah dikirim.',
    });

    const mail = await waitForEmail(email);
    expect(mail.Subject).toBe('Reset password akun Whipl');
    const token = tokenFrom(mail.Text);
    tokensSeen.push(token);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 256 bits
    expect(mail.HTML).toContain(`${ORIGIN}/reset-password?token=${token}`);
    expect(await emailsTo(unknown)).toHaveLength(0);

    // Only the SHA-256 is stored, valid for 30 minutes.
    const stored = await t.prisma.passwordResetToken.findFirstOrThrow({
      where: { user: { email } },
    });
    expect(stored.tokenHash).toBe(sha256(token));
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBeGreaterThan(29 * 60_000);
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBeLessThanOrEqual(
      30 * 60_000 + 1_000,
    );
    expect(
      await t.prisma.auditLog.count({ where: { action: 'auth.password_reset_requested' } }),
    ).toBeGreaterThanOrEqual(1);
  });

  it('AC3: reset sets the new password and revokes every session of the user', async () => {
    const email = await registered();
    const first = await post('login', { email, password: PASSWORD });
    const second = await post('login', { email, password: PASSWORD });
    expect((await me(first.sid)).status).toBe(200);
    expect((await me(second.sid)).status).toBe(200);

    const token = await requestToken(email);
    const { res } = await post('password/reset', { token, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(204);

    expect((await me(first.sid)).status).toBe(401);
    expect((await me(second.sid)).status).toBe(401);
    expect((await post('login', { email, password: PASSWORD })).res.status).toBe(401);
    expect((await post('login', { email, password: NEW_PASSWORD })).res.status).toBe(200);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email } });
    expect(
      await t.prisma.auditLog.count({ where: { action: 'auth.password_reset', actorId: user.id } }),
    ).toBe(1);
  });

  it('AC2: a used token is rejected with 422 token_invalid', async () => {
    const email = await registered();
    const token = await requestToken(email);
    expect((await post('password/reset', { token, newPassword: NEW_PASSWORD })).res.status).toBe(
      204,
    );
    const again = await post('password/reset', { token, newPassword: 'jahe-merah-hangat' });
    expect(again.res.status).toBe(422);
    expect(again.res.body).toMatchObject({ code: 'token_invalid' });
  });

  it('AC2: an expired token (> 30 minutes) and an unknown token are rejected', async () => {
    const email = await registered();
    const token = await requestToken(email);
    await t.prisma.passwordResetToken.updateMany({
      where: { tokenHash: sha256(token) },
      data: { expiresAt: new Date(Date.now() - 1_000) },
    });
    const expired = await post('password/reset', { token, newPassword: NEW_PASSWORD });
    expect(expired.res.status).toBe(422);
    expect(expired.res.body).toMatchObject({ code: 'token_invalid' });

    const unknown = await post('password/reset', {
      token: 'x'.repeat(43),
      newPassword: NEW_PASSWORD,
    });
    expect(unknown.res.body).toMatchObject({ code: 'token_invalid' });
  });

  it('a new request expires the older token of the same user', async () => {
    const email = await registered();
    const older = await requestToken(email, 1);
    const newer = await requestToken(email, 2);
    expect(
      (await post('password/reset', { token: older, newPassword: NEW_PASSWORD })).res.status,
    ).toBe(422);
    expect(
      (await post('password/reset', { token: newer, newPassword: NEW_PASSWORD })).res.status,
    ).toBe(204);
  });

  it('a common new password → 422 on newPassword, and the token stays usable', async () => {
    const email = await registered();
    const token = await requestToken(email);
    const weak = await post('password/reset', { token, newPassword: '1234567890' });
    expect(weak.res.status).toBe(422);
    expect(weak.res.body).toMatchObject({
      code: 'validation_failed',
      errors: [{ path: 'newPassword' }],
    });
    expect((await post('password/reset', { token, newPassword: NEW_PASSWORD })).res.status).toBe(
      204,
    );
  });

  it('forgot is limited to 3 per hour per email, from any IP', async () => {
    const email = nextEmail();
    for (let i = 0; i < 3; i += 1) {
      expect((await post('password/forgot', { email })).res.status).toBe(202);
    }
    const fourth = await post('password/forgot', { email });
    expect(fourth.res.status).toBe(429);
    expect(Number(fourth.res.headers['retry-after'])).toBeGreaterThan(3500);
  });

  it('emails the owner when the account gets locked (T4.3 lockout)', async () => {
    const email = await registered();
    for (let ip = 1; ip <= 5; ip += 1) {
      for (let i = 0; i < 4; i += 1) {
        await post('login', { email, password: 'bukan-password-ini' }, `198.19.0.${ip}`);
      }
    }
    const mail = await waitForEmail(email);
    expect(mail.Subject).toBe('Login ke akun Whipl dikunci sementara');
    expect(mail.Text).toContain('Kadek');
  });

  it('the daily cleanup is scheduled and deletes tokens older than 24 hours', async () => {
    const connection = new Redis(t.env.REDIS_URL, { maxRetriesPerRequest: null });
    const queue = new Queue(MAINTENANCE_QUEUE, { connection });
    try {
      const schedulers = await queue.getJobSchedulers();
      expect(schedulers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: CLEANUP_RESET_TOKENS, pattern: CLEANUP_PATTERN }),
        ]),
      );

      const email = await registered();
      const user = await t.prisma.user.findUniqueOrThrow({ where: { email } });
      const old = await t.prisma.passwordResetToken.create({
        data: {
          id: '0193a4f0-0000-7000-8000-00000000c1ea',
          userId: user.id,
          tokenHash: sha256('old'),
          expiresAt: new Date(Date.now() - 24 * 60 * 60_000),
          createdAt: new Date(Date.now() - 25 * 60 * 60_000),
        },
      });
      await requestToken(email); // a fresh token that must survive

      await queue.add(CLEANUP_RESET_TOKENS, {});
      await expect
        .poll(() => t.prisma.passwordResetToken.findUnique({ where: { id: old.id } }), {
          timeout: 10_000,
        })
        .toBeNull();
      expect(await t.prisma.passwordResetToken.count({ where: { userId: user.id } })).toBe(1);
    } finally {
      await queue.close();
      await connection.quit();
    }
  });

  it('no reset token ever appears in the api or worker logs', () => {
    expect(tokensSeen.length).toBeGreaterThanOrEqual(5);
    const logs = t.rawLogs() + workerLines.join('');
    for (const token of tokensSeen) expect(logs).not.toContain(token);
    expect(logs).not.toContain('reset-password?token=');
  });
});
