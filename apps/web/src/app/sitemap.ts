import type { MetadataRoute } from 'next';

import { getCatalog, getSeries } from '../features/catalog/data';
import { getEnv } from '../lib/env';

// The origin is a runtime setting; the catalog itself still comes from the data cache.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { APP_ORIGIN } = getEnv();
  const slugs = ((await getCatalog()) ?? []).flatMap((section) =>
    section.series.map((s) => s.slug),
  );
  // Each series' lessons; these answers come from the data cache, like the pages' own.
  const series = await Promise.all(slugs.map((slug) => getSeries(slug)));
  const paths = series.flatMap((item) =>
    item === null
      ? []
      : [
          `/series/${item.slug}`,
          ...item.lessons.map((lesson) => `/series/${item.slug}/${lesson.slug}`),
        ],
  );
  return ['/', '/series', '/about', ...paths].map((path) => ({ url: `${APP_ORIGIN}${path}` }));
}
