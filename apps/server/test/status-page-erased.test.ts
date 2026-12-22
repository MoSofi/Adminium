// SPDX-License-Identifier: MIT
/**
 * A PRIVATE LINK ENDS WITH THE PERSON, on SQLite, PostgreSQL and MySQL, in
 * the places that are easily missed: a guest's row the law keeps, a page that
 * names nobody, a page an update dropped, and the customer who deletes their
 * own details at the app's public door. And a page is opened at the address
 * its links are made with, whatever host name a proxy passes on.
 */
import { statusLinksRepo } from '@adminium/meta';
import { STATUS_PAGES_FLOOR } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { giveStatusLink, statusTokenHash } from '../src/status/links.js';
import { statusPagesOn } from '../src/status/pages.js';
import { TEST_SECRET } from './helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady, PUBLIC_ORIGIN, shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';
import { PUBLIC, statusWorld, tokenIn, workshopWithStages, type StatusWorld } from './status-page.helpers.js';
import type { Doc } from '../../../packages/manifest/test/status-pages-fixture.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: STATUS_PAGES_FLOOR }));

const words = (en: string) => ({ 'en-US': en });

/** The workshop, where a guest's address stands on the visit and the job themselves, the law keeps a visit, and a pickup's page names nobody. */
const guestly = (doc: Doc): void => {
  const at = (ref: string) => doc['requiredSchema'].tables.find((table: Doc) => table['ref'] === ref);
  for (const ref of ['visits', 'jobs']) at(ref).columns.push({ ref: 'guest_email', type: 'text', maxLength: 254, nullable: true });
  at('visits').keep = { law: 'tax' };
  doc['people'][0].copies = ['visits', 'jobs'].map((table) => ({ table, column: 'guest_email', holds: 'email', via: 'customer_id' }));
  doc['requiredSchema'].tables.push({
    ref: 'pickups',
    keyField: 'id',
    columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, { ref: 'slot', type: 'text', maxLength: 40, nullable: true }, { ref: 'state', type: 'enum', enum: ['open', 'done'], default: 'open' }, { ref: 'done_at', type: 'timestamptz', nullable: true }],
  });
  doc['statusPages'].push({ id: 'pickup', table: 'pickups', title: words('Your pickup'), steps: { column: 'state', path: [{ in: ['open'], label: words('Waiting') }, { in: ['done'], label: words('Collected') }] }, show: [{ column: 'slot', label: words('Slot') }], until: { after: 'done_at' } });
};

describe.each(LEGS)('a private link ends with the person — %s', (dialect, available) => {
  let w: StatusWorld;
  beforeAll(async () => {
    if (available) w = await statusWorld(dialect, workshopWithStages(guestly));
  }, 240_000);
  afterAll(async () => {
    if (available) await w?.close();
  });

  const linkOf = async (ref: string, row: number): Promise<string> => {
    const res = await w.call('owner', 'POST', 'status-links', { connection: w.h.connectionId, table: await w.id(ref), row: String(row) });
    expect(res.statusCode, res.body).toBe(200);
    return tokenIn(res.json().data.link);
  };
  const erased = async (address: string): Promise<{ foretold: number; ended: number }> => {
    const preview = await w.call('owner', 'POST', 'privacy/erase/preview', { address });
    expect(preview.statusCode, preview.body).toBe(200);
    const done = await w.call('owner', 'POST', 'privacy/erase', { address, confirm: address });
    expect(done.statusCode, done.body).toBe(200);
    return { foretold: (preview.json().data.goes as { kind: string; count: number }[]).find((item) => item.kind === 'status-links')?.count ?? 0, ended: done.json().data.counts['status-links'] ?? 0 };
  };
  const gone = async (token: string) => {
    expect((await w.open(token)).statusCode).toBe(404);
    expect(await w.links().byHash(statusTokenHash(token))).toBeNull();
  };

  it.skipIf(!available)('of a guest: on the row that is emptied, and on the one the law keeps as it is', async () => {
    await w.insert('visits', { id: 50, customer_id: null, total: '10.00', guest_email: 'dana@rider.dev' });
    await w.insert('jobs', { id: 500, number: 'J-500', customer_id: null, state: 'ready', guest_email: 'dana@rider.dev' });
    await w.insert('visits', { id: 51, customer_id: null, total: '11.00', guest_email: 'else@rider.dev' });
    const [kept, plain, other] = [await linkOf('visits', 50), await w.copy(500, 'owner'), await linkOf('visits', 51)];
    expect(await erased('dana@rider.dev')).toEqual({ foretold: 2, ended: 2 });
    await gone(kept);
    await gone(plain);
    // The kept visit holds the address still: that is what the law keeps.
    expect((await w.h.rows('SELECT guest_email FROM workshop_visits WHERE id = 50'))[0]!['guest_email']).toBe('dana@rider.dev');
    expect((await w.open(other)).statusCode).toBe(200);
  });

  it.skipIf(!available)('on a page that names nobody: of every row that links to them, and of no other', async () => {
    await w.insert('customers', { id: 60, name: 'Finn', email: 'finn@rider.dev', mobile: null });
    await w.insert('pickups', { id: 1, customer_id: 60, slot: 'Monday' });
    await w.insert('pickups', { id: 2, customer_id: 2, slot: 'Tuesday' });
    const [finns, bens] = [await linkOf('pickups', 1), await linkOf('pickups', 2)];
    expect(await erased('finn@rider.dev')).toEqual({ foretold: 1, ended: 1 });
    await gone(finns);
    expect((await w.open(bens)).statusCode).toBe(200);
  });

  it.skipIf(!available)('opens at the address its links are made with behind a proxy that passes a host name of its own, and for no other site', async () => {
    const token = await w.copy(1);
    const behind = { host: '127.0.0.1:4600' };
    expect((await w.open(token, { headers: behind })).statusCode).toBe(200);
    for (const origin of ['https://evil.example', PUBLIC.replace('https:', 'http:'), `${PUBLIC}:8443`, 'null']) expect((await w.open(token, { headers: { ...behind, origin } })).statusCode, origin).toBe(404);
    expect((await w.open(token, { headers: { ...behind, 'sec-fetch-site': 'cross-site' } })).statusCode).toBe(404);
  });

  it.skipIf(!available)('on a page an update dropped: it would open again if a later version brought the page back', async () => {
    await w.insert('customers', { id: 70, name: 'Gita', email: 'gita@rider.dev', mobile: null });
    await w.insert('visits', { id: 70, customer_id: 70, total: '12.00' });
    const token = await linkOf('visits', 70);
    await w.h.stageApp({ ...workshopWithStages((doc) => {
      guestly(doc);
      doc['statusPages'] = doc['statusPages'].filter((page: Doc) => page['id'] !== 'visit');
    }), version: '1.1.0' });
    const moved = await w.h.inject({ method: 'POST', url: '/apps/workshop/update', payload: {} });
    expect(moved.statusCode, moved.body).toBe(200);
    expect((await w.open(token)).statusCode).toBe(404);
    expect(await w.links().byHash(statusTokenHash(token))).not.toBeNull();
    expect(await erased('gita@rider.dev')).toEqual({ foretold: 1, ended: 1 });
    await gone(token);
  });
});

describe.each(LEGS)('a customer who deletes their own details — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  beforeAll(async () => {
    if (!available) return;
    const manifest = shopManifest({ orders: { columns: [{ ref: 'collected_at', type: 'timestamptz', nullable: true }] } });
    manifest['compatibility'] = { ...(manifest['compatibility'] as Doc), minAdminiumVersion: STATUS_PAGES_FLOOR };
    (manifest['outbox'] as Doc)['classes'] = { 'order-placed': 'service' };
    manifest['statusPages'] = [{ id: 'order', table: 'orders', title: words('Your order'), steps: { column: 'status', path: [{ in: ['placed'], label: words('Placed') }, { in: ['ready'], label: words('Ready') }, { in: ['collected'], label: words('Collected') }] }, show: [{ column: 'note', label: words('Note') }], person: 'customer_id', until: { after: 'collected_at' } }];
    h = await installInvoicing(dialect, manifest);
    await mailReady(h.meta);
    for (const name of ['Mia', 'Kai']) await h.rows(`insert into ${h.real('customers')} (email, name) values ('${name.toLowerCase()}@okada.io', '${name}')`);
    for (const [n, note] of ['Mia one', 'Mia two', 'Kai one'].entries()) {
      const email = n < 2 ? 'mia@okada.io' : 'kai@okada.io';
      await h.rows(`insert into ${h.real('orders')} (customer_id, email, name, note) select id, email, name, '${note}' from ${h.real('customers')} where email = '${email}'`);
    }
    shop = await servePublic(h, (h.reply['publicAccess'] as { keys: Record<string, string> }).keys['customer']!);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop?.close();
    await h?.close();
  });

  it.skipIf(!available)('takes the private links about their orders with them, and nobody else\'s', async () => {
    const { connectionId } = h;
    const orders = await h.rows(`select * from ${h.real('orders')} order by id`);
    const view = (await factsViewFor(h.meta, connectionId))!;
    const [live] = await statusPagesOn({ meta: h.meta, viewFor: (id, locale) => factsViewFor(h.meta, id, locale) }, connectionId, view.table(h.real('orders')).id);
    const tokens: string[] = [];
    for (const row of orders) tokens.push((await giveStatusLink({ meta: h.meta, secret: TEST_SECRET, now: Date.now() }, live!, row, { by: null }))!.token);
    const open = async (token: string) => (await shop.composed.app.inject({ method: 'POST', url: '/x/status/api/open', headers: { origin: PUBLIC_ORIGIN }, payload: { token } })).statusCode;
    for (const token of tokens) expect(await open(token)).toBe(200);
    const res = await g.request('DELETE', '/account', { session: await g.signIn('mia@okada.io') });
    expect(res.statusCode, res.body).toBe(200);
    expect(await Promise.all(tokens.map(open))).toEqual([404, 404, 200]);
    const repo = statusLinksRepo(h.meta);
    expect(await Promise.all(tokens.map(async (token) => (await repo.byHash(statusTokenHash(token))) !== null))).toEqual([false, false, true]);
    // Their orders stay: the shop's record.
    expect(await h.rows(`select id from ${h.real('orders')}`)).toHaveLength(3);
  });
});
