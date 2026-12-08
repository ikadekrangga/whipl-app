import { searchResponseSchema } from '@whipl/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { seed } from '../../prisma/seed.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { PUBLIC_CACHE_CONTROL } from '../../src/common/http/public-cache.interceptor.js';
import { START, STOP } from '../../src/modules/search/search-query.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

describe('GET /search (API_SPECIFICATION.md §4.2, US-03)', () => {
  let t: IntegrationApp;
  const search = (q: string, extra = '') =>
    request(t.app.getHttpServer()).get(`/api/v1/search?q=${encodeURIComponent(q)}${extra}`);
  const results = async (q: string) =>
    searchResponseSchema.parse((await search(q).expect(200)).body).items;

  beforeAll(async () => {
    t = await createTestApp();
    await seed(t.prisma, { NODE_ENV: 'production' });
    await t.prisma.lesson.updateMany({ where: { slug: 'dilasi' }, data: { status: 'draft' } });
    await t.prisma.series.updateMany({
      where: { slug: 'segmentasi-citra' },
      data: { status: 'draft' },
    });
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('US-03 AC1: "erosi" finds the published lesson Erosi in the top 3', async () => {
    const res = await search('erosi').expect(200);
    expect(res.headers['cache-control']).toBe(PUBLIC_CACHE_CONTROL);
    const items = searchResponseSchema.parse(res.body).items;
    const top3 = items.slice(0, 3).map((i) => [i.seriesSlug, i.lessonSlug]);
    expect(top3).toContainEqual(['morphological-image-processing', 'erosi']);
  });

  it('highlights are offsets into a plain-text snippet', async () => {
    const [first] = await results('erosi');
    for (const marker of ['<', '>', START, STOP]) expect(first?.snippet).not.toContain(marker);
    expect(first?.highlights.length).toBeGreaterThan(0);
    for (const { start, end } of first?.highlights ?? []) {
      expect(first?.snippet.slice(start, end).toLowerCase()).toMatch(/^erosi/);
    }
  });

  it('prefix-matches the last word ("eros" → erosi) and ANDs the words', async () => {
    expect((await results('eros')).map((i) => i.lessonSlug)).toContain('erosi');
    const both = await results('erosi zzzztidakada');
    expect(both).toEqual([]);
  });

  it('only lessons that are published in a published series', async () => {
    expect((await results('dilasi')).map((i) => i.lessonSlug)).not.toContain('dilasi');
    expect((await results('otsu')).map((i) => i.seriesSlug)).not.toContain('segmentasi-citra');
  });

  it.each([
    "'",
    "erosi'",
    '&',
    'erosi & dilasi',
    ':*',
    'eros:*',
    '!',
    '!erosi',
    "'; DROP TABLE lessons; --",
    '\\',
    '(())',
    '<b>',
  ])('special characters never cause a 500: %j', async (q) => {
    const res = await search(q.length < 2 ? `${q}${q}` : q);
    expect(res.status).toBe(200);
    searchResponseSchema.parse(res.body);
  });

  it('400 for q shorter than 2 or longer than 100 characters, or an unknown parameter', async () => {
    await search('e').expect(400);
    await search('a'.repeat(101)).expect(400);
    await search('erosi', '&limit=21').expect(400);
    await search('erosi', '&sort=x').expect(400);
    expect(await results('!!')).toEqual([]);
  });

  it('uses the partial GIN index on lessons.search_vector with realistic data', async () => {
    // 3,000 extra published lessons, then VACUUM ANALYZE (needs the table owner).
    const owner = new PrismaClient({
      adapter: new PrismaPg({ connectionString: inject('migrationUrl') }),
    });
    try {
      await owner.$executeRaw`
        INSERT INTO lessons (id, series_id, slug, title, content_md, order_index, status)
        SELECT gen_random_uuid(), s.id, 'bulk-' || g, 'Bulk ' || g,
               'lorem ipsum dolor ' || md5(g::text), 1000 + g, 'published'
        FROM series s, generate_series(1, 3000) AS g
        WHERE s.slug = 'array-loop-fundamentals'`;
      // VACUUM also flushes the GIN pending list left by the bulk insert.
      await owner.$executeRaw`VACUUM ANALYZE lessons`;
      const plan = await owner.$queryRaw<{ 'QUERY PLAN': string }[]>`
        EXPLAIN SELECT l.slug
        FROM lessons l JOIN series s ON s.id = l.series_id,
             to_tsquery('simple', ${'erosi:*'}) AS query
        WHERE l.status = 'published' AND s.status = 'published' AND l.search_vector @@ query
        ORDER BY ts_rank(l.search_vector, query) DESC, l.id
        LIMIT 10`;
      expect(plan.map((r) => r['QUERY PLAN']).join('\n')).toContain(
        'lessons_search_vector_published_idx',
      );
    } finally {
      await owner.$disconnect();
    }
    // Results are unchanged by the extra rows.
    expect((await results('erosi')).map((i) => i.lessonSlug)).toContain('erosi');
  });
});
