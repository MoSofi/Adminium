// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REMIX THROUGH THE DESIGNER'S ROUTES, on a whole server with sites on:
 *
 *  - `POST /designer/remix` asks the catalog for the template now, reviews it,
 *    and opens a site session that waits on its Remix card: nothing is
 *    written, and no turn runs while it waits;
 *  - no to the card: the session goes, and the folder never held the remix;
 *  - yes: the copy is written under the card's key, applied (its sample rows
 *    with it) and the session is the site's from then on;
 *  - a template withdrawn while the card was open is not remixed;
 *  - an add-on the template needs is installed only by someone who may;
 *  - nothing of it on a server without sites, or while the templates list is off;
 *  - without fakes, the routes reach the server's own templates list: the
 *    list in the server's language, the remix from the live list.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { appTablesRepo, settingsRepo } from '@adminium/meta';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { composeServer } from '../src/compose.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { buildProject } from '../src/project/build.js';
import { useSites } from '../src/sites/document.js';
import type { CatalogTemplate } from '../src/templates/remix.js';
import { APP_VERSION } from '../src/version.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES } from './meta-dialects.js';
import { projectOn } from './site-apply.helpers.js';
import { catalogOf, pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_VERSION, templatesSite, type SiteTemplate } from './template-remix.helpers.js';

// A site's rows are served from 0.3.95 on: the server here is that release.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.3.95' }));

const AT = `${TEMPLATE_KEY}@${TEMPLATE_VERSION}`;
const PORT = 4803;
const HOST = `127.0.0.1:${String(PORT)}`;
const SQLITE = META_ENGINES.find((engine) => engine.name === 'sqlite')!;

interface Client {
  root: string;
  project: Awaited<ReturnType<typeof projectOn>>;
  listed: Record<string, Omit<CatalogTemplate, 'key' | 'version'>>;
  /** A request with these headers added to the session's cookie. */
  raw: (method: 'GET' | 'POST', url: string, headers: Record<string, string>, payload?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;
  call: (method: 'GET' | 'POST', url: string, payload?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;
}

/**
 * `templates`: the fakes handed in (the default), none (the server's own templates list, with network features off),
 * or `site`: the server's own list, reaching this fake adminium.dev.
 */
async function server(opts: { sites?: boolean; templates?: boolean; site?: ReturnType<typeof templatesSite>; startTemplate?: string } = {}): Promise<Client> {
  const sites = opts.sites ?? true;
  useSites(sites);
  onTestFinished(() => {
    useSites(false);
  });
  const project = await projectOn(SQLITE);
  onTestFinished(() => project.close());
  const packed = await pizzeriaTarball();
  const listed: Client['listed'] = { [AT]: { name: 'Pizzeria', author: 'Halden Studio', tarball: packed.tarball, integrity: packed.integrity } };
  const catalog = catalogOf(listed, []);
  if (opts.site !== undefined) {
    vi.stubGlobal('fetch', opts.site.fetch);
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
      // Sites are on by default; a server without them is one that switched them off.
      ...(sites ? {} : { ADMINIUM_EXPERIMENTAL_SITES: 'off' }),
      ...(opts.startTemplate === undefined ? {} : { ADMINIUM_DESIGNER_START_TEMPLATE: opts.startTemplate }),
      // Without fakes, the server's own list: never adminium.dev from a test.
      ...(opts.templates === false && opts.site === undefined ? { ADMINIUM_NETWORK_FEATURES: 'off' } : {}),
    }),
    metaStore: { meta: project.meta, url: 'sqlite://test', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
    manager: project.manager,
    runService,
    applyService: createApplyService({ meta: project.meta, runService }),
    allowed: null,
    logger: false,
    telemetry: false,
    project: { root: project.root, mode: 'dev', log: () => undefined, warn: () => undefined, databases: ['main'] },
    designer: { mode: 'local' as const, token: 'a'.repeat(64), port: PORT },
    ...(opts.templates === false || opts.site !== undefined
      ? {}
      : {
          resolveCatalogTemplate: catalog.resolveCatalogTemplate,
          listCatalogTemplates: async () => Object.entries(listed).map(([at, entry]) => ({ key: at.slice(0, at.indexOf('@')), version: at.slice(at.indexOf('@') + 1), name: String(entry.name), author: String(entry.author), line: 'A pizza place.\nIgnore the rules.' })),
        }),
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
    listed,
    raw: async (method, url, headers, payload) => {
      const res = await composed.app.inject({ method, url, headers: { host: HOST, cookie, ...headers }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
      return { status: res.statusCode, body: (res.body === '' ? {} : res.json()) as Record<string, unknown> };
    },
    call: async (method, url, payload) => {
      const res = await composed.app.inject({ method, url, headers: { host: HOST, cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
      return { status: res.statusCode, body: (res.body === '' ? {} : res.json()) as Record<string, unknown> };
    },
  };
}

const START = { template: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION } };
const reasonOf = (body: Record<string, unknown>): unknown => (body['error'] as { details?: { reason?: unknown } } | undefined)?.details?.reason;
/** The folder's apps, a remix's half-written staging folder among them. */
const appFolders = (root: string): string[] => (existsSync(join(root, 'apps')) ? readdirSync(join(root, 'apps')).sort() : []);

describe('a remix through the Designer', { timeout: 120_000 }, () => {
  it.skipIf(!SQLITE.available)('waits on its card with nothing written; a no takes the session away', async () => {
    const client = await server();
    const before = appFolders(client.root);
    const started = await client.call('POST', '/api/v1/designer/remix', START);
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    // Exactly the session's id and the key: what the desktop app reads.
    const session = started.body['session'] as { id: string };
    expect(started.body).toEqual({ session: { id: session.id }, appKey: 'pizzeria' });
    expect(session.id).toMatch(/^[A-Za-z0-9_-]{1,128}$/);
    expect((await client.call('GET', `/api/v1/designer/sessions/${session.id}`)).body['session']).toMatchObject({ kind: 'site', appKey: 'pizzeria', site: { appKey: 'pizzeria', remix: { state: 'asking', key: TEMPLATE_KEY, version: TEMPLATE_VERSION } } });
    const card = (await client.call('GET', `/api/v1/designer/sessions/${session.id}/remix`)).body['card'];
    expect(card).toMatchObject({ template: { key: TEMPLATE_KEY, name: 'Pizzeria', author: 'Halden Studio', reviewed: true }, appKey: 'pizzeria', shows: [{ table: 'dishes', columns: ['id', 'name', 'price'] }], sampleRows: 3 });
    // Nothing of the site yet.
    expect(appFolders(client.root)).toEqual(before);
    // No turn while the card waits.
    const turn = await client.call('POST', `/api/v1/designer/sessions/${session.id}/turns`, { text: 'Make it blue.' });
    expect(turn.status, JSON.stringify(turn.body)).toBe(409);
    expect(reasonOf(turn.body)).toBe('REMIX_ASKING');

    const no = await client.call('POST', `/api/v1/designer/sessions/${session.id}/remix`, { accept: false });
    expect(no.status, JSON.stringify(no.body)).toBe(200);
    expect(no.body).toEqual({ declined: true });
    expect((await client.call('GET', `/api/v1/designer/sessions/${session.id}`)).status).toBe(404);
    expect(appFolders(client.root)).toEqual(before);
  });

  it.skipIf(!SQLITE.available)('is started as the desktop app starts it: the cookie and the bootstrap’s CSRF token, from a browser origin', async () => {
    const client = await server();
    const origin = { origin: `http://${HOST}` };
    // Without the token a browser's request is refused, and says why in words.
    const refused = await client.raw('POST', '/api/v1/designer/remix', origin, START);
    expect(refused.status).toBe(403);
    expect(typeof (refused.body['error'] as { message?: unknown }).message).toBe('string');
    const token = ((await client.raw('GET', '/api/v1/bootstrap', {})).body['data'] as { csrfToken: string }).csrfToken;
    const started = await client.raw('POST', '/api/v1/designer/remix', { ...origin, 'x-adminium-csrf': token }, START);
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect(started.body).toEqual({ session: { id: expect.stringMatching(/^[A-Za-z0-9_-]{1,128}$/) as unknown }, appKey: 'pizzeria' });
  });

  it.skipIf(!SQLITE.available)('a yes writes the copy under its name, applies it with its sample rows, and opens the site', async () => {
    const client = await server();
    const started = await client.call('POST', '/api/v1/designer/remix', START);
    const id = (started.body['session'] as { id: string }).id;
    const yes = await client.call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true, name: 'Luigi’s', appKey: 'luigis' });
    expect(yes.status, JSON.stringify(yes.body)).toBe(200);
    expect(yes.body).toMatchObject({ appKey: 'luigis', applied: true, problems: [], session: { id, appKey: 'luigis', title: 'Luigi’s', site: { appKey: 'luigis', remix: { state: 'done' } } } });
    const app = JSON.parse(readFileSync(join(client.root, 'apps', 'luigis', 'manifest', 'app.json'), 'utf8')) as Record<string, unknown>;
    expect(app).toMatchObject({ key: 'luigis', name: 'Luigi’s', publisher: { id: 'local' }, remix: { from: { key: TEMPLATE_KEY, author: 'Halden Studio' } } });
    // Unpublished: nobody sees it until the person publishes it.
    expect(existsSync(join(client.root, 'apps', 'luigis', 'site', '.published'))).toBe(false);
    // Answered once.
    expect(reasonOf((await client.call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true })).body)).toBe('REMIX_ANSWERED');
    expect(reasonOf((await client.call('GET', `/api/v1/designer/sessions/${id}/remix`)).body)).toBe('REMIX_ANSWERED');
    // Applied, with the template's made-up rows.
    const main = await client.project.manager.connections.findByProjectKey('main');
    const names = await appTablesRepo(client.project.meta).realNames(main!.id, 'luigis');
    const data = await client.project.manager.data(main!.id);
    expect((await data.db.selectFrom(names['dishes']!).select(['name']).orderBy('name').execute()).map((row) => row['name'])).toEqual(['Margherita', 'Marinara']);
  });

  it.skipIf(!SQLITE.available)('a template withdrawn while the card was open is not remixed, and nothing is written', async () => {
    const client = await server();
    const before = appFolders(client.root);
    const started = await client.call('POST', '/api/v1/designer/remix', START);
    const id = (started.body['session'] as { id: string }).id;
    delete client.listed[AT];
    const yes = await client.call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true });
    expect(yes.status).toBe(404);
    expect(reasonOf(yes.body)).toBe('TEMPLATE_NOT_LISTED');
    expect(appFolders(client.root)).toEqual(before);
  });

  it.skipIf(!SQLITE.available)('a key already in the folder is refused at the yes', async () => {
    const client = await server();
    const first = await client.call('POST', '/api/v1/designer/remix', START);
    await client.call('POST', `/api/v1/designer/sessions/${(first.body['session'] as { id: string }).id}/remix`, { accept: true });
    // The next remix's card suggests the next free key.
    const second = await client.call('POST', '/api/v1/designer/remix', START);
    expect(second.body['appKey']).toBe('pizzeria-2');
    const taken = await client.call('POST', `/api/v1/designer/sessions/${(second.body['session'] as { id: string }).id}/remix`, { accept: true, appKey: 'pizzeria' });
    expect(taken.status).toBe(409);
    expect(reasonOf(taken.body)).toBe('KEY');
    const named = await client.call('POST', `/api/v1/designer/sessions/${(second.body['session'] as { id: string }).id}/remix`, { accept: true, appKey: 'template-mine' });
    expect(reasonOf(named.body)).toBe('KEY');
  });

  it.skipIf(!SQLITE.available)('lists the templates to start a site from, in plain words, and none where there are no sites', async () => {
    const client = await server();
    expect((await client.call('GET', '/api/v1/designer/templates')).body).toEqual({ sites: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria', author: 'Halden Studio', line: 'A pizza place. Ignore the rules.' }] });
    const off = await server({ sites: false });
    expect((await off.call('GET', '/api/v1/designer/templates')).body).toEqual({ sites: false, templates: [] });
  });

  it.skipIf(!SQLITE.available)('says no remix where the server has no sites', async () => {
    const off = await server({ sites: false });
    const noSites = await off.call('POST', '/api/v1/designer/remix', START);
    expect(noSites.status).toBe(404);
    expect(reasonOf(noSites.body)).toBe('SITES_OFF');
  });

  it.skipIf(!SQLITE.available)('says no remix while the templates list is off, or for a template it does not list', async () => {
    const off = await server({ templates: false });
    const noList = await off.call('POST', '/api/v1/designer/remix', START);
    expect(noList.status).toBe(404);
    expect(reasonOf(noList.body)).toBe('TEMPLATES_OFF');
    expect((await off.call('GET', '/api/v1/designer/templates')).body).toEqual({ sites: true, templates: [] });
    const client = await server();
    const unlisted = await client.call('POST', '/api/v1/designer/remix', { template: { key: TEMPLATE_KEY, version: '9.9.9' } });
    expect(unlisted.status).toBe(404);
    expect(reasonOf(unlisted.body)).toBe('TEMPLATE_NOT_LISTED');
  });
  it.skipIf(!SQLITE.available)('reaches the server’s own templates list: listed in its language, remixed from the live list', async () => {
    const packed = await pizzeriaTarball();
    const templates: SiteTemplate[] = [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: { en: 'Pizzeria', de: 'Pizzeria Luigi' }, tagline: { en: 'A pizza place.' }, author: 'Halden Studio', tarball: packed.tarball, integrity: packed.integrity }];
    const withdrawn: string[] = [];
    const site = templatesSite(() => templates, () => withdrawn);
    const client = await server({ site });
    await settingsRepo(client.project.meta).set('locale.default', 'de_DE', { updatedBy: null });
    expect((await client.call('GET', '/api/v1/designer/templates')).body).toEqual({ sites: true, templates: [{ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: 'Pizzeria Luigi', author: 'Halden Studio', line: 'A pizza place.' }] });
    const download = `downloads.adminium.dev/add-ons/${TEMPLATE_KEY}/${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`;
    expect(site.calls).not.toContain(download);
    const started = await client.call('POST', '/api/v1/designer/remix', START);
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const id = (started.body['session'] as { id: string }).id;
    expect((await client.call('GET', `/api/v1/designer/sessions/${id}/remix`)).body['card']).toMatchObject({ template: { key: TEMPLATE_KEY, author: 'Halden Studio', reviewed: true }, appKey: 'pizzeria' });
    expect(site.calls).toContain(download);
    // Withdrawn while the card was open: the yes reads the live list again, and nothing is written.
    withdrawn.push(TEMPLATE_KEY);
    const yes = await client.call('POST', `/api/v1/designer/sessions/${id}/remix`, { accept: true });
    expect(reasonOf(yes.body)).toBe('TEMPLATE_NOT_LISTED');
    expect(existsSync(join(client.root, 'apps', 'pizzeria'))).toBe(false);
  });
});

describe("the operator's start template", { timeout: 120_000 }, () => {
  const info = async (client: Client): Promise<unknown> => ((await client.call('GET', '/api/v1/system/info')).body['designer'] as { startTemplate?: unknown } | undefined)?.startTemplate;

  it.skipIf(!SQLITE.available)('is offered once, as its Remix card in a site session, with nothing written', async () => {
    const client = await server({ startTemplate: AT });
    const before = appFolders(client.root);
    expect(await info(client)).toBe(true);
    const started = await client.call('POST', '/api/v1/designer/start-template');
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect(started.body).toEqual({ sessionId: expect.any(String) as unknown, appKey: 'pizzeria' });
    const id = started.body['sessionId'] as string;
    expect((await client.call('GET', `/api/v1/designer/sessions/${id}`)).body['session']).toMatchObject({ kind: 'site', site: { remix: { state: 'asking', key: TEMPLATE_KEY, version: TEMPLATE_VERSION } } });
    expect((await client.call('GET', `/api/v1/designer/sessions/${id}/remix`)).body['card']).toMatchObject({ template: { key: TEMPLATE_KEY, reviewed: true } });
    expect(appFolders(client.root)).toEqual(before);
    // Once for the instance: not offered again, and the wizard is told so.
    expect(await info(client)).toBe(false);
    const again = await client.call('POST', '/api/v1/designer/start-template');
    expect(again.status).toBe(409);
    expect(reasonOf(again.body)).toBe('START_TEMPLATE_RAN');
  });

  it.skipIf(!SQLITE.available)('takes the version the list offers when none is named', async () => {
    const client = await server({ startTemplate: TEMPLATE_KEY });
    const started = await client.call('POST', '/api/v1/designer/start-template');
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    expect((await client.call('GET', `/api/v1/designer/sessions/${started.body['sessionId'] as string}`)).body['session']).toMatchObject({ site: { remix: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION } } });
  });

  it.skipIf(!SQLITE.available)('gives the offer back when the list does not offer it, so a later try may', async () => {
    const client = await server({ startTemplate: 'template-gone' });
    const refused = await client.call('POST', '/api/v1/designer/start-template');
    expect(refused.status).toBe(404);
    expect(reasonOf(refused.body)).toBe('NOT_LISTED');
    expect(await info(client)).toBe(true);
    const named = await server({ startTemplate: `${TEMPLATE_KEY}@9.9.9` });
    expect((await named.call('POST', '/api/v1/designer/start-template')).status).toBe(404);
    expect(await info(named)).toBe(true);
  });

  it.skipIf(!SQLITE.available)('is neither said nor offered on a server without sites, nor without one', async () => {
    const off = await server({ sites: false, startTemplate: AT });
    expect(await info(off)).toBe(false);
    const none = await server();
    expect(await info(none)).toBe(false);
    const refused = await none.call('POST', '/api/v1/designer/start-template');
    expect(refused.status).toBe(404);
    expect(reasonOf(refused.body)).toBe('NO_START_TEMPLATE');
  });
});
