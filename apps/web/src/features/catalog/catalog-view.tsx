import type { SeriesSummary } from '@whipl/shared';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Skeleton } from '../../components/ui/skeleton';
import type { CatalogSection } from './data';
import { SeriesProgress } from './series-progress';

const gridClass = 'mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3';

/** The whole card opens the series; its link is the title, so it reads as one link. */
function SeriesCard({ series }: { series: SeriesSummary }) {
  const t = useTranslations('catalog');
  return (
    <li className="relative grid grid-rows-[1fr_auto] gap-5 rounded-lg border border-border bg-surface p-5 transition-colors focus-within:border-accent hover:border-accent">
      <div>
        <p className="text-sm text-muted">{t(`difficulty.${series.difficulty}`)}</p>
        <h3 className="mt-1 text-lg font-semibold text-balance text-ink">
          <Link href={`/series/${series.slug}`} className="after:absolute after:inset-0">
            {series.title}
          </Link>
        </h3>
        {series.summary === null ? null : <p className="mt-2 text-muted">{series.summary}</p>}
      </div>
      <SeriesProgress seriesId={series.id} lessonCount={series.lessonCount} />
    </li>
  );
}

/** Every category with its series; category headings are link targets (/series#slug). */
export function CatalogView({ sections }: { sections: readonly CatalogSection[] }) {
  const t = useTranslations('catalog');
  if (sections.length === 0) return <p className="mt-8 text-muted">{t('empty')}</p>;
  return sections.map(({ category, series }) => (
    <section key={category.id} aria-labelledby={category.slug} className="mt-12">
      <h2 id={category.slug} className="scroll-mt-24 text-2xl font-semibold tracking-tight">
        {category.name}
      </h2>
      {category.description === null ? null : (
        <p className="mt-1 max-w-(--whipl-width-prose) text-muted">{category.description}</p>
      )}
      <ul className={gridClass}>
        {series.map((item) => (
          <SeriesCard key={item.id} series={item} />
        ))}
      </ul>
    </section>
  ));
}

/** Where the catalog will be. */
export function CatalogSkeleton() {
  const t = useTranslations('catalog');
  return (
    <div role="status" className="mt-12">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-8 w-56" />
      <div className={gridClass}>
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} className="h-52 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
