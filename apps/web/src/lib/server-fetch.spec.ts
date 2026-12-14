// @vitest-environment node
import { categoryListResponseSchema } from '@whipl/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env = {
  NODE_ENV: 'test',
  APP_ORIGIN: 'http://web.test',
  API_INTERNAL_URL: 'http://api.test:4000/',
  CDN_BASE_URL: 'http://cdn.test',
  PYODIDE_VERSION: '0.0.0',
  REVALIDATE_SECRET: 'test-only',
};

// env.ts caches the parsed env: load fresh modules after stubbing it.
async function load() {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return import('./server-fetch');
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const category = {
  id: '0190d1a4-8d6a-7cc3-9f7e-1a2b3c4d5e6f',
  slug: 'citra',
  name: 'Citra',
  description: null,
  orderIndex: 0,
};

describe('serverFetch', () => {
  it('GETs API_INTERNAL_URL/api/v1 with cache tags, without cookies', async () => {
    const { serverFetch, cacheTags } = await load();
    fetchMock.mockResolvedValue(Response.json({ items: [category] }));

    const body = await serverFetch('/categories', {
      schema: categoryListResponseSchema,
      tags: [cacheTags.series('citra'), cacheTags.lesson('l1')],
    });

    expect(body.items[0]?.slug).toBe('citra');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${env.API_INTERNAL_URL}api/v1/categories`);
    expect(init).toEqual({
      headers: { accept: 'application/json' },
      next: { tags: ['series:citra', 'lesson:l1'], revalidate: 3600 },
    });
    expect(init?.credentials).toBeUndefined();
  });

  it('throws an ApiError on an error status', async () => {
    const { serverFetch } = await load();
    fetchMock.mockResolvedValue(
      Response.json({ code: 'not_found', requestId: 'r' }, { status: 404 }),
    );

    await expect(
      serverFetch('/series/none', { schema: categoryListResponseSchema, revalidate: false }),
    ).rejects.toMatchObject({ name: 'ApiError', status: 404, code: 'not_found', requestId: 'r' });
  });

  it('rejects a body that breaks the shared schema', async () => {
    const { serverFetch } = await load();
    fetchMock.mockResolvedValue(Response.json({ items: [{ slug: 1 }] }));

    await expect(
      serverFetch('/categories', { schema: categoryListResponseSchema }),
    ).rejects.toMatchObject({ code: 'invalid_response' });
  });
});
