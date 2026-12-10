// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SITE TEMPLATES THAT COME WITH ADMINIUM, so "Start from a template" is
 * never empty offline (the pins and the fetch script that writes the folder:
 * `templates-bundle-script.test.ts`):
 *
 *  - the folder is trusted for nothing: only pinned releases are listed, and a
 *    package is checked against the compiled pin every time a remix reads it;
 *  - they stand in for the templates list only while it can't be read (network
 *    features off, adminium.dev out of reach): a list that answers is the only
 *    word, one a kept list withdrew is not offered, and with the list switched
 *    off none is shown;
 *  - through the whole server with network features off: listed in the
 *    Designer, remixed and applied with its sample rows on every engine, and
 *    the operator's start template offered while the list is out of reach;
 *  - the CLI lists them, said as the ones that came with this Adminium.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { appTablesRepo, createSqliteMetaDb, firstRun, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { createAddOnStore } from '../src/add-ons/store.js';
import { cliTemplateCatalog, fetchTemplatesFrom, remixWith } from '../src/cli/commands/template/seams.js';
import { composeServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { buildProject } from '../src/project/build.js';
import { useSites } from '../src/sites/document.js';
import { createBundledTemplates, type TemplatePin } from '../src/templates/bundled.js';
import { BUNDLED_FOLLOW_CATALOG_SWITCH, createTemplateCatalog, TEMPLATES_CATALOG_ENABLED_SETTING } from '../src/templates/catalog.js';
import { createTemplateListing } from '../src/templates/listing.js';
import { RemixRefused } from '../src/templates/remix.js';
import { APP_VERSION } from '../src/version.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaEngine } from './meta-dialects.js';
import { projectOn } from './site-apply.helpers.js';
import { pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_VERSION, templatesSite } from './template-remix.helpers.js';

// A site's rows are served from 0.3.95 on: the server here is that release.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.3.95' }));

const SQLITE = META_ENGINES.find((engine) => engine.name === 'sqlite')!;

const LISTING = {
  name: { en: 'Pizzeria', de: 'Pizzeria' },
  tagline: { en: 'A menu, opening hours and a booking request' },
  author: { name: 'Halden Studio', url: 'https://example.com/halden' },
  languages: ['en', 'de'],
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-templates-bundle-'));
  useSites(true);
  onTestFinished(() => useSites(false));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A bundle folder as the build writes it (the fetch script's own test holds it to this): the packed test template and its index. */
async function bundle(): Promise<{ folder: string; pin: TemplatePin; tarball: Uint8Array }> {
  const { tarball, integrity } = await pizzeriaTarball();
  const folder = join(dir, 'templates-bundle');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`), tarball);
  writeFileSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz.integrity`), `${integrity}\n`);
  const index = {
    format: 'adminium-templates/1',
    generatedAt: '2026-12-09T00:00:00Z',
    templates: [
      {
        key: TEMPLATE_KEY,
        status: 'published',
        ...LISTING,
        publisher: 'adminium',
        license: 'MIT',
        art: { shots: [] },
        links: { page: `https://adminium.dev/marketplace/templates/${TEMPLATE_KEY}/` },
        release: { version: TEMPLATE_VERSION, integrity, minAdminiumVersion: '0.3.95' },
        file: null,
      },
    ],
    withdrawn: [],
  };
  writeFileSync(join(folder, 'catalog.json'), `${JSON.stringify(index, null, 2)}\n`);
  return { folder, pin: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, integrity }, tarball };
}

describe('the bundle folder', () => {
  it('lists only what this server pins, and the package only when it is there', async () => {
    const { folder, pin } = await bundle();
    expect((await createBundledTemplates({ dir: folder, pins: [pin] }).entries()).map((one) => one.key)).toEqual([TEMPLATE_KEY]);
    // The compiled pins name other packages: the folder's own word is not enough.
    expect(await createBundledTemplates({ dir: folder }).entries()).toEqual([]);
    expect(await createBundledTemplates({ dir: folder, pins: [{ ...pin, integrity: `sha512-${'A'.repeat(86)}==` }] }).entries()).toEqual([]);
    expect(await createBundledTemplates({ dir: folder, pins: [{ ...pin, version: '1.2.1' }] }).entries()).toEqual([]);
    expect(await createBundledTemplates({ dir: join(dir, 'nowhere'), pins: [pin] }).entries()).toEqual([]);
    rmSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`));
    expect(await createBundledTemplates({ dir: folder, pins: [pin] }).entries()).toEqual([]);
    expect(await createBundledTemplates({ dir: folder, pins: [pin] }).tarball(TEMPLATE_KEY, TEMPLATE_VERSION)).toBeNull();
  });

  it('refuses a package changed after the build, every time a remix reads it', async () => {
    const { folder, pin, tarball } = await bundle();
    const bundled = createBundledTemplates({ dir: folder, pins: [pin] });
    expect(Buffer.from((await bundled.tarball(TEMPLATE_KEY, TEMPLATE_VERSION))!).equals(Buffer.from(tarball))).toBe(true);
    const tampered = Buffer.from(tarball);
    tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 0xff, tampered.length - 1);
    writeFileSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`), tampered);
    await expect(bundled.tarball(TEMPLATE_KEY, TEMPLATE_VERSION)).rejects.toMatchObject({ reason: 'INTEGRITY_MISMATCH' });
    expect(await bundled.tarball('template-other', '1.0.0')).toBeNull();
  });
});

describe('the templates list’s client, with a bundle', () => {
  let meta: MetaDb;
  beforeEach(async () => {
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
  });

  const unreachable = (async () => Promise.reject(new TypeError('fetch failed'))) as typeof globalThis.fetch;

  it('lists and remixes them with network features off, from the bundle and nothing else', async () => {
    const { folder, pin } = await bundle();
    const calls: string[] = [];
    const fetchImpl = (async (input: unknown) => {
      calls.push(String(input));
      return Promise.reject(new Error('no call may be made'));
    }) as typeof globalThis.fetch;
    const catalog = createTemplateCatalog({ meta, networkFeatures: false, fetchImpl, serverVersion: '0.3.95', bundled: createBundledTemplates({ dir: folder, pins: [pin] }) });
    expect((await catalog.withBundled(null)).map((one) => [one.key, one.bundled])).toEqual([[TEMPLATE_KEY, true]]);
    const resolved = await catalog.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION);
    expect(resolved).toMatchObject({ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, reviewed: true, bundled: true, integrity: pin.integrity });
    // A remix of it: reviewed again (its private profile), its card credits the template's author.
    const prepared = await remixWith(catalog.resolveCatalogTemplate)({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, join(dir, 'project'));
    expect(prepared.card.template).toMatchObject({ key: TEMPLATE_KEY, reviewed: true, author: 'Halden Studio' });
    // One that did not come with it is the list's refusal, as ever.
    await expect(catalog.resolveCatalogTemplate('template-other', '1.0.0')).rejects.toMatchObject({ reason: 'NETWORK_FEATURES_OFF' });
    expect(calls).toEqual([]);
  });

  it('stand in for a list that does not answer, never for one that answers', async () => {
    const { folder, pin, tarball } = await bundle();
    const bundled = createBundledTemplates({ dir: folder, pins: [pin] });
    const down = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: unreachable, serverVersion: '0.3.95', bundled });
    expect(await down.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).toMatchObject({ bundled: true });

    // The live list withdrew it: refused, though it came with this build.
    const listed = [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: LISTING.name, author: 'Halden Studio', tarball, integrity: pin.integrity }];
    const withdrawn = templatesSite(() => listed, () => [TEMPLATE_KEY]);
    const live = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: withdrawn.fetch, serverVersion: '0.3.95', bundled });
    expect(await live.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).toBeNull();
    expect(await live.withBundled(await live.fetchTemplates())).toEqual([]);
    // The live list doesn't offer it: refused too.
    const without = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: templatesSite(() => []).fetch, serverVersion: '0.3.95', bundled });
    expect(await without.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).toBeNull();
    // A list that answers with something unreadable is no reason to stand in.
    const odd = (async () => new Response(JSON.stringify({ format: 'adminium-skins/1' }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof globalThis.fetch;
    const malformed = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: odd, serverVersion: '0.3.95', bundled });
    await expect(malformed.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).rejects.toMatchObject({ reason: 'CATALOG_MALFORMED' });
    // A list that offers it: downloaded from the list, as ever.
    const offered = templatesSite(() => listed);
    const reached = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: offered.fetch, serverVersion: '0.3.95', bundled });
    const resolved = await reached.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION);
    expect(resolved?.bundled).toBeUndefined();
    expect(offered.calls).toContain(`downloads.adminium.dev/add-ons/${TEMPLATE_KEY}/${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`);
  });

  it('does not offer one a kept list withdrew, however old the list', async () => {
    const { folder, pin, tarball } = await bundle();
    const store = createAddOnStore({ dataDir: join(dir, 'data') });
    const bundled = createBundledTemplates({ dir: folder, pins: [pin] });
    const listed = [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: LISTING.name, author: 'Halden Studio', tarball, integrity: pin.integrity }];
    // Read a year ago, and kept: it withdrew the template.
    const then = createTemplateCatalog({ meta, store, networkFeatures: true, fetchImpl: templatesSite(() => listed, () => [TEMPLATE_KEY]).fetch, serverVersion: '0.3.95', now: () => 1000 });
    await then.fetchTemplates();
    const offline = createTemplateCatalog({ meta, store, networkFeatures: false, serverVersion: '0.3.95', bundled, now: () => 1000 + 365 * 24 * 60 * 60 * 1000 });
    expect(await offline.withBundled(null)).toEqual([]);
    expect(await offline.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).toBeNull();
  });

  it('shows none, and remixes none, with the list switched off', async () => {
    const { folder, pin } = await bundle();
    const catalog = createTemplateCatalog({ meta, networkFeatures: false, serverVersion: '0.3.95', bundled: createBundledTemplates({ dir: folder, pins: [pin] }) });
    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, false);
    expect(BUNDLED_FOLLOW_CATALOG_SWITCH).toBe(true);
    expect(await catalog.withBundled(null)).toEqual([]);
    await expect(catalog.resolveCatalogTemplate(TEMPLATE_KEY, TEMPLATE_VERSION)).rejects.toMatchObject({ reason: 'NETWORK_FEATURES_OFF' });
    // Nor where the server makes no sites.
    await settingsRepo(meta).set(TEMPLATES_CATALOG_ENABLED_SETTING, true);
    useSites(false);
    expect(await catalog.withBundled(null)).toEqual([]);
  });

  it('refuses a package changed after the build: nothing is remixed', async () => {
    const { folder, pin, tarball } = await bundle();
    const tampered = Buffer.from(tarball);
    tampered.writeUInt8(tampered.readUInt8(tampered.length - 1) ^ 0xff, tampered.length - 1);
    writeFileSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`), tampered);
    const catalog = createTemplateCatalog({ meta, networkFeatures: false, serverVersion: '0.3.95', bundled: createBundledTemplates({ dir: folder, pins: [pin] }) });
    const refused = remixWith(catalog.resolveCatalogTemplate)({ kind: 'catalog', key: TEMPLATE_KEY, version: TEMPLATE_VERSION }, join(dir, 'project'));
    await expect(refused).rejects.toBeInstanceOf(RemixRefused);
    await expect(refused).rejects.toMatchObject({ reason: 'INTEGRITY' });
    expect(existsSync(join(dir, 'project', 'apps'))).toBe(false);
  });

  it('are what the list in the server’s language offers while it can’t be read, said as bundled', async () => {
    const { folder, pin } = await bundle();
    const catalog = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: unreachable, serverVersion: '0.3.95', bundled: createBundledTemplates({ dir: folder, pins: [pin] }) });
    const listing = createTemplateListing({ catalog, locale: async () => Promise.resolve('de_DE') });
    expect(await listing()).toEqual([expect.objectContaining({ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio', bundled: true })]);
    // Malformed: none.
    const answer = (async () => new Response(JSON.stringify({ format: 'adminium-skins/1' }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof globalThis.fetch;
    const odd = createTemplateCatalog({ meta, networkFeatures: true, fetchImpl: answer, serverVersion: '0.3.95', bundled: createBundledTemplates({ dir: folder, pins: [pin] }) });
    expect(await createTemplateListing({ catalog: odd, locale: async () => Promise.resolve(null) })()).toEqual([]);
  });
});

describe('the CLI', () => {
  it('lists them where the list can’t be read, and says they came with this Adminium', async () => {
    const { folder, pin } = await bundle();
    const bundled = createBundledTemplates({ dir: folder, pins: [pin] });
    const offline = await fetchTemplatesFrom(cliTemplateCatalog({ ADMINIUM_EXPERIMENTAL_SITES: 'on', ADMINIUM_NETWORK_FEATURES: 'off' }, { bundled }))();
    expect(offline).toEqual({ open: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio', bundled: true }], unread: 'this server makes no calls to the internet' });
    const down = await fetchTemplatesFrom(cliTemplateCatalog({ ADMINIUM_EXPERIMENTAL_SITES: 'on' }, { bundled, fetchImpl: (async () => Promise.reject(new TypeError('fetch failed'))) as typeof globalThis.fetch }))();
    expect(down.templates.map((one) => one.key)).toEqual([TEMPLATE_KEY]);
    expect(down.unread).toMatch(/adminium\.dev did not answer/);
    // None with sites switched off.
    expect(await fetchTemplatesFrom(cliTemplateCatalog({ ADMINIUM_EXPERIMENTAL_SITES: 'off', ADMINIUM_NETWORK_FEATURES: 'off' }, { bundled }))()).toEqual({ open: false, templates: [] });
  });
});

// ----- The whole server -----

const PORT = 4811;
const HOST = `127.0.0.1:${String(PORT)}`;

type Call = (method: 'GET' | 'POST', url: string, payload?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;

/** A server with sites on and the test bundle, its network features off unless `fetch` stands in for the internet. */
async function server(engine: MetaEngine, opts: { fetch?: typeof globalThis.fetch; startTemplate?: string } = {}): Promise<{ call: Call; root: string; project: Awaited<ReturnType<typeof projectOn>> }> {
  const { folder, pin } = await bundle();
  const project = await projectOn(engine);
  onTestFinished(() => project.close());
  if (opts.fetch !== undefined) {
    vi.stubGlobal('fetch', opts.fetch);
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
  }
  await buildProject({ root: project.root, configFile: join(project.root, 'adminium.config.ts') }, { version: APP_VERSION });
  const runService = createRunService({ meta: project.meta });
  const composed = await composeServer({
    env: makeEnv({
      HOST: '127.0.0.1',
      ADMINIUM_DATA_DIR: project.dataDir,
      ADMINIUM_AI_OLLAMA_BASE_URL: 'http://127.0.0.1:9',
      ADMINIUM_AI_MODEL: 'ollama/fake',
      ADMINIUM_EXPERIMENTAL_SITES: 'on',
      ...(opts.fetch === undefined ? { ADMINIUM_NETWORK_FEATURES: 'off' } : {}),
      ...(opts.startTemplate === undefined ? {} : { ADMINIUM_DESIGNER_START_TEMPLATE: opts.startTemplate }),
    }),
    metaStore: { meta: project.meta, url: `${engine.name}://test`, engine: engine.name, source: 'embedded', close: async () => Promise.resolve() },
    manager: project.manager,
    runService,
    applyService: createApplyService({ meta: project.meta, runService }),
    allowed: null,
    logger: false,
    telemetry: false,
    project: { root: project.root, mode: 'dev', log: () => undefined, warn: () => undefined, databases: ['main'] },
    designer: { mode: 'local' as const, token: 'b'.repeat(64), port: PORT },
    bundledTemplates: createBundledTemplates({ dir: folder, pins: [pin] }),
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
    project,
    call: async (method, url, payload) => {
      const res = await composed.app.inject({ method, url, headers: { host: HOST, cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
      return { status: res.statusCode, body: (res.body === '' ? {} : res.json()) as Record<string, unknown> };
    },
  };
}

describe('through the whole server, offline', { timeout: 120_000 }, () => {
  it.skipIf(!SQLITE.available)('lists them in the Designer and in Studio, said as bundled', async () => {
    const { call } = await server(SQLITE);
    expect((await call('GET', '/api/v1/designer/templates')).body).toEqual({ sites: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio', line: LISTING.tagline.en, bundled: true }] });
    const studio = (await call('GET', '/api/v1/templates/catalog')).body as { data: { enabled: boolean; vetoed: boolean; templates: { key: string; bundled: boolean }[] } };
    expect(studio.data).toMatchObject({ enabled: false, vetoed: true });
    expect(studio.data.templates.map((one) => [one.key, one.bundled])).toEqual([[TEMPLATE_KEY, true]]);
  });

  for (const engine of META_ENGINES) {
    it.skipIf(!engine.available)(`remixes one and applies it with its sample rows (${engine.name})`, async () => {
      const { call, root, project } = await server(engine);
      const started = await call('POST', '/api/v1/designer/remix', { template: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION } });
      expect(started.status, JSON.stringify(started.body)).toBe(201);
      const id = (started.body['session'] as { id: string }).id;
      expect((await call('GET', `/api/v1/designer/sessions/${id}/remix`)).body['card']).toMatchObject({ template: { key: TEMPLATE_KEY, author: 'Halden Studio', reviewed: true } });
      const yes = await call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true, name: 'Luigi’s', appKey: 'luigis' });
      expect(yes.status, JSON.stringify(yes.body)).toBe(200);
      expect(yes.body).toMatchObject({ appKey: 'luigis', applied: true, problems: [] });
      const app = JSON.parse(readFileSync(join(root, 'apps', 'luigis', 'manifest', 'app.json'), 'utf8')) as Record<string, unknown>;
      expect(app).toMatchObject({ key: 'luigis', remix: { from: { key: TEMPLATE_KEY, author: 'Halden Studio' } } });
      const main = await project.manager.connections.findByProjectKey('main');
      const names = await appTablesRepo(project.meta).realNames(main!.id, 'luigis');
      const data = await project.manager.data(main!.id);
      expect((await data.db.selectFrom(names['dishes']!).select(['name']).orderBy('name').execute()).map((row) => row['name'])).toEqual(['Margherita', 'Marinara']);
    });
  }

  it.skipIf(!SQLITE.available)('offers the operator’s start template while adminium.dev can’t be reached', async () => {
    const down = (async () => Promise.reject(new TypeError('fetch failed'))) as typeof globalThis.fetch;
    const { call } = await server(SQLITE, { fetch: down, startTemplate: TEMPLATE_KEY });
    const started = await call('POST', '/api/v1/designer/start-template');
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const id = started.body['sessionId'] as string;
    expect((await call('GET', `/api/v1/designer/sessions/${id}`)).body['session']).toMatchObject({ kind: 'site', site: { remix: { state: 'asking', key: TEMPLATE_KEY, version: TEMPLATE_VERSION } } });
    expect((await call('GET', `/api/v1/designer/sessions/${id}/remix`)).body['card']).toMatchObject({ template: { key: TEMPLATE_KEY, reviewed: true } });
  });
});
