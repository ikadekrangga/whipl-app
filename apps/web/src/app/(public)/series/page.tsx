import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CatalogSkeleton, CatalogView } from '../../../features/catalog/catalog-view';
import { getCatalog } from '../../../features/catalog/data';
import { RefreshUntilReady } from '../../../features/catalog/refresh-until-ready';
import { pageMetadata } from '../../../lib/page-metadata';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('catalog');
  return pageMetadata(t('title'), t('lead'));
}

/** The catalog: static, rebuilt hourly or when the API publishes (tag "catalog"). */
export default async function SeriesListPage() {
  const t = await getTranslations('catalog');
  const sections = await getCatalog();
  return (
    <div className="mx-auto w-full max-w-content px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('title')}</h1>
      <p className="mt-3 max-w-(--whipl-width-prose) text-lg text-muted">{t('lead')}</p>
      {sections === null ? (
        <>
          <CatalogSkeleton />
          <RefreshUntilReady />
        </>
      ) : (
        <CatalogView sections={sections} />
      )}
    </div>
  );
}
