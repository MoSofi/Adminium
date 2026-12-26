// SPDX-License-Identifier: MIT
/**
 * Playwright config for the 3-engine e2e matrix: drives the BUILT server
 * serving the BUILT dashboard, seeded with the Northwind demo data by
 * `scripts/e2e-server.mjs`.
 *
 * Engine selection (env-gate conventions):
 *   - default            → sqlite  (file DB, zero external services)
 *   - E2E_ENGINE=postgres → needs TEST_POSTGRES_URL (e.g. postgres://postgres:postgres@127.0.0.1:5432/postgres)
 *   - E2E_ENGINE=mysql    → needs TEST_MYSQL_URL    (e.g. mysql://root:root@127.0.0.1:3306 — same var as the
 *                           adapter-mysql live suite)
 *
 * Build first: `pnpm turbo run build --filter=@adminium/e2e...` (or let
 * `pnpm turbo run e2e` do it — the `e2e` task depends on `^build`).
 */
import { defineConfig, devices } from '@playwright/test';

import {
  ADMIN_EMAIL,
  ADMIN_NAME,
  ADMIN_PASSWORD,
  BASE_URL,
  E2E_DATABASE,
  ENGINE,
  FIRST_RUN_BASE_URL,
  FIRST_RUN_PORT,
  PORT,
  SEED_CONNECTION_NAME,
  storageStatePath,
  TEST_MYSQL_URL,
  TEST_POSTGRES_URL,
} from './tests/constants.js';
import { PROJECT_URL, projectStatePath } from './tests/projectHarness.js';

if (ENGINE !== 'sqlite' && ENGINE !== 'postgres' && ENGINE !== 'mysql') {
  throw new Error(`E2E_ENGINE must be sqlite | postgres | mysql, got "${String(ENGINE)}"`);
}
if (ENGINE === 'postgres' && TEST_POSTGRES_URL === '') {
  throw new Error('E2E_ENGINE=postgres needs TEST_POSTGRES_URL (postgres://user:pass@127.0.0.1:5432/postgres)');
}
if (ENGINE === 'mysql' && TEST_MYSQL_URL === '') {
  throw new Error('E2E_ENGINE=mysql needs TEST_MYSQL_URL (mysql://root:root@127.0.0.1:3306)');
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1, // one shared server + seeded dataset; CRUD tests mutate it
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : [['list']],
  timeout: 60_000,
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    // One real UI sign-in per run (tests/auth.setup.ts): the auth-login
    // bucket allows 5 logins/min/ip in PRODUCTION CODE, and this suite would
    // otherwise perform ~16 — the 6th would 429 by design. Every test then
    // reuses the saved session below.
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      testIgnore: [/onboarding\.spec\.ts/, /trial-mode\.spec\.ts/, /chat-window\.spec\.ts/, /landing-page(-site)?\.spec\.ts/, /live-chat-staff\.spec\.ts/, /pin-door\.spec\.ts/, /company-record\.spec\.ts/, /lead-finder\.spec\.ts/, /offline-pages\.spec\.ts/, /project(-app)?\.spec\.ts/, /(^|\/)designer(-stock|-cards|-sides|-phone|-figma|-pictures|-make-pictures|-template|-site)?\.spec\.ts$/],
      use: { ...devices['Desktop Chrome'], storageState: storageStatePath() },
      dependencies: ['setup'],
    },
    // The first-run wizard, on its own empty server. NO storage state and no
    // `setup` dependency: there is no account to sign in as — creating one is
    // what the spec is testing.
    {
      name: 'onboarding',
      testMatch: /onboarding\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: FIRST_RUN_BASE_URL, storageState: { cookies: [], origins: [] } },
    },
    // Trial mode, on an instance of its own that the spec boots with the
    // operator's variables (`adminium start`, twice: running, then past its end
    // date). No storage state and no `setup` dependency: setup makes its one
    // session, and its sign-in budget is that instance's, not the shared one's.
    {
      name: 'trial',
      testMatch: /trial-mode\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: { cookies: [], origins: [] } },
    },
    // A project folder: made by the built CLI and served by
    // `adminium dev`, then `adminium start`, which the spec starts and stops
    // itself — a redeploy is a restart. The servers below play no part. The
    // session is the project owner's, saved by the spec's own setup.
    {
      name: 'project',
      // Eleven files, one port: they run one after the other (`workers: 1`), each on a project of its own.
      // The `designer` files run `adminium design` there (the Figma one with Figma faked in its process, the pictures one with the picture sources) and sign in by its link.
      testMatch: [/project(-app)?\.spec\.ts/, /(^|\/)designer(-stock|-cards|-sides|-phone|-figma|-pictures|-make-pictures|-template|-site)?\.spec\.ts$/],
      use: { ...devices['Desktop Chrome'], baseURL: PROJECT_URL, storageState: projectStatePath() },
    },
  ],
  webServer: [
    {
      command: 'node scripts/e2e-server.mjs',
      url: `${FIRST_RUN_BASE_URL}/api/v1/healthz`,
      // Never reused, even locally: a first-run server that has already been
      // walked is no longer a first-run server, and the spec would find setup
      // closed. A fresh boot is a fresh instance — the harness's data dir is a
      // per-boot mkdtemp.
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        ...process.env,
        E2E_FIRST_RUN: '1',
        E2E_ENGINE: ENGINE,
        E2E_PORT: String(FIRST_RUN_PORT),
        E2E_DATABASE,
      },
    },
    {
    command: 'node scripts/e2e-server.mjs',
    // /api/v1/healthz answers only once the server listens — and the boot
    // script listens only AFTER Northwind is seeded, introspected, and pages
    // are generated, so a 200 here means the app is fully ready.
    url: `${BASE_URL}/api/v1/healthz`,
    reuseExistingServer: !process.env['CI'],
    timeout: 240_000,
    env: {
      ...process.env,
      E2E_ENGINE: ENGINE,
      E2E_PORT: String(PORT),
      E2E_ADMIN_EMAIL: ADMIN_EMAIL,
      E2E_ADMIN_NAME: ADMIN_NAME,
      E2E_ADMIN_PASSWORD: ADMIN_PASSWORD,
      E2E_CONNECTION_NAME: SEED_CONNECTION_NAME,
      E2E_DATABASE,
    },
    },
  ],
});
