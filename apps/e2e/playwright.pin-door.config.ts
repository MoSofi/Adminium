// SPDX-License-Identifier: MIT
/**
 * Playwright config for the shared tablet at the door alone. The spec
 * composes its own server (`tests/pinDoorWorld.ts`) on `E2E_PORT` (4882 when
 * unset), with a small rota add-on made for it: no shared server, no sign-in
 * project, no other repository. Build first (`pnpm build`).
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: /pin-door\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: [['list']],
  timeout: 120_000,
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, locale: 'en-US' } }],
});
