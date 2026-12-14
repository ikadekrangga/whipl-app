import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

/**
 * Title, description and Open Graph of a public page. `title` is null for the home page, which
 * keeps the site's own. No URL or image: the same build runs on several origins.
 */
export async function pageMetadata(
  title: string | null,
  description: string | null,
): Promise<Metadata> {
  const t = await getTranslations('metadata');
  const text = description ?? t('description');
  return {
    ...(title === null ? {} : { title }),
    description: text,
    openGraph: {
      type: 'website',
      siteName: t('title'),
      locale: 'id_ID',
      title: title ?? t('title'),
      description: text,
    },
  };
}
