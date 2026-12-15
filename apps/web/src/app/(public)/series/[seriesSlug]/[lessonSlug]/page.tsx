import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { MarkdownRenderer } from '../../../../../components/markdown/MarkdownRenderer';
import { getSeries } from '../../../../../features/catalog/data';
import { getLesson } from '../../../../../features/lesson/data';
import { LessonActions } from '../../../../../features/lesson/lesson-actions';
import { LessonVisualization } from '../../../../../features/lesson/lesson-visualization';
import { pageMetadata } from '../../../../../lib/page-metadata';

interface Props {
  params: Promise<{ seriesSlug: string; lessonSlug: string }>;
}

/** Published lessons of each prerendered series; others are rendered on first visit. */
export async function generateStaticParams({
  params,
}: {
  params: { seriesSlug: string };
}): Promise<{ lessonSlug: string }[]> {
  const series = await getSeries(params.seriesSlug);
  return (series?.lessons ?? []).map(({ slug }) => ({ lessonSlug: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { seriesSlug, lessonSlug } = await params;
  const lesson = await getLesson(seriesSlug, lessonSlug);
  if (lesson === null) notFound();
  return pageMetadata(lesson.title, lesson.summary);
}

/**
 * A lesson (FR-02): its text from the server, readable without JavaScript, and its visualizers
 * beside it (desktop, sticky) or below it (phone), then marking it complete and moving on.
 */
export default async function LessonPage({ params }: Props) {
  const { seriesSlug, lessonSlug } = await params;
  const lesson = await getLesson(seriesSlug, lessonSlug);
  if (lesson === null) notFound();
  const t = await getTranslations();
  const neighbours = [
    { link: lesson.prev, label: t('lesson.previous'), Icon: ArrowLeftIcon, end: false },
    { link: lesson.next, label: t('lesson.next'), Icon: ArrowRightIcon, end: true },
  ] as const;

  return (
    <div className="mx-auto grid w-full max-w-content gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      <article className="min-w-0 lg:col-start-1 lg:row-start-1">
        <nav aria-label={t('catalog.breadcrumb')} className="text-sm">
          <Link
            href={`/series/${lesson.series.slug}`}
            className="inline-flex min-h-11 items-center text-muted underline underline-offset-4 hover:text-ink"
          >
            {lesson.series.title}
          </Link>
        </nav>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{lesson.title}</h1>
        <p className="mt-2 text-sm text-muted">
          {t('catalog.minutes', { minutes: lesson.estimatedMinutes })}
        </p>
        <MarkdownRenderer className="mt-2 max-w-[70ch] text-lg leading-relaxed">
          {lesson.contentMd}
        </MarkdownRenderer>
      </article>

      {lesson.visualizations.length === 0 ? null : (
        <section
          aria-label={t('lesson.visualizers')}
          className="grid min-w-0 content-start gap-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
        >
          <noscript>
            <p className="rounded-lg border border-border bg-surface p-4 text-muted">
              {t('lesson.noscript')}
            </p>
          </noscript>
          {lesson.visualizations.map((visualization) => (
            <LessonVisualization
              key={visualization.id}
              lessonId={lesson.id}
              visualization={visualization}
            />
          ))}
        </section>
      )}

      <div className="grid min-w-0 content-start gap-8 lg:col-start-1 lg:row-start-2">
        <LessonActions lessonId={lesson.id} />
        <nav aria-label={t('lesson.otherLessons')} className="grid gap-3 sm:grid-cols-2">
          {neighbours.map(({ link, label, Icon, end }) =>
            link === null ? (
              <span key={label} aria-hidden="true" />
            ) : (
              <Link
                key={label}
                href={`/series/${lesson.series.slug}/${link.slug}`}
                className={`grid min-h-11 gap-1 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-accent ${end ? 'sm:col-start-2 sm:text-right' : ''}`}
              >
                <span
                  className={`flex items-center gap-1 text-sm text-muted ${end ? 'sm:justify-end' : ''}`}
                >
                  {end ? null : <Icon aria-hidden="true" className="size-4" />}
                  {label}
                  {end ? <Icon aria-hidden="true" className="size-4" /> : null}
                </span>
                <span className="font-semibold text-ink">{link.title}</span>
              </Link>
            ),
          )}
        </nav>
      </div>
    </div>
  );
}
