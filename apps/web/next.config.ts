import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/lib/i18n/request.ts');

const nextConfig: NextConfig = {
  // Minimal self-contained server for the Docker image (DEPLOYMENT_GUIDE.md §4).
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
};

export default withNextIntl(nextConfig);
