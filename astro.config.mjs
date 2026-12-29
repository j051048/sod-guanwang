import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';
import { loadEnv } from 'vite';

const env = loadEnv(process.env.NODE_ENV ?? 'development', process.cwd(), 'PUBLIC_');
const site = process.env.PUBLIC_SITE_URL || env.PUBLIC_SITE_URL;

export default defineConfig({
  site: site || undefined,
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  build: { inlineStylesheets: 'always' },
  security: site ? { allowedDomains: [{ hostname: new URL(site).hostname, protocol: 'https' }] } : {},
  vite: {
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**'] } },
  },
  devToolbar: { enabled: false },
  trailingSlash: 'never',

});
