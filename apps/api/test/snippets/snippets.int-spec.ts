import { SNIPPET_QUOTA, snippetPageSchema, snippetSchema, uuidv7 } from '@whipl/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type IntegrationApp } from '../setup/app.js';
import { cmsClient, type Login } from '../setup/cms.js';

describe('/me/snippets (API_SPECIFICATION.md §4.4, US-08)', () => {
  let t: IntegrationApp;
  let cms: ReturnType<typeof cmsClient>;
  let alice: Login;
  let bob: Login;

  const create = (as: Login, body: object, headers: Record<string, string> = {}) =>
    cms.write(as, 'post', '/me/snippets', body).set(headers);
  const snippet = async (as: Login, title: string) =>
    snippetSchema.parse((await create(as, { title, code: `print("${title}")` }).expect(201)).body);
  const list = async (as: Login, query = '') =>
    snippetPageSchema.parse((await cms.get(as, `/me/snippets${query}`).expect(200)).body);

  /** Fills a user's quota directly in the database, leaving `free` slots. */
  async function fill(as: Login, free: number): Promise<void> {
    await t.prisma.snippet.createMany({
      data: Array.from({ length: SNIPPET_QUOTA - free }, (_, i) => ({
        id: uuidv7(),
        userId: as.userId,
        title: `isi ${i}`,
        code: '',
      })),
    });
  }

  beforeAll(async () => {
    t = await createTestApp();
    cms = cmsClient(t);
    [alice, bob] = await Promise.all([cms.login('learner'), cms.login('learner')]);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('401 without a session, 403 without the CSRF token', async () => {
    await cms.http().get('/api/v1/me/snippets').expect(401);
    const res = await cms.write(alice, 'post', '/me/snippets', { title: 'x', code: '' }, '');
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'csrf_invalid' });
  });

  it('US-08 AC1: a saved snippet is first in "Snippet Saya"; edits move it up again', async () => {
    const older = await snippet(alice, 'Lama');
    const created = await snippet(alice, 'Erosi v1');
    expect(created).toMatchObject({ title: 'Erosi v1', code: 'print("Erosi v1")', lessonId: null });

    const page = await list(alice);
    expect(page.items[0]).toEqual({
      id: created.id,
      title: 'Erosi v1',
      lessonId: null,
      updatedAt: created.updatedAt,
    });
    expect(page.items[0]).not.toHaveProperty('code');

    const edited = await cms
      .write(alice, 'patch', `/me/snippets/${older.id}`, { title: 'Lama v2' })
      .expect(200);
    expect(edited.body).toMatchObject({ title: 'Lama v2', code: 'print("Lama")' });
    expect((await list(alice)).items[0]?.id).toBe(older.id);
  });

  it("US-08 AC2: another user's snippet is 404 for read, update and delete", async () => {
    const mine = await snippet(alice, 'Rahasia');
    await cms.get(bob, `/me/snippets/${mine.id}`).expect(404);
    await cms.write(bob, 'patch', `/me/snippets/${mine.id}`, { title: 'curi' }).expect(404);
    await cms.write(bob, 'delete', `/me/snippets/${mine.id}`).expect(404);
    expect((await list(bob)).items.map((s) => s.id)).not.toContain(mine.id);

    const own = await cms.get(alice, `/me/snippets/${mine.id}`).expect(200);
    expect(own.body).toMatchObject({ title: 'Rahasia' });
    await cms.write(alice, 'delete', `/me/snippets/${mine.id}`).expect(204);
    await cms.get(alice, `/me/snippets/${mine.id}`).expect(404);
  });

  it('pages with an opaque cursor, without gaps or repeats', async () => {
    const user = await cms.login('learner');
    const ids = [];
    for (const n of [1, 2, 3, 4, 5]) ids.push((await snippet(user, `s${n}`)).id);

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const query: string = `?limit=2${cursor === null ? '' : `&cursor=${cursor}`}`;
      const page = await list(user, query);
      seen.push(...page.items.map((s) => s.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(ids.reverse());

    await cms.get(user, '/me/snippets?cursor=rusak').expect(400);
    await cms.get(user, '/me/snippets?limit=101').expect(400);
  });

  it(`snippet number ${SNIPPET_QUOTA + 1} is 422 quota_exceeded`, async () => {
    const user = await cms.login('learner');
    await fill(user, 1);
    await snippet(user, 'terakhir');
    const res = await create(user, { title: 'kelebihan', code: '' });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: 'quota_exceeded' });
    expect(await t.prisma.snippet.count({ where: { userId: user.userId } })).toBe(SNIPPET_QUOTA);
  });

  it('20 parallel POSTs with 5 slots left: exactly 5 succeed', async () => {
    const user = await cms.login('learner');
    await fill(user, 5);
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => create(user, { title: `paralel ${i}`, code: '' })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(5);
    expect(statuses.filter((s) => s === 422)).toHaveLength(15);
    expect(await t.prisma.snippet.count({ where: { userId: user.userId } })).toBe(SNIPPET_QUOTA);
  });

  it('the same Idempotency-Key creates one snippet (sequential and parallel)', async () => {
    const user = await cms.login('learner');
    const body = { title: 'Sekali', code: 'x = 1' };
    const first = await create(user, body, { 'Idempotency-Key': 'kunci-1' }).expect(201);
    const again = await create(user, body, { 'Idempotency-Key': 'kunci-1' }).expect(201);
    expect(again.body).toEqual(first.body);

    const parallel = await Promise.all(
      Array.from({ length: 5 }, () => create(user, body, { 'Idempotency-Key': 'kunci-2' })),
    );
    expect(parallel.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    expect(new Set(parallel.map((r) => (r.body as { id: string }).id)).size).toBe(1);

    expect(await t.prisma.snippet.count({ where: { userId: user.userId } })).toBe(2);
    // Keys are per user: the same key from someone else is a new snippet.
    await create(bob, body, { 'Idempotency-Key': 'kunci-1' }).expect(201);
    await create(user, body, { 'Idempotency-Key': 'ada spasi' }).expect(400);
  });

  it('validates the body: unknown lesson, too long code, empty title', async () => {
    const lesson = await create(alice, { title: 'x', code: '', lessonId: uuidv7() });
    expect(lesson.status).toBe(422);
    expect(lesson.body).toMatchObject({ errors: [expect.objectContaining({ path: 'lessonId' })] });
    await create(alice, { title: 'x', code: 'a'.repeat(20_001) }).expect(422);
    await create(alice, { title: '  ', code: '' }).expect(422);
  });

  it('limits writes to 60 per minute per user (429)', async () => {
    const user = await cms.login('learner');
    const first = await snippet(user, 'batas');
    for (let i = 1; i < 60; i += 1) {
      await cms.write(user, 'patch', `/me/snippets/${first.id}`, { code: `${i}` }).expect(200);
    }
    const limited = await cms.write(user, 'patch', `/me/snippets/${first.id}`, { code: 'x' });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    // Reads are not limited.
    await cms.get(user, `/me/snippets/${first.id}`).expect(200);
  });
});
