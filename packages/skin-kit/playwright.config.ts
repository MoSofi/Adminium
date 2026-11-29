// SPDX-License-Identifier: MIT
/**
 * The CSS filter in real browsers. Locally: Chromium (`pnpm test:browser`);
 * on the offload PC and in CI: Chromium, WebKit and Firefox
 * (`KIT_BROWSERS=chromium,webkit,firefox`). Build first: it loads `dist/`.
 */
import { defineConfig } from '@playwright/test';

const browsers = (process.env['KIT_BROWSERS'] ?? 'chromium').split(',');

export default defineConfig({
  testDir: 'test/browser',
  timeout: 60_000,
  projects: browsers.map((name) => ({ name, metadata: { browser: name } })),
});
