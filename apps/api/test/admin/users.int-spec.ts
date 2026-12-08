import { adminUserPageSchema, adminUserSchema, auditLogPageSchema, uuidv7 } from '@whipl/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type IntegrationApp } from '../setup/app.js';
import { cmsClient, type Login } from '../setup/cms.js';

describe('/admin/users and /admin/audit-logs (API_SPECIFICATION.md §4.5, US-14)', () => {
  let t: IntegrationApp;
  let cms: ReturnType<typeof cmsClient>;
  /** The only admin until the "second admin" tests. */
  let admin: Login;
  let author: Login;
  let learner: Login;

  const patch = (as: Login, id: string, body: object) =>
    cms.write(as, 'patch', `/admin/users/${id}`, body);
  const signedIn = async (as: Login) => (await cms.get(as, '/auth/me')).status === 200;
  const users = async (as: Login, query = '') =>
    adminUserPageSchema.parse((await cms.get(as, `/admin/users${query}`).expect(200)).body);

  beforeAll(async () => {
    t = await createTestApp();
    cms = cmsClient(t);
    admin = await cms.login('admin');
    author = await cms.login('author');
    learner = await cms.login('learner');
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('admin only: 401 without a session, 403 for author and learner', async () => {
    await cms.http().get('/api/v1/admin/users').expect(401);
    for (const as of [author, learner]) {
      await cms.get(as, '/admin/users').expect(403);
      await cms.get(as, '/admin/audit-logs').expect(403);
      await patch(as, learner.userId, { role: 'admin' }).expect(403);
    }
    const res = await cms.get(admin, '/admin/users').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('US-14 AC2: the only admin cannot demote or disable themselves (409 last_admin)', async () => {
    for (const body of [{ role: 'author' }, { status: 'disabled' }]) {
      const res = await patch(admin, admin.userId, body);
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'last_admin' });
    }
    expect(await signedIn(admin)).toBe(true);
    expect(await t.prisma.user.findUnique({ where: { id: admin.userId } })).toMatchObject({
      role: 'admin',
      status: 'active',
    });
  });

  it('US-14 AC1: a role change is audited with actor, target, old and new role', async () => {
    const target = await cms.login('learner');
    const res = await patch(admin, target.userId, { role: 'author' }).expect(200);
    expect(adminUserSchema.parse(res.body)).toMatchObject({ role: 'author', status: 'active' });

    const [audit] = await t.prisma.auditLog.findMany({
      where: { action: 'user.role_change', entityId: target.userId },
    });
    expect(audit).toMatchObject({
      actorId: admin.userId,
      entityType: 'user',
      metadata: { from: 'learner', to: 'author' },
    });
    // The target's sessions end, so the new role applies at once.
    expect(await signedIn(target)).toBe(false);
  });

  it('disabling a user ends their sessions; an unchanged value writes no audit row', async () => {
    const target = await cms.login('learner');
    await patch(admin, target.userId, { status: 'disabled' }).expect(200);
    expect(await signedIn(target)).toBe(false);
    expect(
      await t.prisma.auditLog.count({
        where: { action: 'user.status_change', entityId: target.userId },
      }),
    ).toBe(1);

    const again = await cms.login('learner');
    await patch(admin, again.userId, { role: 'learner' }).expect(200);
    expect(await signedIn(again)).toBe(true);
    expect(await t.prisma.auditLog.count({ where: { entityId: again.userId } })).toBe(0);
  });

  it('404 for an unknown user, 422 for an empty or unknown body', async () => {
    await patch(admin, uuidv7(), { role: 'author' }).expect(404);
    await patch(admin, 'bukan-uuid', { role: 'author' }).expect(404);
    await patch(admin, learner.userId, {}).expect(422);
    await patch(admin, learner.userId, { role: 'superadmin' }).expect(422);
    await patch(admin, learner.userId, { email: 'x@y.z' }).expect(422);
  });

  it('lists with search, filters and a cursor', async () => {
    const all = await users(admin, '?limit=100');
    expect(all.items[0]?.id).toBe(
      [...all.items]
        .map((u) => u.id)
        .sort()
        .reverse()[0],
    );
    expect(all.items[0]).not.toHaveProperty('passwordHash');

    const byEmail = await users(admin, `?q=${encodeURIComponent(author.userId.slice(-8))}`);
    expect(byEmail.items.map((u) => u.id)).toEqual([author.userId]);
    const authors = await users(admin, '?role=author');
    expect(authors.items.every((u) => u.role === 'author')).toBe(true);
    // LIKE wildcards are matched literally, not as "anything".
    expect((await users(admin, '?q=%25')).items).toEqual([]);
    expect((await users(admin, '?q=_')).items).toEqual([]);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await users(admin, `?limit=2${cursor === null ? '' : `&cursor=${cursor}`}`);
      seen.push(...page.items.map((u) => u.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(all.items.map((u) => u.id));
    await cms.get(admin, '/admin/users?cursor=rusak').expect(400);
  });

  it('audit logs: newest first, filters by action, actor and time, cursor paging', async () => {
    const page = auditLogPageSchema.parse(
      (await cms.get(admin, '/admin/audit-logs?action=user.role_change').expect(200)).body,
    );
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((e) => e.action === 'user.role_change')).toBe(true);
    const ids = page.items.map((e) => BigInt(e.id));
    expect(ids).toEqual([...ids].sort((x, y) => (x > y ? -1 : 1)));

    const mine = auditLogPageSchema.parse(
      (await cms.get(admin, `/admin/audit-logs?actorId=${admin.userId}`).expect(200)).body,
    );
    expect(mine.items.every((e) => e.actorId === admin.userId)).toBe(true);

    const future = encodeURIComponent(new Date(Date.now() + 60_000).toISOString());
    const none = auditLogPageSchema.parse(
      (await cms.get(admin, `/admin/audit-logs?from=${future}`).expect(200)).body,
    );
    expect(none.items).toEqual([]);

    const first = auditLogPageSchema.parse(
      (await cms.get(admin, '/admin/audit-logs?limit=1').expect(200)).body,
    );
    const second = auditLogPageSchema.parse(
      (await cms.get(admin, `/admin/audit-logs?limit=1&cursor=${first.nextCursor}`).expect(200))
        .body,
    );
    expect(BigInt(second.items[0]?.id ?? '0')).toBeLessThan(BigInt(first.items[0]?.id ?? '0'));

    await cms.get(admin, '/admin/audit-logs?cursor=abc').expect(400);
    await cms
      .get(admin, '/admin/audit-logs?from=2026-12-09T00:00:00Z&to=2026-12-01T00:00:00Z')
      .expect(400);
  });
  it('with two admins one may step down; demoting each other at once leaves one admin', async () => {
    const second = await cms.login('admin');
    await patch(second, second.userId, { role: 'author' }).expect(200);

    const third = await cms.login('admin');
    const [a, b] = await Promise.all([
      patch(admin, third.userId, { role: 'learner' }),
      patch(third, admin.userId, { role: 'learner' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(await t.prisma.user.count({ where: { role: 'admin', status: 'active' } })).toBe(1);
  });
});
