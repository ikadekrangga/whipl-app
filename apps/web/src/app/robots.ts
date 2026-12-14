import type { MetadataRoute } from 'next';

import { getEnv } from '../lib/env';
import { PRIVATE_PATH_PREFIXES } from '../lib/routes';

// The origin is a runtime setting: one build serves several environments.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dev/', ...PRIVATE_PATH_PREFIXES] },
    sitemap: `${getEnv().APP_ORIGIN}/sitemap.xml`,
  };
}
