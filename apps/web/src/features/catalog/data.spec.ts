// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { problem, server, useMswServer } from '../../test/msw';
import { getCatalog, getSeries } from './data';

const expireSoon = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));
vi.mock('next/cache', () => ({ unstable_cache: () => expireSoon }));
vi.mock('../../lib/env', () => ({ getEnv: () => ({ API_INTERNAL_URL: 'http://api.test' }) }));

useMswServer();

const url = (path: string) => `http://api.test/api/v1${path}`;
const id = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const category = (n: number, slug: string) => ({
  id: id(n),
  slug,
  name: slug,
  description: null,
  orderIndex: n,
});
const series = (n: number, categorySlug: string) => ({
  id: id(n),
  slug: `series-${n}`,
  title: `Series ${n}`,
  summary: null,
  difficulty: 'beginner',
  lessonCount: 3,
  category: { slug: categorySlug, name: categorySlug },
});

afterEach(() => {
  vi.unstubAllEnvs();
  expireSoon.mockClear();
});

describe('getCatalog', () => {
  it('groups series by category, in order, without empty categories', async () => {
    server.use(
      http.get(url('/categories'), () =>
        HttpResponse.json({
          items: [category(1, 'dasar'), category(2, 'kosong'), category(3, 'citra')],
        }),
      ),
      http.get(url('/series'), () =>
        HttpResponse.json({
          items: [series(11, 'citra'), series(12, 'dasar'), series(13, 'citra')],
        }),
      ),
    );
    const sections = await getCatalog();
    expect(sections?.map((s) => [s.category.slug, s.series.map((item) => item.slug)])).toEqual([
      ['dasar', ['series-12']],
      ['citra', ['series-11', 'series-13']],
    ]);
    expect(expireSoon).not.toHaveBeenCalled();
  });

  it('is a short-lived placeholder in a build without an API', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    server.use(
      http.get(url('/categories'), () => HttpResponse.error()),
      http.get(url('/series'), () => HttpResponse.error()),
    );
    expect(await getCatalog()).toBeNull();
    expect(expireSoon).toHaveBeenCalledOnce();
  });

  it('throws at runtime, so Next.js keeps the last good page', async () => {
    server.use(
      http.get(url('/categories'), () => problem(503, 'unavailable')),
      http.get(url('/series'), () => problem(503, 'unavailable')),
    );
    await expect(getCatalog()).rejects.toMatchObject({ status: 503 });
  });
});

describe('getSeries', () => {
  it('is null for an unknown series and for a slug the API would reject', async () => {
    server.use(http.get(url('/series/tidak-ada'), () => problem(404, 'not_found')));
    expect(await getSeries('tidak-ada')).toBeNull();
    // No request: MSW fails on one it does not know.
    expect(await getSeries('../me')).toBeNull();
  });

  it('returns the series and passes other errors on', async () => {
    const detail = { ...series(11, 'citra'), descriptionMd: null, lessons: [] };
    server.use(http.get(url('/series/series-11'), () => HttpResponse.json(detail)));
    expect(await getSeries('series-11')).toEqual(detail);
    server.use(http.get(url('/series/series-12'), () => problem(500, 'internal_error')));
    await expect(getSeries('series-12')).rejects.toMatchObject({ status: 500 });
  });
});
