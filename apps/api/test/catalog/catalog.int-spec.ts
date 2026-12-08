import { PrismaPg } from '@prisma/adapter-pg';
import { seriesDetailSchema, seriesListResponseSchema, uuidv7 } from '@whipl/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest';

import { seed } from '../../prisma/seed.js';
import { PUBLIC_CACHE_CONTROL } from '../../src/common/http/public-cache.interceptor.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { RedisService } from '../../src/infra/redis/redis.service.js';
import { CATALOG_KEYS } from '../../src/modules/catalog/catalog.service.js';
import { SeriesRepository } from '../../src/modules/catalog/series.repository.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

describe('public catalog (API_SPECIFICATION.md §4.3)', () => {
  let t: IntegrationApp;
  let series: SeriesRepository;
  let redis: RedisService;
  const get = (path: string) => request(t.app.getHttpServer()).get(`/api/v1${path}`);

  beforeAll(async () => {
    t = await createTestApp();
    series = t.app.get(SeriesRepository);
    redis = t.app.get(RedisService);
    await seed(t.prisma, { NODE_ENV: 'production' });
    // A fifth, unpublished series and a draft lesson in a published one (US-01 AC1).
    const category = await t.prisma.category.findUniqueOrThrow({
      where: { slug: 'pengolahan-citra-digital' },
    });
    const draft = await t.prisma.series.create({
      data: {
        id: uuidv7(),
        categoryId: category.id,
        slug: 'segmentasi-lanjut',
        title: 'Draft',
        status: 'draft',
      },
    });
    const s4 = await t.prisma.series.findUniqueOrThrow({ where: { slug: 'segmentasi-citra' } });
    await t.prisma.lesson.create({
      data: {
        id: uuidv7(),
        seriesId: s4.id,
        slug: 'watershed',
        title: 'Watershed',
        orderIndex: 9,
        status: 'draft',
      },
    });
    await t.prisma.lesson.create({
      data: {
        id: uuidv7(),
        seriesId: draft.id,
        slug: 'a',
        title: 'A',
        orderIndex: 0,
        status: 'published',
      },
    });
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    const keys = await redis.keys('*catalog:*');
    if (keys.length > 0) await redis.del(...keys);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('GET /categories lists the categories in order', async () => {
    const response = await get('/categories').expect(200);
    expect(response.body.items.map((c: { slug: string }) => c.slug)).toEqual([
      'pemrograman-dasar',
      'pengolahan-citra-digital',
    ]);
  });

  it('US-01 AC1: GET /series shows the 4 published series and not the draft', async () => {
    const response = await get('/series').expect(200);
    const body = seriesListResponseSchema.parse(response.body);
    expect(body.items.map((s) => s.slug)).toEqual([
      'array-loop-fundamentals',
      'konvolusi-filter',
      'morphological-image-processing',
      'segmentasi-citra',
    ]);
    // Published lessons only; no per-user progress in the public response.
    expect(body.items.map((s) => s.lessonCount)).toEqual([4, 4, 5, 3]);
    expect(response.body.items[2]).toEqual({
      id: expect.any(String),
      slug: 'morphological-image-processing',
      title: 'Morphological Image Processing',
      summary: expect.any(String),
      difficulty: 'intermediate',
      lessonCount: 5,
      category: { slug: 'pengolahan-citra-digital', name: 'Pengolahan Citra Digital' },
    });
  });

  it('filters by category and rejects unknown query parameters', async () => {
    const response = await get('/series?category=pemrograman-dasar').expect(200);
    expect(response.body.items.map((s: { slug: string }) => s.slug)).toEqual([
      'array-loop-fundamentals',
    ]);
    await get('/series?category=tidak-ada').expect(200, { items: [] });
    const bad = await get('/series?sort=title').expect(400);
    expect(bad.body.code).toBe('bad_request');
  });

  it('GET /series/{slug} returns the published lessons in order', async () => {
    const response = await get('/series/segmentasi-citra').expect(200);
    const body = seriesDetailSchema.parse(response.body);
    expect(body.lessons.map((l) => l.slug)).toEqual([
      'thresholding-dan-otsu',
      'connected-components-bfs',
      'region-growing',
    ]);
    expect(body.descriptionMd).toEqual(expect.any(String));
  });

  it('a draft or unknown series → 404', async () => {
    const draft = await get('/series/segmentasi-lanjut').expect(404);
    expect(draft.body.code).toBe('not_found');
    await get('/series/tidak-ada').expect(404);
    await get('/series/Bukan_Slug').expect(404);
  });

  it('sends public cache headers and an ETag; If-None-Match → 304 without a body', async () => {
    const first = await get('/series').expect(200);
    expect(first.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
    const etag = String(first.headers.etag);
    expect(etag).toMatch(/^"/);
    const second = await get('/series').set('If-None-Match', etag).expect(304);
    expect(second.text).toBe('');
    expect(second.headers.etag).toBe(etag);
    await get('/series').set('If-None-Match', '"stale"').expect(200);
  });

  it('serves the second request from Redis (repository called once)', async () => {
    const list = vi.spyOn(series, 'listPublished');
    const detail = vi.spyOn(series, 'findPublished');
    await get('/series').expect(200);
    await get('/series?category=pemrograman-dasar').expect(200);
    await get('/series/konvolusi-filter').expect(200);
    await get('/series/konvolusi-filter').expect(200);
    expect(list).toHaveBeenCalledTimes(1);
    expect(detail).toHaveBeenCalledTimes(1);
    expect(await redis.pttl(CATALOG_KEYS.seriesList)).toBeGreaterThan(9 * 60_000);
  });

  it('single-flight: concurrent requests on a cold cache rebuild it once', async () => {
    const list = vi.spyOn(series, 'listPublished');
    const responses = await Promise.all(Array.from({ length: 8 }, () => get('/series')));
    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(list).toHaveBeenCalledTimes(1);
    expect(await redis.exists(`lock:${CATALOG_KEYS.seriesList}`)).toBe(0);
  });

  it('rebuilds a corrupt cache entry', async () => {
    await redis.set(CATALOG_KEYS.seriesList, '{"items":"oops"}');
    const response = await get('/series').expect(200);
    expect(response.body.items).toHaveLength(4);
  });

  it('GET /series runs at most 2 SQL queries (no N+1)', async () => {
    const client = new PrismaClient({
      adapter: new PrismaPg({ connectionString: inject('databaseUrl') }),
      log: [{ emit: 'event', level: 'query' }],
    });
    const queries: string[] = [];
    client.$on('query', (event) => queries.push(event.query));
    try {
      const repository = new SeriesRepository(
        Object.assign(client, { onApplicationShutdown: async () => {} }),
      );
      const rows = await repository.listPublished();
      expect(rows).toHaveLength(4);
      expect(queries.length).toBeGreaterThan(0);
      expect(queries.length).toBeLessThanOrEqual(2);
    } finally {
      await client.$disconnect();
    }
  });
});
