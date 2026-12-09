import { useTranslations } from 'next-intl';

/** A plain text page (about, privacy, terms); final copy comes in T14.3. */
export function StaticPage({ page }: { page: 'about' | 'privacy' | 'terms' }) {
  const t = useTranslations(`pages.${page}`);
  return (
    <article className="mx-auto max-w-(--whipl-width-prose) px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">{t('body')}</p>
    </article>
  );
}
