import {
  type Category,
  categoryListResponseSchema,
  type SeriesDetail,
  seriesDetailSchema,
  seriesListResponseSchema,
  type SeriesSummary,
  slugSchema,
} from '@whipl/shared';
import { unstable_cache } from 'next/cache';
import { cache } from 'react';

import { ApiError } from '../../lib/api-error';
import { isBuildPhase } from '../../lib/build-env';
import { cacheTags, serverFetch } from '../../lib/server-fetch';

// Server Components only: the public catalog, the same for every visitor (no progress).

/** A category with its published series, in the catalog's order. */
export interface CatalogSection {
  category: Category;
  series: SeriesSummary[];
}

/** Caps the page that uses it at one second of freshness, so the first visits rebuild it. */
const expireSoon = unstable_cache(() => Promise.resolve(true), ['catalog-unavailable'], {
  revalidate: 1,
});

/**
 * The catalog, or null when the site is built without an API: the page is then a placeholder
 * that the running server replaces. At runtime a failure throws, and Next.js keeps serving the
 * last good page.
 */
export async function getCatalog(): Promise<CatalogSection[] | null> {
  try {
    const [categories, series] = await Promise.all([
      serverFetch('/categories', {
        schema: categoryListResponseSchema,
        tags: [cacheTags.catalog],
      }),
      serverFetch('/series', { schema: seriesListResponseSchema, tags: [cacheTags.catalog] }),
    ]);
    return categories.items
      .map((category) => ({
        category,
        series: series.items.filter((item) => item.category.slug === category.slug),
      }))
      .filter((section) => section.series.length > 0);
  } catch (error) {
    if (!isBuildPhase()) throw error;
    await expireSoon();
    return null;
  }
}

/** A published series, or null when there is none (unknown slug, draft, archived). */
export const getSeries = cache(async (slug: string): Promise<SeriesDetail | null> => {
  if (!slugSchema.safeParse(slug).success) return null;
  try {
    return await serverFetch(`/series/${slug}`, {
      schema: seriesDetailSchema,
      // The page shows its category's name too, which only the catalog tag tracks.
      tags: [cacheTags.series(slug), cacheTags.catalog],
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});
