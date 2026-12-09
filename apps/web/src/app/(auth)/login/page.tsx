import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { AuthCard } from '../../../features/auth/auth-ui';
import { LoginForm } from '../../../features/auth/login-form';
import { firstParam, type SearchParams } from '../../../features/auth/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.login');
  return { title: t('title'), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('auth');
  const next = await firstParam(searchParams, 'next');
  return (
    <AuthCard
      title={t('login.title')}
      lead={t('login.lead')}
      footer={
        <>
          {t('login.noAccount')}{' '}
          <Link
            href={next === undefined ? '/register' : `/register?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline"
          >
            {t('login.registerLink')}
          </Link>
        </>
      }
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}
