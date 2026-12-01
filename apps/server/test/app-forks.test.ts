// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The owner's own copy of an installed app, through the real routes, on each
 * database engine.
 *
 *  - Detached in place: the same install and data, recorded with who, when
 *    and which version, in the audit log and the app's Activity; no update is
 *    offered again (from disk or the catalogue), a download and the
 *    publisher's own file are refused, the owner's own file goes over it, a
 *    second install of the key is refused, and the catalogue's releases since
 *    are listed with their lines.
 *  - The customer screens only: the app keeps its updates, and the owner's
 *    build, checked like a package (only a built side, nothing hidden, under
 *    caps), serves under the app's own customer mount until uninstall.
 *  - Each refusal both ways: the operator's switch, anyone but a Super
 *    Admin, a second database, an app already the owner's, one already
 *    forked, and a name typed wrong.
 *  - Make it editable here: as before for the publisher's app, and on a
 *    detached copy too, whose folder names the publisher `local`.
 *  - The record survives an archive's sanitising and a restore.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { MARKETPLACE_FORMAT, appItemWireSchema, parseShelf } from '@adminium/manifest';
import { auditRepo, createSqliteMetaDb, dumpMetaTable, firstRun, loadMetaDump, manifestsRepo, metaColumnKinds, readAppFork, relocatableTables } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { sanitizeDump } from '../src/archive/policy.js';
import { appCatalogFromShelf, appCatalogSchema } from '../src/apps/catalog.js';
import { FORK_BUILDS_DIR, readCustomerBuild } from '../src/apps/forks.js';
import { appForkRoutes } from '../src/routes/apps/forks.js';
import { ownSurfaceRoutes } from '../src/routes/apps/own-surfaces.js';
import { useOwnCodePolicy } from '../src/trial/own-code.js';
import { ORDINARY_POLICY } from '../src/trial/policy.js';
import { packageTarball } from './app-bundle-helpers.js';
import { ENGINES, installHarness, type Harness, type HarnessOptions } from './app-install-harness.js';
import { TEST_SECRET } from './helpers.js';

const NAME = 'Maker Shop';
const KEY = 'maker-shop';

/** The publisher's app: tables, a staff side and a customer side. */
function shopManifest(version = '0.2.9', publisher = { id: 'adminium', name: 'Adminium' }): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: KEY,
    name: NAME,
    version,
    publisher,
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'A shop for makers.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.1.0' },
    requiredSchema: { prefixed: true, tables: [{ ref: 'items', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }] }] },
    pages: [{ ref: 'maker-items', template: 'page-crud', title: { key: 'i', fallback: 'Items' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'items' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
}

const SIDES = { 'customer/index.html': '<!doctype html><html><body>the app’s shop</body></html>' };

/** The cached catalogue, as a refresh leaves it: the shop's newest release and its lines. */
function catalogue(version = '0.3.1') {
  return {
    format: MARKETPLACE_FORMAT,
    generatedAt: '2026-11-30T00:00:00Z',
    apps: [
      {
        key: KEY,
        version,
        integrity: `sha512-${'A'.repeat(86)}==`,
        name: { en: NAME },
        tagline: { en: 'A shop for makers.' },
        categories: ['operations'],
        capabilities: [],
        publisher: 'Adminium',
        sides: ['staff', 'customer'],
        minAdminiumVersion: '0.1.0',
        repo: 'https://github.com/example/maker-shop',
        changes: [
          { version: '0.3.1', line: { en: 'Fixes a way to read another customer’s basket' }, security: true },
          { version: '0.3.0', line: { en: 'Skin contract 2, gift cards on landing pages' } },
          { version: '0.2.9', line: { en: 'The legal pages' } },
        ],
      },
    ],
    unavailable: [],
    skipped: [],
  };
}

interface Reply {
  statusCode: number;
  body: string;
}

let open: Harness | null = null;
const folders: string[] = [];
afterEach(async () => {
  useOwnCodePolicy(ORDINARY_POLICY);
  await open?.close();
  open = null;
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

async function harness(dialect: Parameters<typeof installHarness>[0], options: HarnessOptions & { projectRoot?: string | null } = {}) {
  const { projectRoot = null, ...rest } = options;
  const h = (open = await installHarness(dialect, {
    superAdmin: true,
    ...rest,
    routes: (deps) => [
      appForkRoutes({ meta: deps.meta, store: deps.store, files: deps.files!, builds: deps.forkBuilds!, installed: deps.installed }),
      ownSurfaceRoutes({ meta: deps.meta, store: deps.store, projectRoot, adminiumVersion: '0.4.0', masterSecret: TEST_SECRET, displayName: async () => 'Main' }),
    ],
  }));
  const send = async (request: { method: 'GET' | 'POST' | 'DELETE'; url: string; payload?: unknown; headers?: Record<string, string> }): Promise<Reply> =>
    (await h.inject(request as never)) as unknown as Reply;
  const upload = async (tarball: Uint8Array): Promise<Reply> =>
    send({
      method: 'POST',
      url: `/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`,
      headers: { 'content-type': 'application/octet-stream' },
      payload: Buffer.from(tarball),
    });
  const uploadApp = (manifest: Record<string, unknown>, files: Record<string, string> = SIDES) =>
    upload(packageTarball({ 'manifest.json': JSON.stringify(manifest), 'staff/index.html': '<!doctype html><html><body></body></html>', ...files }));
  const build = (files: Record<string, string>, query = ''): Promise<Reply> => {
    const tarball = packageTarball(files);
    return send({ method: 'POST', url: `/apps/${KEY}/fork/customer-build${query}`, headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
  };
  const state = async (query = '') => JSON.parse((await send({ method: 'GET', url: `/apps/${KEY}/fork${query}` })).body) as {
    name: string;
    version: string;
    offer: { app: { allowed: boolean; reason?: string }; customer: { allowed: boolean; reason?: string } };
    app: { at: number; byLabel: string; version: string } | null;
    customer: { version: string; build: { bytes: number; files: number; served: boolean; byLabel: string } | null } | null;
    changes: { version: string; line: string | null; security: boolean }[];
    repo: string | null;
  };
  const fork = (kind: 'app' | 'customer', confirm = NAME, query = '') => send({ method: 'POST', url: `/apps/${KEY}/fork${query}`, payload: { kind, confirm } });
  const catalogRow = async () =>
    (JSON.parse((await send({ method: 'GET', url: '/apps/catalog' })).body) as { apps: { key: string; updateTo: string | null; forked?: string | null; installed: boolean }[] }).apps.find(
      (row) => row.key === KEY && row.installed,
    );
  const installShop = async () => {
    const reply = await h.install(shopManifest(), {}, SIDES);
    expect(reply.statusCode, reply.body).toBe(200);
  };
  return { h, send, upload, uploadApp, build, state, fork, catalogRow, installShop };
}

const reasonOf = (reply: Reply): unknown => (JSON.parse(reply.body) as { error: { details?: { reason?: unknown } } }).error.details?.reason;
const detailsOf = (reply: Reply): Record<string, unknown> => (JSON.parse(reply.body) as { error: { details?: Record<string, unknown> } }).error.details ?? {};

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`an own copy of an installed app [${dialect}]`, () => {
    it('detaches in place: recorded, offered no update again, and only the owner’s own files go over it', async () => {
      const { h, send, uploadApp, state, fork, catalogRow, installShop } = await harness(dialect);
      await installShop();
      await h.deps.store.writeCatalogCache(catalogue(), Date.now());
      // A newer release of the publisher's, staged: offered, before the copy.
      expect((await uploadApp(shopManifest('0.3.0'))).statusCode).toBe(200);
      expect((await catalogRow())?.updateTo).toBe('0.3.0');

      const before = await state();
      expect(before).toMatchObject({ name: NAME, version: '0.2.9', offer: { app: { allowed: true }, customer: { allowed: true } }, app: null, customer: null, changes: [] });

      // The name typed wrong writes nothing.
      const wrong = await fork('app', 'maker shop');
      expect(wrong.statusCode, wrong.body).toBe(422);
      expect(reasonOf(wrong)).toBe('FORK_NAME_MISMATCH');
      expect((await state()).app).toBeNull();

      const made = await fork('app', `  ${NAME} `);
      expect(made.statusCode, made.body).toBe(200);
      const after = await state();
      expect(after.app).toMatchObject({ byLabel: 'owner@test', version: '0.2.9' });
      expect(after.offer.app).toEqual({ allowed: false, reason: 'ALREADY_FORKED' });
      // What the publisher released since, newest first, the security fix said.
      expect(after.changes).toEqual([
        { version: '0.3.1', line: 'Fixes a way to read another customer’s basket', security: true },
        { version: '0.3.0', line: 'Skin contract 2, gift cards on landing pages', security: false },
      ]);
      expect(after.repo).toBe('https://github.com/example/maker-shop');
      expect((await send({ method: 'POST', url: `/apps/${KEY}/fork`, payload: { kind: 'app', confirm: NAME } })).statusCode).toBe(409);

      // Recorded: who, when, which version, on the install; the audit log and the app's Activity.
      const [row] = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).listByKey(KEY);
      expect(readAppFork(row?.row.fork)?.app).toMatchObject({ version: '0.2.9', byLabel: 'owner@test', by: expect.any(String), at: expect.any(Number) });
      const said = (await auditRepo(h.meta).list({ category: 'app' })).filter((entry) => entry.action === 'app.forked');
      expect(said).toHaveLength(1);
      expect(said[0]?.changes).toEqual({ after: { key: KEY, installId: row?.row.id, kind: 'app', version: '0.2.9' } });
      expect(said[0]?.actorLabel).toBe('owner@test');
      const overview = JSON.parse((await send({ method: 'GET', url: `/apps/${KEY}/overview` })).body) as { activity: { action: string }[] };
      expect(overview.activity.map((entry) => entry.action)).toContain('app.forked');

      // No offer again: the staged release is gone, and the catalogue's is not offered.
      expect(await h.deps.store.versions(KEY)).toEqual(['0.2.9']);
      expect(await catalogRow()).toMatchObject({ updateTo: null, forked: 'app' });
      const download = await send({ method: 'POST', url: '/apps/download', payload: { key: KEY, version: '0.3.1' } });
      expect(download.statusCode, download.body).toBe(409);
      expect(reasonOf(download)).toBe('FORKED');

      // The publisher's file is refused; the owner's own goes over it, and it stays their copy.
      const original = await uploadApp(shopManifest('0.3.0'));
      expect(original.statusCode, original.body).toBe(422);
      expect(reasonOf(original)).toBe('PUBLISHER_CHANGED');
      const own = await uploadApp(shopManifest('0.2.10', { id: 'local', name: 'Ada' }));
      expect(own.statusCode, own.body).toBe(200);
      const updated = await send({ method: 'POST', url: `/apps/${KEY}/update`, payload: {} });
      expect(updated.statusCode, updated.body).toBe(200);
      const [moved] = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).listByKey(KEY);
      expect(moved?.row.version).toBe('0.2.10');
      expect(readAppFork(moved?.row.fork)?.app?.version).toBe('0.2.9');
      expect((await catalogRow())?.updateTo).toBeNull();

      // A second install of the key, on another database: refused.
      const other = await h.otherConnection();
      const second = await send({ method: 'POST', url: '/apps/install', payload: { key: KEY, version: '0.2.10', connectionId: other.id } });
      expect(second.statusCode, second.body).toBe(409);
      expect(reasonOf(second)).toBe('FORKED');
    }, 120_000);

    it('puts a detached copy’s files back from the publisher’s file of exactly its version, and stays detached', async () => {
      const { h, uploadApp, fork, state } = await harness(dialect);
      expect((await h.install(shopManifest(), {}, SIDES)).statusCode).toBe(200);
      expect((await fork('app')).statusCode).toBe(200);
      // Its files gone, as after a restore from an export.
      await h.deps.store.removeVersion(KEY, '0.2.9');
      const newer = await uploadApp(shopManifest('0.3.0'));
      expect(reasonOf(newer)).toBe('PUBLISHER_CHANGED');
      await h.deps.installed.refresh();
      expect(h.deps.installed.current().some((surface) => surface.appKey === KEY)).toBe(false);
      const same = await uploadApp(shopManifest('0.2.9'));
      expect(same.statusCode, same.body).toBe(200);
      expect(await h.deps.store.versions(KEY)).toEqual(['0.2.9']);
      // Served again at once.
      expect(h.deps.installed.current().some((surface) => surface.appKey === KEY && surface.side === 'customer')).toBe(true);
      expect((await state()).app?.version).toBe('0.2.9');
      // With its files back, the publisher's file is refused again.
      expect(reasonOf(await uploadApp(shopManifest('0.2.9')))).toBe('PUBLISHER_CHANGED');
    }, 120_000);

    it('makes the customer screens the owner’s build: checked, served under the app’s mount, kept through updates, gone on uninstall', async () => {
      const { h, send, uploadApp, build, state, fork, catalogRow, installShop } = await harness(dialect);
      await installShop();
      const appRoot = () => h.deps.installed.current().find((surface) => surface.appKey === KEY && surface.side === 'customer')?.root;
      const staffRoot = () => h.deps.installed.current().find((surface) => surface.appKey === KEY && surface.side === 'staff')?.root;
      await h.deps.installed.refresh();
      const ownRoot = appRoot();
      const ownStaff = staffRoot();
      expect(ownRoot).toBeDefined();

      // A build before the copy is made: refused.
      const early = await build({ 'package.json': '{}', 'customer/index.html': 'mine' });
      expect(early.statusCode, early.body).toBe(409);
      expect(reasonOf(early)).toBe('FORK_NOT_MADE');

      const made = await fork('customer');
      expect(made.statusCode, made.body).toBe(200);
      expect(await catalogRow()).toMatchObject({ forked: 'customer' });
      const said = (await auditRepo(h.meta).list({ category: 'app' })).filter((entry) => entry.action === 'app.customer-forked');
      expect(said[0]?.changes).toMatchObject({ after: { key: KEY, kind: 'customer', version: '0.2.9' } });
      // Until a build comes, the app's own screens serve.
      expect((await state()).customer).toMatchObject({ version: '0.2.9', build: null });
      expect(appRoot()).toBe(ownRoot);

      // What is not a built customer side is refused, nothing kept.
      const refusals: [Record<string, string>, string][] = [
        [{ 'customer/index.html': 'x', 'server/index.js': 'x' }, 'OUTSIDE_SIDE'],
        [{ 'customer/index.html': 'x', 'customer/.env': 'SECRET=1' }, 'HIDDEN_FILE'],
        [{ 'customer/index.html': 'x', 'customer/node_modules/a/index.js': 'x' }, 'DEPENDENCIES'],
        [{ 'customer/index.html': 'x', 'customer/api.php': '<?php' }, 'FILE_TYPE'],
        [{ 'customer/index.html': 'x', 'customer/run.sh': 'rm -rf /' }, 'FILE_TYPE'],
        [{ 'customer/app.js': 'x' }, 'NO_INDEX'],
        [{ 'package.json': '{}' }, 'NOT_A_BUILD'],
      ];
      for (const [files, problem] of refusals) {
        const refused = await build(files);
        expect(refused.statusCode, `${problem}: ${refused.body}`).toBe(422);
        expect(detailsOf(refused)).toMatchObject({ reason: 'FORK_BUILD_REFUSED', problem });
      }
      const notGzip = await send({ method: 'POST', url: `/apps/${KEY}/fork/customer-build`, headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.from('not a tarball') });
      expect(detailsOf(notGzip)).toMatchObject({ reason: 'FORK_BUILD_REFUSED', problem: 'NOT_GZIP' });
      expect((await state()).customer?.build).toBeNull();

      const first = await build({ 'package.json': '{"name":"my-shop"}', 'customer/index.html': '<!doctype html><p>my first shop</p>', 'customer/assets/app.js': 'console.log(1)' });
      expect(first.statusCode, first.body).toBe(200);
      expect(JSON.parse(first.body)).toMatchObject({ key: KEY, files: 2 });
      const firstRoot = appRoot();
      expect(firstRoot).not.toBe(ownRoot);
      expect(firstRoot?.includes(FORK_BUILDS_DIR)).toBe(true);
      expect(readFileSync(join(firstRoot as string, 'index.html'), 'utf8')).toContain('my first shop');
      // The staff side and the back end stay the app's.
      expect(staffRoot()).toBe(ownStaff);
      expect((await state()).customer?.build).toMatchObject({ files: 2, served: true, byLabel: 'owner@test' });

      const second = await build({ 'customer/index.html': '<!doctype html><p>my second shop</p>' });
      expect(second.statusCode, second.body).toBe(200);
      expect(readFileSync(join(appRoot() as string, 'index.html'), 'utf8')).toContain('my second shop');
      // The build before goes once the new one serves.
      expect(existsSync(firstRoot as string)).toBe(false);
      const builds = (await auditRepo(h.meta).list({ category: 'app' })).filter((entry) => entry.action === 'app.customer-build');
      expect(builds).toHaveLength(2);
      expect((await auditRepo(h.meta).list({ category: 'app' })).filter((entry) => entry.action === 'app.customer-build-refused').length).toBeGreaterThanOrEqual(refusals.length);

      // The app's updates still come, and the build keeps serving.
      expect((await uploadApp(shopManifest('0.3.0'))).statusCode).toBe(200);
      expect((await catalogRow())?.updateTo).toBe('0.3.0');
      const updated = await send({ method: 'POST', url: `/apps/${KEY}/update`, payload: {} });
      expect(updated.statusCode, updated.body).toBe(200);
      expect(readFileSync(join(appRoot() as string, 'index.html'), 'utf8')).toContain('my second shop');

      // Uninstall takes the build with it.
      const buildsDir = join(h.deps.forkBuilds!.root);
      const gone = await send({ method: 'DELETE', url: `/apps/${KEY}`, payload: {} });
      expect(gone.statusCode, gone.body).toBe(200);
      expect(existsSync(join(buildsDir))).toBe(true);
      expect(h.deps.installed.current().some((surface) => surface.appKey === KEY)).toBe(false);
      const [row] = await manifestsRepo(h.meta, { encrypt: (v) => v, decrypt: (v) => v }).listByKey(KEY);
      expect(row).toBeUndefined();
    }, 120_000);

    it('refuses anyone but a Super Admin, both ways', async () => {
      const { fork, state, build, installShop } = await harness(dialect, { superAdmin: false });
      await installShop();
      const offered = await state();
      expect(offered.offer).toEqual({ app: { allowed: false, reason: 'FORK_SUPER_ADMIN' }, customer: { allowed: false, reason: 'FORK_SUPER_ADMIN' } });
      for (const kind of ['app', 'customer'] as const) {
        const refused = await fork(kind);
        expect(refused.statusCode, refused.body).toBe(403);
        expect(reasonOf(refused)).toBe('FORK_SUPER_ADMIN');
      }
      expect(reasonOf(await build({ 'customer/index.html': 'x' }))).toBe('FORK_SUPER_ADMIN');
      expect((await state()).app).toBeNull();
    }, 120_000);

    it('refuses while the operator keeps own builds off (trial mode, the hosted profile), both ways', async () => {
      const { fork, state, build, installShop } = await harness(dialect);
      await installShop();
      expect((await state()).offer.app.allowed).toBe(true);
      const release = useOwnCodePolicy({ allows: () => ({ allowed: false, reason: 'trial-mode' }) });
      try {
        expect((await state()).offer).toEqual({ app: { allowed: false, reason: 'OFF_BY_OPERATOR' }, customer: { allowed: false, reason: 'OFF_BY_OPERATOR' } });
        for (const refused of [await fork('app'), await fork('customer'), await build({ 'customer/index.html': 'x' })]) {
          expect(refused.statusCode, refused.body).toBe(403);
          expect(JSON.parse(refused.body).error).toMatchObject({ code: 'OFF_BY_OPERATOR', details: { question: 'ownBuilds', reason: 'trial-mode' } });
        }
      } finally {
        release();
      }
      expect((await state()).app).toBeNull();
      expect((await fork('app')).statusCode).toBe(200);
    }, 120_000);

    it('refuses an app on two databases, an app already the owner’s, and one already forked', async () => {
      const { h, send, fork, state, installShop } = await harness(dialect);
      await installShop();
      const other = await h.otherConnection();
      const second = await send({ method: 'POST', url: '/apps/install', payload: { key: KEY, version: '0.2.9', connectionId: other.id } });
      expect(second.statusCode, second.body).toBe(200);
      const query = `?connectionId=${h.connectionId}`;
      expect((await state(query)).offer.app).toEqual({ allowed: false, reason: 'FORK_SEVERAL_INSTALLS' });
      const several = await fork('app', NAME, query);
      expect(several.statusCode, several.body).toBe(409);
      expect(detailsOf(several)).toMatchObject({ reason: 'FORK_SEVERAL_INSTALLS', installs: 2 });
      // One copy removed: offered.
      expect((await send({ method: 'DELETE', url: `/apps/${KEY}?connectionId=${other.id}`, payload: {} })).statusCode).toBe(200);
      expect((await state()).offer.app.allowed).toBe(true);
      expect((await fork('customer')).statusCode).toBe(200);
      const again = await fork('customer');
      expect(again.statusCode).toBe(409);
      expect(detailsOf(again)).toMatchObject({ reason: 'ALREADY_FORKED', kind: 'customer' });
      // A copy of the customer screens may still become a copy of the whole app.
      expect((await fork('app')).statusCode).toBe(200);
    }, 120_000);

    it('refuses a self-made app: it is the owner’s already', async () => {
      const { h, fork, state } = await harness(dialect);
      expect((await h.install(shopManifest('1.0.0', { id: 'local', name: 'Ada' }), {}, SIDES)).statusCode).toBe(200);
      expect((await state()).offer.app).toEqual({ allowed: false, reason: 'FORK_OWN_APP' });
      expect(reasonOf(await fork('app'))).toBe('FORK_OWN_APP');
    }, 120_000);

    it('still makes the publisher’s app editable as before, its folder copied as the file carries it', async () => {
      const project = mkdtempSync(join(tmpdir(), 'app-forks-project-'));
      folders.push(project);
      const { h, send } = await harness(dialect, { projectRoot: project });
      const source = { 'source/manifest.json': `${JSON.stringify(shopManifest(), null, 2)}\n`, 'source/customer/src/main.ts': 'export {};\n' };
      expect((await h.install(shopManifest(), {}, { ...SIDES, ...source })).statusCode).toBe(200);
      // Said to be the publisher's, so the confirm says what stops.
      expect(JSON.parse((await send({ method: 'GET', url: `/apps/${KEY}/editable` })).body)).toEqual({ state: 'offered', folder: `apps/${KEY}/`, catalog: true });
      const made = await send({ method: 'POST', url: `/apps/${KEY}/editable` });
      expect(made.statusCode, made.body).toBe(200);
      const copied = JSON.parse(readFileSync(join(project, 'apps', KEY, 'manifest.json'), 'utf8')) as { publisher: { id: string } };
      expect(copied.publisher.id).toBe('adminium');
    }, 120_000);

    it('makes a detached copy editable, and its folder names the publisher local', async () => {
      const project = mkdtempSync(join(tmpdir(), 'app-forks-project-'));
      folders.push(project);
      const { h, send, fork } = await harness(dialect, { projectRoot: project });
      const source = { 'source/manifest.json': `${JSON.stringify(shopManifest(), null, 2)}\n`, 'source/customer/src/main.ts': 'export {};\n' };
      expect((await h.install(shopManifest(), {}, { ...SIDES, ...source })).statusCode).toBe(200);
      expect((await fork('app')).statusCode).toBe(200);
      // The owner's own copy now: no warning again.
      expect(JSON.parse((await send({ method: 'GET', url: `/apps/${KEY}/editable` })).body)).toEqual({ state: 'offered', folder: `apps/${KEY}/` });
      const made = await send({ method: 'POST', url: `/apps/${KEY}/editable` });
      expect(made.statusCode, made.body).toBe(200);
      const copied = JSON.parse(readFileSync(join(project, 'apps', KEY, 'manifest.json'), 'utf8')) as { publisher: { id: string; name: string }; key: string };
      expect(copied).toMatchObject({ key: KEY, publisher: { id: 'local', name: 'Adminium' } });
      expect(readFileSync(join(project, 'apps', KEY, 'customer/src/main.ts'), 'utf8')).toBe('export {};\n');
    }, 120_000);

    it('keeps the record through an archive’s sanitising and a restore', async () => {
      const { h, fork, installShop } = await harness(dialect);
      await installShop();
      expect((await fork('app')).statusCode).toBe(200);
      expect((await fork('customer')).statusCode).toBe(200);
      const kinds = await metaColumnKinds(h.meta);
      // The tables an archive reads, as `archive/create.ts` reads them.
      const names = relocatableTables().filter((name) => kinds.has(name));
      for (const kind of ['full', 'export'] as const) {
        // The whole store, as an archive carries it: the rows the install names come along.
        const tables = new Map<string, Awaited<ReturnType<typeof dumpMetaTable>>>();
        for (const name of names) tables.set(name, await dumpMetaTable(h.meta, name, kinds.get(name)!));
        sanitizeDump(tables, { kind, dialect: 'sqlite' });
        const target = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
        try {
          await firstRun(target);
          await loadMetaDump(target, [...tables.values()], { wipe: names });
          const [restored] = await manifestsRepo(target, { encrypt: (v) => v, decrypt: (v) => v }).listByKey(KEY);
          expect(readAppFork(restored?.row.fork), kind).toMatchObject({ app: { version: '0.2.9' }, customer: { version: '0.2.9' } });
        } finally {
          await target.db.destroy();
        }
      }
    }, 120_000);
  });
}

describe('the catalogue’s lines per release', () => {
  it('are kept from the shelf, a security fix said and nothing else added', () => {
    const shelf = parseShelf(appItemWireSchema, {
      format: MARKETPLACE_FORMAT,
      generatedAt: '2026-11-30T00:00:00Z',
      items: [
        {
          kind: 'app',
          key: KEY,
          availability: 'installable',
          name: { en: NAME },
          tagline: { en: 'x' },
          author: { name: 'Adminium' },
          links: { page: 'https://adminium.dev/marketplace/maker-shop/' },
          lastUpdatedAt: '2026-11-30T00:00:00Z',
          release: { version: '0.3.1', integrity: `sha512-${'A'.repeat(86)}==`, categories: [], capabilities: [], publisher: 'Adminium', sides: ['customer'], minAdminiumVersion: '0.3.0', addOns: { requires: [], suggests: [], features: [] } },
          changes: [
            { version: '0.3.1', line: { en: 'A fix' }, security: true },
            { version: '0.3.0', line: { en: 'Gift cards' }, security: false },
          ],
        },
      ],
    });
    const catalog = appCatalogFromShelf(shelf!);
    expect(catalog.apps[0]?.changes).toEqual([
      { version: '0.3.1', line: { en: 'A fix' }, security: true },
      { version: '0.3.0', line: { en: 'Gift cards' } },
    ]);
    // What this server keeps reads back as the catalogue it is.
    expect(appCatalogSchema.safeParse(catalog).success).toBe(true);
  });
});

describe('a customer build, read', () => {
  it('takes the built side and package.json, nothing else, and drops the prefix', () => {
    const files = readCustomerBuild(packageTarball({ 'package.json': '{}', 'customer/index.html': 'x', 'customer/assets/a.CSS': 'x', 'customer/fonts/f.woff2': 'x' }));
    expect(files.map((file) => file.path).sort()).toEqual(['assets/a.CSS', 'fonts/f.woff2', 'index.html']);
  });
  it('refuses a file over the caps before it is expanded', () => {
    const big = new Uint8Array(21 * 1024 * 1024);
    big[0] = 0x1f;
    big[1] = 0x8b;
    expect(() => readCustomerBuild(big)).toThrow(/limit/);
  });
  it('refuses a file with no extension and one named only by a dot', () => {
    expect(() => readCustomerBuild(packageTarball({ 'customer/index.html': 'x', 'customer/Makefile': 'x' }))).toThrow(/not a file a browser loads/);
    expect(() => readCustomerBuild(packageTarball({ 'customer/index.html': 'x', 'customer/.htaccess': 'x' }))).toThrow(/hidden file/);
  });
});
