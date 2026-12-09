import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { StaticPage } from '../../../components/layout/static-page';

export const dynamic = 'force-static';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.terms');
  return { title: t('title') };
}

export default function Page() {
  return <StaticPage page="terms" />;
}
