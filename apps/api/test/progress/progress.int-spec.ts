import { lessonProgressSchema, progressOverviewSchema, uuidv7 } from '@whipl/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ContentStatus } from '../../src/generated/prisma/client.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';
import { cmsClient, type Login } from '../setup/cms.js';

describe('/me/progress (API_SPECIFICATION.md §4.4, US-11)', () => {
  let t: IntegrationApp;
  let cms: ReturnType<typeof cmsClient>;
  let alice: Login;
  let bob: Login;
  let seriesId: string;
  /** Published lessons a, b, c; d is a draft; hidden is published inside a draft series. */
  const lesson: Record<'a' | 'b' | 'c' | 'd' | 'hidden', string> = {
    a: '',
    b: '',
    c: '',
    d: '',
    hidden: '',
  };

  const put = (as: Login, lessonId: string, status: string, csrf?: string) =>
    cms.write(as, 'put', `/me/progress/${lessonId}`, { status }, csrf);
  const overview = async (as: Login) =>
    progressOverviewSchema.parse((await cms.get(as, '/me/progress').expect(200)).body);

  async function series(slug: string, status: ContentStatus): Promise<string> {
    const category = await t.prisma.category.upsert({
      where: { slug: 'progress' },
      create: { id: uuidv7(), slug: 'progress', name: 'Progress' },
      update: {},
    });
    const created = await t.prisma.series.create({
      data: { id: uuidv7(), categoryId: category.id, slug, title: slug, status },
    });
    return created.id;
  }

  async function addLesson(sid: string, slug: string, orderIndex: number, status: ContentStatus) {
    const created = await t.prisma.lesson.create({
      data: { id: uuidv7(), seriesId: sid, slug, title: slug, orderIndex, status },
    });
    return created.id;
  }

  beforeAll(async () => {
    t = await createTestApp();
    cms = cmsClient(t);
    [alice, bob] = await Promise.all([cms.login('learner'), cms.login('learner')]);
    seriesId = await series('progress-series', 'published');
    lesson.a = await addLesson(seriesId, 'a', 0, 'published');
    lesson.b = await addLesson(seriesId, 'b', 1, 'published');
    lesson.c = await addLesson(seriesId, 'c', 2, 'published');
    lesson.d = await addLesson(seriesId, 'd', 3, 'draft');
    lesson.hidden = await addLesson(await series('draft-series', 'draft'), 'h', 0, 'published');
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('401 without a session, 403 without the CSRF token', async () => {
    await cms.http().get('/api/v1/me/progress').expect(401);
    await cms
      .http()
      .put(`/api/v1/me/progress/${lesson.a}`)
      .set('Origin', t.env.APP_ORIGIN)
      .send({ status: 'completed' })
      .expect(401);
    const res = await put(alice, lesson.a, 'completed', '');
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'csrf_invalid' });
  });

  it('US-11 AC1: marking a lesson completed returns 200 and the series progress grows', async () => {
    expect(await overview(alice)).toEqual({ lessons: [], series: [] });

    const started = await put(alice, lesson.a, 'in_progress').expect(200);
    expect(started.headers['cache-control']).toBe('no-store');
    expect(lessonProgressSchema.parse(started.body)).toEqual({
      lessonId: lesson.a,
      status: 'in_progress',
      completedAt: null,
    });
    expect((await overview(alice)).series).toEqual([{ seriesId, completed: 0, total: 3 }]);

    const done = lessonProgressSchema.parse(
      (await put(alice, lesson.b, 'completed').expect(200)).body,
    );
    expect(done.status).toBe('completed');
    expect(done.completedAt).not.toBeNull();
    const after = await overview(alice);
    expect(after.series).toEqual([{ seriesId, completed: 1, total: 3 }]);
    // Most recently updated first.
    expect(after.lessons.map((l) => l.lessonId)).toEqual([lesson.b, lesson.a]);
  });

  it('completed → in_progress is ignored (200, still completed, same completedAt)', async () => {
    const first = lessonProgressSchema.parse(
      (await put(alice, lesson.c, 'completed').expect(200)).body,
    );
    const again = lessonProgressSchema.parse(
      (await put(alice, lesson.c, 'in_progress').expect(200)).body,
    );
    expect(again).toEqual(first);
    const twice = lessonProgressSchema.parse(
      (await put(alice, lesson.c, 'completed').expect(200)).body,
    );
    expect(twice.completedAt).toBe(first.completedAt);
  });

  it('404 for a draft lesson, a lesson in a draft series, an unknown id or a non-UUID', async () => {
    for (const id of [lesson.d, lesson.hidden, uuidv7(), 'bukan-uuid']) {
      const res = await put(alice, id, 'completed');
      expect(res.status, id).toBe(404);
    }
    expect(await t.prisma.lessonProgress.count({ where: { lessonId: lesson.d } })).toBe(0);
  });

  it('422 for an unknown status', async () => {
    const res = await put(alice, lesson.a, 'not_started');
    expect(res.status).toBe(422);
  });

  it('each user sees only their own progress; DELETE resets one lesson (204)', async () => {
    await put(bob, lesson.a, 'completed').expect(200);
    expect((await overview(bob)).lessons.map((l) => l.lessonId)).toEqual([lesson.a]);
    const aliceBefore = await overview(alice);

    await cms.write(bob, 'delete', `/me/progress/${lesson.a}`).expect(204);
    await cms.write(bob, 'delete', `/me/progress/${lesson.a}`).expect(204);
    expect(await overview(bob)).toEqual({ lessons: [], series: [] });
    expect(await overview(alice)).toEqual(aliceBefore);
  });
});
