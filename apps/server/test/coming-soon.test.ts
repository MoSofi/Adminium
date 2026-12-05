// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Coming soon (84-T22), over the wire, on every engine this run can reach.
 *
 * What it holds: Studio puts a customer address in one of three states and
 * reads it back (closed and coming soon at once is refused; a save that does
 * not name `soon` keeps it); while coming soon every public door of the
 * address answers the engine's page to a browser and a 404
 * `SURFACE_COMING_SOON` to anything else, on its own host, under `/apps/…`,
 * its pay pages and the public API from another host, while the payment
 * webhooks, the mail door and the legal texts stay open; its legal notice and
 * privacy pages are drawn by the engine; a surface that is not coming soon
 * on the same install is untouched; the operator's hold wins; a staff preview
 * ticket opens the site on that one host only, with the bar, until sign-out
 * or the grant is gone; a forged cookie, a cookie of another address or of
 * another host, and a ticket spent twice open nothing; uninstall forgets it.
 */
import { payableProfilesRepo, permissionsRepo, rolesRepo, settingsRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { linkSealFromSecret, mintLink } from '../src/payments/links.js';
import { PREVIEW_COOKIE } from '../src/surfaces/coming-soon.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { TEST_SECRET } from './helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };

function shopManifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([
      { ref: 'products', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'notices', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
    ]),
    publicAccess: [
      { table: 'products', methods: ['GET'], select: ['id', 'title'] },
      { table: 'notices', methods: ['GET'], select: ['id', 'title'], everySurface: true },
    ],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
  };
}

const PAGE = { accept: 'text/html', 'sec-fetch-mode': 'navigate' };

describe.each(LEGS)('coming soon — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let desk = '';
  let clerk = '';
  let clerkId = '';
  let clerkRole = '';

  const app = () => served.composed.app;
  const staff = (method: 'GET' | 'POST' | 'PUT', url: string, cookie: string, payload?: Record<string, unknown>) =>
    app().inject({ method, url: `/api/v1${url}`, headers: { cookie }, ...(payload === undefined ? {} : { payload }) });
  const page = (url: string, host: string, extra: Record<string, string> = {}) => app().inject({ method: 'GET', url, headers: { host, ...PAGE, ...extra } });
  const surfaces = () => staff('GET', '/surfaces/studio/customer-surfaces', desk);
  const save = (list: Record<string, unknown>[]) => staff('PUT', '/surfaces/studio/customer-surfaces', desk, { surfaces: list });
  const soonEverywhere = (message: string | null = 'Our doors open in spring.') =>
    save([
      { id: 'main', soon: { message, opensOn: '2027-03-01' } },
      { id: 'trade', name: 'Trade' },
    ]);
  /** A preview: the ticket's address, spent on its host; the cookie it sets. */
  const preview = async (cookie: string, surface = 'main') => {
    const res = await staff('POST', `/surfaces/studio/customer-surfaces/${surface}/preview`, cookie);
    expect(res.statusCode, res.body).toBe(200);
    const url = new URL((res.json() as { url: string }).url);
    const spent = await app().inject({ method: 'GET', url: url.pathname, headers: { host: url.host, ...PAGE } });
    expect(spent.statusCode, spent.body).toBe(303);
    const set = String(spent.headers['set-cookie']);
    return { url, spent, set, cookie: /adminium_preview=([^;]+)/.exec(set)![1]! };
  };

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shopManifest(), undefined, {
      'customer/index.html': '<!doctype html><html><head><title>Shop</title></head><body data-side="customer"><div id="root"></div></body></html>',
    });
    const made = h.reply['publicAccess'] as { keyId: string };
    await h.rows(`insert into ${h.real('products')} (title) values ('Mug')`);
    await h.rows(`insert into ${h.real('notices')} (title) values ('Notice')`);
    const settings = settingsRepo(h.meta);
    await settings.set('surfaces.apps', { studio: { customerSurfaces: [{ id: 'trade', name: 'Trade' }] } });
    await settings.set('surfaces.domains', {
      'shop.example': { appKey: 'studio', side: 'customer' },
      'trade.example': { appKey: 'studio', side: 'customer', surface: 'trade' },
    });
    served = await servePublic(h, made.keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const deskUser = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(deskUser.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    desk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
    // A clerk who may open the app's staff screens, and nothing else.
    const role = await rolesRepo(h.meta).create({ slug: 'shop-clerk', name: 'Shop clerk' });
    clerkRole = role.id;
    await permissionsRepo(h.meta).grant(role.id, 'app', 'studio', { staff: true } as never);
    const clerkUser = await usersRepo(h.meta).create({ email: 'clerk@studio.dev', name: 'Clerk', passwordHash: await adminPasswordHash() });
    clerkId = clerkUser.id;
    await rolesRepo(h.meta).assignToUser(clerkUser.id, role.id);
    clerk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'clerk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
    // The legal notice and privacy texts, published for the install.
    expect((await staff('PUT', '/legal/apps/studio/identity', desk, { name: 'Birch Row Pottery', address: 'Mill Lane 4\n12345 Brook', email: 'hello@birch.example' })).statusCode).toBe(200);
    expect((await staff('PUT', '/legal/apps/studio/drafts/legal_notice', desk, { body: '## Who we are\n\nA <small> pottery. [Write to us](mailto:hello@birch.example)' })).statusCode).toBe(200);
    expect((await staff('PUT', '/legal/apps/studio/drafts/privacy', desk, { body: 'We keep what an order needs.' })).statusCode).toBe(200);
    const published = await staff('POST', '/legal/apps/studio/publish', desk, {});
    expect(published.statusCode, published.body).toBe(200);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('keeps a live install exactly as it was', async () => {
    const shop = await page('/', 'shop.example');
    expect(shop.statusCode).toBe(200);
    expect(shop.body).toContain('data-side="customer"');
    expect((await served.get(`/records/${h.real('products')}`)).statusCode).toBe(200);
    const listed = (await surfaces()).json() as { surfaces: { id: string; soon: unknown }[] };
    expect(listed.surfaces.map((one) => one.soon)).toEqual([null, null]);
  });

  it.skipIf(!available)('saves the three states, one at a time, and keeps coming soon through a save that does not name it', async () => {
    const both = await save([{ id: 'main', open: false, soon: { message: 'x', opensOn: null } }, { id: 'trade', name: 'Trade' }]);
    expect(both.statusCode).toBe(422);
    expect(both.body).toContain('soon_and_closed');
    const badDay = await save([{ id: 'main', soon: { message: null, opensOn: '2027-02-30' } }, { id: 'trade', name: 'Trade' }]);
    expect(badDay.statusCode).toBe(422);
    expect(badDay.body).toContain('soon_day_invalid');
    const long = await save([{ id: 'main', soon: { message: 'é'.repeat(281), opensOn: null } }, { id: 'trade', name: 'Trade' }]);
    expect(long.statusCode).toBe(422);

    const saved = await soonEverywhere();
    expect(saved.statusCode, saved.body).toBe(200);
    expect((saved.json() as { surfaces: { id: string; soon: unknown }[] }).surfaces).toMatchObject([
      { id: 'main', open: true, soon: { message: 'Our doors open in spring.', opensOn: '2027-03-01' } },
      { id: 'trade', soon: null },
    ]);
    // A caller that never heard of `soon` opens nothing by saving.
    const kept = await save([{ id: 'main' }, { id: 'trade', name: 'Trade' }]);
    expect((kept.json() as { surfaces: { soon: unknown }[] }).surfaces[0]!.soon).toEqual({ message: 'Our doors open in spring.', opensOn: '2027-03-01' });
    expect(await settingsRepo(h.meta).get('surfaces.comingSoon')).toEqual({ studio: { main: { message: 'Our doors open in spring.', opensOn: '2027-03-01' } } });
    // Closed wins, and drops what coming soon said.
    const closed = await save([{ id: 'main', open: false }, { id: 'trade', name: 'Trade' }]);
    expect((closed.json() as { surfaces: { open: boolean; soon: unknown }[] }).surfaces[0]).toMatchObject({ open: false, soon: null });
    expect(await settingsRepo(h.meta).get('surfaces.comingSoon')).toEqual({});
    expect((await soonEverywhere()).statusCode).toBe(200);
  });

  it.skipIf(!available)('answers every door of the address with the coming-soon page, on its host and under its mount', async () => {
    expect((await soonEverywhere()).statusCode).toBe(200);
    for (const [url, host] of [
      ['/', 'shop.example'],
      ['/products/12', 'shop.example'],
      ['/apps/studio/customer/', 'shop.example'],
      ['/apps/studio/customer/', 'studio.example.com'],
      ['/apps/studio/customer/basket', 'localhost'],
    ] as const) {
      const res = await page(url, host);
      expect(res.statusCode, `${host}${url}`).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(String(res.headers['x-robots-tag'])).toContain('noindex');
      expect(res.body).toContain('Opening soon');
      expect(res.body).toContain('Birch Row Pottery');
      expect(res.body).toContain('Our doors open in spring.');
      expect(res.body).toContain('March 1, 2027');
      expect(res.body).not.toContain('data-side="customer"');
      expect(res.body).not.toMatch(/<script/i);
      expect(res.body).not.toMatch(/adminium/i);
    }
    // The legal links, on the address's own root.
    const shop = await page('/', 'shop.example');
    expect(shop.body).toContain('href="/_legal/notice"');
    expect(shop.body).toContain('href="/_legal/privacy"');
    expect((await page('/apps/studio/customer/', 'localhost')).body).toContain('href="/apps/studio/customer/_legal/notice"');
    // Anything that is not a page: the envelope, and nothing of the app.
    for (const [url, host] of [
      ['/assets/index.js', 'shop.example'],
      ['/surface-config.json', 'shop.example'],
      ['/apps/studio/customer/surface-config.json', 'localhost'],
      [`/api/v1/public/records/${h.real('products')}`, 'shop.example'],
    ] as const) {
      const res = await app().inject({ method: 'GET', url, headers: { host, accept: 'application/json' } });
      expect(res.statusCode, `${host}${url}`).toBe(404);
      expect((res.json() as { error: { code: string } }).error.code).toBe('SURFACE_COMING_SOON');
      expect(res.headers['cache-control']).toBe('no-store');
    }
    // Robots are told to stay away.
    const robots = await app().inject({ method: 'GET', url: '/robots.txt', headers: { host: 'shop.example' } });
    expect(robots.body).toBe('User-agent: *\nDisallow: /\n');
    // Another surface of the same install is not coming soon: untouched.
    const trade = await page('/', 'trade.example');
    expect(trade.statusCode).toBe(200);
    expect(trade.body).toContain('data-side="customer"');
  });

  it.skipIf(!available)('keeps the payment webhooks, the mail door and the health checks open', async () => {
    const webhook = await app().inject({ method: 'POST', url: '/api/v1/payments/webhook/stripe', headers: { host: 'shop.example', 'content-type': 'application/json' }, payload: '{}' });
    expect(webhook.statusCode).not.toBe(200);
    expect(webhook.body).not.toContain('SURFACE_COMING_SOON');
    const mailDoor = await app().inject({ method: 'GET', url: '/m/u/not-a-token', headers: { host: 'shop.example', ...PAGE } });
    expect(mailDoor.body).not.toContain('Opening soon');
    // The health check answers as a customer host always answered it: never with the coming-soon page.
    expect((await app().inject({ method: 'GET', url: '/api/v1/healthz', headers: { host: 'shop.example' } })).body).not.toContain('SURFACE_COMING_SOON');
    expect((await app().inject({ method: 'GET', url: '/api/v1/healthz', headers: { host: 'localhost' } })).statusCode).toBe(200);
  });

  it.skipIf(!available)('draws the legal notice and the privacy text itself, as text', async () => {
    const notice = await page('/_legal/notice', 'shop.example');
    expect(notice.statusCode).toBe(200);
    expect(notice.body).toContain('<h1>Legal notice</h1>');
    expect(notice.body).toContain('Mill Lane 4<br>12345 Brook');
    expect(notice.body).toContain('E-mail: hello@birch.example');
    expect(notice.body).toContain('<h3>Who we are</h3>');
    expect(notice.body).toContain('A &lt;small&gt; pottery.');
    expect(notice.body).toContain('<a href="mailto:hello@birch.example" rel="noopener noreferrer">Write to us</a>');
    expect(notice.body).not.toMatch(/<script/i);
    const privacy = await page('/apps/studio/customer/_legal/privacy', 'localhost');
    expect(privacy.statusCode).toBe(200);
    expect(privacy.body).toContain('We keep what an order needs.');
    expect((await page('/_legal/terms', 'shop.example')).statusCode).toBe(200);
  });

  it.skipIf(!available)('refuses the public API from another host, but keeps the legal texts', async () => {
    const products = await served.get(`/records/${h.real('products')}`);
    expect(products.statusCode).toBe(404);
    expect(served.codeOf(products)).toBe('SURFACE_COMING_SOON');
    expect((await served.get('/legal')).statusCode).toBe(200);
    // The trade surface's own host is not coming soon.
    const trade = await app().inject({ method: 'GET', url: `/api/v1/public/records/${h.real('products')}`, headers: served.headers(undefined, { host: 'trade.example' }) });
    expect(trade.statusCode).toBe(200);
  });

  it.skipIf(!available)('closes the install’s pay pages, whatever host asks, but not a staff test payment’s', async () => {
    const snapshot = await snapshotsRepo(h.meta).latest(h.connectionId);
    const real = h.real('products');
    const table = (snapshot!.schema as { tables: { id: string; name: string }[] }).tables.find((one) => real === one.name || real.endsWith(`.${one.name}`))!.id;
    await payableProfilesRepo(h.meta).create({ connectionId: h.connectionId, tableName: table, mapping: { kind: 'shape' } as never, ownerApp: 'studio', createdBy: null });
    const ref = { kind: 'profile' as const, connectionId: h.connectionId, tableName: table, rowKey: '1' };
    const live = await mintLink(h.meta, linkSealFromSecret(TEST_SECRET), { payable: ref, mode: 'live', createdBy: null });
    for (const host of ['localhost', 'trade.example']) {
      const res = await page(`/pay/${live.token}`, host);
      expect(res.statusCode, host).toBe(200);
      expect(res.body).toContain('Opening soon');
      expect(res.body).toContain('Birch Row Pottery');
    }
    const api = await app().inject({ method: 'GET', url: `/pay/api/${live.token}`, headers: { host: 'localhost', accept: 'application/json' } });
    expect(api.statusCode).toBe(404);
    expect((api.json() as { error: { code: string } }).error.code).toBe('SURFACE_COMING_SOON');
    // A checkout already begun comes back, and a staff test payment works on every install.
    expect((await app().inject({ method: 'GET', url: '/pay/api/back/not-a-nonce', headers: { host: 'localhost', accept: 'application/json' } })).body).not.toContain('SURFACE_COMING_SOON');
    const test = await mintLink(h.meta, linkSealFromSecret(TEST_SECRET), { payable: ref, mode: 'test', createdBy: null });
    expect((await app().inject({ method: 'GET', url: `/pay/api/${test.token}`, headers: { host: 'localhost', accept: 'application/json' } })).body).not.toContain('SURFACE_COMING_SOON');
  });

  it.skipIf(!available)('lets the operator’s hold win', async () => {
    await app().operatorHolds.setPublicPages({ hidden: true, reason: 'test' });
    try {
      const res = await page('/', 'shop.example');
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('Opening soon');
    } finally {
      await app().operatorHolds.setPublicPages({ hidden: false, reason: null });
    }
  });

  it.skipIf(!available)('opens the site to a staff preview on that one host, with the bar, and ends it on sign-out', async () => {
    const { url, spent, set, cookie } = await preview(desk);
    expect(url.host).toBe('shop.example');
    expect(url.pathname.startsWith('/apps/studio/customer/_preview/')).toBe(true);
    expect(spent.headers.location).toBe('/');
    expect(set).toContain('HttpOnly');
    expect(set).toContain('SameSite=Lax');
    expect(set).toContain('Path=/');
    expect(set).not.toMatch(/Domain=/i);
    // Spent once.
    const again = await app().inject({ method: 'GET', url: url.pathname, headers: { host: url.host, ...PAGE } });
    expect(again.statusCode).toBe(200);
    expect(again.headers['set-cookie']).toBeUndefined();
    expect(again.body).toContain('Opening soon');

    const shop = await page('/', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${cookie}` });
    expect(shop.statusCode).toBe(200);
    expect(shop.body).toContain('data-side="customer"');
    expect(shop.body).toContain('id="adminium-preview-bar"');
    expect(shop.body).toContain('Orders placed here are real.');
    expect(shop.body).toContain('href="/_preview/end"');
    expect(shop.headers['cache-control']).toBe('no-store');
    // Its calls too.
    const api = await app().inject({ method: 'GET', url: `/api/v1/public/records/${h.real('products')}`, headers: served.headers(undefined, { host: 'shop.example', cookie: `${PREVIEW_COOKIE}=${cookie}` }) });
    expect(api.statusCode, api.body).toBe(200);
    // Another host, a cookie forged or cut: a visitor.
    for (const [host, value] of [
      ['trade.example', cookie],
      ['localhost', cookie],
      ['shop.example', `${cookie.slice(0, -2)}xx`],
      ['shop.example', 'e30.AAAA'],
    ] as const) {
      const res = await page(host === 'localhost' ? '/apps/studio/customer/' : '/', host, { cookie: `${PREVIEW_COOKIE}=${value}` });
      expect(res.body.includes('adminium-preview-bar'), `${host} ${value.slice(0, 8)}`).toBe(false);
    }
    // The ticket is no cookie.
    const ticket = url.pathname.split('/').at(-1)!;
    expect((await page('/', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${ticket}` })).body).toContain('Opening soon');
    // "End preview" takes the cookie away.
    const ended = await page('/_preview/end', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${cookie}` });
    expect(ended.statusCode).toBe(303);
    expect(String(ended.headers['set-cookie'])).toContain('Max-Age=0');

    // Sign-out ends it (after the short check memo).
    const second = await preview(clerk);
    const signedOut = await app().inject({ method: 'POST', url: '/api/v1/auth/logout', headers: { cookie: clerk } });
    expect(signedOut.statusCode).toBeLessThan(300);
    await new Promise((resolve) => setTimeout(resolve, 5_200));
    expect((await page('/', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${second.cookie}` })).body).toContain('Opening soon');
    clerk = sessionCookie((await app().inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'clerk@studio.dev', password: ADMIN_PASSWORD } })).headers['set-cookie']);
  }, 30_000);

  it.skipIf(!available)('ends a preview when its person loses the app’s staff grant, and gives none without it', async () => {
    const { cookie } = await preview(clerk);
    expect((await page('/', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${cookie}` })).body).toContain('adminium-preview-bar');
    await rolesRepo(h.meta).removeFromUser(clerkId, clerkRole);
    await new Promise((resolve) => setTimeout(resolve, 5_200));
    expect((await page('/', 'shop.example', { cookie: `${PREVIEW_COOKIE}=${cookie}` })).body).toContain('Opening soon');
    const refused = await staff('POST', '/surfaces/studio/customer-surfaces/main/preview', clerk);
    expect(refused.statusCode).toBe(403);
    await rolesRepo(h.meta).assignToUser(clerkId, clerkRole);
  }, 30_000);

  it.skipIf(!available)('refuses a ticket for a live surface, and for one with no address', async () => {
    const live = await staff('POST', '/surfaces/studio/customer-surfaces/trade/preview', desk);
    expect(live.statusCode).toBe(409);
    expect(live.body).toContain('SURFACE_NOT_COMING_SOON');
    expect((await save([{ id: 'main', soon: { message: null, opensOn: null } }, { id: 'trade', name: 'Trade' }, { id: 'quiet', name: 'Quiet', soon: { message: null, opensOn: null } }])).statusCode).toBe(200);
    const nowhere = await staff('POST', '/surfaces/studio/customer-surfaces/quiet/preview', desk);
    expect(nowhere.statusCode).toBe(409);
    expect(nowhere.body).toContain('SURFACE_HAS_NO_ADDRESS');
    // A page with no message and no day still names the business.
    const bare = await page('/', 'shop.example');
    expect(bare.body).toContain('Birch Row Pottery');
    expect(bare.body).not.toContain('class="message"');
    expect(bare.body).not.toContain('class="opens"');
    expect((await save([{ id: 'main', soon: null }, { id: 'trade', name: 'Trade' }])).statusCode).toBe(200);
    expect((await page('/', 'shop.example')).body).toContain('data-side="customer"');
  });
});
