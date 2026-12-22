import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: 'interview-flow.spec.ts',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:4182',
    channel: 'chrome',
    headless: true,
    launchOptions: {args: ['--autoplay-policy=no-user-gesture-required']},
  },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4182 --strictPort',
    url: 'http://127.0.0.1:4182',
    reuseExistingServer: false,
    env: {VITE_APPROVED_PREVIEW: 'false'},
  },
});
