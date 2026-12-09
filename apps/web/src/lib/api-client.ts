import { API_PREFIX, csrfResponseSchema } from '@whipl/shared';
import type { z } from 'zod';

import { ApiError, checkBody, toApiError } from './api-error';

export { ApiError, applyFieldErrors, type ApiErrorCode } from './api-error';

// The browser's only path to the API (DEVELOPMENT_GUIDELINES.md: no fetch in components).
// Same-origin /api/v1 behind Nginx; the session cookie is HttpOnly and sent by the browser.

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  /** Sent as JSON. */
  body?: unknown;
  headers?: Readonly<Record<string, string>>;
  signal?: AbortSignal;
}

let csrfToken: Promise<string> | undefined;

/**
 * Forgets the cached CSRF token. The token is bound to the session id, so call this after
 * login, register and logout (API_SPECIFICATION.md §4.1); a stale token also self-heals with
 * one retry on 403 csrf_invalid.
 */
export function resetCsrfToken(): void {
  csrfToken = undefined;
}

function apiUrl(path: string): string {
  const origin = globalThis.location?.origin;
  if (origin === undefined) throw new Error('apiRequest runs in the browser; use serverFetch');
  return new URL(`/${API_PREFIX}${path}`, origin).href;
}

async function send(
  path: string,
  options: RequestOptions,
  csrf: string | undefined,
): Promise<Response> {
  const headers = new Headers(options.headers);
  headers.set('accept', 'application/json');
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  if (csrf !== undefined) headers.set('x-csrf-token', csrf);
  try {
    return await fetch(apiUrl(path), {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? null : JSON.stringify(options.body),
      credentials: 'include',
      signal: options.signal ?? null,
    });
  } catch (error) {
    // Cancellation (TanStack Query aborts stale requests) is not an API failure.
    if (options.signal?.aborted === true) throw error;
    throw new ApiError(0, 'network_error');
  }
}

function getCsrfToken(): Promise<string> {
  csrfToken ??= (async () => {
    const response = await send('/auth/csrf', {}, undefined);
    if (!response.ok) throw await toApiError(response);
    return csrfResponseSchema.parse(await response.json()).csrfToken;
  })().catch((error: unknown) => {
    csrfToken = undefined;
    throw error;
  });
  return csrfToken;
}

/** Calls the API. With a schema, returns the parsed body; without one, the body is ignored. */
export async function apiRequest<S extends z.ZodType>(
  path: string,
  options: RequestOptions & { schema: S },
): Promise<z.output<S>>;
export async function apiRequest(path: string, options?: RequestOptions): Promise<void>;
export async function apiRequest(
  path: string,
  options: RequestOptions & { schema?: z.ZodType } = {},
): Promise<unknown> {
  const needsCsrf = (options.method ?? 'GET') !== 'GET';
  let response = await send(path, options, needsCsrf ? await getCsrfToken() : undefined);

  if (!response.ok) {
    let error = await toApiError(response);
    if (needsCsrf && error.code === 'csrf_invalid') {
      resetCsrfToken();
      response = await send(path, options, await getCsrfToken());
      if (!response.ok) error = await toApiError(response);
    }
    if (!response.ok) throw error;
  }

  if (options.schema === undefined || response.status === 204) return undefined;
  return checkBody(options.schema, await response.json(), response.status);
}
