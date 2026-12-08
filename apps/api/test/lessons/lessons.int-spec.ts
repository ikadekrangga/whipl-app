import { PrismaPg } from '@prisma/adapter-pg';
import { lessonDetailSchema, uuidv7 } from '@whipl/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';

import { seed } from '../../prisma/seed.js';
import { PUBLIC_CACHE_CONTROL } from '../../src/common/http/public-cache.interceptor.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { RedisService } from '../../src/infra/redis/redis.service.js';
import { LessonsRepository } from '../../src/modules/lessons/lessons.repository.js';
import { lessonKey } from '../../src/modules/lessons/lessons.service.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

describe('GET /series/{s}/lessons/{l} (API_SPECIFICATION.md §4.3)', () => {
  let t: IntegrationApp;
  let lessons: LessonsRepository;
  let redis: RedisService;
  const get = (path: string) => request(t.app.getHttpServer()).get(`/api/v1${path}`);
  const lesson = (s: string, l: string) => get(`/series/${s}/lessons/${l}`);

  beforeAll(async () => {
    t = await createTestApp();
    lessons = t.app.get(LessonsRepository);
    redis = t.app.get(RedisService);
    await seed(t.prisma, { NODE_ENV: 'production' });
    // S2: lesson 2 (korelasi-vs-konvolusi) becomes a draft, so filter-linear's prev skips it.
    await t.prisma.lesson.updateMany({
      where: { slug: 'korelasi-vs-konvolusi' },
      data: { status: 'draft' },
    });
    // A published lesson inside a draft series.
    const category = await t.prisma.category.findUniqueOrThrow({
      where: { slug: 'pemrograman-dasar' },
    });
    const draftSeries = await t.prisma.series.create({
      data: {
        id: uuidv7(),
        categoryId: category.id,
        slug: 'draft-series',
        title: 'Draft',
        status: 'draft',
      },
    });
    await t.prisma.lesson.create({
      data: {
        id: uuidv7(),
        seriesId: draftSeries.id,
        slug: 'terbit',
        title: 'Terbit',
        orderIndex: 0,
        status: 'published',
      },
    });
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    const keys = await redis.keys('lesson:*');
    if (keys.length > 0) await redis.del(...keys);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('US-02 AC1: a published lesson returns title, content and visualizations (200)', async () => {
    const response = await lesson('morphological-image-processing', 'erosi').expect(200);
    const body = lessonDetailSchema.parse(response.body);
    expect(body).toMatchObject({
      slug: 'erosi',
      title: 'Erosi',
      series: { slug: 'morphological-image-processing', title: 'Morphological Image Processing' },
      prev: { slug: 'citra-biner-dan-structuring-element' },
      next: { slug: 'dilasi' },
    });
    expect(body.contentMd).toContain('Erosi');
    expect(body.visualizations.map((v) => v.title)).toEqual([
      'Erosi dengan SE kotak 3×3',
      'Erosi dengan SE silang 3×3',
    ]);
    expect(body.visualizations[0]).toMatchObject({
      visualizerType: 'morph.erosion',
      visualizerVersion: 1,
    });
    expect(response.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
  });

  it('sorts visualizations by orderIndex', async () => {
    const row = await t.prisma.lesson.findFirstOrThrow({ where: { slug: 'filter-linear' } });
    // Swap the first and last preset (orderIndex is unique per lesson: go through a free slot).
    const [first, last] = await Promise.all([
      t.prisma.visualization.findFirstOrThrow({ where: { lessonId: row.id, orderIndex: 0 } }),
      t.prisma.visualization.findFirstOrThrow({ where: { lessonId: row.id, orderIndex: 4 } }),
    ]);
    await t.prisma.visualization.update({ where: { id: first.id }, data: { orderIndex: 99 } });
    await t.prisma.visualization.update({ where: { id: last.id }, data: { orderIndex: 0 } });
    await t.prisma.visualization.update({ where: { id: first.id }, data: { orderIndex: 4 } });
    const response = await lesson('konvolusi-filter', 'filter-linear').expect(200);
    expect(response.body.visualizations.map((v: { title: string }) => v.title)).toEqual([
      'Laplacian',
      'Gaussian 3×3',
      'Sobel x',
      'Sobel y',
      'Mean 3×3',
    ]);
  });

  it('prev/next skip draft lessons; the first and last lessons have null ends', async () => {
    const linear = await lesson('konvolusi-filter', 'filter-linear').expect(200);
    expect(linear.body.prev).toEqual({ slug: 'sliding-window', title: 'Sliding window' });
    const first = await lesson('konvolusi-filter', 'sliding-window').expect(200);
    expect(first.body.prev).toBeNull();
    expect(first.body.next.slug).toBe('filter-linear');
    const last = await lesson('segmentasi-citra', 'region-growing').expect(200);
    expect(last.body.next).toBeNull();
  });

  it('a draft lesson or a lesson in a draft series → 404', async () => {
    const draft = await lesson('konvolusi-filter', 'korelasi-vs-konvolusi').expect(404);
    expect(draft.body.code).toBe('not_found');
    await lesson('draft-series', 'terbit').expect(404);
  });

  it('US-02 AC3: unknown slugs → 404', async () => {
    await lesson('konvolusi-filter', 'tidak-ada').expect(404);
    await lesson('tidak-ada', 'erosi').expect(404);
    // A lesson slug under the wrong series.
    await lesson('konvolusi-filter', 'erosi').expect(404);
    await lesson('konvolusi-filter', 'Bukan_Slug').expect(404);
  });

  it('serves the second request from Redis, and answers If-None-Match with 304', async () => {
    const find = vi.spyOn(lessons, 'findPublished');
    const first = await lesson('segmentasi-citra', 'thresholding-dan-otsu').expect(200);
    await lesson('segmentasi-citra', 'thresholding-dan-otsu')
      .set('If-None-Match', String(first.headers.etag))
      .expect(304);
    expect(find).toHaveBeenCalledTimes(1);
    expect(await redis.exists(lessonKey('segmentasi-citra', 'thresholding-dan-otsu'))).toBe(1);
  });

  it('loads a lesson without N+1: the SQL count does not grow with the visualizations', async () => {
    const client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
      log: [{ emit: 'event', level: 'query' }],
    });
    let queries = 0;
    client.$on('query', () => {
      queries += 1;
    });
    const count = async (work: () => Promise<unknown>): Promise<number> => {
      queries = 0;
      await work();
      return queries;
    };
    try {
      const repository = new LessonsRepository(
        Object.assign(client, { onApplicationShutdown: async () => {} }),
      );
      // 1 visualization vs 5 visualizations.
      const one = await count(() =>
        repository.findPublished('array-loop-fundamentals', 'loop-bersarang'),
      );
      const five = await count(() => repository.findPublished('konvolusi-filter', 'filter-linear'));
      expect(five).toBe(one);
      expect(one).toBeLessThanOrEqual(3);
      const row = await repository.findPublished('morphological-image-processing', 'erosi');
      // prev/next: one more query.
      expect(await count(() => repository.listPublishedLinks(row?.seriesId ?? ''))).toBe(1);
    } finally {
      await client.$disconnect();
    }
  });
});
