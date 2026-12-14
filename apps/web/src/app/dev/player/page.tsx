import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { devPagesEnabled } from '../../../lib/env';
import { DevPlayer } from './dev-player';
import { isFixture } from './fixtures';

// Reads the env at request time: the flag is a runtime setting, not a build-time one.
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('devPlayer');
  return { title: t('title'), robots: { index: false, follow: false } };
}

/** Player fixtures for development and E2E (T8.1): ?fixture=erosion (default) or perf. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!devPagesEnabled()) notFound();
  const t = await getTranslations('devPlayer');
  const requested = (await searchParams).fixture;
  const fixture = typeof requested === 'string' && isFixture(requested) ? requested : 'erosion';

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-semibold text-ink">{t(`fixtures.${fixture}`)}</h1>
      <DevPlayer fixture={fixture} title={t(`fixtures.${fixture}`)} />
    </div>
  );
}
