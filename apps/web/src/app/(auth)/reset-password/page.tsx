import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AuthCard } from '../../../features/auth/auth-ui';
import { ResetPasswordForm } from '../../../features/auth/reset-password-form';
import { firstParam, type SearchParams } from '../../../features/auth/search-params';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.reset');
  // The URL carries a one-time token: never send it on to other sites.
  return { title: t('title'), robots: { index: false }, referrer: 'no-referrer' };
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('auth.reset');
  const token = await firstParam(searchParams, 'token');
  return (
    <AuthCard title={t('title')} lead={t('lead')}>
      <ResetPasswordForm token={token} />
    </AuthCard>
  );
}
