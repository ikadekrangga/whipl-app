import { type UserRole, userResponseSchema, uuidv7 } from '@whipl/shared';
import { verify } from '@node-rs/argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createAdmin } from '../../prisma/create-admin.js';
import { hashPassword } from '../../src/common/security/password-hash.js';
import { SessionService } from '../../src/modules/auth/session/session.service.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

const PASSWORD = 'kuda-terbang-sore-hari';
const NEW_PASSWORD = 'perahu-kertas-di-kali';

interface Device {
  sid: string;
  csrf: string;
}

describe('/me account endpoints (API_SPECIFICATION.md §4.4)', () => {
  let t: IntegrationApp;
  let sessions: SessionService;
  const http = () => request(t.app.getHttpServer());

  /** A user with a real password, and one signed-in device. */
  async function newUser(role: UserRole = 'learner'): Promise<{ userId: string; device: Device }> {
    const userId = uuidv7();
    await t.prisma.user.create({
      data: {
        id: userId,
        email: `akun-${userId}@whipl.test`,
        displayName: 'Akun',
        role,
        passwordHash: await hashPassword(PASSWORD),
      },
    });
    return { userId, device: await signIn(userId, role) };
  }

  async function signIn(userId: string, role: UserRole): Promise<Device> {
    const { sid } = await sessions.create({ userId, role });
    return { sid, csrf: await csrfOf(sid) };
  }

  async function csrfOf(sid: string): Promise<string> {
    const res = await http().get('/api/v1/auth/csrf').set('Cookie', `whipl_sid=${sid}`);
    return (res.body as { csrfToken: string }).csrfToken;
  }

  const send = (device: Device, method: 'post' | 'patch' | 'delete', path: string, body: object) =>
    http()
      [method](`/api/v1${path}`)
      .set({
        Cookie: `whipl_sid=${device.sid}`,
        Origin: t.env.APP_ORIGIN,
        'X-CSRF-Token': device.csrf,
      })
      .send(body);

  const signedIn = async (sid: string) =>
    (await http().get('/api/v1/auth/me').set('Cookie', `whipl_sid=${sid}`)).status === 200;

  const sidFrom = (res: request.Response): string | undefined => {
    const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
    return cookies?.map((c) => /^whipl_sid=([^;]*)/.exec(c)?.[1]).find((v) => v !== undefined);
  };

  beforeAll(async () => {
    t = await createTestApp();
    sessions = t.app.get(SessionService);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('401 without a session; 403 without the CSRF token', async () => {
    await http().patch('/api/v1/me/profile').send({ displayName: 'X' }).expect(401);
    const { device } = await newUser();
    const res = await send({ ...device, csrf: '' }, 'patch', '/me/profile', {
      displayName: 'Baru',
    });
    expect(res.status).toBe(403);
  });

  it('PATCH /me/profile changes the display name', async () => {
    const { device } = await newUser();
    const res = await send(device, 'patch', '/me/profile', { displayName: '  Nama Baru ' }).expect(
      200,
    );
    expect(userResponseSchema.parse(res.body).user.displayName).toBe('Nama Baru');
    await send(device, 'patch', '/me/profile', { displayName: 'x' }).expect(422);
  });

  describe('POST /me/password', () => {
    it('rejects a wrong current password or a common new one (422 at the field)', async () => {
      const { device } = await newUser();
      const wrong = await send(device, 'post', '/me/password', {
        currentPassword: 'salah-sekali-bukan-ini',
        newPassword: NEW_PASSWORD,
      });
      expect(wrong.status).toBe(422);
      expect(wrong.body).toMatchObject({ errors: [{ path: 'currentPassword' }] });
      const common = await send(device, 'post', '/me/password', {
        currentPassword: PASSWORD,
        newPassword: '1234567890',
      });
      expect(common.body).toMatchObject({ errors: [{ path: 'newPassword' }] });
      // A wrong password does not end the session.
      expect(await signedIn(device.sid)).toBe(true);
    });

    it('changes the password, revokes the other sessions and rotates this one', async () => {
      const { userId, device } = await newUser();
      const other = await signIn(userId, 'learner');

      const res = await send(device, 'post', '/me/password', {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      }).expect(204);
      const rotated = sidFrom(res);
      expect(rotated).toBeDefined();
      expect(rotated).not.toBe(device.sid);

      expect(await signedIn(other.sid)).toBe(false);
      expect(await signedIn(device.sid)).toBe(false);
      expect(await signedIn(rotated ?? '')).toBe(true);

      const user = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(await verify(user.passwordHash ?? '', NEW_PASSWORD)).toBe(true);
      expect(
        await t.prisma.auditLog.count({
          where: { action: 'user.password_change', actorId: userId },
        }),
      ).toBe(1);
    });

    it('allows 5 password confirmations per 15 minutes (429 after)', async () => {
      const { device } = await newUser();
      const body = { currentPassword: 'salah-sekali-bukan-ini', newPassword: NEW_PASSWORD };
      for (let i = 0; i < 5; i += 1) await send(device, 'post', '/me/password', body).expect(422);
      const limited = await send(device, 'post', '/me/password', body);
      expect(limited.status).toBe(429);
    });
  });

  describe('DELETE /me', () => {
    it('needs the password (422)', async () => {
      const { userId, device } = await newUser();
      const res = await send(device, 'delete', '/me', { password: 'salah-sekali-bukan-ini' });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ errors: [{ path: 'password' }] });
      expect(await t.prisma.user.count({ where: { id: userId } })).toBe(1);
    });

    it('deletes the account: progress and snippets go, audit rows stay with actor_id NULL', async () => {
      const { userId, device } = await newUser();
      const other = await signIn(userId, 'learner');
      const category = await t.prisma.category.create({
        data: { id: uuidv7(), slug: `hapus-${userId.slice(-6)}`, name: 'Hapus' },
      });
      const series = await t.prisma.series.create({
        data: {
          id: uuidv7(),
          categoryId: category.id,
          slug: `hapus-${userId.slice(-6)}`,
          title: 'H',
        },
      });
      const lesson = await t.prisma.lesson.create({
        data: { id: uuidv7(), seriesId: series.id, slug: 'l', title: 'L', orderIndex: 0 },
      });
      await t.prisma.lessonProgress.create({ data: { userId, lessonId: lesson.id } });
      await t.prisma.snippet.create({ data: { id: uuidv7(), userId, title: 'S', code: '' } });
      await send(device, 'patch', '/me/profile', { displayName: 'Sebelum Hapus' }).expect(200);
      await send(device, 'post', '/me/password', {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      }).expect(204);
      const fresh = await signIn(userId, 'learner');

      const res = await send(fresh, 'delete', '/me', { password: NEW_PASSWORD }).expect(204);
      expect(String(res.headers['set-cookie'])).toContain('Max-Age=0');

      expect(await t.prisma.user.count({ where: { id: userId } })).toBe(0);
      expect(await t.prisma.lessonProgress.count({ where: { userId } })).toBe(0);
      expect(await t.prisma.snippet.count({ where: { userId } })).toBe(0);
      const audits = await t.prisma.auditLog.findMany({ where: { entityId: userId } });
      expect(audits.map((a) => a.action).sort()).toEqual(['user.delete', 'user.password_change']);
      expect(audits.every((a) => a.actorId === null)).toBe(true);
      expect(await signedIn(fresh.sid)).toBe(false);
      expect(await signedIn(other.sid)).toBe(false);
    });

    it('the last active admin cannot delete their account (409 last_admin)', async () => {
      await t.prisma.user.updateMany({ where: { role: 'admin' }, data: { role: 'author' } });
      const { userId, device } = await newUser('admin');
      const res = await send(device, 'delete', '/me', { password: PASSWORD });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'last_admin' });
      expect(await t.prisma.user.count({ where: { id: userId } })).toBe(1);
    });
  });
});

describe('create-admin script (DEPLOYMENT_GUIDE.md §11)', () => {
  let t: IntegrationApp;
  const common = new Set(['1234567890']);

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('creates an active admin with a hashed password, audited without an actor', async () => {
    const result = await createAdmin(
      t.prisma,
      { email: ' Root@Whipl.Test ', displayName: 'Root', password: PASSWORD },
      common,
    );
    expect(result.outcome).toBe('created');
    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: result.id } });
    expect(user).toMatchObject({ email: 'root@whipl.test', role: 'admin', status: 'active' });
    expect(await verify(user.passwordHash ?? '', PASSWORD)).toBe(true);
    const [audit] = await t.prisma.auditLog.findMany({ where: { entityId: result.id } });
    expect(audit).toMatchObject({ action: 'user.create_admin', actorId: null });

    const again = await createAdmin(
      t.prisma,
      { email: 'root@whipl.test', displayName: 'Root', password: PASSWORD },
      common,
    );
    expect(again).toEqual({ id: result.id, outcome: 'unchanged' });
  });

  it('promotes an existing account and keeps its password', async () => {
    const id = uuidv7();
    await t.prisma.user.create({
      data: { id, email: 'calon@whipl.test', displayName: 'Calon', status: 'disabled' },
    });
    const result = await createAdmin(
      t.prisma,
      { email: 'calon@whipl.test', displayName: 'Calon', password: '' },
      common,
    );
    expect(result).toEqual({ id, outcome: 'promoted' });
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({
      role: 'admin',
      status: 'active',
      passwordHash: null,
    });
  });

  it('refuses a short or common password', async () => {
    for (const password of ['pendek', '1234567890']) {
      await expect(
        createAdmin(
          t.prisma,
          { email: `baru-${password.length}@whipl.test`, displayName: 'Baru', password },
          common,
        ),
      ).rejects.toThrow();
    }
  });
});
