import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { MarkdownRenderer } from '../../../../components/markdown/MarkdownRenderer';
import { getCatalog, getSeries } from '../../../../features/catalog/data';
import { LessonMarker, SeriesProgress } from '../../../../features/catalog/series-progress';
import { pageMetadata } from '../../../../lib/page-metadata';

interface Props {
  params: Promise<{ seriesSlug: string }>;
}

/** Published series are prerendered; others (or all, built without an API) on first visit. */
export async function generateStaticParams(): Promise<{ seriesSlug: string }[]> {
  const sections = (await getCatalog()) ?? [];
  return sections.flatMap(({ series }) => series.map(({ slug }) => ({ seriesSlug: slug })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const series = await getSeries((await params).seriesSlug);
  if (series === null) notFound();
  return pageMetadata(series.title, series.summary);
}

/** One series and its lessons, in order. */
export default async function SeriesPage({ params }: Props) {
  const series = await getSeries((await params).seriesSlug);
  if (series === null) notFound();
  const t = await getTranslations('catalog');

  return (
    <div className="mx-auto w-full max-w-content px-4 py-12 sm:px-6">
      <nav aria-label={t('breadcrumb')} className="text-sm">
        <Link
          href={`/series#${series.category.slug}`}
          className="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-ink"
        >
          {series.category.name}
        </Link>
      </nav>
      <div className="grid gap-10 lg:grid-cols-[1fr_2fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h1 className="text-3xl font-semibold tracking-tight text-balance">{series.title}</h1>
          {series.summary === null ? null : (
            <p className="mt-3 text-lg text-muted">{series.summary}</p>
          )}
          {series.descriptionMd === null ? null : (
            <MarkdownRenderer className="text-muted">{series.descriptionMd}</MarkdownRenderer>
          )}
          <p className="mt-6 mb-3 text-sm text-muted">{t(`difficulty.${series.difficulty}`)}</p>
          <SeriesProgress seriesId={series.id} lessonCount={series.lessons.length} />
        </div>
        <section aria-labelledby="daftar-lesson">
          <h2 id="daftar-lesson" className="text-xl font-semibold">
            {t('lessons')}
          </h2>
          <ol className="mt-4 grid gap-3">
            {series.lessons.map((lesson, i) => (
              <li
                key={lesson.id}
                className="relative flex gap-4 rounded-lg border border-border bg-surface p-4 transition-colors focus-within:border-accent hover:border-accent"
              >
                <LessonMarker lessonId={lesson.id} number={i + 1} />
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-ink">
                    <Link
                      href={`/series/${series.slug}/${lesson.slug}`}
                      className="after:absolute after:inset-0"
                    >
                      {lesson.title}
                    </Link>
                  </h3>
                  {lesson.summary === null ? null : (
                    <p className="mt-1 text-muted">{lesson.summary}</p>
                  )}
                  <p className="mt-2 text-sm text-muted">
                    {t('minutes', { minutes: lesson.estimatedMinutes })}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
