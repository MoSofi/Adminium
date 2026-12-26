// SPDX-License-Identifier: MIT
/**
 * THE DOORS OF A PAGE THAT OPENS WITHOUT A SIGNAL, as the person they are for.
 *
 *  - `/add-ons/sw.js` and a staff side's `sw.js` answer everybody, signed in
 *    or not: the worker that keeps, or the one that empties itself and leaves.
 *  - `GET /offline/files` names what one person's phone may keep: only of
 *    pages they may open now, each file with the hash of what is served.
 *  - The bootstrap and a staff side's config say `offline` only to somebody
 *    whose sign-in may leave rows on the device.
 *
 * On every meta store there is: it is the store that is asked here.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { connectionsRepo, createFirstSuperAdmin, manifestsRepo, permissionsRepo, rolesRepo, sessionsRepo, settingsRepo, userPrefsRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createAddOnStore, sha512Integrity, type AddOnStore } from '../src/add-ons/store.js';
import { buildServer } from '../src/app.js';
import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { OFFLINE_WORKER, OFFLINE_WORKER_LEAVING } from '../src/offline/worker.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { matrixRowsFromGrants } from '../src/rbac/permissions.js';
import { offlineRoutes } from '../src/routes/offline/index.js';
import { packageTarball } from './app-bundle-helpers.js';
import { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD, adminPasswordHash, login } from './auth-helpers.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const PLAIN = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const FILES = '/api/v1/offline/files?for=';
const hash = (text: string): string => createHash('sha256').update(text).digest('hex');

const PAGE_CODE = 'export default function Stops() { return null; }';
const FONT = 'not really a font';
const INDEX = '<!doctype html><html><body data-app="dashboard"></body></html>';
const SIDE_INDEX = '<!doctype html><html><body data-app="tours-staff"></body></html>';

const page = (ref: string, over: Record<string, unknown> = {}) => ({ ref, title: { key: `t.${ref}`, fallback: ref }, icon: 'list', client: 'dist/stops/page.js', nav: { group: 'library', order: 1 }, ...over });
function rounds(floor = '0.4.17'): Record<string, unknown> {
  return {
    kind: 'add-on', manifestVersion: 1, key: 'rounds', name: 'Rounds', version: '1.0.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT',
    description: { key: 'd', fallback: 'Rounds' }, categories: ['data'], compatibility: { minAdminiumVersion: floor },
    addOn: {
      attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 2,
      pages: [page('rounds-mine', { offline: { reads: ['stops'], hours: 24, rows: 100 } }), page('rounds-office', { client: 'dist/office.js' })],
    },
    requiredSchema: { prefixed: true, tables: [{ ref: 'stops', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    roles: [{ key: 'driver', name: 'Driver', permissions: ['table:@stops:read', 'page:@rounds-mine:view'] }],
  };
}
const WORD = { routes: ['/my-tours', '/today'], reads: ['departures'], hours: 36, rows: 500 };
const tours = (offline?: unknown) => ({ kind: 'app', key: 'tours', frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', ...(offline === undefined ? {} : { offline }) }] });

let dirs: string[] = [];
let dist: string;
let surfaces: HostedSurface[];
beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'adminium-offline-dash-'));
  await mkdir(join(dist, 'assets', 'kit'), { recursive: true });
  await writeFile(join(dist, 'index.html'), INDEX);
  for (const name of ['assets/page-AAAAAAAA.js', 'assets/de-DE-BBBBBBBB.js', 'assets/en-US-EEEEEEEE.js', 'assets/fr-FR-FFFFFFFF.js', 'assets/map-CCCCCCCC.js', 'assets/kit/kit-DDDDDDDD.js']) await writeFile(join(dist, name), `// ${name}`);
  await writeFile(join(dist, 'offline.json'), JSON.stringify({ contract: 1, page: { files: ['assets/page-AAAAAAAA.js'], locales: { 'de-DE': ['assets/de-DE-BBBBBBBB.js'], 'en-US': ['assets/en-US-EEEEEEEE.js'], 'fr-FR': ['assets/fr-FR-FFFFFFFF.js'] } }, kit: { files: ['assets/kit/kit-DDDDDDDD.js', '../../etc/passwd'], locales: {} } }));
  const root = await mkdtemp(join(tmpdir(), 'adminium-offline-sides-'));
  await mkdir(join(root, 'tours', 'staff', 'assets'), { recursive: true });
  await writeFile(join(root, 'tours', 'staff', 'index.html'), SIDE_INDEX);
  await writeFile(join(root, 'tours', 'staff', 'assets', 'app.js'), 'export const tours = 1;');
  await writeFile(join(root, 'tours', 'staff', 'assets', 'app.js.map'), '{}');
  await writeFile(join(root, 'tours', 'staff', 'assets', 'logo@2x (new) ü#1.png'), 'png');
  await mkdir(join(root, 'plain', 'staff'), { recursive: true });
  await writeFile(join(root, 'plain', 'staff', 'index.html'), SIDE_INDEX);
  await writeFile(join(root, 'plain', 'staff', 'sw.js'), '/* its own */');
  await mkdir(join(root, 'tours', 'customer'), { recursive: true });
  await writeFile(join(root, 'tours', 'customer', 'index.html'), SIDE_INDEX);
  surfaces = discoverSurfaces(root);
  dirs = [dist, root];
});
afterAll(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

interface Built {
  app: Awaited<ReturnType<typeof buildServer>>;
  meta: MetaDb;
  store: AddOnStore;
  admin: string;
  /** Signs in somebody new who holds one role with these grants. */
  person: (name: string, grants: string[], extra?: Record<string, unknown>) => Promise<{ cookie: string; id: string; role: string }>;
  get: (url: string, cookie?: string | null, headers?: Record<string, string>) => Promise<{ statusCode: number; body: string; headers: Record<string, unknown>; json: () => any }>; // eslint-disable-line @typescript-eslint/no-explicit-any -- read by the assertions
}

describe.each(META_ENGINES.filter((engine) => engine.available).map((engine) => [engine.name, engine] as const))('the pages a phone keeps (%s)', (_name, engine) => {
  let handle: MetaHandle | null = null;
  let app: Built['app'] | null = null;
  let data: string | null = null;
  afterEach(async () => {
    await app?.close();
    await handle?.destroy();
    if (data !== null) await rm(data, { recursive: true, force: true });
    handle = app = data = null;
  });

  async function build(): Promise<Built> {
    handle = await engine.make();
    const { meta } = handle;
    data = await mkdtemp(join(tmpdir(), 'adminium-offline-data-'));
    await createFirstSuperAdmin(meta, { email: ADMIN_EMAIL, name: ADMIN_NAME, passwordHash: await adminPasswordHash() });
    const server = await buildServer({ env: makeEnv(), logger: false, metaDb: meta, staticRoot: dist, surfaces });
    app = server;
    const store = createAddOnStore({ dataDir: data });
    await server.register(rbacPlugin, { meta });
    await server.register(async (api) => {
      await api.register(offlineRoutes({ meta, store }));
    }, { prefix: '/api/v1' });
    const { cookie } = await login(server);
    return {
      app: server, meta, store, admin: cookie ?? '',
      person: async (name, grants, extra) => {
        const user = await usersRepo(meta).create({ email: `${name}@test.example`, name, passwordHash: await adminPasswordHash() } as never);
        const role = await rolesRepo(meta).create({ slug: name, name } as never);
        const { rows, invalid } = matrixRowsFromGrants(grants);
        expect(invalid).toEqual([]);
        for (const row of rows) await permissionsRepo(meta).grant(role.id, row.resourceKind, row.resourceRef, row.actions);
        await rolesRepo(meta).assignToUser(user.id, role.id);
        const signed = await login(server, `${name}@test.example`, undefined, extra);
        return { cookie: signed.cookie ?? '', id: user.id, role: role.id };
      },
      get: (url, who, headers = {}) => server.inject({ method: 'GET', url, headers: { ...headers, ...(who == null ? {} : { cookie: who }) } }) as never,
    };
  }
  async function installRounds(t: Built, manifest = rounds()): Promise<string> {
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'package.json': '{"name":"@adminiumjs/add-on-rounds"}', 'dist/stops/page.js': PAGE_CODE, 'dist/stops/fonts/a.woff2': FONT, 'dist/stops/notes.md': 'never served', 'dist/office.js': 'export {}' });
    await t.store.stage({ key: 'rounds', version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
    const installed = await manifestsRepo(t.meta, PLAIN).install({ manifestKey: 'rounds', version: '1.0.0', kind: 'add-on', source: 'file', document: manifest, attachTo: ['dashboard'] } as never);
    const attached = await t.meta.db.selectFrom('adminium_manifest_attachments').select('id').where('manifestId', '=', installed.row.id).execute();
    expect(attached.length).toBeGreaterThan(0);
    return installed.row.id;
  }
  async function installTours(t: Built, offline: unknown = WORD): Promise<{ first: string; second: string }> {
    const connections = connectionsRepo(t.meta, dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET));
    const manifests = manifestsRepo(t.meta, PLAIN);
    const ids: string[] = [];
    for (const slug of ['', 'harbour']) {
      const made = await connections.create({ name: `db ${slug}`, engine: 'postgres', introspectDsn: `postgres://ro:s@db/x${slug}` });
      ids.push((await manifests.install({ manifestKey: 'tours', version: '1.0.0', kind: 'app', source: 'file', document: tours(offline), connectionId: made.id, ...(slug === '' ? {} : { instanceSlug: slug }) })).row.id);
    }
    await settingsRepo(t.meta).set('surfaces.domains', { 'staff.example.test': { appKey: 'tours', side: 'staff' }, 'shop.example.test': { appKey: 'tours', side: 'customer' } } as never, { updatedBy: null });
    t.app.surfaceSettings?.invalidate();
    return { first: ids[0]!, second: ids[1]! };
  }
  const off = (t: Built) => settingsRepo(t.meta).set('offline.pages', false, { updatedBy: null });

  it('lists an add-on\'s page to whoever may open it: its code and the files beside it, by the hash of what is served', async () => {
    const t = await build();
    await installRounds(t);
    const driver = await t.person('driver', ['page:rounds-mine:view']);
    const reply = await t.get(`${FILES}/add-ons/`, driver.cookie);
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.headers['cache-control']).toBe('no-store');
    const list = reply.json().data;
    expect(list).toMatchObject({ opens: ['/add-ons/rounds/rounds-mine'], shell: '/index.html', person: driver.id });
    expect(list.left).toBeGreaterThan(0);
    expect(Object.fromEntries(list.files.map((file: { url: string; sha256: string }) => [file.url, file.sha256]))).toEqual({
      '/index.html': hash(INDEX),
      '/assets/page-AAAAAAAA.js': hash('// assets/page-AAAAAAAA.js'),
      '/assets/en-US-EEEEEEEE.js': hash('// assets/en-US-EEEEEEEE.js'),
      [`/api/v1/add-ons/rounds/pages/rounds-mine/bundle?v=${hash(PAGE_CODE).slice(0, 16)}`]: hash(PAGE_CODE),
      '/api/v1/add-ons/rounds/pages/rounds-mine/files/fonts/a.woff2': hash(FONT),
    });
    // What the shell's own address answers is what its hash says.
    expect(hash((await t.get('/index.html', driver.cookie)).body)).toBe(hash(INDEX));
  });

  it('lists the words of the language the person reads in, and the English behind it', async () => {
    const t = await build();
    await installRounds(t);
    const driver = await t.person('driver', ['page:rounds-mine:view']);
    await userPrefsRepo(t.meta).set(driver.id, { locale: 'de_DE' } as never);
    const urls = (await t.get(`${FILES}/add-ons/`, driver.cookie)).json().data.files.map((file: { url: string }) => file.url);
    expect(urls).toEqual(expect.arrayContaining(['/assets/de-DE-BBBBBBBB.js', '/assets/en-US-EEEEEEEE.js']));
    expect(urls).not.toContain('/assets/fr-FR-FFFFFFFF.js');
  });

  it('lists nothing to somebody whose roles do not open the page, and refuses nobody signed in at all', async () => {
    const t = await build();
    await installRounds(t);
    const other = await t.person('office', ['page:rounds-office:view']);
    expect((await t.get(`${FILES}/add-ons/`, other.cookie)).json().data).toMatchObject({ opens: [], files: [], why: 'nothing' });
    expect((await t.get(`${FILES}/add-ons/`)).statusCode).toBe(401);
  });

  it('a role taken away empties the list the next time it is asked', async () => {
    const t = await build();
    await installRounds(t);
    const driver = await t.person('driver', ['page:rounds-mine:view']);
    expect((await t.get(`${FILES}/add-ons/`, driver.cookie)).json().data.opens).toHaveLength(1);
    await t.meta.db.deleteFrom('adminium_user_roles').where('userId', '=', driver.id).execute();
    expect((await t.get(`${FILES}/add-ons/`, driver.cookie)).json().data).toMatchObject({ opens: [], why: 'nothing' });
  });

  it('an add-on taken off, or switched off for the dashboard, is off the list', async () => {
    const t = await build();
    const id = await installRounds(t);
    await t.meta.db.updateTable('adminium_manifest_attachments').set({ disabledAt: 1 } as never).where('manifestId', '=', id).execute();
    expect((await t.get(`${FILES}/add-ons/`, t.admin)).json().data.opens).toEqual([]);
    await t.meta.db.updateTable('adminium_manifest_attachments').set({ disabledAt: null } as never).where('manifestId', '=', id).execute();
    expect((await t.get(`${FILES}/add-ons/`, t.admin)).json().data.opens).toHaveLength(1);
    await t.meta.db.deleteFrom('adminium_manifests').where('id', '=', id).execute();
    expect((await t.get(`${FILES}/add-ons/`, t.admin)).json().data).toMatchObject({ opens: [], files: [], why: 'nothing' });
  });

  it('a sign-in not kept on the device keeps nothing there', async () => {
    const t = await build();
    await installRounds(t);
    const { first } = await installTours(t);
    expect(first).toBeTruthy();
    const guest = await t.person('guest', ['page:rounds-mine:view', 'app:tours:staff'], { remember: false });
    expect((await t.get(`${FILES}/add-ons/`, guest.cookie)).json().data).toMatchObject({ opens: [], why: 'not-kept' });
    expect((await t.get(`${FILES}/apps/tours/staff/`, guest.cookie)).json().data).toMatchObject({ opens: [], why: 'not-kept' });
    expect((await t.get('/apps/tours/staff/surface-config.json', guest.cookie)).json()).not.toHaveProperty('offline');
    const pages = (await t.get('/api/v1/bootstrap', guest.cookie)).json().data.addOnNav.pages;
    expect(pages).toHaveLength(1);
    expect(pages[0]).not.toHaveProperty('offline');
  });

  it('a staff side lists its own build, by copy: whose grant opens which', async () => {
    const t = await build();
    await installTours(t);
    const guide = await t.person('guide', ['app:tours:staff']);
    const list = (await t.get(`${FILES}/apps/tours/staff/`, guide.cookie)).json().data;
    expect(list).toMatchObject({ opens: ['/apps/tours/staff/my-tours', '/apps/tours/staff/today'], shell: '/apps/tours/staff/', person: guide.id });
    expect(list.words.title).toBe('This page needs a connection');
    const files = Object.fromEntries(list.files.map((file: { url: string; sha256: string }) => [file.url, file.sha256]));
    // Its page, its code, the kit; no source map, and no name that is not a file of the build.
    expect(files).toEqual({ '/apps/tours/staff/': hash(SIDE_INDEX), '/apps/tours/staff/assets/app.js': hash('export const tours = 1;'), [new URL('/apps/tours/staff/assets/logo@2x (new) ü%231.png', 'http://x').pathname]: hash('png'), '/assets/kit/kit-DDDDDDDD.js': hash('// assets/kit/kit-DDDDDDDD.js') });
    expect(hash((await t.get('/apps/tours/staff/', guide.cookie, { 'x-adminium-offline': '1' })).body)).toBe(files['/apps/tours/staff/']);
    // The other copy is another install, and another grant.
    expect((await t.get(`${FILES}/apps/tours/harbour/staff/`, guide.cookie)).json().data.opens).toEqual([]);
    const harbour = await t.person('harbour', ['app:tours~harbour:staff']);
    expect((await t.get(`${FILES}/apps/tours/harbour/staff/`, harbour.cookie)).json().data).toMatchObject({ opens: ['/apps/tours/harbour/staff/my-tours', '/apps/tours/harbour/staff/today'], shell: '/apps/tours/harbour/staff/' });
    expect((await t.get(`${FILES}/apps/tours/staff/`, harbour.cookie)).json().data.opens).toEqual([]);
    // On its own domain the folder is the root.
    const mapped = await t.get(`${FILES}/`, guide.cookie, { host: 'staff.example.test' });
    expect(mapped.json().data).toMatchObject({ opens: ['/my-tours', '/today'], shell: '/' });
    expect((await t.get(`${FILES}/`, guide.cookie)).json().data.opens).toEqual([]);
  });

  it('answers no folder that is not a worker\'s', async () => {
    const t = await build();
    await installTours(t);
    for (const folder of ['/apps/tours/customer/', '/apps/tours/', '/apps/plain/staff/', '/apps/none/staff/', '/apps/tours/staff', '/apps/../staff/', 'https://elsewhere.example/', '/']) {
      expect((await t.get(`${FILES}${encodeURIComponent(folder)}`, t.admin)).json().data, folder).toMatchObject({ opens: [], files: [], shell: null });
    }
  });

  it('names whose pages this browser may keep, and takes the name back at every sign-out and for anybody else', async () => {
    const t = await build();
    await installTours(t);
    const [ava, ben] = [await t.person('ava', ['app:tours:staff']), await t.person('ben', ['app:tours:staff'])];
    const list = `${FILES}/apps/tours/staff/`;
    const said = (reply: { headers: Record<string, unknown> }): string | undefined => [reply.headers['set-cookie'] ?? []].flat().map(String).find((one) => one.startsWith('adminium_kept_for='));
    const named = said(await t.get(list, ava.cookie))!;
    expect(named).toContain(`adminium_kept_for=${ava.id};`);
    // Read by the page's own scripts, for the whole address, and no longer than the sign-in.
    expect(named).not.toMatch(/httponly/i);
    expect(named).toMatch(/Path=\/;/);
    expect(named).toMatch(/SameSite=Lax/i);
    expect(Number(/Max-Age=(\d+)/.exec(named)?.[1])).toBeGreaterThan(3_600);
    const goes = (reply: { headers: Record<string, unknown> }) => expect(said(reply)).toMatch(/adminium_kept_for=;.*Expires=Thu, 01 Jan 1970/);
    const kept = (cookie: string) => `${cookie}; adminium_kept_for=${ava.id}`;
    // Ava's own calls leave it as it is.
    expect(said(await t.get('/api/v1/bootstrap', kept(ava.cookie)))).toBeUndefined();
    // Somebody else signs in, by whichever page, or is found signed in.
    const signIn = (email: string) => t.app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { cookie: `adminium_kept_for=${ava.id}` }, payload: { email, password: ADMIN_PASSWORD } });
    goes(await signIn('ben@test.example') as never);
    expect(said(await signIn('ava@test.example') as never)).toBeUndefined();
    goes(await t.get('/api/v1/bootstrap', kept(ben.cookie)));
    expect(said(await t.get(list, kept(ben.cookie)))).toContain(`adminium_kept_for=${ben.id};`);
    // Nobody is signed in any more.
    goes(await t.get('/api/v1/bootstrap', `adminium_kept_for=${ava.id}`));
    // The switch goes off.
    await off(t);
    goes(await t.get(list, kept(ava.cookie)));
    // An app's own sign-out, by the call it has always made, and the sign-out the server draws itself.
    const { csrfToken } = (await t.get('/api/v1/bootstrap', ava.cookie)).json().data;
    const out = await t.app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { cookie: kept(ava.cookie), 'x-adminium-csrf': csrfToken } });
    expect(out.statusCode).toBeLessThan(300);
    goes(out as never);
    const benToken = (await t.get('/api/v1/bootstrap', ben.cookie)).json().data.csrfToken;
    const drawn = await t.app.inject({ method: 'POST', url: '/surface-sign-out', headers: { cookie: kept(ben.cookie), 'content-type': 'application/x-www-form-urlencoded', origin: 'http://localhost' }, payload: `csrf=${encodeURIComponent(benToken)}` });
    goes(drawn as never);
  });

  it('names nobody in a list that is answered after the sign-out', async () => {
    const t = await build();
    await installTours(t);
    const ava = await t.person('ava', ['app:tours:staff']);
    const cookie = `${ava.cookie}; adminium_kept_for=${ava.id}`;
    // The session ends after the list was asked for, and before it is answered: when the rights are read.
    const server = t.app;
    const sideAt = server.offlineSideAt.bind(server);
    server.offlineSideAt = async (request, folder) => {
      await sessionsRepo(t.meta).revoke(request.session!.id);
      return sideAt(request, folder);
    };
    const list = await t.get(`${FILES}/apps/tours/staff/`, cookie);
    expect(list.statusCode).toBe(401);
    const said = [list.headers['set-cookie'] ?? []].flat().map(String);
    expect(said).toEqual([expect.stringMatching(/^adminium_kept_for=;/)]);
  });

  it('a call with a key, right or wrong, takes no name from who is signed in beside it', async () => {
    const t = await build();
    await installTours(t);
    const ava = await t.person('ava', ['app:tours:staff']);
    const cookie = `${ava.cookie}; adminium_kept_for=${ava.id}`;
    for (const url of ['/api/v1/bootstrap', `${FILES}/apps/tours/staff/`]) {
      const wrong = await t.app.inject({ method: 'GET', url, headers: { cookie, authorization: 'Bearer adm_sk_not-a-key' } });
      expect([wrong.statusCode, wrong.headers['set-cookie']], url).toEqual([401, undefined]);
    }
    expect((await t.get('/api/v1/bootstrap', cookie)).statusCode).toBe(200);
  });

  it('refuses a call made for one person, install or database when another is meant by now', async () => {
    const t = await build();
    const { first, second } = await installTours(t);
    const connection = (await t.meta.db.selectFrom('adminium_manifests').select('connectionId').where('id', '=', first).executeTakeFirstOrThrow()).connectionId!;
    const ava = await t.person('ava', ['app:tours:staff']);
    const as = async (word: string | undefined, cookie: string | null = ava.cookie) => {
      const reply = await t.get('/api/v1/bootstrap', cookie, word === undefined ? {} : { 'x-adminium-as': word });
      return reply.statusCode === 401 ? reply.json().error.code : reply.statusCode;
    };
    const plain = await as(undefined);
    expect(plain).not.toBe('UNAUTHENTICATED');
    for (const word of [ava.id, `${ava.id};${first}`, `${ava.id};${first};${connection}`]) expect(await as(word), word).toBe(plain);
    for (const word of ['', 'somebody-else', `x${ava.id}`, `${ava.id};gone`, `${ava.id};${second};${connection}`, `${ava.id};${first};another`]) expect(await as(word), word).toBe('UNAUTHENTICATED');
    // It opens nothing by itself.
    expect(await as(ava.id, null)).toBe('UNAUTHENTICATED');
    // Nothing is written for the person who is signed in instead.
    const { csrfToken } = (await t.get('/api/v1/bootstrap', t.admin)).json().data;
    const prefs = await t.app.inject({ method: 'PATCH', url: '/api/v1/me/prefs', headers: { cookie: t.admin, 'x-adminium-csrf': csrfToken, 'x-adminium-as': ava.id }, payload: { locale: 'de' } });
    expect(prefs.statusCode).toBe(401);
    // The app is moved to another database: what waited for the old one is not sent.
    await t.meta.db.deleteFrom('adminium_manifests').where('id', '=', first).execute();
    expect(await as(`${ava.id};${first}`)).toBe('UNAUTHENTICATED');
  });

  it('says when what a person may read has changed, and nothing else moves it', async () => {
    const t = await build();
    await installTours(t);
    const ava = await t.person('ava', ['app:tours:staff', 'table:c1:guests:read']);
    const rights = async () => (await t.get(`${FILES}/apps/tours/staff/`, ava.cookie)).json().data.rights as string;
    const first = await rights();
    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(await rights()).toBe(first);
    const { rows } = matrixRowsFromGrants(['table:c1:tours:read']);
    for (const row of rows) await permissionsRepo(t.meta).grant(ava.role, row.resourceKind, row.resourceRef, row.actions);
    expect(await rights()).not.toBe(first);
  });

  it('says `offline` in the bootstrap and in the staff config, and to nobody once the switch is off', async () => {
    const t = await build();
    await installRounds(t);
    await installTours(t);
    const both = await t.person('both', ['page:rounds-mine:view', 'page:rounds-office:view', 'app:tours:staff']);
    const pagesOf = async () => Object.fromEntries((await t.get('/api/v1/bootstrap', both.cookie)).json().data.addOnNav.pages.map((one: { ref: string; offline?: unknown }) => [one.ref, one.offline]));
    expect(await pagesOf()).toEqual({ 'rounds-mine': { reads: ['stops'], hours: 24, rows: 100 }, 'rounds-office': undefined });
    expect((await t.get('/apps/tours/staff/surface-config.json', both.cookie)).json().offline).toEqual(WORD);
    await off(t);
    expect(await pagesOf()).toEqual({ 'rounds-mine': undefined, 'rounds-office': undefined });
    expect((await t.get('/apps/tours/staff/surface-config.json', both.cookie)).json()).not.toHaveProperty('offline');
    for (const folder of ['/add-ons/', '/apps/tours/staff/']) expect((await t.get(`${FILES}${folder}`, both.cookie)).json().data).toMatchObject({ opens: [], why: 'off' });
  });

  it('answers the worker to anybody, and the one that leaves where there is nothing to keep', async () => {
    const t = await build();
    const { first } = await installTours(t);
    const script = async (url: string, host = 'localhost') => {
      const reply = await t.get(url, null, { host });
      return { ...reply, is: reply.body === OFFLINE_WORKER ? 'stays' : reply.body === OFFLINE_WORKER_LEAVING ? 'leaves' : 'other' };
    };
    const one = await script('/apps/tours/staff/sw.js');
    expect(one).toMatchObject({ statusCode: 200, is: 'stays' });
    expect(one.headers).toMatchObject({ 'cache-control': 'no-cache', 'content-type': 'text/javascript; charset=utf-8', 'content-security-policy': "default-src 'none'; connect-src 'self'" });
    expect((await script('/add-ons/sw.js')).is).toBe('stays');
    expect((await script('/apps/tours/harbour/staff/sw.js')).is).toBe('stays');
    expect((await script('/sw.js', 'staff.example.test')).is).toBe('stays');
    // No app there, a domain no longer mapped: an old worker is told to go.
    expect((await script('/apps/none/staff/sw.js')).is).toBe('leaves');
    expect((await script('/sw.js')).is).toBe('leaves');
    // A side with a worker of its own, and a customer's side, are left alone.
    expect((await script('/apps/plain/staff/sw.js')).is).toBe('other');
    expect((await script('/apps/tours/customer/sw.js')).is).toBe('other');
    // A customer's domain may have been the staff side's: the worker it had then goes.
    expect((await script('/sw.js', 'shop.example.test')).is).toBe('leaves');
    expect((await script('/add-ons/sw.js', 'shop.example.test')).is).toBe('other');
    // Switched off as a whole.
    await off(t);
    for (const url of ['/add-ons/sw.js', '/apps/tours/staff/sw.js', '/apps/tours/harbour/staff/sw.js']) expect((await script(url)).is, url).toBe('leaves');
    await settingsRepo(t.meta).set('offline.pages', true, { updatedBy: null });
    // The app switched off, then taken away.
    await t.meta.db.updateTable('adminium_manifests').set({ status: 'disabled' } as never).where('id', '=', first).execute();
    t.app.surfaceSettings?.invalidate();
    expect((await script('/apps/tours/staff/sw.js')).is).toBe('leaves');
    await t.meta.db.deleteFrom('adminium_manifests').where('id', '=', first).execute();
    t.app.surfaceSettings?.invalidate();
    expect((await script('/apps/tours/staff/sw.js')).is).toBe('leaves');
  });
});
