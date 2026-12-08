import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { footerItems } from './nav-items';

export function SiteFooter() {
  const t = useTranslations('layout');
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-content flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{t('copyright', { year: new Date().getFullYear() })}</p>
        <nav aria-label={t('footerNav')}>
          <ul className="flex flex-wrap gap-x-2">
            {footerItems.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="inline-flex h-11 items-center px-2 underline-offset-4 hover:text-ink hover:underline"
                >
                  {t(`footer.${item.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
