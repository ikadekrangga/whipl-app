import { describe, expect, it, vi } from 'vitest';

import { ApiError } from './api-error';
import { createQueryClient, queryKeys } from './query-client';

function setup(path = '/series') {
  const handlers = {
    notify: vi.fn(),
    redirectToLogin: vi.fn(),
    currentPath: () => path,
    report: vi.fn(),
  };
  return { client: createQueryClient(handlers), handlers };
}

function failingQuery(client: ReturnType<typeof setup>['client'], error: Error, key = 'x') {
  return client.fetchQuery({
    queryKey: [key],
    queryFn: () => Promise.reject(error),
    retry: false,
    staleTime: 0,
  });
}

describe('createQueryClient', () => {
  it('does not toast a failed first load (the component shows it) but toasts a failed refetch', async () => {
    const { client, handlers } = setup();
    const error = new ApiError(503, 'unavailable');

    await failingQuery(client, error).catch(() => undefined);
    expect(handlers.notify).not.toHaveBeenCalled();

    client.setQueryData(['cached'], 'on screen');
    await failingQuery(client, error, 'cached').catch(() => undefined);
    expect(handlers.notify).toHaveBeenCalledWith(error);
  });

  it('reports server errors, broken contracts and non-API errors, not 4xx', async () => {
    const { client, handlers } = setup();
    const errors = [
      new ApiError(500, 'internal_error'),
      new ApiError(200, 'invalid_response'),
      new TypeError('boom'),
      new ApiError(404, 'not_found'),
    ];
    for (const error of errors) await failingQuery(client, error).catch(() => undefined);

    expect(handlers.report.mock.calls.map((call: unknown[]) => call[0])).toEqual(
      errors.slice(0, 3),
    );
  });

  it('redirects a 401 on a private page instead of toasting', async () => {
    const { client, handlers } = setup('/studio/series?draft=1');
    const mutation = client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(new ApiError(401, 'unauthenticated')) });

    await mutation.execute(undefined).catch(() => undefined);

    expect(handlers.redirectToLogin).toHaveBeenCalledWith('/studio/series?draft=1');
    expect(handlers.notify).not.toHaveBeenCalled();
  });

  it('toasts a 401 on a public page', async () => {
    const { client, handlers } = setup('/playground');
    const error = new ApiError(401, 'unauthenticated');
    const mutation = client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(error) });

    await mutation.execute(undefined).catch(() => undefined);

    expect(handlers.redirectToLogin).not.toHaveBeenCalled();
    expect(handlers.notify).toHaveBeenCalledWith(error);
  });

  it('retries a query only on server or network errors, at most twice', () => {
    const { client } = setup();
    const retry = client.getDefaultOptions().queries?.retry;
    if (typeof retry !== 'function') throw new Error('retry must be a function');

    expect(retry(0, new ApiError(404, 'not_found'))).toBe(false);
    expect(retry(0, new ApiError(429, 'rate_limited'))).toBe(false);
    expect(retry(0, new ApiError(0, 'network_error'))).toBe(true);
    expect(retry(1, new ApiError(503, 'unavailable'))).toBe(true);
    expect(retry(2, new ApiError(503, 'unavailable'))).toBe(false);
  });
});

describe('queryKeys', () => {
  it('nests every key under its domain so a domain can be invalidated at once', () => {
    expect(queryKeys.catalog.series('konvolusi').slice(0, 1)).toEqual(queryKeys.catalog.all);
    expect(queryKeys.catalog.seriesList()).toEqual(['catalog', 'series', 'list', {}]);
    expect(queryKeys.catalog.lesson('a', 'b')[0]).toBe('catalog');
    expect(queryKeys.me.snippet('id').slice(0, 1)).toEqual(queryKeys.me.all);
    expect(queryKeys.me.snippets({ limit: 20 })).toEqual(['me', 'snippets', 'list', { limit: 20 }]);
    expect(queryKeys.admin.auditLogs({ limit: 20 }).slice(0, 1)).toEqual(queryKeys.admin.all);
    expect(queryKeys.search({ q: 'erosi', limit: 20 })).toEqual([
      'search',
      { q: 'erosi', limit: 20 },
    ]);
  });
});
