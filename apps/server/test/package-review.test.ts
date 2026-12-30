// SPDX-License-Identifier: MIT
/**
 * PACKAGES THE SERVER'S OPERATOR CHECKS BEFORE THEY ARE SERVED
 * (`add-ons/package-review.ts`), each rule both ways: under trial mode and the
 * hosted profile with the review switch, without it, and on an ordinary server.
 *
 *  - an upload without server code is taken and held; one with a provider's
 *    server half, an event's server half or deciding code is refused
 *    `SERVER_CODE_NOT_ALLOWED`, and nothing is kept;
 *  - a held version is not installed or updated to (the live one stays), until
 *    a verdict that names its bytes passes it; a refusal removes a version
 *    nobody installed;
 *  - an installed skin with no verdict (restored, put back, from before the
 *    switch) is not served to visitors, and is told to the operator at start;
 *  - the preview ticket opens once, on the preview's address only, for that
 *    app's customer side only, and ends; the operator's own admin page may
 *    frame that preview, and nothing else there;
 *  - a day's uploads are capped; verdicts are never archived.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import BetterSqlite3 from 'better-sqlite3';
import { connectionsRepo, createSqliteMetaDb, firstRun, jobsRepo, manifestsRepo, packageReviewsRepo, publicKeysRepo, publicScopesRepo, usersRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';

import { MARKETPLACE_FORMAT } from '@adminium/manifest';

import { publishedReleases } from '../src/add-ons/catalog.js';
import { createPackageReviews, PREVIEW_COOKIE, type PackageReviews } from '../src/add-ons/package-review.js';
import { createAddOnStore, sha512Integrity, type AddOnStore } from '../src/add-ons/store.js';
import { buildServer } from '../src/app.js';
import { NEVER_ARCHIVED_TABLES } from '../src/archive/policy.js';
import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { AppError, errorEnvelope, UnauthorizedError } from '../src/errors.js';
import { buildOperatorEndpoint } from '../src/operator/endpoint.js';
import { createOperatorEvents, OPERATOR_EVENT_JOB_KIND } from '../src/operator/events.js';
import { operatorPackages } from '../src/operator/packages.js';
import { buildPublicContent } from '../src/operator/public-content.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { addOnRoutes } from '../src/routes/add-ons/index.js';
import { forgetSkinVerdicts } from '../src/skins/state.js';
import { useOwnCodePolicy } from '../src/trial/own-code.js';
import { ORDINARY_POLICY, trialPolicy } from '../src/trial/policy.js';
import { packageTarball } from './app-bundle-helpers.js';
import { installHarness } from './app-install-harness.js';
import { makeEnv } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const TOKEN = 'ab'.repeat(32);
const REVIEW = { ADMINIUM_PACKAGE_REVIEW: 'operator', ADMINIUM_OPERATOR_LISTEN: '10.0.0.2:4601', ADMINIUM_OPERATOR_TOKEN: TOKEN };
const TRIAL = { ADMINIUM_TRIAL_MODE: 'on', ADMINIUM_TRIAL_ENDS_AT: '2099-12-01T00:00:00Z', ADMINIUM_PUBLIC_ORIGIN: 'https://hollis.try.example.com', ADMINIUM_DATABASE_HOSTS: 'pg-trials:5432', ADMINIUM_SETUP_TOKEN: 'a-long-enough-setup-token' };
const HOSTED = { ADMINIUM_HOSTED_MODE: 'on', ADMINIUM_PUBLIC_ORIGIN: 'https://hollis.example.com', ADMINIUM_DATABASE_HOSTS: 'pg-trials:5432' };
const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const REQUEST = { ip: '10.0.0.1', requestId: 'req_test' };

/** An add-on made here: publisher `local`, a `local-` key, a dashboard slot, and whatever `addOn` adds. */
function localManifest(key: string, version = '1.0.0', addOn: Record<string, unknown> = {}) {
  return {
    kind: 'add-on',
    manifestVersion: 1,
    key,
    name: key,
    version,
    publisher: { id: 'local', name: 'A studio' },
    license: 'MIT',
    description: { key: 'd', fallback: 'x' },
    categories: ['data'],
    compatibility: { minAdminiumVersion: '0.1.0', requires: [] },
    addOn: {
      attaches: [{ app: 'printing', range: '^1.0.0' }],
      provides: [],
      consumes: [],
      slots: [{ slot: 'settings.add-on.panel', client: 'dist/client.js', order: 10 }],
      events: [],
      connect: { kind: 'none' },
      scopes: [],
      network: { allow: [] },
      ...addOn,
    },
  };
}

function localTarball(key = 'local-studio-look', version = '1.0.0', addOn: Record<string, unknown> = {}, extra: Record<string, string> = {}): Uint8Array {
  return packageTarball({ 'manifest.json': JSON.stringify(localManifest(key, version, addOn)), 'package.json': JSON.stringify({ name: key }), 'dist/client.js': 'export const register = () => {};', ...extra });
}

// ── the upload, the install and the verdict, on the add-on routes ───────────

describe('uploads the server operator checks', () => {
  let meta: MetaDb;
  let dataDir: string;
  let store: AddOnStore;
  let reviews: PackageReviews;
  let told: string[];
  let user: { id: string; email: string };

  beforeEach(async () => {
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const made = await usersRepo(meta).create({ email: 'owner@test', name: 'Owner' });
    user = { id: made.id, email: made.email };
    dataDir = await mkdtemp(join(tmpdir(), 'package-review-'));
    store = createAddOnStore({ dataDir });
    told = [];
  });
  afterEach(async () => {
    useOwnCodePolicy(ORDINARY_POLICY);
    await rm(dataDir, { recursive: true, force: true });
    await meta.db.destroy();
  });

  /** The add-on routes on `env`'s policy, with the operator's check on or off as `env` says. */
  async function routes(env: Record<string, string>, perDay = 10) {
    const parsed = makeEnv(env);
    const release = useOwnCodePolicy(trialPolicy(parsed));
    reviews = createPackageReviews({ meta, on: parsed.ADMINIUM_PACKAGE_REVIEW === 'operator', perDay, stores: { 'add-on': store, app: store } });
    reviews.setTeller((id) => told.push(id));
    const Fastify = (await import('fastify')).default;
    const { serializerCompiler, validatorCompiler } = await import('fastify-type-provider-zod');
    const app = Fastify();
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    app.decorate('rbac', { require: () => async () => {} } as never);
    app.decorate('requireAuth', (async (request: { user?: unknown }) => {
      if (request.user == null) throw new UnauthorizedError('UNAUTHENTICATED');
    }) as never);
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof AppError) return reply.status(error.statusCode).send(errorEnvelope(error.code, error.message, 'req_test', error.details));
      return reply.status(500).send(errorEnvelope('INTERNAL', String(error), 'req_test'));
    });
    app.decorateRequest('user', null);
    app.addHook('onRequest', async (request) => {
      (request as { user?: unknown }).user = user;
    });
    await app.register(addOnRoutes({ meta, store, credentialCrypto: IDENTITY, serverVersion: '0.3.0', packageReviews: reviews, rebuildRuntime: async () => undefined }), { prefix: '/api/v1' });
    await app.ready();
    const upload = (tarball: Uint8Array) =>
      app.inject({ method: 'POST', url: `/api/v1/add-ons/upload?${new URLSearchParams({ expectedSha512: sha512Integrity(tarball) }).toString()}`, headers: { 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
    const install = (key: string, version: string) => app.inject({ method: 'POST', url: '/api/v1/add-ons', payload: { key, version, attachTo: ['printing'] } });
    return {
      app,
      upload,
      install,
      close: async () => {
        release();
        await app.close();
      },
    };
  }

  describe.each([
    ['trial mode', TRIAL, 'trial-mode'],
    ['the hosted profile', HOSTED, 'hosted-mode'],
  ] as const)('under %s', (_name, profile, reason) => {
    it('takes a package without server code and holds it until a verdict on its bytes passes it', async () => {
      const r = await routes({ ...profile, ...REVIEW });
      const tarball = localTarball();
      const sha512 = sha512Integrity(tarball);
      const res = await r.upload(tarball);
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json().review).toMatchObject({ state: 'pending', reason: null });
      const [row] = await packageReviewsRepo(meta).list();
      expect(row).toMatchObject({ kind: 'add-on', key: 'local-studio-look', version: '1.0.0', sha512, state: 'pending', source: 'upload', uploadedBy: user.id });
      expect(told).toEqual([row!.id]);

      const held = await r.install('local-studio-look', '1.0.0');
      expect(held.statusCode).toBe(409);
      expect(held.json().error).toMatchObject({ code: 'PACKAGE_UNDER_REVIEW', details: { key: 'local-studio-look', state: 'pending' } });

      // A verdict about other bytes decides nothing.
      await expect(reviews.verdict(row!.id, { verdict: 'pass', sha512: sha512Integrity(localTarball('local-other')), reason: null }, REQUEST)).rejects.toMatchObject({ statusCode: 409, details: { reason: 'REVIEW_HASH_MISMATCH' } });
      expect(await reviews.held('add-on', 'local-studio-look', '1.0.0')).toMatchObject({ state: 'pending' });
      await reviews.verdict(row!.id, { verdict: 'pass', sha512, reason: null }, REQUEST);
      const installed = await r.install('local-studio-look', '1.0.0');
      expect(installed.statusCode, installed.body).toBe(200);
      const listed = async () => ((await r.app.inject({ method: 'GET', url: '/api/v1/add-ons' })).json() as { addOns: { key: string; review?: { state: string } }[] }).addOns.find((one) => one.key === 'local-studio-look');
      expect((await listed())?.review).toBeUndefined();
      // The pass taken back: the installed row says it is held, and why.
      await reviews.verdict(row!.id, { verdict: 'refuse', sha512, reason: 'Changed.' }, REQUEST);
      expect((await listed())?.review).toMatchObject({ state: 'refused', reason: 'Changed.' });
      await r.close();
    });

    it('refuses a provider\'s server half, an event\'s server half and deciding code, and keeps none of them', async () => {
      const r = await routes({ ...profile, ...REVIEW });
      for (const [addOn, part] of [
        [{ provides: [{ contract: 'document-render', version: 1, server: 'dist/server.js' }] }, 'provider:document-render'],
        [{ events: [{ on: 'record.created', server: 'dist/server.js' }] }, 'event:record.created'],
        [{ provides: [{ contract: 'posting-rows', version: 1, server: 'dist/server.js' }] }, 'decides:posting-rows'],
      ] as const) {
        const res = await r.upload(localTarball('local-runs-code', '1.0.0', addOn, { 'dist/server.js': 'export {};' }));
        expect(res.statusCode, res.body).toBe(403);
        expect(res.json().error).toMatchObject({ code: 'SERVER_CODE_NOT_ALLOWED', details: { question: 'serverCodeUploads', reason, parts: [part] } });
      }
      expect(await store.keys()).toEqual([]);
      expect(await packageReviewsRepo(meta).list()).toEqual([]);
      await r.close();
    });

    it('keeps every upload refused without the review switch', async () => {
      const r = await routes(profile);
      const res = await r.upload(localTarball());
      expect(res.statusCode).toBe(403);
      expect(res.json().error).toMatchObject({ code: 'OFF_BY_OPERATOR', details: { question: 'packageUploads', reason } });
      await r.close();
    });
  });

  it('on an ordinary server holds nothing, keeps no rows, and takes server code as before', async () => {
    const r = await routes({});
    expect(((await r.app.inject({ method: 'GET', url: '/api/v1/add-ons/catalog' })).json() as { refusedUploads?: unknown }).refusedUploads).toBeUndefined();
    const res = await r.upload(localTarball());
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().review).toBeUndefined();
    expect((await r.install('local-studio-look', '1.0.0')).statusCode).toBe(200);
    expect(await packageReviewsRepo(meta).list()).toEqual([]);
    // A package made here with a server part is refused as it always was: by the manifest's own rule, not the operator's.
    const provider = await r.upload(localTarball('local-runs-code', '1.0.0', { provides: [{ contract: 'document-render', version: 1, server: 'dist/server.js' }] }, { 'dist/server.js': 'export {};' }));
    expect(provider.statusCode, provider.body).toBe(422);
    expect(provider.json().error.code).not.toBe('SERVER_CODE_NOT_ALLOWED');
    await r.close();
  });

  it('keeps the live version while a new one waits, refuses other bytes under it, and passes the same bytes at once', async () => {
    const r = await routes({ ...TRIAL, ...REVIEW });
    const v1 = localTarball('local-studio-look', '1.0.0');
    await r.upload(v1);
    const [first] = await packageReviewsRepo(meta).list();
    await reviews.verdict(first!.id, { verdict: 'pass', sha512: sha512Integrity(v1), reason: null }, REQUEST);
    expect((await r.install('local-studio-look', '1.0.0')).statusCode).toBe(200);

    // Other bytes under the live version would replace it in place: refused, and the live tree is untouched.
    const swapped = await r.upload(localTarball('local-studio-look', '1.0.0', {}, { 'dist/client.js': 'export const register = () => { /* other */ };' }));
    expect(swapped.statusCode).toBe(409);
    expect(swapped.json().error.details).toMatchObject({ reason: 'VERSION_INSTALLED' });
    expect((await store.verifyTree('local-studio-look', '1.0.0')).integrity).toBe(sha512Integrity(v1));

    // The same bytes again (a put-back): passed at once, nothing new told.
    const again = await r.upload(v1);
    expect(again.json().review).toMatchObject({ state: 'passed' });
    expect(told).toHaveLength(1);

    // A new version waits; the update to it is refused, so 1.0.0 stays live.
    const v2 = localTarball('local-studio-look', '1.1.0');
    expect((await r.upload(v2)).json().review).toMatchObject({ state: 'pending' });
    const update = await r.app.inject({ method: 'POST', url: '/api/v1/add-ons/local-studio-look/upgrade', payload: {} });
    expect(update.statusCode, update.body).toBe(409);
    expect(update.json().error.code).toBe('PACKAGE_UNDER_REVIEW');
    expect((await manifestsRepo(meta, IDENTITY).listByKey('local-studio-look'))[0]?.row.version).toBe('1.0.0');
    await r.close();
  });

  it('removes a refused version nobody installed, says why, and lets no later pass bring it back', async () => {
    const r = await routes({ ...HOSTED, ...REVIEW });
    const tarball = localTarball();
    await r.upload(tarball);
    const [row] = await packageReviewsRepo(meta).list();
    const refused = await reviews.verdict(row!.id, { verdict: 'refuse', sha512: sha512Integrity(tarball), reason: 'A sign-in form for a bank.' }, REQUEST);
    expect(refused).toMatchObject({ state: 'refused', reason: 'A sign-in form for a bank.' });
    expect(await store.versions('local-studio-look')).toEqual([]);
    const install = await r.install('local-studio-look', '1.0.0');
    expect(install.statusCode).toBe(409);
    expect(install.json().error.message).toContain('A sign-in form for a bank.');
    await expect(reviews.verdict(row!.id, { verdict: 'pass', sha512: sha512Integrity(tarball), reason: null }, REQUEST)).rejects.toMatchObject({ details: { reason: 'REVIEW_DECIDED' } });
    // The page tells the admin why it is gone, in the operator's words.
    const browse = (await r.app.inject({ method: 'GET', url: '/api/v1/add-ons/catalog' })).json() as { refusedUploads?: { key: string; version: string; reason: string | null }[] };
    expect(browse.refusedUploads).toEqual([expect.objectContaining({ key: 'local-studio-look', version: '1.0.0', reason: 'A sign-in form for a bank.' })]);
    // Uploaded and checked again since: the notice is gone.
    const again = await r.upload(tarball);
    expect(again.json().review).toMatchObject({ state: 'pending' });
    expect(((await r.app.inject({ method: 'GET', url: '/api/v1/add-ons/catalog' })).json() as { refusedUploads?: unknown[] }).refusedUploads).toEqual([]);
    await r.close();
  });

  it('caps the uploads of a day, and an ordinary server has no cap', async () => {
    const r = await routes({ ...TRIAL, ...REVIEW }, 2);
    expect((await r.upload(localTarball('local-one'))).statusCode).toBe(200);
    expect((await r.upload(localTarball('local-two'))).statusCode).toBe(200);
    const third = await r.upload(localTarball('local-three'));
    expect(third.statusCode).toBe(429);
    expect(third.json().error).toMatchObject({ code: 'UPLOAD_LIMIT_REACHED', details: { limit: 2 } });
    expect(await store.keys()).not.toContain('local-three');
    await r.close();
    const open = await routes({}, 0);
    expect((await open.upload(localTarball('local-three'))).statusCode).toBe(200);
    await open.close();
  });
});

describe('an uploaded app bundle the operator checks', () => {
  it('is held from install until its bytes pass, and then installs', async () => {
    let reviews: PackageReviews | null = null;
    const harness = await installHarness('sqlite', {
      packageReviews: (meta, store) => (reviews = createPackageReviews({ meta, on: true, perDay: 10, stores: { 'add-on': store, app: store } })),
    });
    try {
      const manifest = {
        kind: 'app', manifestVersion: 1, key: 'sample-desk', name: 'Sample Desk', version: '1.0.0', publisher: { id: 'local', name: 'A studio' }, license: 'MIT',
        description: { key: 'd', fallback: 'A desk.' }, categories: ['operations'], compatibility: { minAdminiumVersion: '0.1.0', engines: ['postgres', 'mysql', 'sqlite'] },
        requiredSchema: { tables: [{ ref: 'tickets', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80 }] }] },
        pages: [{ ref: 'desk-tickets', template: 'page-crud', title: { key: 't', fallback: 'Tickets' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'tickets' } }],
        frontends: [{ side: 'staff', kind: 'spa' }],
      };
      const held = await harness.install(manifest);
      expect(held.statusCode, held.body).toBe(409);
      expect((held.json() as unknown as { error: { code: string } }).error.code).toBe('PACKAGE_UNDER_REVIEW');
      const [row] = await packageReviewsRepo(harness.meta).list();
      expect(row).toMatchObject({ kind: 'app', key: 'sample-desk', version: '1.0.0', state: 'pending' });
      await reviews!.verdict(row!.id, { verdict: 'pass', sha512: row!.sha512, reason: null }, REQUEST);
      const installed = await harness.install(manifest);
      expect(installed.statusCode, installed.body).toBe(200);
    } finally {
      await harness.close();
    }
  });
});

// ── a held skin, as visitors, the operator and its renderer meet it ─────────

const CONTRACT = {
  app: 'shop',
  contract: '1.0',
  kit: '1.0',
  container: 'shop',
  reservedFaces: ['Manrope'],
  routes: ['home'],
  hosts: { basket: {} },
  slots: { header: { props: {}, hosts: ['basket'], requiredHosts: [['basket']] } },
  screens: { rules: [], bare: [] },
  rulesSlots: ['header'],
};
const COLORS = {
  '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#fafafa', '--surface-3': '#f4f4f4',
  '--border': '#dddddd', '--border-strong': '#bbbbbb', '--border-control': '#767676',
  '--fg': '#111111', '--fg-muted': '#444444', '--fg-subtle': '#555555',
  '--accent': '#1f4b36', '--accent-fg': '#ffffff', '--accent-2': '#d8c299', '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43', '--warn': '#7a4a00', '--danger': '#b0281e', '--info': '#235a8c',
  '--shadow-color': 'rgba(0, 0, 0, .2)',
};
function skinManifest(version = '1.0.0') {
  return {
    ...localManifest('local-fern-skin', version),
    categories: ['skin'],
    addOn: { attaches: [{ app: 'shop' }], connect: { kind: 'none' }, skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json', assets: [] } },
  };
}
function skinTarball(name: string, version = '1.0.0'): Uint8Array {
  const skin = { kit: '1.0', of: { app: 'shop', contract: '1.0' }, name, tokens: { light: COLORS, dark: COLORS }, slots: { header: { t: 'stack', c: [{ t: 'host', name: 'basket' }] } } };
  return packageTarball({ 'manifest.json': JSON.stringify(skinManifest(version)), 'skin.json': JSON.stringify(skin) });
}

const PUBLIC = 'shop.example.com';
const PREVIEW = 'shop.preview-example.net';
const OPERATOR = 'https://operator.example.org';
let dist: string;
let surfacesDir: string;
let surfaces: HostedSurface[];
beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'adminium-dash-'));
  await writeFile(join(dist, 'index.html'), '<!doctype html><body></body>', 'utf8');
  surfacesDir = await mkdtemp(join(tmpdir(), 'adminium-surfaces-'));
  for (const side of ['staff', 'customer']) {
    await mkdir(join(surfacesDir, 'shop', side), { recursive: true });
    await writeFile(join(surfacesDir, 'shop', side, 'index.html'), `<body data-app="shop-${side}"></body>`, 'utf8');
  }
  await writeFile(join(surfacesDir, 'shop', 'customer', 'skin-contract.json'), JSON.stringify(CONTRACT), 'utf8');
  surfaces = discoverSurfaces(surfacesDir);
});
afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
  await rm(surfacesDir, { recursive: true, force: true });
});

const APP_DOCUMENT = { name: 'Shop', frontends: [{ side: 'staff', kind: 'spa' }, { side: 'customer', kind: 'spa', skin: { contract: '1.0' } }] };

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`a held skin [${engine.name}]`, () => {
    let handle: MetaHandle | null = null;
    let dataDir: string;
    let server: Awaited<ReturnType<typeof buildServer>> | null = null;
    afterEach(async () => {
      await server?.close();
      server = null;
      await handle?.destroy();
      handle = null;
      await rm(dataDir, { recursive: true, force: true });
      forgetSkinVerdicts();
    });

    /** The shop with the skin installed and attached, as a restore or a redeploy leaves it: nobody has passed its bytes here. */
    async function shop(env: Record<string, string>, held: Uint8Array | null = null) {
      handle = await engine.make();
      const meta = handle.meta;
      dataDir = await mkdtemp(join(tmpdir(), 'adminium-held-skin-'));
      const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
      const conn = await connectionsRepo(meta, crypto).create({ name: 'Fernhill', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/fern', dataDsn: 'postgres://rw:s@db/fern' });
      const repo = manifestsRepo(meta, IDENTITY);
      const appRow = await repo.install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', connectionId: conn.id, scopeKey: conn.id, document: APP_DOCUMENT });
      const scope = await publicScopesRepo(meta).create({ connectionId: conn.id, side: 'customer', name: 'portal', timezone: 'Europe/Berlin', document: JSON.stringify({ version: 1 }) });
      const generated = generatePublishableKey();
      await publicKeysRepo(meta).create({ name: 'key', prefix: generated.prefix, tokenHash: generated.tokenHash, tokenEncrypted: sealPublishableKey(crypto, generated.token), scopeId: scope.id, side: 'customer', appKey: 'shop' });
      const addOnStore = createAddOnStore({ dataDir });
      const live = skinTarball('Fern');
      await addOnStore.stage({ key: 'local-fern-skin', version: '1.0.0', tarball: live, expectedIntegrity: sha512Integrity(live) });
      if (held !== null) await addOnStore.stage({ key: 'local-fern-skin', version: '1.1.0', tarball: held, expectedIntegrity: sha512Integrity(held) });
      await repo.install({ manifestKey: 'local-fern-skin', version: '1.0.0', kind: 'add-on', source: 'upload', scopeKey: conn.id, connectionId: conn.id, document: skinManifest(), attachTo: [{ key: 'shop', hostInstall: appRow.row.id }] });
      server = await buildServer({ env: makeEnv({ ADMINIUM_DATA_DIR: dataDir, ADMINIUM_PUBLIC_ORIGIN: `https://${PUBLIC}`, ADMINIUM_PREVIEW_ORIGIN: `https://${PREVIEW}`, ...env }), logger: false, metaDb: meta, staticRoot: dist, surfaces });
      server.surfaceSettings?.invalidate();
      return { meta, live };
    }
    const get = (url: string, host: string, cookie?: string) => server!.inject({ method: 'GET', url, headers: { host, ...(cookie === undefined ? {} : { cookie }) } });
    const skinOf = async (host: string, cookie?: string) => {
      const res = await get('/apps/shop/customer/surface-config.json', host, cookie);
      expect(res.statusCode, res.body).toBe(200);
      return (res.json() as { skin?: { version: string; base: string } }).skin;
    };

    it('serves an installed skin nobody passed to no visitor, tells the operator once, and serves it once passed', async () => {
      const { meta, live } = await shop(REVIEW);
      expect(await skinOf(PUBLIC)).toBeUndefined();
      const reviews = server!.packageReviews;
      expect(await reviews.held('add-on', 'local-fern-skin', '1.0.0')).toMatchObject({ state: 'unreviewed' });
      expect(await reviews.sweep([{ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0' }])).toBe(1);
      expect(await reviews.sweep([{ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0' }])).toBe(0);
      const [row] = await packageReviewsRepo(meta).list();
      expect(row).toMatchObject({ source: 'installed', state: 'pending', sha512: sha512Integrity(live) });
      await reviews.verdict(row!.id, { verdict: 'pass', sha512: row!.sha512, reason: null }, REQUEST);
      const skin = await skinOf(PUBLIC);
      expect(skin?.version).toBe('1.0.0');
      expect((await get(`${skin!.base}skin.json`, PUBLIC)).statusCode).toBe(200);
      // Taken back: gone again from the shop.
      await reviews.verdict(row!.id, { verdict: 'refuse', sha512: row!.sha512, reason: 'Changed its mind.' }, REQUEST);
      expect(await skinOf(PUBLIC)).toBeUndefined();
      expect((await get(`${skin!.base}skin.json`, PUBLIC)).statusCode).toBe(404);
    });

    it('serves the same install as it always did with the switch off', async () => {
      await shop({});
      expect((await skinOf(PUBLIC))?.version).toBe('1.0.0');
    });

    /** The live 1.0.0 passed, 1.1.0 held and waiting, and the operator's preview ticket for it. */
    async function heldPreview(env: Record<string, string>) {
      const held = skinTarball('Kiln', '1.1.0');
      const { meta } = await shop(env, held);
      const reviews = server!.packageReviews;
      await reviews.sweep([{ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0' }]);
      const [live] = await packageReviewsRepo(meta).list();
      await reviews.verdict(live!.id, { verdict: 'pass', sha512: live!.sha512, reason: null }, REQUEST);
      const waiting = await reviews.recordUpload({ kind: 'add-on', key: 'local-fern-skin', version: '1.1.0', sha512: sha512Integrity(held), userId: null });
      const packages = operatorPackages({
        reviews,
        list: () => packageReviewsRepo(meta).list(),
        get: (id) => packageReviewsRepo(meta).get(id),
        manifestOf: async () => skinManifest('1.1.0'),
        customerMounts: async () => ['/apps/shop/customer/'],
        previewOrigin: () => `https://${PREVIEW}`,
      });
      return { reviews, waiting: waiting!, preview: await packages.preview(waiting!.id) };
    }

    it('opens a held version once, on the preview address only, for that shop only, while the live one stays', async () => {
      const { reviews, waiting, preview } = await heldPreview(REVIEW);
      expect(preview.open).toBe(`https://${PREVIEW}/_package-preview/${preview.ticket}`);
      expect(preview.pages).toEqual([`https://${PREVIEW}/apps/shop/customer/`]);

      // Not on the install's own address.
      expect((await get(`/_package-preview/${preview.ticket}`, PUBLIC)).statusCode).toBe(404);
      const opened = await get(`/_package-preview/${preview.ticket}`, PREVIEW);
      expect(opened.statusCode).toBe(303);
      expect(opened.headers.location).toBe('/apps/shop/customer/');
      const setCookie = String(opened.headers['set-cookie']);
      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('Path=/apps/shop/');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).not.toContain('Partitioned');
      const cookie = setCookie.split(';')[0]!;
      expect(cookie.startsWith(`${PREVIEW_COOKIE}=`)).toBe(true);
      // Once.
      expect((await get(`/_package-preview/${preview.ticket}`, PREVIEW)).statusCode).toBe(404);

      // The preview sees the held version; the shop's own address still serves the live one, cookie or not.
      const seen = await skinOf(PREVIEW, cookie);
      expect(seen?.version).toBe('1.1.0');
      const data = await get(`${seen!.base}skin.json`, PREVIEW, cookie);
      expect(data.statusCode).toBe(200);
      expect(data.json().name).toBe('Kiln');
      expect(data.headers['cache-control']).toBe('no-store');
      expect((await skinOf(PUBLIC, cookie))?.version).toBe('1.0.0');
      expect((await get(`${seen!.base}skin.json`, PUBLIC, cookie)).statusCode).toBe(404);
      expect((await skinOf(PREVIEW))?.version).toBe('1.0.0');

      // A verdict ends the preview.
      await reviews.verdict(waiting.id, { verdict: 'refuse', sha512: waiting.sha512, reason: 'No.' }, REQUEST);
      expect((await skinOf(PREVIEW, cookie))?.version).toBe('1.0.0');
      // With no operator origin, nobody else may frame it.
      expect(String((await get('/apps/shop/customer/', PREVIEW, cookie)).headers['content-security-policy'])).not.toContain(OPERATOR);
    });

    it('lets the operator’s admin page frame the held preview, and nothing else on the preview’s address', async () => {
      const { reviews, waiting, preview } = await heldPreview({ ...REVIEW, ADMINIUM_OPERATOR_ORIGIN: OPERATOR });
      // Spent inside the operator's frame, another site: only a SameSite=None (so Secure), partitioned cookie is kept there.
      const opened = await server!.inject({ method: 'GET', url: `/_package-preview/${preview.ticket}`, headers: { host: PREVIEW, 'sec-fetch-dest': 'iframe' } });
      expect(opened.statusCode).toBe(303);
      const setCookie = String(opened.headers['set-cookie']);
      expect(setCookie).toContain('HttpOnly; SameSite=None; Secure; Partitioned');
      expect(setCookie).toContain('Path=/apps/shop/');
      const cookie = setCookie.split(';')[0]!;
      const policyOf = async (url: string, host: string, withCookie?: string) => {
        const res = await get(url, host, withCookie);
        return { policy: String(res.headers['content-security-policy']), frameOptions: res.headers['x-frame-options'], status: res.statusCode };
      };

      const framed = await policyOf('/apps/shop/customer/', PREVIEW, cookie);
      expect(framed.status).toBe(200);
      expect(framed.policy).toMatch(/frame-ancestors 'self' https:\/\/shop\.example\.com https:\/\/operator\.example\.org(;|$)/);
      expect(framed.frameOptions).toBeUndefined();
      expect((await policyOf('/apps/shop/customer/basket', PREVIEW, cookie)).policy).toContain(OPERATOR);
      // Not without the cookie, not the staff side, not the Designer's preview, not the shop's own address.
      expect((await policyOf('/apps/shop/customer/', PREVIEW)).policy).not.toContain(OPERATOR);
      expect((await policyOf('/apps/shop/customer/', PREVIEW, `${PREVIEW_COOKIE}=not-a-preview`)).policy).not.toContain(OPERATOR);
      expect((await policyOf('/apps/shop/staff/', PREVIEW, cookie)).policy).not.toContain(OPERATOR);
      expect((await policyOf('/api/v1/system/info', PREVIEW, cookie)).policy).not.toContain(OPERATOR);
      const own = await policyOf('/apps/shop/customer/', PUBLIC, cookie);
      expect(own.policy).not.toContain(OPERATOR);
      expect(own.frameOptions).toBe('SAMEORIGIN');
      // A verdict ends the preview, and the frame with it.
      await reviews.verdict(waiting.id, { verdict: 'pass', sha512: waiting.sha512, reason: null }, REQUEST);
      expect((await policyOf('/apps/shop/customer/', PREVIEW, cookie)).policy).not.toContain(OPERATOR);
    });
  });
}

// ── the ticket's clock, the operator endpoint, the event, the archive ───────

describe('a catalogue add-on installed before downloads recorded their hash', () => {
  it('is served when its bytes are the release the catalogue publishes, and held with other bytes', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const dataDir = await mkdtemp(join(tmpdir(), 'package-review-catalogue-'));
    try {
      const store = createAddOnStore({ dataDir });
      const published = packageTarball({ 'manifest.json': JSON.stringify({ ...localManifest('holiday-calendars'), publisher: { id: 'adminium', name: 'Adminium' } }), 'dist/client.js': 'export {};' });
      await store.stage({ key: 'holiday-calendars', version: '1.0.0', tarball: published, expectedIntegrity: sha512Integrity(published) });
      // The feed the server last fetched, as a catalogue download is checked against: no trust recorded for these bytes.
      await store.writeCatalogCache({ format: MARKETPLACE_FORMAT, generatedAt: '2026-11-30T00:00:00Z', addOns: [{ key: 'holiday-calendars', version: '1.0.0', integrity: sha512Integrity(published) }] }, Date.now());
      const reviews = createPackageReviews({ meta, on: true, perDay: 10, stores: { 'add-on': store, app: store }, catalogue: publishedReleases(store) });
      expect(await reviews.held('add-on', 'holiday-calendars', '1.0.0')).toBeNull();
      expect(await packageReviewsRepo(meta).list()).toEqual([expect.objectContaining({ key: 'holiday-calendars', state: 'passed', source: 'catalogue', sha512: sha512Integrity(published) })]);
      // Never as trust for code that decides: only a verdict.
      expect(await (await import('@adminium/meta')).settingsRepo(meta).get('addOns.deciderTrust')).toEqual({});
      expect(await reviews.sweep([{ kind: 'add-on', key: 'holiday-calendars', version: '1.0.0' }])).toBe(0);

      // The same key and version with other bytes: not the catalogue's, held and told.
      const other = packageTarball({ 'manifest.json': JSON.stringify({ ...localManifest('holiday-calendars'), publisher: { id: 'adminium', name: 'Adminium' } }), 'dist/client.js': 'export const x = 1;' });
      await store.stage({ key: 'holiday-calendars', version: '1.0.0', tarball: other, expectedIntegrity: sha512Integrity(other) });
      reviews.forget();
      expect(await reviews.held('add-on', 'holiday-calendars', '1.0.0')).toMatchObject({ state: 'unreviewed' });
      expect(await reviews.sweep([{ kind: 'add-on', key: 'holiday-calendars', version: '1.0.0' }])).toBe(1);
    } finally {
      await rm(dataDir, { recursive: true, force: true });
      await meta.db.destroy();
    }
  });
});

describe('a kept copy of passed bytes', () => {
  it('is passed with them, and a copy of bytes nobody passed is not', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const dataDir = await mkdtemp(join(tmpdir(), 'package-review-copy-'));
    try {
      const store = createAddOnStore({ dataDir });
      const reviews = createPackageReviews({ meta, on: true, perDay: 10, stores: { 'add-on': store, app: store } });
      const passed = await reviews.recordUpload({ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', sha512: 'sha512-tree', userId: null });
      await packageReviewsRepo(meta).decide(passed!.id, { state: 'passed', reason: null });
      expect(await reviews.carryPass({ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', treeSha512: 'sha512-tree', copySha512: 'sha512-copy' })).toBe(true);
      expect((await packageReviewsRepo(meta).ofVersion('add-on', 'local-fern-skin', '1.0.0')).find((row) => row.sha512 === 'sha512-copy')).toMatchObject({ state: 'passed', source: 'installed' });
      // Bytes that are only waiting: their copy waits too.
      await reviews.recordUpload({ kind: 'add-on', key: 'local-kiln-skin', version: '1.0.0', sha512: 'sha512-waiting', userId: null });
      expect(await reviews.carryPass({ kind: 'add-on', key: 'local-kiln-skin', version: '1.0.0', treeSha512: 'sha512-waiting', copySha512: 'sha512-kiln-copy' })).toBe(false);
      expect((await packageReviewsRepo(meta).ofVersion('add-on', 'local-kiln-skin', '1.0.0')).map((row) => row.sha512)).toEqual(['sha512-waiting']);
      // Review off: nothing is written.
      const off = createPackageReviews({ meta, on: false, perDay: 10, stores: { 'add-on': store, app: store } });
      expect(await off.carryPass({ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', treeSha512: 'sha512-tree', copySha512: 'sha512-other' })).toBe(false);
    } finally {
      await rm(dataDir, { recursive: true, force: true });
      await meta.db.destroy();
    }
  });
});

describe('the preview ticket', () => {
  it('expires unopened, and its preview ends with its time', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const dataDir = await mkdtemp(join(tmpdir(), 'package-review-clock-'));
    try {
      const store = createAddOnStore({ dataDir });
      const tarball = skinTarball('Fern');
      await store.stage({ key: 'local-fern-skin', version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
      let at = 1_750_000_000_000;
      const reviews = createPackageReviews({ meta, on: true, perDay: 10, stores: { 'add-on': store, app: store }, now: () => at });
      const row = await reviews.recordUpload({ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', sha512: sha512Integrity(tarball), userId: null });
      const late = reviews.issueTicket(row!, 'shop', '/apps/shop/customer/');
      at += 5 * 60_000;
      expect(reviews.redeem(late.ticket)).toBeNull();
      const fresh = reviews.issueTicket(row!, 'shop', '/apps/shop/customer/');
      const opened = reviews.redeem(fresh.ticket);
      expect(opened?.session).toMatchObject({ appKey: 'shop', key: 'local-fern-skin', version: '1.0.0' });
      expect(reviews.redeem(fresh.ticket)).toBeNull();
      expect(await reviews.preview(opened!.token)).not.toBeNull();
      at += 15 * 60_000;
      expect(await reviews.preview(opened!.token)).toBeNull();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
      await meta.db.destroy();
    }
  });
});

describe('the operator endpoint\'s package routes', () => {
  it('lists, judges with the bytes and a reason, and says when there is nowhere to preview', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    const dataDir = await mkdtemp(join(tmpdir(), 'package-review-endpoint-'));
    const store = createAddOnStore({ dataDir });
    const tarball = skinTarball('Fern');
    await store.stage({ key: 'local-fern-skin', version: '1.0.0', tarball, expectedIntegrity: sha512Integrity(tarball) });
    const reviews = createPackageReviews({ meta, on: true, perDay: 10, stores: { 'add-on': store, app: store } });
    const row = await reviews.recordUpload({ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', sha512: sha512Integrity(tarball), userId: null });
    const logger = (await import('pino')).default({ level: 'silent' });
    const endpoint = await buildOperatorEndpoint({
      meta,
      token: TOKEN,
      holds: { publicPages: () => ({ hidden: false, reason: null, changedAt: null }) } as never,
      status: async () => ({}) as never,
      publicContent: async () => ({ at: 0, sides: [], sites: [], forms: [], pages: [], packages: [{ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', sha512: 'sha512-x', attachedTo: ['shop'], held: true, files: [], truncated: false }] }),
      reinstall: async () => ({ reinstalled: [], present: [], failed: [] }),
      packages: operatorPackages({ reviews, list: (state) => packageReviewsRepo(meta).list(state === undefined ? {} : { state }), get: (id) => packageReviewsRepo(meta).get(id), manifestOf: async () => skinManifest(), customerMounts: async () => ['/apps/shop/customer/'], previewOrigin: () => null }),
      logger,
    });
    const call = (method: 'GET' | 'POST', url: string, payload?: object) => endpoint.inject({ method, url: `/api/v1/operator${url}`, headers: { authorization: `Bearer ${TOKEN}` }, ...(payload === undefined ? {} : { payload }) });
    try {
      expect((await call('GET', '/packages?state=pending')).json().data).toEqual([expect.objectContaining({ id: row!.id, key: 'local-fern-skin', state: 'pending' })]);
      expect((await call('GET', '/public-content')).json().data.packages).toEqual([expect.objectContaining({ key: 'local-fern-skin', held: true, attachedTo: ['shop'] })]);
      expect((await call('POST', `/packages/${row!.id}/preview`)).json().error.details).toMatchObject({ reason: 'NO_PREVIEW_ORIGIN' });
      expect((await call('POST', `/packages/${row!.id}/verdict`, { verdict: 'refuse', sha512: row!.sha512 })).statusCode).toBe(422);
      const passed = await call('POST', `/packages/${row!.id}/verdict`, { verdict: 'pass', sha512: row!.sha512 });
      expect(passed.statusCode, passed.body).toBe(200);
      expect(passed.json().data).toMatchObject({ state: 'passed' });
      expect((await call('GET', '/packages?state=pending')).json().data).toEqual([]);
      expect((await call('POST', '/packages/pkr_01J8ME7Q2RZX4V9T6W3YB0KD5N/verdict', { verdict: 'pass', sha512: 'x' })).statusCode).toBe(404);
    } finally {
      await endpoint.close();
      await rm(dataDir, { recursive: true, force: true });
      await meta.db.destroy();
    }
  });
});

describe('the package.uploaded event', () => {
  it('is queued with the review id only, and its body is read when it is sent', async () => {
    const meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
    try {
      const events = createOperatorEvents({ meta, url: 'https://operator.example.test/events', token: TOKEN, surfaces: () => [], forms: null, packages: { contentOf: async (id) => ({ review: { id } }) } });
      events.packageUploaded('pkr_01J8ME7Q2RZX4V9T6W3YB0KD5N');
      await events.settled();
      const jobs = await meta.db.selectFrom('adminium_jobs').select(['kind', 'payload']).where('kind', '=', OPERATOR_EVENT_JOB_KIND).execute();
      expect(jobs).toHaveLength(1);
      const payload = typeof jobs[0]!.payload === 'string' ? JSON.parse(jobs[0]!.payload) : jobs[0]!.payload;
      expect(payload).toMatchObject({ type: 'package.uploaded', reviewId: 'pkr_01J8ME7Q2RZX4V9T6W3YB0KD5N' });
      await events.stop();
      expect(jobsRepo).toBeDefined();
    } finally {
      await meta.db.destroy();
    }
  });
});

describe('the public content the operator reads', () => {
  it('lists each skin attached to a customer side with its files, the text of its text files, and whether it is held', async () => {
    const files: Record<string, string> = { 'manifest.json': '{"key":"local-fern-skin"}', 'skin.json': '{"name":"Fern"}', 'img/hero.webp': 'RIFF' };
    const content = await buildPublicContent({
      surfaces: () => [],
      forms: null,
      packages: {
        list: async () => [{ kind: 'add-on', key: 'local-fern-skin', version: '1.0.0', sha512: 'sha512-x', attachedTo: ['shop'], held: true }],
        paths: async () => Object.keys(files),
        read: async (_kind, _key, _version, path) => Buffer.from(files[path]!),
      },
    });
    expect(content.packages).toHaveLength(1);
    const [pkg] = content.packages!;
    expect(pkg).toMatchObject({ key: 'local-fern-skin', held: true, attachedTo: ['shop'], truncated: false });
    expect(pkg!.files.find((file) => file.path === 'skin.json')?.text).toBe('{"name":"Fern"}');
    expect(pkg!.files.find((file) => file.path === 'img/hero.webp')).toMatchObject({ bytes: 4 });
    expect(pkg!.files.find((file) => file.path === 'img/hero.webp')?.text).toBeUndefined();
    // Without a source, the document is as it always was.
    expect((await buildPublicContent({ surfaces: () => [], forms: null })).packages).toBeUndefined();
  });
});

describe('archives', () => {
  it('never carry a verdict, so a restore holds every package again', () => {
    expect(NEVER_ARCHIVED_TABLES).toContain('adminium_package_reviews');
  });
});
