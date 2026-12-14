import { cellStateMarkers, cellStates } from '@whipl/ui-tokens';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '../../components/ui/button';
import { CellSwatch } from '../../components/ui/cell-swatch';
import { getCatalog } from '../../features/catalog/data';
import { RefreshUntilReady } from '../../features/catalog/refresh-until-ready';
import { pageMetadata } from '../../lib/page-metadata';

export function generateMetadata(): Promise<Metadata> {
  return pageMetadata(null, null);
}

const sampleValues = [7, 3, 0, 5, 1, 0] as const;

export default async function HomePage() {
  const t = await getTranslations('home');
  const sections = await getCatalog();
  return (
    <div className="mx-auto max-w-content px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {t('title')}
      </h1>
      <p className="mt-4 max-w-(--whipl-width-prose) text-lg leading-relaxed text-muted">
        {t('lead')}
      </p>
      <Button asChild className="mt-6">
        <Link href="/series">{t('browse')}</Link>
      </Button>

      {sections === null ? <RefreshUntilReady /> : null}
      {sections === null || sections.length === 0 ? null : (
        <section aria-labelledby="category" className="mt-12">
          <h2 id="category" className="text-xl font-semibold">
            {t('categoriesTitle')}
          </h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {sections.map(({ category, series }) => (
              <li
                key={category.id}
                className="relative rounded-lg border border-border bg-surface p-5 transition-colors focus-within:border-accent hover:border-accent"
              >
                <h3 className="text-lg font-semibold">
                  <Link href={`/series#${category.slug}`} className="after:absolute after:inset-0">
                    {category.name}
                  </Link>
                </h3>
                {category.description === null ? null : (
                  <p className="mt-1 text-muted">{category.description}</p>
                )}
                <p className="mt-3 text-sm text-muted">
                  {t('categorySeries', { count: series.length })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="legenda" className="mt-12">
        <h2 id="legenda" className="text-xl font-semibold">
          {t('legendTitle')}
        </h2>
        <p className="mt-2 max-w-(--whipl-width-prose) text-muted">{t('legendLead')}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cellStates.map((state, i) => (
            <li
              key={state}
              className="flex items-center gap-4 rounded-lg border border-border bg-surface p-3"
            >
              <CellSwatch state={state} value={sampleValues[i] ?? 0} />
              <span>
                <span className="block font-medium">{t(`states.${state}`)}</span>
                <span className="block text-sm text-muted">
                  <code className="font-mono">{state}</code>
                  {' · '}
                  {t(`markers.${cellStateMarkers[state]}`)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
