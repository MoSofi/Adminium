// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Domain attachment and the served customer config.
 *
 * The two invariance properties demands are tests here, not prose:
 *
 *  1. no request on a MAPPED host can reach the dashboard bundle outside the
 *     reserved set;
 *  2. no request on an UNMAPPED host behaves differently from before the wave
 *     — asserted by capturing responses before any mapping exists and
 *     re-issuing the same requests after one does.
 *
 * The staff-domain half uses the REAL login flow (cookie minted by
 * `POST /auth/login`), because the ordering it proves — auth hook populates
 * `request.user` before the serve hook's gate reads it — is exactly what a
 * stubbed principal would fake.
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { appTablesRepo, publicKeysRepo, publicScopesRepo, connectionsRepo, localesRepo, settingsRepo, translationsRepo } from '@adminium/meta';

import type { AdminiumServer } from '../src/app.js';
import { discoverSurfaces, type HostedSurface } from '../src/cli/surfaces-root.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { customerHostAllows, isHostReservedPath, pagesHostAllows, RESERVED_AUTH_PATHS } from '../src/plugins/surfaces.js';
import { generatePublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import type { DomainMapping } from '../src/surfaces/settings.js';
import { ADMIN_EMAIL, ADMIN_NAME, buildAuthApp, login, type AuthTestApp } from './auth-helpers.js';
import { makeEnv } from './helpers.js';

/** Who the staff config says is signed in: the test's admin, and their write token. */
/** Surface one as an install that never added another has it: what every config of these apps names. */
const MAIN_SURFACE_CONFIG = { id: 'main', name: null, audience: 'open', open: true, primary: null };
const SIGNED_IN = {
  user: { id: expect.any(String) as unknown as string, name: ADMIN_NAME, email: ADMIN_EMAIL },
  // The language they chose in Adminium, its direction, and their light or dark look.
  locale: 'en-US',
  dir: 'ltr',
  theme: 'system',
  csrfToken: expect.any(String) as unknown as string,
};

/** The server's clock when it answered: every config says it, so a page never trusts a wrong device clock. */
const NOW = { now: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) as unknown as string };

/** The server's own zone, which every staff config names, and its clock. */
const SERVER_CLOCK = {
  serverTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  // Whether maps are on and where from, as the dashboard's bootstrap says it. This build has no kit, so none is named.
  maps: { enabled: true, server: expect.stringMatching(/^https:\/\//) as unknown as string, routing: false },
  ...NOW,
};

/** The venue's clock and money for a connection made with no zone of its own: the host's, and no currency. */
const HOST_VENUE = { timezone: SERVER_CLOCK.serverTimezone, timezoneSource: 'host', currency: null, ...SERVER_CLOCK };

const DASH_HTML = '<!doctype html><html><body data-app="dashboard"></body></html>';
const STAFF_HTML = '<!doctype html><html><body data-app="clients-staff"></body></html>';
const CUSTOMER_HTML = '<!doctype html><html><body data-app="clients-customer"></body></html>';

const NAVIGATE = { 'sec-fetch-mode': 'navigate', accept: 'text/html' };
const CUSTOMER_HOST = 'shop.example.test';
const STAFF_HOST = 'staff.example.test';

let dist: string;
let surfacesDir: string;
let surfaces: HostedSurface[];
let t: AuthTestApp | undefined;

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'adminium-dash-'));
  await writeFile(join(dist, 'index.html'), DASH_HTML, 'utf8');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'assets', 'app.js'), 'export const dashboard = 1;', 'utf8');

  surfacesDir = await mkdtemp(join(tmpdir(), 'adminium-surfaces-'));
  const staff = join(surfacesDir, 'clients', 'staff');
  const customer = join(surfacesDir, 'clients', 'customer');
  await mkdir(staff, { recursive: true });
  await mkdir(join(customer, 'assets'), { recursive: true });
  await writeFile(join(staff, 'index.html'), STAFF_HTML, 'utf8');
  await writeFile(join(customer, 'index.html'), CUSTOMER_HTML, 'utf8');
  await writeFile(join(customer, 'robots.txt'), 'User-agent: *\n', 'utf8');
  await writeFile(join(customer, 'assets', 'customer.js'), 'export const c = 1;', 'utf8');
  surfaces = discoverSurfaces(surfacesDir);
});

afterAll(async () => {
  await rm(dist, { recursive: true, force: true });
  await rm(surfacesDir, { recursive: true, force: true });
});

afterEach(async () => {
  await t?.destroy();
  t = undefined;
});

async function build(): Promise<AuthTestApp> {
  t = await buildAuthApp({ staticRoot: dist, surfaces });
  return t;
}

/** Write the domain map directly and drop the cache, as the admin route does. */
async function setDomains(
  fixture: AuthTestApp,
  domains: Record<string, DomainMapping>,
): Promise<void> {
  await settingsRepo(fixture.meta).set('surfaces.domains', domains, { updatedBy: null });
  fixture.app.surfaceSettings?.invalidate();
}

const get = (app: AdminiumServer, url: string, host: string, headers: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url, headers: { host, ...headers } });

describe('isHostReservedPath — the D4 set, walked', () => {
  it('reserves the auth set, /api, /apps and the dashboard build directory', () => {
    for (const path of RESERVED_AUTH_PATHS) {
      expect(isHostReservedPath(path), path).toBe(true);
      expect(isHostReservedPath(`${path}/deeper`), `${path}/deeper`).toBe(true);
    }
    expect(isHostReservedPath('/api/v1/auth/login')).toBe(true);
    expect(isHostReservedPath('/apps/clients/customer/assets/x.js')).toBe(true);
    expect(isHostReservedPath('/assets/index-abc.js')).toBe(true);
    // Deliberately NOT reserved: the rest of the dashboard.
    for (const path of ['/', '/state', '/account', '/settings/team', '/p/invoices', '/loginx']) {
      expect(isHostReservedPath(path), path).toBe(false);
    }
  });
});

describe('the pay page on a mapped host', () => {
  it('keeps its own routes on staff and customer hosts alike', () => {
    for (const side of ['staff', 'customer'] as const) {
      expect(isHostReservedPath('/pay/abc123', side)).toBe(true);
      expect(isHostReservedPath('/pay/assets/pay-1.js', side)).toBe(true);
    }
    // `/p/` is the pages route, never the pay page.
    expect(isHostReservedPath('/payments', 'customer')).toBe(false);
  });

  it('lets a customer host serve the pay page and the payment webhook, and nothing else of the API', () => {
    expect(customerHostAllows('/pay/abc123', 'clients')).toBe(true);
    expect(customerHostAllows('/api/v1/payments/webhook/payments-stripe/live', 'clients')).toBe(true);
    expect(customerHostAllows('/api/v1/payments/setup', 'clients')).toBe(false);
  });
});

describe('mapped CUSTOMER host', () => {
  it('serves the surface at /, on deep paths, and for real files — the dashboard only inside the reserved set', async () => {
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });

    expect((await get(app, '/', CUSTOMER_HOST)).body).toContain('clients-customer');
    expect((await get(app, '/track/42', CUSTOMER_HOST, NAVIGATE)).body).toContain(
      'clients-customer',
    );
    // A real file under the surface root is the file, not the SPA fallback.
    expect((await get(app, '/robots.txt', CUSTOMER_HOST)).body).toContain('User-agent');
    // The bundle's absolute asset paths keep resolving — no rewrite, no rebuild.
    expect((await get(app, '/apps/clients/customer/assets/customer.js', CUSTOMER_HOST)).body).toContain(
      'const c',
    );
    // The dashboard shell is NOT reachable outside the reserved set …
    expect((await get(app, '/settings/team', CUSTOMER_HOST, NAVIGATE)).body).not.toContain(
      'data-app="dashboard"',
    );
    // FLIPPED ON PURPOSE: a customer's domain serves no part of
    // the admin panel — not its sign-in pages, not its bundle, not its API.
    for (const path of ['/login', '/login/code', '/otp', '/forgot', '/reset', '/account/confirm-person/admp_x', '/assets/app.js', '/ws']) {
      const res = await get(app, path, CUSTOMER_HOST, NAVIGATE);
      expect(res.statusCode, path).toBe(404);
      expect(res.body, path).not.toContain('data-app="dashboard"');
    }
    // A guest's page load gets the venue's plain "Page not found" (App Address
    // Pages, row 15), in the browser's language; a script's call, the envelope.
    const page = await get(app, '/login', CUSTOMER_HOST, NAVIGATE);
    expect(page.headers['content-type']).toContain('text/html');
    expect(page.body).toContain('Page not found');
    expect(page.body).not.toContain('Nothing is served at this address');
    const arabic = await get(app, '/login', CUSTOMER_HOST, { ...NAVIGATE, 'accept-language': 'ar-EG,ar;q=0.9' });
    expect(arabic.statusCode).toBe(404);
    expect(arabic.body).toMatch(/<html lang="ar[^"]*" dir="rtl">/);
    expect(arabic.body).not.toContain('Page not found');
    const scripted = await get(app, '/login', CUSTOMER_HOST, { accept: 'application/json' });
    expect(scripted.statusCode).toBe(404);
    expect(scripted.headers['content-type']).toContain('application/json');
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { host: CUSTOMER_HOST },
      payload: { email: 'ava@example.com', password: 'correct-horse-battery-staple' },
    });
    expect(login.statusCode).toBe(404);
    // The public API is the one part of /api it serves; another app's mount is not its own.
    expect((await get(app, '/api/v1/bootstrap', CUSTOMER_HOST)).statusCode).toBe(404);
    expect((await get(app, '/apps/other/customer/x.js', CUSTOMER_HOST)).statusCode).toBe(404);
    expect((await get(app, '/apps/clients/staff/', CUSTOMER_HOST)).statusCode).toBe(404);
    const publicApi = await get(app, '/api/v1/public/nope', CUSTOMER_HOST);
    expect(publicApi.statusCode).toBe(404);
    expect(publicApi.headers['content-type']).toContain('application/json');
    expect(publicApi.body).not.toContain('Nothing is served at this address');
  });

  it('answers a pay path it does not know with a plain 404, on a mapped host and the staff host alike', async () => {
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    for (const host of [CUSTOMER_HOST, 'localhost']) {
      for (const path of ['/pay', '/pay/x/y', '/pay/api/nope', '/pay/abc?x=1']) {
        const res = await get(app, path, host, NAVIGATE);
        expect(res.statusCode, `${host}${path}`).toBe(404);
        expect(res.body, `${host}${path}`).not.toContain('data-app=');
      }
    }
    // A path that only begins with the same letters is not the pay page's.
    expect((await get(app, '/payments', CUSTOMER_HOST, NAVIGATE)).body).toContain('clients-customer');
  });

  it('a non-GET verb keeps its normal meaning on a mapped host', async () => {
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    const res = await app.inject({ method: 'POST', url: '/', headers: { host: CUSTOMER_HOST } });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/json');
  });

  it('matches the host port-insensitively and case-insensitively', async () => {
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    expect((await get(app, '/', `${CUSTOMER_HOST}:443`)).body).toContain('clients-customer');
    expect((await get(app, '/', 'Shop.Example.Test')).body).toContain('clients-customer');
    // A DIFFERENT explicit port is a different host — no accidental widening.
    expect((await get(app, '/', `${CUSTOMER_HOST}:8443`)).body).toContain('data-app="dashboard"');
  });

  it('a mapping to a surface this server does not serve answers 503, never the dashboard', async () => {
    // FLIPPED ON PURPOSE: it used to fall back to the dashboard,
    // which put the admin panel on a shop's own domain.
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'ghost', side: 'customer' } });
    const res = await get(app, '/', CUSTOMER_HOST);
    expect(res.statusCode).toBe(503);
    expect(res.body).not.toContain('data-app="dashboard"');
    expect(res.json().error.code).toBe('SURFACE_UNAVAILABLE');
  });
});

describe('the address of an uninstalled app', () => {
  it('answers 503 — never the admin panel', async () => {
    const { app } = await build();
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    // Uninstall takes the mapping away; the shop's DNS still points here.
    const { forgetAppSurfaceSettings } = await import('../src/surfaces/settings.js');
    expect((await forgetAppSurfaceSettings(t!.meta, { key: 'clients', slug: '' }, null)).removedHosts).toEqual([CUSTOMER_HOST]);
    app.surfaceSettings?.invalidate();
    const page = await get(app, '/', CUSTOMER_HOST, NAVIGATE);
    expect(page.statusCode).toBe(503);
    expect(page.body).not.toContain('data-app="dashboard"');
    expect((await get(app, '/login', CUSTOMER_HOST, NAVIGATE)).statusCode).toBe(503);
    // An address nobody ever mapped is the dashboard, as before.
    expect((await get(app, '/login', 'elsewhere.test', NAVIGATE)).body).toContain('data-app="dashboard"');
  });
});

describe('mapped STAFF host — sign-in on the mapped host', () => {
  it('gates anonymously, then serves with the cookie minted ON that host', async () => {
    const { app } = await build();
    await setDomains(t!, { [STAFF_HOST]: { appKey: 'clients', side: 'staff' } });

    // Anonymous document navigation → the dashboard login, on this host.
    const anon = await get(app, '/schedule', STAFF_HOST, NAVIGATE);
    expect(anon.statusCode).toBe(302);
    expect(anon.headers['location']).toBe('/login?next=%2Fschedule');
    expect((await get(app, '/login?next=%2Fschedule', STAFF_HOST, NAVIGATE)).body).toContain(
      'data-app="dashboard"',
    );
    // A bare /login on the till's address carries next=/, so signing in lands
    // back on the till with a full load, not on a dashboard route.
    const bare = await get(app, '/login', STAFF_HOST, NAVIGATE);
    expect(bare.statusCode).toBe(302);
    expect(bare.headers['location']).toBe('/login?next=%2F');
    // The dashboard's WebSocket path is the dashboard's, not the surface's.
    expect((await get(app, '/ws', STAFF_HOST, NAVIGATE)).body).not.toContain('clients-staff');

    // An anonymous fetch gets the coded envelope, not a redirect.
    const fetchRes = await get(app, '/schedule', STAFF_HOST, {
      accept: '*/*',
      'sec-fetch-mode': 'cors',
    });
    expect(fetchRes.statusCode).toBe(401);

    // POST /api/v1/auth/login on the mapped host (the /api/* pass-through)
    // mints the session; the same cookie then opens the surface.
    const { res: loginRes, cookie } = await (async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { host: STAFF_HOST },
        payload: { email: 'ava@example.com', password: 'correct-horse-battery-staple' },
      });
      const pair = (Array.isArray(res.headers['set-cookie'])
        ? res.headers['set-cookie']
        : [res.headers['set-cookie'] ?? '']
      )
        .map((header) => String(header).split(';')[0] ?? '')
        .find((p) => p.startsWith('adminium_session='));
      return { res, cookie: pair ?? '' };
    })();
    expect(loginRes.statusCode).toBe(200);
    expect(cookie).not.toBe('');

    const authed = await get(app, '/schedule', STAFF_HOST, { ...NAVIGATE, cookie });
    expect(authed.statusCode).toBe(200);
    expect(authed.body).toContain('clients-staff');
    expect((await get(app, '/', STAFF_HOST, { ...NAVIGATE, cookie })).body).toContain(
      'clients-staff',
    );
  });
});

describe('unmapped hosts are byte-identical before and after a mapping exists', () => {
  it('captures responses with no mappings, adds one, and re-issues them', async () => {
    const { app } = await build();
    const PROBES: Array<[string, Record<string, string>]> = [
      ['/', {}],
      ['/settings/team', NAVIGATE],
      ['/apps/clients/customer/', {}],
      ['/login', NAVIGATE],
      ['/api/v1/nope', {}],
    ];
    // The request id is per-request by design; identical modulo that.
    const scrub = (body: string) => body.replace(/req_[0-9a-f]{8}/g, 'req_x');
    const before = [];
    for (const [url, headers] of PROBES) {
      const res = await get(app, url, 'admin.example.test', headers);
      before.push([res.statusCode, scrub(res.body)]);
    }
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    const after = [];
    for (const [url, headers] of PROBES) {
      const res = await get(app, url, 'admin.example.test', headers);
      after.push([res.statusCode, scrub(res.body)]);
    }
    expect(after).toEqual(before);
  });
});

describe('surface-config.json', () => {
  const CONFIG_URL = '/apps/clients/customer/surface-config.json';

  async function seedBoundKey(fixture: AuthTestApp, at: number, revoked = false) {
    const env = makeEnv();
    const crypto = dsnCryptoFromSecret(env.ADMINIUM_SECRET);
    const conn = await connectionsRepo(fixture.meta, crypto).create({
      name: 'src',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/prod',
      dataDsn: 'postgres://rw:s@db/prod',
    });
    const scope = await publicScopesRepo(fixture.meta).create(
      {
        connectionId: conn.id,
        side: 'customer',
        name: 'portal',
        timezone: 'Europe/London',
        document: JSON.stringify({ version: 1 }),
      },
      at,
    );
    const generated = generatePublishableKey();
    const key = await publicKeysRepo(fixture.meta).create(
      {
        name: 'portal key',
        prefix: generated.prefix,
        tokenHash: generated.tokenHash,
        tokenEncrypted: sealPublishableKey(crypto, generated.token),
        scopeId: scope.id,
        side: 'customer',
        appKey: 'clients',
      },
      at,
    );
    if (revoked) await publicKeysRepo(fixture.meta).revoke(key.id, at + 1);
    return { scope, key, token: generated.token, crypto };
  }

  it('404s with the coded envelope while nothing is bound', async () => {
    const { app } = await build();
    const res = await app.inject({ method: 'GET', url: CONFIG_URL });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
  });

  it('serves the newest live bound key, uncached, and falls back when it is revoked', async () => {
    const { app } = await build();
    const older = await seedBoundKey(t!, 1_000);
    const newer = await (async () => {
      const generated = generatePublishableKey();
      const key = await publicKeysRepo(t!.meta).create(
        {
          name: 'replacement',
          prefix: generated.prefix,
          tokenHash: generated.tokenHash,
          tokenEncrypted: sealPublishableKey(older.crypto, generated.token),
          scopeId: older.scope.id,
          side: 'customer',
          appKey: 'clients',
        },
        2_000,
      );
      return { key, token: generated.token };
    })();

    const res = await app.inject({ method: 'GET', url: CONFIG_URL });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toEqual({ baseUrl: '', surface: MAIN_SURFACE_CONFIG, publishableKey: newer.token, appName: null, ...NOW });

    // Rotation-by-revocation: the older live key takes over on the next load —
    // zero rebuilds, which is the whole point of serving this (criterion 9).
    await publicKeysRepo(t!.meta).revoke(newer.key.id);
    expect((await app.inject({ method: 'GET', url: CONFIG_URL })).json()).toEqual({
      baseUrl: '',
      surface: MAIN_SURFACE_CONFIG,
      publishableKey: older.token,
      appName: null,
      ...NOW,
    });
  });

  it('answers on a mapped host through the /apps pass-through', async () => {
    const { app } = await build();
    const seeded = await seedBoundKey(t!, 3_000);
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    const res = await get(app, CONFIG_URL, CUSTOMER_HOST);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ baseUrl: '', surface: { ...MAIN_SURFACE_CONFIG, primary: CUSTOMER_HOST }, publishableKey: seeded.token, appName: null, ...NOW });
  });

  it('the staff variant carries NO key — that half is still customer-only', async () => {
    /*
     * This asserted that no staff variant existed AT ALL, which was true while
     * the document's only job was to carry a publishable key. It now also
     * answers "which connection does this app read", a question the staff side
     * had no way to answer and was guessing at.
     *
     * The invariant that mattered is unchanged and still asserted: whatever the
     * staff document grows, a key is never in it.
     */
    const { app } = await build();
    await seedBoundKey(t!, 4_000);
    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.body).not.toContain('adm_pub_');
    expect(res.json()).toEqual({ connectionId: null, appName: null, ...SIGNED_IN, ...SERVER_CLOCK });
  });

  it("falls back to the connection the app was INSTALLED into", async () => {
    const { app } = await build();
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const installedInto = await connectionsRepo(t!.meta, crypto).create({
      name: 'cafe',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/cafe',
    });
    // Installed from Studio: the row remembers the database; no placement was ever saved.
    await t!.meta.db
      .insertInto('adminium_manifests')
      .values({
        id: 'mft_clients',
        manifestKey: 'clients',
        version: '1.0.0',
        source: 'file',
        manifest: '{}',
        licenseKeyEncrypted: null,
        connectionId: installedInto.id,
        status: 'installed',
        kind: 'app',
        packageIntegrity: null,
        packageFileId: null,
        installedBy: null,
        installedAt: 0,
        updatedAt: 0,
      } as never)
      .execute();
    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    // The install the plain mount's grant names, which the screens send back on every call.
    expect(res.json()).toEqual({ connectionId: installedInto.id, installId: 'mft_clients', slug: '', appName: null, ...SIGNED_IN, ...HOST_VENUE });

    // Once the install records its tables under real names, the app is told them.
    await appTablesRepo(t!.meta).record({
      appKey: 'clients',
      manifestId: 'mft_clients',
      connectionId: installedInto.id,
      ref: 'invoices',
      tableName: 'clients_invoices',
      owned: true,
      state: 'created',
    });
    const named = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(named.json()).toEqual({ connectionId: installedInto.id, installId: 'mft_clients', slug: '', appName: null, tables: { invoices: 'clients_invoices' }, ...SIGNED_IN, ...HOST_VENUE });
  });

  it('serves an INSTANCE its own connection, at /apps/<key>/<slug>/<side>/', async () => {
    /*
     * The same app over a second database. One bundle, two mounts, two answers
     * — which is the whole reason instances are a setting and not a second
     * build.
     */
    const { app } = await build();
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const root = await connectionsRepo(t!.meta, crypto).create({
      name: 'root db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/root',
    });
    const berlin = await connectionsRepo(t!.meta, crypto).create({
      name: 'berlin db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/berlin',
    });
    await settingsRepo(t!.meta).set('surfaces.apps', {
      clients: { connectionId: root.id, instances: [{ slug: 'berlin', connectionId: berlin.id }] },
    });
    t!.app.surfaceSettings?.invalidate();
    const { cookie } = await login(app);

    const rootRes = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(rootRes.json()).toEqual({ connectionId: root.id, appName: null, ...SIGNED_IN, ...HOST_VENUE });

    const instRes = await app.inject({
      method: 'GET',
      url: '/apps/clients/berlin/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(instRes.json()).toEqual({ connectionId: berlin.id, appName: null, ...SIGNED_IN, ...HOST_VENUE });

    // The instance serves the app itself, from the SAME bundle on disk.
    const page = await app.inject({
      method: 'GET',
      url: '/apps/clients/berlin/staff/invoices',
      headers: { cookie: cookie ?? '', ...NAVIGATE },
    });
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('clients-staff');
  });

  it('a mapped host serves its INSTANCE config at the root', async () => {
    /*
     * A mapped domain serves the app at `/`, and the bundle never sees the
     * domain map — so the root document is the only thing that can tell it
     * which database this host is for. Without this the host would render the
     * app and read the app's OWN connection, which is the wrong business.
     */
    const { app } = await build();
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const berlin = await connectionsRepo(t!.meta, crypto).create({
      name: 'berlin db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/berlin',
    });
    await settingsRepo(t!.meta).set('surfaces.apps', {
      clients: { instances: [{ slug: 'berlin', connectionId: berlin.id }] },
    });
    await setDomains(t!, {
      'berlin.example.test': { appKey: 'clients', side: 'staff', instance: 'berlin' },
    });
    const { cookie } = await login(app);

    const res = await app.inject({
      method: 'GET',
      url: '/surface-config.json',
      headers: { host: 'berlin.example.test', cookie: cookie ?? '' },
    });
    expect(res.json()).toEqual({ connectionId: berlin.id, appName: null, ...SIGNED_IN, ...HOST_VENUE });
  });

  it('an UNMAPPED-to-instance host keeps serving the app\'s own connection', async () => {
    const { app } = await build();
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const own = await connectionsRepo(t!.meta, crypto).create({
      name: 'own db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/own',
    });
    await settingsRepo(t!.meta).set('surfaces.apps', { clients: { connectionId: own.id } });
    await setDomains(t!, { 'plain.example.test': { appKey: 'clients', side: 'staff' } });
    const { cookie } = await login(app);

    const res = await app.inject({
      method: 'GET',
      url: '/surface-config.json',
      headers: { host: 'plain.example.test', cookie: cookie ?? '' },
    });
    expect(res.json()).toEqual({ connectionId: own.id, appName: null, ...SIGNED_IN, ...HOST_VENUE });
  });

  it('serves a CUSTOMER instance the key bound to its own connection', async () => {
    /*
     * The customer half never names a connection — it names a key, and the key
     * names a scope, and the scope names the connection. So an instance is
     * served by narrowing that same lookup from "this app" to "this app on this
     * database", and two instances hand out two different keys.
     */
    const { app } = await build();
    await seedBoundKey(t!, 4_000);
    const rootKey = await publicKeysRepo(t!.meta).newestLiveByApp('clients', 'customer');
    const rootScope = await publicScopesRepo(t!.meta).findById(rootKey!.scopeId);

    // A second business: its own connection, scope and key, same app.
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const other = await connectionsRepo(t!.meta, crypto).create({
      name: 'berlin db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/berlin',
    });
    const otherScope = await publicScopesRepo(t!.meta).create(
      {
        connectionId: other.id,
        side: 'customer',
        name: 'berlin portal',
        timezone: 'Europe/Berlin',
        document: JSON.stringify({ version: 1 }),
      },
      3_000,
    );
    const token = generatePublishableKey();
    await publicKeysRepo(t!.meta).create(
      {
        name: 'berlin key',
        prefix: token.prefix,
        tokenHash: token.tokenHash,
        tokenEncrypted: sealPublishableKey(crypto, token.token),
        scopeId: otherScope.id,
        side: 'customer',
        appKey: 'clients',
      },
      3_500,
    );

    await settingsRepo(t!.meta).set('surfaces.apps', {
      clients: { instances: [{ slug: 'berlin', connectionId: other.id }] },
    });
    t!.app.surfaceSettings?.invalidate();

    const root = await app.inject({
      method: 'GET',
      url: '/apps/clients/customer/surface-config.json',
    });
    const inst = await app.inject({
      method: 'GET',
      url: '/apps/clients/berlin/customer/surface-config.json',
    });
    expect(root.statusCode).toBe(200);
    expect(inst.statusCode).toBe(200);
    // Two mounts, two businesses, two keys — never the same one twice.
    /*
     * The berlin key is OLDER than the root one on purpose. "Newest key for
     * this app" would therefore return the ROOT key for both mounts, and the
     * test would pass while proving nothing. Selecting on the CONNECTION is the
     * only thing that can pick the older key here.
     */
    expect(inst.json().publishableKey).toBe(token.token);
    expect(inst.json().publishableKey).not.toBe(root.json().publishableKey);
    expect(rootScope!.connectionId).not.toBe(other.id);
  });

  it('404s a customer instance with no key bound to its connection', async () => {
    // Silence would be worse: the app would fall to its not-connected screen
    // with no hint that the instance exists but has never been given a key.
    const { app } = await build();
    const crypto = dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET);
    const other = await connectionsRepo(t!.meta, crypto).create({
      name: 'keyless db',
      engine: 'postgres',
      introspectDsn: 'postgres://ro:s@db/keyless',
    });
    await settingsRepo(t!.meta).set('surfaces.apps', {
      clients: { instances: [{ slug: 'keyless', connectionId: other.id }] },
    });
    t!.app.surfaceSettings?.invalidate();
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/keyless/customer/surface-config.json',
    });
    expect(res.statusCode).toBe(404);
  });

  it('an unknown slug is a normal 404, not somebody else\'s database', async () => {
    // Falling through to the dashboard is the safe direction: inventing a mount
    // for an unrecognised slug is how one app ends up serving another's data.
    const { app } = await build();
    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/nosuch/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    // HTML from the dashboard's own fallback — never a config document.
    expect(res.body).not.toContain('connectionId');
  });

  it('serves the bound connection to the staff surface once one is set', async () => {
    // The end of the chain: what Studio stores is what the app reads at boot.
    const { app } = await build();
    const conn = await connectionsRepo(
      t!.meta,
      dsnCryptoFromSecret(makeEnv().ADMINIUM_SECRET),
    ).create({ name: 'clients db', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/c' });
    await settingsRepo(t!.meta).set('surfaces.apps', { clients: { connectionId: conn.id } });
    t!.app.surfaceSettings?.invalidate();

    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(res.json()).toEqual({ connectionId: conn.id, appName: null, ...SIGNED_IN, ...HOST_VENUE });
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it("serves the operator's name for the app, at the plain /apps mount", async () => {
    /*
     * THE MOUNT ALMOST EVERY INSTALL USES, and the one a second copy of this
     * document used to skip. The instance and mapped-host paths built their
     * config through `configFor`; this one had its own implementation, so it
     * would have served the app's old name while the other two served the new
     * one — the same surface disagreeing with itself depending on the URL.
     *
     * Asserted on the plain mount deliberately: the other two already have
     * coverage above, and this is the path that was wrong.
     */
    const { app } = await build();
    await settingsRepo(t!.meta).set('surfaces.apps', { clients: { name: 'Acme Client Hub' } });
    t!.app.surfaceSettings?.invalidate();

    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(res.json()).toEqual({ connectionId: null, appName: 'Acme Client Hub', ...SIGNED_IN, ...SERVER_CLOCK });
  });

  it('serves a null name when the operator has set none', async () => {
    // Null is the instruction "keep the name you were built with". Nothing
    // echoes the app's own label back at it: the app already has that, and a
    // stored copy would outrank a newer bundle's name after an upgrade.
    const { app } = await build();
    const { cookie } = await login(app);
    const res = await app.inject({
      method: 'GET',
      url: '/apps/clients/staff/surface-config.json',
      headers: { cookie: cookie ?? '' },
    });
    expect(res.json().appName).toBeNull();
  });
});

describe('pagesHostAllows — what a host mapped to the add-on pages serves', () => {
  it('serves the pages and the doors they lead to, and nothing else', () => {
    for (const path of ['/x', '/x/forms/newsletter', '/x/forms/api/newsletter/answers', '/x/embed.js', '/x/assets/x-1.js', '/m/u/abc', '/m/l/abc', '/pay', '/pay/AAA', '/pay/api/AAA', '/api/v1/payments/webhook/stripe', '/api/v1/email/notices/postmark']) {
      expect(pagesHostAllows(path), path).toBe(true);
    }
    for (const path of ['/', '/login', '/otp', '/forgot', '/reset', '/assets/index.js', '/ws', '/apps/clients/customer/', '/apps', '/api/v1/auth/login', '/api/v1/public/challenge', '/api/v1/bootstrap', '/studio', '/surface-config.json', '/m', '/xforms', '/payments']) {
      expect(pagesHostAllows(path), path).toBe(false);
    }
  });
});

describe('the words people changed for an app, read by its sides', () => {
  const WORDS = [
    { scope: 'app:clients', locale: 'de_DE', namespace: 'customer', key: 'cart.title', value: 'Ihr Korb' },
    { scope: 'app:clients', locale: 'de_DE', namespace: 'customer', key: 'cart.empty', value: 'Noch leer (Entwurf)', origin: 'ai' as const },
    { scope: 'app:clients', locale: 'de_DE', namespace: 'shared', key: 'save', value: 'Sichern' },
    { scope: 'app:clients', locale: 'de_DE', namespace: 'staff', key: 'desk.title', value: 'Tresen' },
  ];

  it('names no folder while nothing was changed, and answers an empty map', async () => {
    const { app } = await build();
    const { cookie } = await login(app);
    const config = await app.inject({ method: 'GET', url: '/apps/clients/staff/surface-config.json', headers: { cookie: cookie ?? '' } });
    expect(config.json()).not.toHaveProperty('translations');
    const empty = await app.inject({ method: 'GET', url: '/apps/clients/customer/_words/customer/de-DE.json' });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toEqual({});
  });

  it("serves a customer side only a customer's parts and no AI draft, and a staff side its own parts", async () => {
    const { app } = await build();
    await translationsRepo(t!.meta).upsertMany(WORDS);
    const { cookie } = await login(app);
    const staffConfig = (await app.inject({ method: 'GET', url: '/apps/clients/staff/surface-config.json', headers: { cookie: cookie ?? '' } })).json() as { translations: { v: number; base: string } };
    expect(staffConfig.translations).toEqual({ v: expect.any(Number), base: '/apps/clients/staff/_words/' });
    const v = staffConfig.translations.v;
    expect(v).toBeGreaterThan(0);

    const customer = await app.inject({ method: 'GET', url: `/apps/clients/customer/_words/customer/de-DE.json?v=${v}` });
    expect(customer.statusCode).toBe(200);
    expect(customer.json()).toEqual({ 'cart.title': 'Ihr Korb' });
    // Kept for good under the version the config names; asked without it, checked every time.
    expect(customer.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect((await app.inject({ method: 'GET', url: '/apps/clients/customer/_words/customer/de-DE.json' })).headers['cache-control']).toBe('no-cache');
    expect((await app.inject({ method: 'GET', url: '/apps/clients/customer/_words/shared/de-DE.json' })).json()).toEqual({ save: 'Sichern' });
    // A staff part is never a customer's, nor is a name the folder does not hold.
    for (const url of ['/apps/clients/customer/_words/staff/de-DE.json', '/apps/clients/customer/_words/manifest/de-DE.json', '/apps/clients/customer/_words/customer/../staff.json', '/apps/clients/customer/_words/customer/de-DE.txt']) {
      expect((await app.inject({ method: 'GET', url })).statusCode, url).toBe(404);
    }

    // The staff side: behind its sign-in, with the staff part and the AI draft a person can still review.
    const anonymous = await app.inject({ method: 'GET', url: '/apps/clients/staff/_words/staff/de-DE.json' });
    expect(anonymous.statusCode).not.toBe(200);
    const staff = await app.inject({ method: 'GET', url: `/apps/clients/staff/_words/staff/de-DE.json?v=${v}`, headers: { cookie: cookie ?? '' } });
    expect(staff.json()).toEqual({ 'desk.title': 'Tresen' });
    expect(staff.headers['cache-control']).toBe('private, max-age=31536000, immutable');
  });

  it('answers at the root of a host mapped to a side, and names that folder in its config', async () => {
    const { app } = await build();
    await translationsRepo(t!.meta).upsertMany(WORDS);
    await setDomains(t!, { [CUSTOMER_HOST]: { appKey: 'clients', side: 'customer' } });
    const mapped = await get(app, '/_words/customer/de-DE.json', CUSTOMER_HOST);
    expect(mapped.statusCode).toBe(200);
    expect(mapped.json()).toEqual({ 'cart.title': 'Ihr Korb' });
    expect((await get(app, '/_words/staff/de-DE.json', CUSTOMER_HOST)).statusCode).toBe(404);
  });

  it("serves both sides the legal kit's words written in a new language, one set for every app", async () => {
    const { app } = await build();
    const { cookie } = await login(app);
    const staffConfig = async () => (await app.inject({ method: 'GET', url: '/apps/clients/staff/surface-config.json', headers: { cookie: cookie ?? '' } })).json() as { translations?: { v: number } };
    expect(await staffConfig()).not.toHaveProperty('translations');
    await translationsRepo(t!.meta).upsert({ scope: 'kit:legal', locale: 'pl_PL', namespace: 'shared', key: 'email.receipt.subject', value: 'Otrzymaliśmy odstąpienie' });
    // The app's own words never changed, yet its sides now have words to read.
    const v = (await staffConfig()).translations?.v;
    expect(v).toBeGreaterThan(0);
    const customer = await app.inject({ method: 'GET', url: `/apps/clients/customer/_words/legal/pl-PL.json?v=${String(v)}` });
    expect(customer.json()).toEqual({ 'email.receipt.subject': 'Otrzymaliśmy odstąpienie' });
    expect(customer.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    const staff = await app.inject({ method: 'GET', url: '/apps/clients/staff/_words/legal/pl-PL.json', headers: { cookie: cookie ?? '' } });
    expect(staff.json()).toEqual({ 'email.receipt.subject': 'Otrzymaliśmy odstąpienie' });
    // An app's own change moves the version as well.
    await translationsRepo(t!.meta).upsert({ scope: 'app:clients', locale: 'de_DE', namespace: 'shared', key: 'save', value: 'Sichern' });
    expect((await staffConfig()).translations?.v).toBeGreaterThan(v!);
  });

  it("names this server's languages once they differ from the shipped eight", async () => {
    const { app } = await build();
    const { cookie } = await login(app);
    const staffConfig = async () => (await app.inject({ method: 'GET', url: '/apps/clients/staff/surface-config.json', headers: { cookie: cookie ?? '' } })).json() as { languages?: { tag: string; name: string; dir: string; plurals: string[] }[] };
    expect(await staffConfig()).not.toHaveProperty('languages');
    await localesRepo(t!.meta).upsertCustom('sw_KE', { english: 'Swahili', native: 'Kiswahili', dir: 'ltr', fontHint: 'latin', intlTag: 'sw', pluralCategories: ['one', 'other'] });
    const languages = (await staffConfig()).languages;
    expect(languages).toHaveLength(9);
    expect(languages).toContainEqual({ tag: 'sw-KE', name: 'Kiswahili', dir: 'ltr', plurals: ['one', 'other'] });
    expect(languages).toContainEqual({ tag: 'ar-EG', name: 'العربية (مصر)', dir: 'rtl', plurals: ['zero', 'one', 'two', 'few', 'many', 'other'] });
  });
});
