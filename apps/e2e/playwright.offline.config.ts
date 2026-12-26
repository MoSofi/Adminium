// SPDX-License-Identifier: MIT
/**
 * Playwright config for the pages that open again without a signal, in the
 * two engines a phone has: Chromium and WebKit. The spec composes its own
 * server (`tests/offlineWorld.ts`) behind a line it can cut, on `E2E_PORT`
 * (4940 when unset): no shared server, no sign-in project. Build first
 * (`pnpm build`); `playwright install webkit` once.
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /offline-pages\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list']],
  timeout: 120_000,
  expect: { timeout: 20_000 },
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Pixel 7'] } },
    { name: 'webkit', use: { ...devices['iPhone 14'] } },
  ],
});
