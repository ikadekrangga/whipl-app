import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Minimal self-contained server for the Docker image (DEPLOYMENT_GUIDE.md §4).
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
