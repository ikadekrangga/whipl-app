import type { Metadata } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';

import { ErrorView } from '../components/layout/error-view';
import { Button } from '../components/ui/button';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('errors');
  return { title: t('notFoundTitle') };
}

export default function NotFound() {
  const t = useTranslations('errors');
  return (
    <ErrorView
      code={t('code', { code: 404 })}
      title={t('notFoundTitle')}
      body={t('notFoundBody')}
      actions={
        <Button asChild>
          <Link href="/">{t('backHome')}</Link>
        </Button>
      }
    />
  );
}
