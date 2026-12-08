'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ErrorView } from '../components/layout/error-view';
import { Button } from '../components/ui/button';

/** 500 page for errors while rendering a route. Never shows the error's message. */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errors');
  return (
    <ErrorView
      code={t('code', { code: 500 })}
      title={t('serverTitle')}
      body={t('serverBody')}
      actions={
        <>
          <Button onClick={reset}>{t('retry')}</Button>
          <Button asChild variant="outline">
            <Link href="/">{t('backHome')}</Link>
          </Button>
        </>
      }
    />
  );
}
