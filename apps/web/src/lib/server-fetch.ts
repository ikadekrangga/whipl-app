import { API_PREFIX } from '@whipl/shared';
import type { z } from 'zod';

import { checkBody, toApiError } from './api-error';
import { getEnv } from './env';

// Server Components only. Reads public API data over the internal network (API_INTERNAL_URL)
// into the Next.js data cache. Never forwards the visitor's cookies: a cached response must
// not depend on who asked, so per-user data goes through the browser's apiRequest instead.

/** Data cache tags, revalidated by the API on publish (SYSTEM_ARCHITECTURE.md §8). */
export const cacheTags = {
  /** Categories and the series list. */
  catalog: 'catalog',
  series: (slug: string) => `series:${slug}`,
  lesson: (id: string) => `lesson:${id}`,
} as const;

export interface ServerFetchOptions<S extends z.ZodType> {
  schema: S;
  tags?: readonly string[];
  /** Seconds until the response is stale; an hour by default, as publishing revalidates its tags. */
  revalidate?: number | false;
}

/** GET a public endpoint. Throws ApiError on a non-2xx status (e.g. 404 → call notFound()). */
export async function serverFetch<S extends z.ZodType>(
  path: string,
  { schema, tags = [], revalidate = 3600 }: ServerFetchOptions<S>,
): Promise<z.output<S>> {
  const base = getEnv().API_INTERNAL_URL.replace(/\/+$/, '');
  const response = await fetch(`${base}/${API_PREFIX}${path}`, {
    headers: { accept: 'application/json' },
    next: { tags: [...tags], revalidate },
  });
  if (!response.ok) throw await toApiError(response);
  return checkBody(schema, await response.json(), response.status);
}
