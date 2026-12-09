import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { api, problem, server, useMswServer } from '../test/msw';
import { ApiError, apiRequest, applyFieldErrors, resetCsrfToken } from './api-client';

useMswServer();

beforeEach(() => {
  resetCsrfToken();
});

const itemSchema = z.object({ id: z.string() });

/** CSRF endpoint handing out csrf-1, csrf-2, … and counting its calls. */
function csrfTokens() {
  let issued = 0;
  server.use(
    http.get(api('/auth/csrf'), () => {
      issued += 1;
      return HttpResponse.json({ csrfToken: `csrf-${issued}` });
    }),
  );
  return { count: () => issued };
}

describe('apiRequest', () => {
  it('GETs same-origin /api/v1 with credentials and no CSRF header, returning the parsed body', async () => {
    let seen: Request | undefined;
    server.use(
      http.get(api('/items/1'), ({ request }) => {
        seen = request;
        return HttpResponse.json({ id: '1' });
      }),
    );

    // MSW's Node interceptor does not carry `credentials` onto the Request it hands over.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(apiRequest('/items/1', { schema: itemSchema })).resolves.toEqual({ id: '1' });
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({ credentials: 'include' });
    fetchSpy.mockRestore();
    expect(seen?.headers.get('x-csrf-token')).toBeNull();
    expect(new URL(seen?.url ?? '').origin).toBe(window.location.origin);
  });

  it('sends the CSRF token on writes and caches it in memory', async () => {
    const csrf = csrfTokens();
    const tokens: (string | null)[] = [];
    server.use(
      http.post(api('/items'), async ({ request }) => {
        tokens.push(request.headers.get('x-csrf-token'));
        expect(await request.json()).toEqual({ name: 'a' });
        return HttpResponse.json({ id: '2' }, { status: 201 });
      }),
    );

    await apiRequest('/items', { method: 'POST', body: { name: 'a' }, schema: itemSchema });
    await apiRequest('/items', { method: 'POST', body: { name: 'a' } });

    expect(tokens).toEqual(['csrf-1', 'csrf-1']);
    expect(csrf.count()).toBe(1);
  });

  it('refreshes the token and retries once on 403 csrf_invalid', async () => {
    const csrf = csrfTokens();
    const tokens: (string | null)[] = [];
    server.use(
      http.delete(api('/items/1'), ({ request }) => {
        const token = request.headers.get('x-csrf-token');
        tokens.push(token);
        return token === 'csrf-2'
          ? new HttpResponse(null, { status: 204 })
          : problem(403, 'csrf_invalid');
      }),
    );

    await expect(apiRequest('/items/1', { method: 'DELETE' })).resolves.toBeUndefined();
    expect(tokens).toEqual(['csrf-1', 'csrf-2']);
    expect(csrf.count()).toBe(2);
  });

  it('retries only once: a second csrf_invalid is thrown', async () => {
    const csrf = csrfTokens();
    const attempts = vi.fn(() => problem(403, 'csrf_invalid'));
    server.use(http.patch(api('/items/1'), attempts));

    const error = await apiRequest('/items/1', { method: 'PATCH', body: {} }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: 'csrf_invalid', requestId: 'req-1' });
    expect(attempts).toHaveBeenCalledTimes(2);
    expect(csrf.count()).toBe(2);
  });

  it('does not retry other 403s', async () => {
    csrfTokens();
    const attempts = vi.fn(() => problem(403, 'forbidden'));
    server.use(http.post(api('/admin/series'), attempts));

    await expect(apiRequest('/admin/series', { method: 'POST', body: {} })).rejects.toMatchObject({
      code: 'forbidden',
    });
    expect(attempts).toHaveBeenCalledTimes(1);
  });

  it('turns problem+json into an ApiError with field errors', async () => {
    csrfTokens();
    server.use(
      http.post(api('/auth/register'), () =>
        problem(422, 'validation_failed', {
          errors: [
            { path: 'email', message: 'Email tidak valid' },
            { path: 'password', message: 'Minimal 10 karakter' },
          ],
        }),
      ),
    );

    const error = await apiRequest('/auth/register', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({
      status: 422,
      code: 'validation_failed',
      fieldErrors: [
        { path: 'email', message: 'Email tidak valid' },
        { path: 'password', message: 'Minimal 10 karakter' },
      ],
    });
  });

  it('maps a response that is not problem+json by its status', async () => {
    server.use(
      http.get(
        api('/gateway'),
        () => new HttpResponse('<html>Bad Gateway</html>', { status: 502 }),
      ),
      http.get(api('/maintenance'), () => new HttpResponse('down', { status: 503 })),
      http.get(api('/odd'), () => HttpResponse.json({ code: 'made_up' }, { status: 418 })),
    );

    await expect(apiRequest('/gateway')).rejects.toMatchObject({
      status: 502,
      code: 'internal_error',
    });
    await expect(apiRequest('/maintenance')).rejects.toMatchObject({
      status: 503,
      code: 'unavailable',
    });
    await expect(apiRequest('/odd')).rejects.toMatchObject({ status: 418, code: 'bad_request' });
  });

  it('reports a network failure as network_error', async () => {
    server.use(http.get(api('/items'), () => HttpResponse.error()));
    await expect(apiRequest('/items')).rejects.toMatchObject({ status: 0, code: 'network_error' });
  });

  it('rethrows cancellation as is', async () => {
    server.use(http.get(api('/items'), () => HttpResponse.json({ id: '1' })));
    const controller = new AbortController();
    controller.abort();
    const error = await apiRequest('/items', { signal: controller.signal }).catch(
      (e: unknown) => e,
    );
    expect(error).not.toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ name: 'AbortError' });
  });

  it('fails a body that breaks its schema in development and test', async () => {
    server.use(http.get(api('/items/1'), () => HttpResponse.json({ id: 1 })));
    await expect(apiRequest('/items/1', { schema: itemSchema })).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('surfaces a failing CSRF endpoint and asks again next time', async () => {
    let fail = true;
    server.use(
      http.get(api('/auth/csrf'), () =>
        fail ? problem(429, 'rate_limited') : HttpResponse.json({ csrfToken: 'ok' }),
      ),
      http.post(api('/items'), () => new HttpResponse(null, { status: 204 })),
    );

    await expect(apiRequest('/items', { method: 'POST' })).rejects.toMatchObject({
      code: 'rate_limited',
    });
    fail = false;
    await expect(apiRequest('/items', { method: 'POST' })).resolves.toBeUndefined();
  });
});

describe('applyFieldErrors', () => {
  it('puts each 422 field error on the form', () => {
    const setError = vi.fn();
    const error = new ApiError(422, 'validation_failed', [
      { path: 'config.threshold', message: 'Harus antara 0 dan 255' },
      { path: '', message: 'Data tidak valid' },
    ]);

    expect(applyFieldErrors(error, setError)).toBe(true);
    expect(setError).toHaveBeenCalledWith('config.threshold', {
      type: 'server',
      message: 'Harus antara 0 dan 255',
    });
    expect(setError).toHaveBeenCalledWith('root', { type: 'server', message: 'Data tidak valid' });
  });

  it('leaves other errors to the caller', () => {
    const setError = vi.fn();
    expect(applyFieldErrors(new ApiError(422, 'quota_exceeded'), setError)).toBe(false);
    expect(applyFieldErrors(new ApiError(409, 'conflict'), setError)).toBe(false);
    expect(applyFieldErrors(new Error('boom'), setError)).toBe(false);
    expect(setError).not.toHaveBeenCalled();
  });
});
