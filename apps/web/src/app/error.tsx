'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { ErrorView } from '../components/layout/error-view';
import { Button } from '../components/ui/button';
import { reportError } from '../lib/sentry';

/** 500 page for errors while rendering a route. Never shows the error's message. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errors');
  useEffect(() => {
    reportError(error);
  }, [error]);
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
