import type { APIRequestContext, APIResponse } from '@playwright/test';

import { seedPassword } from '../../../playwright.config';

/** A write through the API as the browser does it: CSRF token, same origin, context cookies. */
export async function apiWrite(
  request: APIRequestContext,
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  data?: object,
): Promise<APIResponse> {
  const csrf = await request.get('/api/v1/auth/csrf');
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  return request.fetch(`/api/v1${path}`, {
    method,
    headers: { 'x-csrf-token': csrfToken, origin: new URL(csrf.url()).origin },
    ...(data === undefined ? {} : { data }),
  });
}

/** Signs the context in as a seeded dev user (apps/api/prisma/seed-data). */
export async function loginAs(
  request: APIRequestContext,
  role: 'author' | 'learner',
): Promise<void> {
  if (seedPassword === undefined) throw new Error('SEED_DEFAULT_PASSWORD is not set');
  const response = await apiWrite(request, 'POST', '/auth/login', {
    email: `${role}@whipl.local`,
    password: seedPassword,
  });
  if (!response.ok()) throw new Error(`login as ${role}: ${response.status()}`);
}
