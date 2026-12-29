import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4397';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node ./dist/server/entry.mjs',
    env: { HOST:'127.0.0.1', PORT:'4397', INQUIRY_MODE:'local', DATABASE_URL:'', SMTP_HOST:'' },
    url: baseURL + '/healthz',
    reuseExistingServer:false,
  },
});
