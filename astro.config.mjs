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
  security: site ? { allowedDomains: [{ hostname: new URL(site).hostname, protocol: 'https' }] } : {},
  vite: {
    server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**'] } },
    // Keep the graphics engine cacheable when the bottle geometry or shaders change.
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'three-core', test: /[/\\]three[/\\]build[/\\]three\.core\.js$/ },
              { name: 'three-webgl', test: /[/\\]three[/\\]build[/\\]three\.module\.js$/ },
            ],
          },
        },
      },
    },
  },
  devToolbar: { enabled: false },
  trailingSlash: 'never',

});
