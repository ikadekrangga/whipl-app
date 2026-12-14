import type { MetadataRoute } from 'next';

import { getCatalog } from '../features/catalog/data';
import { getEnv } from '../lib/env';

// The origin is a runtime setting; the catalog itself still comes from the data cache.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { APP_ORIGIN } = getEnv();
  const series = ((await getCatalog()) ?? []).flatMap((section) => section.series);
  return ['/', '/series', '/about', ...series.map(({ slug }) => `/series/${slug}`)].map((path) => ({
    url: `${APP_ORIGIN}${path}`,
  }));
}
