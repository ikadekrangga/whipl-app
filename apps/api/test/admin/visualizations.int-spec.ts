import {
  adminLessonSchema,
  adminSeriesSchema,
  adminVisualizationSchema,
  lessonDetailSchema,
  uuidv7,
  visualizerTypeListSchema,
} from '@whipl/shared';
import { registry } from '@whipl/visualizer-engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type IntegrationApp } from '../setup/app.js';
import { cmsClient, type Login } from '../setup/cms.js';

const EROSION_CONFIG = registry.get('morph.erosion').defaultConfig;

describe('CMS visualizations (API_SPECIFICATION.md §4.5, US-12 AC2)', () => {
  let t: IntegrationApp;
  let cms: ReturnType<typeof cmsClient>;
  let author: Login;
  let learner: Login;
  let seq = 0;

  /** A fresh lesson in its own series; published when asked (with its series). */
  async function newLesson(publish = false): Promise<{ id: string; path: string }> {
    seq += 1;
    const category = await cms
      .write(author, 'post', '/admin/categories', { slug: `vis-cat-${seq}`, name: `C${seq}` })
      .expect(201);
    const series = adminSeriesSchema.parse(
      (
        await cms
          .write(author, 'post', '/admin/series', {
            categoryId: (category.body as { id: string }).id,
            slug: `vis-series-${seq}`,
            title: `Series ${seq}`,
          })
          .expect(201)
      ).body,
    );
    const lesson = adminLessonSchema.parse(
      (
        await cms
          .write(author, 'post', '/admin/lessons', {
            seriesId: series.id,
            slug: 'lesson',
            title: 'Lesson',
            contentMd: '# Isi',
          })
          .expect(201)
      ).body,
    );
    if (publish) {
      await cms
        .write(author, 'post', `/admin/lessons/${lesson.id}/publish`, { version: lesson.version })
        .expect(200);
      await cms
        .write(author, 'post', `/admin/series/${series.id}/publish`, { version: series.version })
        .expect(200);
    }
    return { id: lesson.id, path: `/api/v1/series/${series.slug}/lessons/lesson` };
  }

  const add = (lessonId: string, body: object) =>
    cms.write(author, 'post', `/admin/lessons/${lessonId}/visualizations`, body);

  const audits = (action: string, entityId: string) =>
    t.prisma.auditLog.findMany({ where: { action, entityId } });

  beforeAll(async () => {
    t = await createTestApp();
    cms = cmsClient(t);
    [author, learner] = await Promise.all([cms.login('author'), cms.login('learner')]);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('GET /admin/visualizer-types lists every plugin with its JSON Schema (author only)', async () => {
    await cms.get(learner, '/admin/visualizer-types').expect(403);
    const res = await cms.get(author, '/admin/visualizer-types').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const { items } = visualizerTypeListSchema.parse(res.body);
    expect(items.map((i) => i.type)).toEqual(registry.list().map((p) => p.type));
    const erosion = items.find((i) => i.type === 'morph.erosion');
    expect(erosion).toMatchObject({ version: 1, title: 'Erosi', defaultConfig: EROSION_CONFIG });
    expect(erosion?.configJsonSchema).toMatchObject({ type: 'object' });
  });

  it('every default config of the registry passes validation', async () => {
    const lesson = await newLesson();
    for (const [i, plugin] of registry.list().entries()) {
      const res = await add(lesson.id, {
        visualizerType: plugin.type,
        config: plugin.defaultConfig,
      });
      expect(res.status, plugin.type).toBe(201);
      expect(adminVisualizationSchema.parse(res.body)).toMatchObject({
        visualizerType: plugin.type,
        visualizerVersion: plugin.version,
        orderIndex: i,
        config: plugin.defaultConfig,
      });
    }
  });

  it('US-12 AC2: a config that fails the configSchema is 422 with the field path', async () => {
    const lesson = await newLesson();
    const res = await add(lesson.id, {
      visualizerType: 'array.padding',
      config: { ...(registry.get('array.padding').defaultConfig as object), size: 9 },
    });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      code: 'validation_failed',
      errors: [expect.objectContaining({ path: 'config.size' })],
    });
    const nested = await add(lesson.id, {
      visualizerType: 'array.padding',
      config: {
        image: [
          [1, 2],
          [3, 999],
        ],
        size: 1,
        mode: 'zero',
      },
    });
    expect(nested.body).toMatchObject({
      errors: [expect.objectContaining({ path: 'config.image.1.1' })],
    });
  });

  it('an unknown type is 422 unknown_visualizer', async () => {
    const lesson = await newLesson();
    const res = await add(lesson.id, { visualizerType: 'morph.teleport', config: {} });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      code: 'unknown_visualizer',
      errors: [{ path: 'visualizerType', message: expect.any(String) as string }],
    });
  });

  it('a config over 32 KB is 422 at config', async () => {
    const lesson = await newLesson();
    const res = await add(lesson.id, {
      visualizerType: 'morph.erosion',
      config: { padding: 'x'.repeat(33_000) },
    });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ errors: [expect.objectContaining({ path: 'config' })] });
  });

  it('404 for an unknown lesson; 409 for an orderIndex already used', async () => {
    const missing = await add(uuidv7(), {
      visualizerType: 'morph.erosion',
      config: EROSION_CONFIG,
    });
    expect(missing.status).toBe(404);

    const lesson = await newLesson();
    await add(lesson.id, { visualizerType: 'morph.erosion', config: EROSION_CONFIG }).expect(201);
    const taken = await add(lesson.id, {
      visualizerType: 'morph.erosion',
      config: EROSION_CONFIG,
      orderIndex: 0,
    });
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ code: 'conflict' });
  });

  it('PATCH validates the config again; DELETE is 204 then 404; all audited', async () => {
    const lesson = await newLesson();
    const created = adminVisualizationSchema.parse(
      (
        await add(lesson.id, {
          visualizerType: 'morph.erosion',
          title: 'Erosi 3×3',
          config: EROSION_CONFIG,
        }).expect(201)
      ).body,
    );
    const path = `/admin/visualizations/${created.id}`;

    const bad = await cms.write(author, 'patch', path, { config: { image: [] } });
    expect(bad.status).toBe(422);
    expect(bad.body).toMatchObject({
      errors: expect.arrayContaining([
        expect.objectContaining({ path: 'config.image' }),
      ]) as unknown,
    });

    const renamed = await cms.write(author, 'patch', path, { title: 'Baru' }).expect(200);
    expect(renamed.body).toMatchObject({ title: 'Baru', config: EROSION_CONFIG });
    const typeChange = await cms.write(author, 'patch', path, { visualizerType: 'seg.otsu' });
    expect(typeChange.status).toBe(422);

    await cms.write(author, 'delete', path).expect(204);
    await cms.write(author, 'delete', path).expect(404);
    await cms.write(author, 'patch', path, { title: 'x' }).expect(404);

    expect(await audits('visualization.create', created.id)).toHaveLength(1);
    const [update] = await audits('visualization.update', created.id);
    expect(update).toMatchObject({
      actorId: author.userId,
      entityType: 'visualization',
      metadata: { lessonId: lesson.id, visualizerType: 'morph.erosion', fields: ['title'] },
    });
    expect(await audits('visualization.delete', created.id)).toHaveLength(1);
  });

  it('changes show on the published lesson at once (cache invalidated)', async () => {
    const lesson = await newLesson(true);
    const before = lessonDetailSchema.parse((await cms.http().get(lesson.path).expect(200)).body);
    expect(before.visualizations).toEqual([]);

    await add(lesson.id, { visualizerType: 'morph.erosion', config: EROSION_CONFIG }).expect(201);
    const after = lessonDetailSchema.parse((await cms.http().get(lesson.path).expect(200)).body);
    expect(after.visualizations.map((v) => v.visualizerType)).toEqual(['morph.erosion']);
  });

  it('403 csrf_invalid without the CSRF token', async () => {
    const lesson = await newLesson();
    const res = await cms.write(
      author,
      'post',
      `/admin/lessons/${lesson.id}/visualizations`,
      { visualizerType: 'morph.erosion', config: EROSION_CONFIG },
      '',
    );
    expect(res.status).toBe(403);
  });
});
