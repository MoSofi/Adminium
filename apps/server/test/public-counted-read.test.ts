// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LOOK AT ONE ROW COUNTED (`publicAccess.counted`), over the wire, on every source engine this run can
 * reach: a read of one row of a counted entry, from the app's own customer side (`Sec-Fetch-Site: same-origin`) on a
 * host its surface answers, is counted once per network in thirty minutes as kind `row-view`, at the app's door, with
 * the row's table as its place; the Analytics read shows it to the Super Admin. A row not found, a list, an entry not
 * marked, a read from another site or from a host no surface answers, and Tracking with views off count nothing.
 */
import { publicSessionsRepo, rolesRepo, settingsRepo, trackingWith, usersRepo, viewDaysRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { customerActivitySources, eraseCustomerActivity, findCustomerActivity } from '../src/privacy/customer-activity.js';
import { generatePublicSessionToken } from '../src/public-api/keys.js';
import { VIEW_COUNTS_FLUSH_NAME } from '../src/views/wiring.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, invoicingManifest, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function shopManifest(): Record<string, unknown> {
  return {
    ...invoicingManifest([
      { ref: 'products', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'notices', columns: [id, { ref: 'title', type: 'text', maxLength: 120 }] },
      { ref: 'customers', columns: [id, { ref: 'name', type: 'text', maxLength: 120 }, { ref: 'email', type: 'text', maxLength: 254, unique: true }] },
    ]),
    compatibility: { minAdminiumVersion: '0.3.98' },
    pages: [{ ref: 'studio-products', template: 'page-crud', title: { key: 't', fallback: 'Products' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'products' } }],
    publicAccess: [
      { table: 'products', methods: ['GET'], select: ['id', 'title'], counted: 'Products' },
      { table: 'notices', methods: ['GET'], select: ['id', 'title'] },
      { table: 'customers', methods: ['GET'], select: ['name'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    ],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html' },
      { side: 'customer', kind: 'spa', entry: 'index.html', routes: { book: '/', visits: '/visits' } },
    ],
  };
}

describe.each(LEGS)('a counted public read — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let cookie = '';
  let ip = 0;
  const from = () => {
    ip += 1;
    return `10.7.${String((ip >> 8) & 255)}.${String(ip & 255)}`;
  };
  const read = (path: string, opts: { host?: string; site?: string | null; address?: string } = {}) =>
    served.composed.app.inject({
      method: 'GET',
      url: `/api/v1/public/records/${path}`,
      remoteAddress: opts.address ?? from(),
      headers: served.headers(undefined, {
        'user-agent': CHROME,
        host: opts.host ?? 'shop.example',
        ...(opts.site === null ? {} : { 'sec-fetch-site': opts.site ?? 'same-origin' }),
      }),
    });
  const flush = async () => served.composed.jobs.scheduler.trigger(VIEW_COUNTS_FLUSH_NAME);
  const counted = async () => (await h.meta.db.selectFrom('adminium_view_days').selectAll().where('kind', '=', 'row-view').execute()).map((row) => ({ thing: row.thing, place: row.place, views: Number(row.views) }));

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, shopManifest(), undefined, { 'customer/index.html': '<!doctype html><html><body data-side="customer"></body></html>' });
    await h.rows(`insert into ${h.real('products')} (title) values ('Mug')`);
    await h.rows(`insert into ${h.real('products')} (title) values ('Plate')`);
    await h.rows(`insert into ${h.real('notices')} (title) values ('Legal notice')`);
    const settings = settingsRepo(h.meta);
    await settings.set('analytics.tracking', trackingWith(['views', 'source', 'campaign'], Date.now()));
    // Every measure beyond plain views waits for the privacy notice.
    await settings.set('privacy.businessName', 'Studio Shop Ltd');
    await settings.set('privacy.noticeUrl', 'https://shop.example/privacy');
    await settings.set('surfaces.domains', {
      'shop.example': { appKey: 'studio', side: 'customer' },
      // A host whose surface was taken away by hand: it serves nothing.
      'gone.example': { appKey: 'studio', side: 'customer', surface: 'old' },
    });
    served = await servePublic(h, (h.reply['publicAccess'] as { keyId: string }).keyId, { ADMINIUM_DATA_DIR: h.dataDir });
    const desk = await usersRepo(h.meta).create({ email: 'desk@studio.dev', name: 'Desk', passwordHash: await adminPasswordHash() });
    await rolesRepo(h.meta).assignToUser(desk.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'desk@studio.dev', password: ADMIN_PASSWORD } });
    cookie = sessionCookie(login.headers['set-cookie']);
  }, 120_000);

  afterAll(async () => {
    if (!available) return;
    await served.close();
    await h.close();
  });

  it.skipIf(!available)('counts a look at a found row from the app\'s own side, once per network in thirty minutes', async () => {
    const products = h.real('products');
    for (const address of ['10.8.0.1', '10.8.0.1', '10.8.0.2']) expect((await read(`${products}/1`, { address })).statusCode).toBe(200);
    expect((await read(`${products}/2`)).statusCode).toBe(200);
    await flush();
    const rows = await counted();
    expect(rows.map((row) => [row.thing, row.views]).sort()).toEqual([
      ['1', 2],
      ['2', 1],
    ]);
    const place = rows[0]!.place;
    expect(place).not.toBe('');
    expect(new Set(rows.map((row) => row.place))).toEqual(new Set([place]));

    // The Analytics read shows it to the Super Admin, kept apart by table.
    const today = new Date();
    const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    const res = await served.composed.app.inject({ method: 'GET', url: `/api/v1/analytics/visitors?from=${day(-1)}&to=${day(1)}&kind=row-view`, headers: { cookie } });
    expect(res.statusCode, res.body).toBe(200);
    const data = (res.json() as { data: { tops: { thing: string; place: string; views: number }[]; left: unknown[] } }).data;
    expect(data.tops.map((one) => [one.thing, one.place, one.views])).toEqual([
      ['1', place, 2],
      ['2', place, 1],
    ]);
    expect(data.left).toEqual([]);
  });

  it.skipIf(!available)('counts nothing for a row not found, a list, an entry not marked, another site, no site said, or a host no surface answers', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    const products = h.real('products');
    expect((await read(`${products}/999`)).statusCode).toBe(404);
    expect((await read(products)).statusCode).toBe(200);
    expect((await read(`${h.real('notices')}/1`)).statusCode).toBe(200);
    expect((await read(`${products}/1`, { site: 'cross-site' })).statusCode).toBe(200);
    expect((await read(`${products}/1`, { site: null })).statusCode).toBe(200);
    await read(`${products}/1`, { host: 'gone.example' });
    await flush();
    expect(await counted()).toEqual([]);
  });

  it.skipIf(!available)('takes where a customer came from, noted at the app\'s page, at their first counted look', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    const address = '10.9.0.1';
    const html = await served.composed.app.inject({
      method: 'GET',
      url: '/?utm_source=Mail&utm_campaign=Winter%20Sale',
      remoteAddress: address,
      headers: { host: 'shop.example', 'user-agent': CHROME, 'sec-fetch-mode': 'navigate', accept: 'text/html', referer: 'https://www.google.de/search?q=mug' },
    });
    expect(html.statusCode, html.body).toBe(200);
    expect(html.body).toContain('data-side="customer"');
    expect((await read(`${h.real('products')}/2`, { address })).statusCode).toBe(200);
    // Another look of the same browser: counted, its arrival already taken.
    expect((await read(`${h.real('products')}/1`, { address })).statusCode).toBe(200);
    await flush();
    const facets = await h.meta.db.selectFrom('adminium_view_facets').selectAll().orderBy('dim').execute();
    expect(facets.map((row) => [row.kind, row.door, row.dim, row.value, Number(row.views)])).toEqual([
      ['row-view', 'app:studio', 'source', 'google', 1],
      ['row-view', 'app:studio', 'utm_campaign', 'winter sale', 1],
      ['row-view', 'app:studio', 'utm_medium', '(none)', 1],
      ['row-view', 'app:studio', 'utm_source', 'mail', 1],
    ]);
    // The Analytics read: each dimension's total; a value seen fewer than three times is not named.
    const today = new Date();
    const day = (offset: number) => new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    const res = await served.composed.app.inject({ method: 'GET', url: `/api/v1/analytics/visitors?from=${day(-1)}&to=${day(1)}`, headers: { cookie } });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { data: { breakdowns: unknown } }).data.breakdowns).toEqual([
      { dim: 'source', views: 1, values: [] },
      { dim: 'utm_source', views: 1, values: [] },
      { dim: 'utm_medium', views: 1, values: [] },
      { dim: 'utm_campaign', views: 1, values: [] },
    ]);
    await h.meta.db.deleteFrom('adminium_view_facets').execute();
  });

  it.skipIf(!available)('keeps what a signed-in customer looked at only where they said yes, and shows it under the privacy grant', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    await settingsRepo(h.meta).set('analytics.tracking', trackingWith(['views', 'customer'], Date.now()));
    await flush();
    await h.rows(`insert into ${h.real('customers')} (name, email) values ('Ana', 'ana@shop.example')`);
    const customerId = String((await h.rows(`select id from ${h.real('customers')} where email = 'ana@shop.example'`))[0]!['id']);
    const minted = generatePublicSessionToken();
    await publicSessionsRepo(h.meta).create({
      keyId: (h.reply['publicAccess'] as { keyId: string }).keyId,
      tokenHash: minted.tokenHash,
      grants: JSON.stringify({ ref: `${h.real('customers')}_claimed`, column: 'id', value: Number(customerId) }),
      expiresAt: Date.now() + 30 * 60_000,
      level: 'verified',
      kind: 'link',
    });
    // Their "yes" to linking what they look at to them, from the app's own page.
    const said = await served.composed.app.inject({
      method: 'POST',
      url: '/x/choice',
      remoteAddress: '10.11.0.1',
      headers: { host: 'shop.example', origin: 'http://shop.example', 'sec-fetch-site': 'same-origin', 'user-agent': CHROME, 'content-type': 'application/json' },
      payload: { door: 'app:studio', groups: { link: 'yes' } },
    });
    expect(said.statusCode, said.body).toBe(200);
    const choice = ([] as string[]).concat(said.headers['set-cookie'] as string | string[]).find((one) => one.startsWith('adm_choice='))!.split(';')[0]!;
    const look = (path: string, opts: { session?: string; choice?: string; address: string }) =>
      served.composed.app.inject({
        method: 'GET',
        url: `/api/v1/public/records/${path}`,
        remoteAddress: opts.address,
        headers: served.headers(opts.session, { 'user-agent': CHROME, host: 'shop.example', 'sec-fetch-site': 'same-origin', ...(opts.choice === undefined ? {} : { cookie: opts.choice }) }),
      });
    expect((await look(`${h.real('products')}/1`, { session: minted.token, choice, address: '10.11.0.2' })).statusCode).toBe(200);
    // No "yes" (asked, never answered), or no session: the view counts, the look is not kept.
    expect((await look(`${h.real('products')}/2`, { session: minted.token, address: '10.11.0.3' })).statusCode).toBe(200);
    expect((await look(`${h.real('products')}/2`, { choice, address: '10.11.0.4' })).statusCode).toBe(200);
    await flush();
    const rows = await h.meta.db.selectFrom('adminium_customer_activity').selectAll().execute();
    expect(rows.map((row) => [row.entry, row.thing, row.claimedRow])).toEqual([[h.real('products'), '1', customerId]]);
    expect((await counted()).reduce((sum, row) => sum + row.views, 0)).toBe(3);
    // "Recently looked at": under the privacy grant (the Super Admin holds it); keyed by the customer's row.
    const table = rows[0]!.claimedTable;
    const res = await served.composed.app.inject({ method: 'GET', url: `/api/v1/analytics/activity?table=${encodeURIComponent(table)}&row=${customerId}`, headers: { cookie } });
    expect(res.statusCode, res.body).toBe(200);
    expect((res.json() as { data: { thing: string; entry: string }[] }).data.map((one) => [one.entry, one.thing])).toEqual([[h.real('products'), '1']]);
    const clerk = await usersRepo(h.meta).create({ email: 'clerk@studio.dev', name: 'Clerk', passwordHash: await adminPasswordHash() });
    const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'clerk@studio.dev', password: ADMIN_PASSWORD } });
    expect(login.statusCode, login.body).toBe(200);
    const refused = await served.composed.app.inject({ method: 'GET', url: `/api/v1/analytics/activity?table=${encodeURIComponent(table)}&row=${customerId}`, headers: { cookie: sessionCookie(login.headers['set-cookie']) } });
    expect(refused.statusCode).toBe(403);
    expect(clerk.id).toEqual(expect.any(String));
    // Their data: found and erased by their row, in the database of the install the look was kept for.
    const theirs = [{ connectionId: h.connectionId, table, key: customerId }];
    expect((await findCustomerActivity(h.meta, theirs)).map((one) => one.thing)).toEqual(['1']);
    expect(customerActivitySources(await findCustomerActivity(h.meta, theirs))[0]).toMatchObject({ kind: 'page-visits', count: 1, rows: [{ kind: 'row-view', page: '1' }] });
    expect(await findCustomerActivity(h.meta, [{ ...theirs[0]!, connectionId: 'cn_other' }])).toEqual([]);
    expect(await eraseCustomerActivity(h.meta, theirs)).toBe(1);
    // Kept again, then their yes taken back: the next look they make signed in deletes what was kept of them.
    expect((await look(`${h.real('products')}/2`, { session: minted.token, choice, address: '10.11.0.5' })).statusCode).toBe(200);
    await flush();
    expect(await h.meta.db.selectFrom('adminium_customer_activity').select('thing').execute()).toEqual([{ thing: '2' }]);
    const no = await served.composed.app.inject({
      method: 'POST',
      url: '/x/choice',
      remoteAddress: '10.11.0.1',
      headers: { host: 'shop.example', origin: 'http://shop.example', 'sec-fetch-site': 'same-origin', 'user-agent': CHROME, 'content-type': 'application/json', cookie: choice },
      payload: { door: 'app:studio', groups: { link: 'no' } },
    });
    expect(no.statusCode, no.body).toBe(200);
    const withdrawn = ([] as string[]).concat(no.headers['set-cookie'] as string | string[]).find((one) => one.startsWith('adm_choice='))!.split(';')[0]!;
    expect((await look(`${h.real('products')}/1`, { session: minted.token, choice: withdrawn, address: '10.11.0.6' })).statusCode).toBe(200);
    await flush();
    expect(await h.meta.db.selectFrom('adminium_customer_activity').selectAll().execute()).toEqual([]);
  });

  it.skipIf(!available)('counts the screens a page says it showed and what it measured, only after a yes', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    await h.meta.db.deleteFrom('adminium_view_facets').execute();
    await settingsRepo(h.meta).set('analytics.tracking', trackingWith(['views', 'appScreens', 'measure'], Date.now()));
    await flush();
    // The page learns its door from its config, on its customer surface.
    const config = await served.composed.app.inject({ method: 'GET', url: '/api/v1/public/config', headers: served.headers(undefined, { host: 'shop.example', 'user-agent': CHROME }) });
    expect((config.json() as { data: { door?: string } }).data.door).toBe('app:studio');
    const page = { host: 'shop.example', origin: 'http://shop.example', 'sec-fetch-site': 'same-origin', 'user-agent': CHROME };
    const send = (payload: unknown, opts: { cookie?: string; address: string; headers?: Record<string, string> }) =>
      served.composed.app.inject({
        method: 'POST',
        url: '/x/m',
        remoteAddress: opts.address,
        headers: { ...page, 'content-type': typeof payload === 'string' ? 'text/plain' : 'application/json', ...(opts.cookie === undefined ? {} : { cookie: opts.cookie }), ...opts.headers },
        payload: typeof payload === 'string' ? payload : JSON.stringify(payload),
      });
    const answer = async (measure: 'yes' | 'no') => {
      const said = await served.composed.app.inject({ method: 'POST', url: '/x/choice', remoteAddress: '10.12.0.1', headers: { ...page, 'content-type': 'application/json' }, payload: { door: 'app:studio', groups: { measure } } });
      expect(said.statusCode, said.body).toBe(200);
      return ([] as string[]).concat(said.headers['set-cookie'] as string | string[]).find((one) => one.startsWith('adm_choice='))!.split(';')[0]!;
    };
    const screen = { door: 'app:studio', screen: 'book' };
    // Without a yes, or from another site: refused.
    expect((await send(screen, { address: '10.12.0.2' })).statusCode).toBe(403);
    const yes = await answer('yes');
    expect((await send(screen, { cookie: await answer('no'), address: '10.12.0.2' })).statusCode).toBe(403);
    expect((await send(screen, { cookie: yes, address: '10.12.0.2', headers: { origin: 'http://elsewhere.example', 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(403);
    // Counted: a screen, a screen with what the page measured, a screen sent as text (`sendBeacon`).
    expect((await send(screen, { cookie: yes, address: '10.12.0.3' })).statusCode).toBe(204);
    expect((await send({ door: 'app:studio', screen: 'visits', width: 1300, time: 45_000, scroll: 80 }, { cookie: yes, address: '10.12.0.3' })).statusCode).toBe(204);
    expect((await send(JSON.stringify(screen), { cookie: yes, address: '10.12.0.4' })).statusCode).toBe(204);
    // Unknown things: answered 204, nothing written.
    for (const unknown of [{ door: 'app:studio', screen: 'admin' }, { door: 'app:elsewhere', screen: 'book' }, { door: 'pages', screen: 'book' }, { door: 'not a door' }, 'not json']) {
      expect((await send(unknown, { cookie: yes, address: '10.12.0.5' })).statusCode).toBe(204);
    }
    // At most 2 KiB.
    expect((await send({ ...screen, padding: 'x'.repeat(2100) }, { cookie: yes, address: '10.12.0.6' })).statusCode).toBe(413);
    await flush();
    const days = await h.meta.db.selectFrom('adminium_view_days').selectAll().execute();
    expect(days.map((row) => [row.kind, row.thing, Number(row.views)]).sort()).toEqual([
      ['app-screen', 'book', 2],
      ['app-screen', 'visits', 1],
    ]);
    const facets = await h.meta.db.selectFrom('adminium_view_facets').selectAll().execute();
    expect(facets.map((row) => [row.kind, row.door, row.dim, row.value, Number(row.views)]).sort()).toEqual([
      ['app-screen', 'app:studio', 'scroll', '75-99', 1],
      ['app-screen', 'app:studio', 'time', '30s-1m', 1],
      ['app-screen', 'app:studio', 'width', '1024-1439', 1],
    ]);
    // Screens counted, the measures not, where only app screens are on.
    await h.meta.db.deleteFrom('adminium_view_facets').execute();
    await settingsRepo(h.meta).set('analytics.tracking', trackingWith(['views', 'appScreens'], Date.now()));
    await flush();
    // What is asked changed, so the yes given to the old words no longer holds: asked again.
    expect((await send({ door: 'app:studio', screen: 'visits', width: 300 }, { cookie: yes, address: '10.12.0.7' })).statusCode).toBe(403);
    expect((await send({ door: 'app:studio', screen: 'visits', width: 300 }, { cookie: await answer('yes'), address: '10.12.0.7' })).statusCode).toBe(204);
    await flush();
    expect(await h.meta.db.selectFrom('adminium_view_facets').selectAll().execute()).toEqual([]);
    expect((await h.meta.db.selectFrom('adminium_view_days').select(['thing', 'views']).where('thing', '=', 'visits').execute()).map((row) => Number(row.views))).toEqual([2]);
    await h.meta.db.deleteFrom('adminium_view_days').execute();
  });

  it.skipIf(!available)('remembers a visitor after a yes on the app\'s own host, never without one, and keeps the screens they saw', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    const settings = settingsRepo(h.meta);
    // The install's own pages are elsewhere: the customer side's host is not one of them.
    await settings.set('system.publicOrigin', 'https://admin.studio.example');
    const remembering = trackingWith(['views', 'appScreens', 'perVisitor'], Date.now() - 60_000);
    await settings.set('analytics.tracking', remembering);
    await flush();
    const page = { host: 'shop.example', origin: 'http://shop.example', 'sec-fetch-site': 'same-origin', 'user-agent': CHROME, 'content-type': 'application/json' };
    let at = 0;
    const answer = (groups: Record<string, string>, opts: { host?: string; door?: string } = {}) => {
      at += 1;
      const host = opts.host ?? 'shop.example';
      return served.composed.app.inject({
        method: 'POST',
        url: '/x/choice',
        remoteAddress: `10.13.0.${String(at)}`,
        headers: { ...page, host, origin: `http://${host}` },
        payload: { door: opts.door ?? 'app:studio', groups },
      });
    };
    const cookieOf = (res: { headers: Record<string, unknown> }, name: string): string | undefined =>
      ([] as string[]).concat((res.headers['set-cookie'] as string | string[] | undefined) ?? []).find((one) => new RegExp(`^${name}=[A-Za-z0-9_.-]+;`).test(one))?.split(';')[0];

    // No yes to being remembered, a host no surface of the app answers, another app's door: no visitor cookie.
    for (const said of [await answer({ measure: 'yes' }), await answer({ remember: 'no' }), await answer({ remember: 'yes' }, { host: 'gone.example' }), await answer({ remember: 'yes' }, { host: 'other.example' }), await answer({ remember: 'yes' }, { door: 'app:elsewhere' })]) {
      expect(said.statusCode, said.body).toBe(200);
      expect(cookieOf(said, 'adm_v')).toBeUndefined();
    }

    // A yes on the app's own host: the visitor cookie, and the screens they see are kept on them.
    const yes = await answer({ measure: 'yes', remember: 'yes' });
    expect(yes.statusCode, yes.body).toBe(200);
    const visitor = cookieOf(yes, 'adm_v');
    expect(visitor).toBeDefined();
    const cookie = `${cookieOf(yes, 'adm_choice')!}; ${visitor!}`;
    const seen = await served.composed.app.inject({ method: 'POST', url: '/x/m', remoteAddress: '10.13.1.1', headers: { ...page, cookie }, payload: { door: 'app:studio', screen: 'book' } });
    expect(seen.statusCode, seen.body).toBe(204);
    // Without the visitor cookie a screen counts, and is kept on nobody.
    const unknown = await served.composed.app.inject({ method: 'POST', url: '/x/m', remoteAddress: '10.13.1.2', headers: { ...page, cookie: cookieOf(yes, 'adm_choice')! }, payload: { door: 'app:studio', screen: 'visits' } });
    expect(unknown.statusCode, unknown.body).toBe(204);
    await flush();
    const visits = await h.meta.db.selectFrom('adminium_visits').select(['kind', 'thing']).execute();
    expect(visits).toEqual([{ kind: 'app-screen', thing: 'book' }]);
    expect((await h.meta.db.selectFrom('adminium_visitors').select('host').execute()).map((row) => row.host)).toEqual(['shop.example']);

    // Remembering turned off at the app's door alone: what was kept there goes.
    await settings.set('analytics.tracking', { ...remembering, doors: { 'app:studio': { perVisitor: { on: false } } } });
    await flush();
    expect(await h.meta.db.selectFrom('adminium_visits').selectAll().execute()).toEqual([]);
    await h.meta.db.deleteFrom('adminium_visitors').execute();
    await h.meta.db.deleteFrom('adminium_view_days').execute();
  });

  it.skipIf(!available)('counts nothing while Tracking counts no views', async () => {
    await h.meta.db.deleteFrom('adminium_view_days').execute();
    await settingsRepo(h.meta).set('analytics.tracking', trackingWith([], null));
    await flush();
    expect((await read(`${h.real('products')}/1`)).statusCode).toBe(200);
    await flush();
    expect(await viewDaysRepo(h.meta).kindsIn({ from: '2000-01-01', to: '2100-01-01' })).toEqual([]);
  });
});
