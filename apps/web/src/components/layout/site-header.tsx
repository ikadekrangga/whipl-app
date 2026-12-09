import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { AccountMenu } from './account-menu';
import { MainNav } from './main-nav';

export const MAIN_CONTENT_ID = 'konten';

/** Skip link (first Tab stop), brand and main navigation; sticky at the top. */
export function SiteHeader() {
  const t = useTranslations('layout');
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only rounded-md bg-accent px-4 py-3 text-accent-ink focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50"
      >
        {t('skipToContent')}
      </a>
      <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          aria-label={t('homeLink')}
          className="inline-flex h-11 items-center rounded-md text-xl font-semibold tracking-tight text-ink"
        >
          {t('brand')}
        </Link>
        <div className="flex items-center gap-2">
          <MainNav />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
