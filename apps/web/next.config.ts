import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Plain files, served by Cloudflare (wrangler.jsonc): nothing on these pages needs a server
  output: 'export',
  // Two root layouts (English, Hindi), so the 404 page brings its own
  experimental: { globalNotFound: true },
  // Workspace packages ship TypeScript source
  // Only for a deploy that sends them to Sentry and deletes them (.github/workflows/web-deploy.yml)
  productionBrowserSourceMaps: process.env.SOURCE_MAPS === 'true',
  transpilePackages: ['@sambhal/shared', '@sambhal/tokens'],
};

export default nextConfig;
