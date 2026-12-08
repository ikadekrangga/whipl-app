import {
  adminCategorySchema,
  adminLessonSchema,
  adminSeriesDetailSchema,
  adminSeriesPageSchema,
  adminSeriesSchema,
  type UserRole,
  uuidv7,
} from '@whipl/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SessionService } from '../../src/modules/auth/session/session.service.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

interface Login {
  userId: string;
  sid: string;
  csrf: string;
}

describe('CMS content API (API_SPECIFICATION.md §4.5, US-12)', () => {
  let t: IntegrationApp;
  let author: Login;
  let admin: Login;
  let learner: Login;

  const http = () => request(t.app.getHttpServer());

  async function login(role: UserRole): Promise<Login> {
    const userId = uuidv7();
    await t.prisma.user.create({
      data: { id: userId, email: `${role}-${userId}@whipl.test`, displayName: role, role },
    });
    const { sid } = await t.app.get(SessionService).create({ userId, role });
    const res = await http().get('/api/v1/auth/csrf').set('Cookie', `whipl_sid=${sid}`);
    return { userId, sid, csrf: (res.body as { csrfToken: string }).csrfToken };
  }

  const get = (as: Login, path: string) =>
    http().get(`/api/v1${path}`).set('Cookie', `whipl_sid=${as.sid}`);

  const write = (
    as: Login,
    method: 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
    csrf: string = as.csrf,
  ) => {
    const req = http()
      [method](`/api/v1${path}`)
      .set({ Cookie: `whipl_sid=${as.sid}`, Origin: t.env.APP_ORIGIN, 'X-CSRF-Token': csrf });
    return body === undefined ? req : req.send(body);
  };

  async function newCategory(slug: string) {
    const res = await write(author, 'post', '/admin/categories', { slug, name: slug }).expect(201);
    return adminCategorySchema.parse(res.body);
  }

  async function newSeries(slug: string) {
    const category = await newCategory(`cat-${slug}`);
    const res = await write(author, 'post', '/admin/series', {
      categoryId: category.id,
      slug,
      title: `Series ${slug}`,
    }).expect(201);
    return adminSeriesSchema.parse(res.body);
  }

  async function newLesson(seriesId: string, slug: string, contentMd = '# Isi') {
    const res = await write(author, 'post', '/admin/lessons', {
      seriesId,
      slug,
      title: `Lesson ${slug}`,
      contentMd,
    }).expect(201);
    return adminLessonSchema.parse(res.body);
  }

  const audits = (action: string, entityId: string) =>
    t.prisma.auditLog.findMany({ where: { action, entityId } });

  beforeAll(async () => {
    t = await createTestApp();
    [author, admin, learner] = await Promise.all([
      login('author'),
      login('admin'),
      login('learner'),
    ]);
  });

  afterAll(async () => {
    await t.app.close();
  });

  describe('access', () => {
    it('401 without a session, 403 for a learner, no-store for an author', async () => {
      await http().get('/api/v1/admin/categories').expect(401);
      const forbidden = await get(learner, '/admin/categories').expect(403);
      expect(forbidden.body).toMatchObject({ code: 'forbidden' });
      const ok = await get(author, '/admin/categories').expect(200);
      expect(ok.headers['cache-control']).toBe('no-store');
    });

    it('403 csrf_invalid for a write without the CSRF token', async () => {
      const res = await write(author, 'post', '/admin/categories', { slug: 'x', name: 'x' }, '');
      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({ code: 'csrf_invalid' });
    });

    it('404 for an id that is not a UUID or does not exist', async () => {
      await get(author, '/admin/series/bukan-uuid').expect(404);
      await get(author, `/admin/lessons/${uuidv7()}`).expect(404);
    });
  });

  describe('categories', () => {
    it('create, update and list, with audit rows', async () => {
      const category = await newCategory('kategori-a');
      const res = await write(author, 'patch', `/admin/categories/${category.id}`, {
        name: 'Kategori A',
      }).expect(200);
      expect(res.body).toMatchObject({ name: 'Kategori A', seriesCount: 0 });
      const list = await get(author, '/admin/categories').expect(200);
      expect((list.body as { items: { id: string }[] }).items.map((c) => c.id)).toContain(
        category.id,
      );
      const [created] = await audits('category.create', category.id);
      expect(created).toMatchObject({ actorId: author.userId, entityType: 'category' });
      expect(await audits('category.update', category.id)).toHaveLength(1);
    });

    it('409 slug_taken for a duplicate slug', async () => {
      await newCategory('kategori-dup');
      const res = await write(author, 'post', '/admin/categories', {
        slug: 'kategori-dup',
        name: 'Dup',
      });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'slug_taken' });
    });

    it('delete is admin-only, 409 while the category still has series', async () => {
      const series = await newSeries('punya-kategori');
      await write(author, 'delete', `/admin/categories/${series.categoryId}`).expect(403);
      const busy = await write(admin, 'delete', `/admin/categories/${series.categoryId}`);
      expect(busy.status).toBe(409);
      expect(busy.body).toMatchObject({ code: 'conflict' });

      const empty = await newCategory('kategori-kosong');
      await write(admin, 'delete', `/admin/categories/${empty.id}`).expect(204);
      await write(admin, 'delete', `/admin/categories/${empty.id}`).expect(404);
      expect(await audits('category.delete', empty.id)).toHaveLength(1);
    });
  });

  describe('series', () => {
    it('lists every status with a cursor', async () => {
      const a = await newSeries('daftar-a');
      const b = await newSeries('daftar-b');
      const first = adminSeriesPageSchema.parse(
        (await get(author, '/admin/series?limit=1').expect(200)).body,
      );
      expect(first.items.map((s) => s.id)).toEqual([b.id]);
      expect(first.nextCursor).toBe(b.id);
      const next = adminSeriesPageSchema.parse(
        (await get(author, `/admin/series?limit=1&cursor=${b.id}`).expect(200)).body,
      );
      expect(next.items.map((s) => s.id)).toEqual([a.id]);
      await get(author, '/admin/series?limit=0').expect(400);
    });

    it('PATCH with an old version is 409 version_conflict', async () => {
      const series = await newSeries('versi');
      await write(author, 'patch', `/admin/series/${series.id}`, {
        title: 'Baru',
        version: series.version,
      }).expect(200);
      const stale = await write(author, 'patch', `/admin/series/${series.id}`, {
        title: 'Lama',
        version: series.version,
      });
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({ code: 'version_conflict' });
    });

    it('publish needs at least one published lesson (422)', async () => {
      const series = await newSeries('tanpa-lesson-terbit');
      await newLesson(series.id, 'draft-saja');
      const res = await write(author, 'post', `/admin/series/${series.id}/publish`, {
        version: series.version,
      });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ code: 'validation_failed' });
    });

    it('reorders lessons in one transaction; a wrong id set is 422', async () => {
      const series = await newSeries('urutan');
      const l1 = await newLesson(series.id, 'satu');
      const l2 = await newLesson(series.id, 'dua');
      const l3 = await newLesson(series.id, 'tiga');
      expect([l1.orderIndex, l2.orderIndex, l3.orderIndex]).toEqual([0, 1, 2]);

      const res = await write(author, 'post', `/admin/series/${series.id}/lessons/reorder`, {
        lessonIds: [l3.id, l1.id, l2.id],
      }).expect(200);
      const detail = adminSeriesDetailSchema.parse(res.body);
      expect(detail.lessons.map((l) => [l.slug, l.orderIndex])).toEqual([
        ['tiga', 0],
        ['satu', 1],
        ['dua', 2],
      ]);
      expect(await audits('series.reorder_lessons', series.id)).toHaveLength(1);

      const missing = await write(author, 'post', `/admin/series/${series.id}/lessons/reorder`, {
        lessonIds: [l1.id, l2.id],
      });
      expect(missing.status).toBe(422);
      expect(missing.body).toMatchObject({
        errors: [expect.objectContaining({ path: 'lessonIds' })],
      });
    });
  });

  describe('lessons', () => {
    it('US-12 AC1: a duplicate lesson slug in the same series is 409 slug_taken', async () => {
      const series = await newSeries('slug-lesson');
      await newLesson(series.id, 'erosi');
      const res = await write(author, 'post', '/admin/lessons', {
        seriesId: series.id,
        slug: 'erosi',
        title: 'Erosi lagi',
      });
      expect(res.status).toBe(409);
      expect(res.body).toMatchObject({ code: 'slug_taken' });
      // The same slug in another series is fine.
      const other = await newSeries('slug-lesson-lain');
      await newLesson(other.id, 'erosi');
    });

    it('publish with empty content is 422 at contentMd', async () => {
      const series = await newSeries('konten-kosong');
      const lesson = await newLesson(series.id, 'kosong', '');
      const res = await write(author, 'post', `/admin/lessons/${lesson.id}/publish`, {
        version: lesson.version,
      });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ errors: [expect.objectContaining({ path: 'contentMd' })] });
    });

    it('publish with an invalid visualization config is 422 at that config', async () => {
      const series = await newSeries('config-salah');
      const lesson = await newLesson(series.id, 'salah');
      await t.prisma.visualization.create({
        data: {
          id: uuidv7(),
          lessonId: lesson.id,
          visualizerType: 'array.padding',
          config: {
            image: [
              [1, 2],
              [3, 4],
            ],
            size: 9,
            mode: 'zero',
          },
          orderIndex: 0,
        },
      });
      const res = await write(author, 'post', `/admin/lessons/${lesson.id}/publish`, {
        version: lesson.version,
      });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({
        errors: [expect.objectContaining({ path: 'visualizations.0.config.size' })],
      });
    });

    it('US-12 AC3: publish → visible publicly, edits invalidate the cache, audit logged', async () => {
      const series = await newSeries('terbit');
      const lesson = await newLesson(series.id, 'pertama');
      const publicLesson = () => http().get('/api/v1/series/terbit/lessons/pertama');
      await publicLesson().expect(404);

      const published = adminLessonSchema.parse(
        (
          await write(author, 'post', `/admin/lessons/${lesson.id}/publish`, {
            version: lesson.version,
          }).expect(200)
        ).body,
      );
      expect(published).toMatchObject({ status: 'published', version: lesson.version + 1 });
      expect(published.publishedAt).not.toBeNull();
      await write(author, 'post', `/admin/series/${series.id}/publish`, {
        version: series.version,
      }).expect(200);

      expect((await publicLesson().expect(200)).body).toMatchObject({ title: 'Lesson pertama' });
      await write(author, 'patch', `/admin/lessons/${lesson.id}`, {
        title: 'Judul baru',
        version: published.version,
      }).expect(200);
      // The cached public copy was dropped on commit.
      expect((await publicLesson().expect(200)).body).toMatchObject({ title: 'Judul baru' });
      const catalog = await http().get('/api/v1/series').expect(200);
      expect(JSON.stringify(catalog.body)).toContain('terbit');

      const [audit] = await audits('lesson.publish', lesson.id);
      expect(audit).toMatchObject({ actorId: author.userId, entityType: 'lesson' });
      expect(await audits('series.publish', series.id)).toHaveLength(1);

      // Archiving takes it off the public site again.
      const current = adminLessonSchema.parse(
        (await get(author, `/admin/lessons/${lesson.id}`)).body,
      );
      await write(author, 'post', `/admin/lessons/${lesson.id}/archive`, {
        version: current.version,
      }).expect(200);
      await publicLesson().expect(404);
    });

    it('PATCH with an old version is 409 and changes nothing', async () => {
      const series = await newSeries('lesson-versi');
      const lesson = await newLesson(series.id, 'v');
      await write(author, 'patch', `/admin/lessons/${lesson.id}`, {
        title: 'A',
        version: lesson.version,
      }).expect(200);
      const stale = await write(author, 'patch', `/admin/lessons/${lesson.id}`, {
        title: 'B',
        version: lesson.version,
      });
      expect(stale.status).toBe(409);
      expect(stale.body).toMatchObject({ code: 'version_conflict' });
      const after = adminLessonSchema.parse(
        (await get(author, `/admin/lessons/${lesson.id}`)).body,
      );
      expect(after).toMatchObject({ title: 'A', contentMd: '# Isi', estimatedMinutes: 10 });
      expect(await audits('lesson.update', lesson.id)).toHaveLength(1);
    });

    it('create in an unknown series is 422 at seriesId', async () => {
      const res = await write(author, 'post', '/admin/lessons', {
        seriesId: uuidv7(),
        slug: 'yatim',
        title: 'Yatim',
      });
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ errors: [expect.objectContaining({ path: 'seriesId' })] });
    });
  });
});
