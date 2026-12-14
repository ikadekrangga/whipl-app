import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

const nextConfig: NextConfig = {
  // Minimal self-contained server for the Docker image (DEPLOYMENT_GUIDE.md §4).
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  // SYSTEM_ARCHITECTURE.md §8. Next.js's own value for ISR pages allows stale copies for a year,
  // and browsers honour it too, so a published change could stay hidden from a returning visitor.
  headers: () =>
    Promise.resolve(
      ['/', '/series', '/series/:slug'].map((source) => ({
        source,
        headers: [
          { key: 'Cache-Control', value: 'public, s-maxage=60, stale-while-revalidate=600' },
        ],
      })),
    ),
};

export default withNextIntl(nextConfig);
