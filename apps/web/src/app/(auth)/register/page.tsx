import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { AuthCard } from '../../../features/auth/auth-ui';
import { RegisterForm } from '../../../features/auth/register-form';
import { firstParam, type SearchParams } from '../../../features/auth/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.register');
  return { title: t('title'), robots: { index: false } };
}

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('auth');
  const next = await firstParam(searchParams, 'next');
  return (
    <AuthCard
      title={t('register.title')}
      lead={t('register.lead')}
      footer={
        <>
          {t('register.haveAccount')}{' '}
          <Link
            href={next === undefined ? '/login' : `/login?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline"
          >
            {t('register.loginLink')}
          </Link>
        </>
      }
    >
      <RegisterForm next={next} />
    </AuthCard>
  );
}
