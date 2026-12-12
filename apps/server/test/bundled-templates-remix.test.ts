// SPDX-License-Identifier: AGPL-3.0-only
/**
 * EVERY SITE TEMPLATE THAT COMES WITH ADMINIUM IS LISTED AND REMIXED OFFLINE.
 *
 * The build pins each launch template to an exact version and the hash of its
 * package (`scripts/release/templates-bundle.json`, compiled into the server
 * as `bundled-pins.ts`). This check takes those exact packages, fetched and
 * checked against the pins by `scripts/release/fetch-templates-bundle.mjs`
 * (the script the Docker image and the desktop build use), and, on a whole
 * server with sites on and network features OFF, held to the server's own
 * compiled pins:
 *
 *  - the Designer lists every pinned template, said as bundled;
 *  - each one is remixed through the Designer's routes, its card credited as
 *    reviewed, and the yes writes and applies it with no problem.
 *
 * It needs the packages, so it runs only when `ADMINIUM_CHECK_BUNDLED_TEMPLATES`
 * names the folder to fetch into; `ADMINIUM_CHECK_BUNDLED_TEMPLATES_FROM` names
 * a folder of packed `<key>-<version>.tgz` files to take them from instead of
 * downloads.adminium.dev (before they are published). The release workflow
 * sets the first (`pnpm bundled-templates-check`); without it the suite is
 * skipped, by name.
 *
 * SQLite always; Postgres with TEST_POSTGRES_URL, MySQL with TEST_MYSQL_URL.
 */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';

import { composeServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { buildProject } from '../src/project/build.js';
import { useSites } from '../src/sites/document.js';
import { BUNDLED_TEMPLATE_PINS } from '../src/templates/bundled-pins.js';
import { createBundledTemplates } from '../src/templates/bundled.js';
import { APP_VERSION } from '../src/version.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaEngine } from './meta-dialects.js';
import { projectOn } from './site-apply.helpers.js';

const REPO = resolve(import.meta.dirname, '..', '..', '..');
const FETCH = join(REPO, 'scripts', 'release', 'fetch-templates-bundle.mjs');

const asked = (name: string): string | null => {
  const value = process.env[name];
  return value === undefined || value === '' ? null : resolve(REPO, value);
};
/** Where the pinned packages are fetched to; unset, nothing runs. */
const DIR = asked('ADMINIUM_CHECK_BUNDLED_TEMPLATES');
/** A folder of packed templates to take them from instead of the download host. */
const FROM = asked('ADMINIUM_CHECK_BUNDLED_TEMPLATES_FROM');

const PORT = 4812;
const HOST = `127.0.0.1:${String(PORT)}`;

type Call = (method: 'GET' | 'POST', url: string, payload?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;

/** A whole server with sites on, network features off, and the fetched folder held to the compiled pins. */
async function server(engine: MetaEngine): Promise<{ call: Call; root: string }> {
  useSites(true);
  onTestFinished(() => useSites(false));
  const project = await projectOn(engine);
  onTestFinished(() => project.close());
  await buildProject({ root: project.root, configFile: join(project.root, 'adminium.config.ts') }, { version: APP_VERSION });
  const runService = createRunService({ meta: project.meta });
  const composed = await composeServer({
    env: makeEnv({
      HOST: '127.0.0.1',
      ADMINIUM_DATA_DIR: project.dataDir,
      ADMINIUM_AI_OLLAMA_BASE_URL: 'http://127.0.0.1:9',
      ADMINIUM_AI_MODEL: 'ollama/fake',
      ADMINIUM_EXPERIMENTAL_SITES: 'on',
      ADMINIUM_NETWORK_FEATURES: 'off',
    }),
    metaStore: { meta: project.meta, url: `${engine.name}://test`, engine: engine.name, source: 'embedded', close: async () => Promise.resolve() },
    manager: project.manager,
    runService,
    applyService: createApplyService({ meta: project.meta, runService }),
    allowed: null,
    logger: false,
    telemetry: false,
    project: { root: project.root, mode: 'dev', log: () => undefined, warn: () => undefined, databases: ['main'] },
    designer: { mode: 'local' as const, token: 'c'.repeat(64), port: PORT },
    // The compiled pins: what the image and the desktop app hold the folder to.
    bundledTemplates: createBundledTemplates({ dir: DIR! }),
  });
  onTestFinished(async () => {
    await composed.app.close();
  });
  await composed.app.ready();
  await composed.addOnsLoaded;
  await composed.jobs.worker.stop();
  composed.jobs.scheduler.stop();
  const setup = await composed.app.inject({ method: 'POST', url: '/api/v1/setup/super-admin', headers: { host: HOST }, payload: { email: 'owner@example.test', password: 'a-long-enough-test-password-1!', name: 'Owner' } });
  expect(setup.statusCode, setup.body).toBe(201);
  const cookie = String(setup.headers['set-cookie']).split(';')[0] ?? '';
  return {
    root: project.root,
    call: async (method, url, payload) => {
      const res = await composed.app.inject({ method, url, headers: { host: HOST, cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
      return { status: res.statusCode, body: (res.body === '' ? {} : res.json()) as Record<string, unknown> };
    },
  };
}

describe('the site templates that come with Adminium', { timeout: 300_000 }, () => {
  beforeAll(() => {
    if (DIR === null) return;
    const fetched = spawnSync(process.execPath, [FETCH, DIR, ...(FROM === null ? ['--require-published'] : ['--from', FROM])], { encoding: 'utf8' });
    expect(fetched.status, `${fetched.stdout}${fetched.stderr}`).toBe(0);
  });

  it.skipIf(DIR === null)('are each pinned, and listed offline, said as bundled', async () => {
    // An empty pin list is a release with no template built in (release.yml says how): then none is listed.
    const { call } = await server(META_ENGINES.find((engine) => engine.name === 'sqlite')!);
    const listed = (await call('GET', '/api/v1/designer/templates')).body as { templates: { key: string; version: string; bundled?: boolean }[] };
    expect(listed.templates.map((one) => `${one.key}@${one.version}:${String(one.bundled)}`).sort()).toEqual(BUNDLED_TEMPLATE_PINS.map((pin) => `${pin.key}@${pin.version}:true`).sort());
  });

  for (const engine of META_ENGINES) {
    it.skipIf(DIR === null || !engine.available)(`are each remixed offline, written and applied (${engine.name})`, async () => {
      const { call } = await server(engine);
      for (const pin of BUNDLED_TEMPLATE_PINS) {
        const started = await call('POST', '/api/v1/designer/remix', { template: { key: pin.key, version: pin.version } });
        expect(started.status, `${pin.key}: ${JSON.stringify(started.body)}`).toBe(201);
        const id = (started.body['session'] as { id: string }).id;
        expect((await call('GET', `/api/v1/designer/sessions/${id}/remix`)).body['card'], pin.key).toMatchObject({ template: { key: pin.key, version: pin.version, reviewed: true } });
        const yes = await call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true });
        expect(yes.status, `${pin.key}: ${JSON.stringify(yes.body)}`).toBe(200);
        expect(yes.body, pin.key).toMatchObject({ applied: true, problems: [] });
      }
    });
  }
});
