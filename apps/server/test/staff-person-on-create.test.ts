// SPDX-License-Identifier: MIT
/**
 * A ROW STAFF MAKE FOR SOMEBODY NEW, on every engine: an app entry whose
 * identity says `staff` lets the dashboard's own create of its table make the
 * person a walk-in is, from the address typed, and link the row to them.
 *
 *  - a new address: a person is made with it and the details the entry fills
 *    a new person with, and the row is linked to them;
 *  - an address on file, in any case: nobody is linked and nobody made (a
 *    typo must never hand a stranger's account the row: the desk picks);
 *  - a row that names its person already, or holds no address: left alone;
 *  - a caller who may not read people: nobody is made;
 *  - a table whose entry does not say `staff`: nobody is made;
 *  - a caller some rows limit is answered with the row they made, not a key
 *    looked up among the people;
 *  - a save refused after its person was made takes them back, so the second
 *    try (the mistake put right) makes and links them.
 */
import { auditRepo, permissionsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createPublicViews } from '../src/public-api/runtime.js';
import { adminPasswordHash, ADMIN_PASSWORD, sessionCookie } from './auth-helpers.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { shopManifest } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.10' }));

/** The shop, its order entry saying staff too, and its people word; order items keep a typed address no entry finds by. */
function staffShop(): Record<string, unknown> {
  const manifest = shopManifest({
    entries: (entries) =>
      entries.map((entry) => (entry['table'] === 'orders' && isDoc(entry['identity']) ? { ...entry, identity: { ...entry['identity'], staff: true } } : entry)),
  });
  (manifest['compatibility'] as Record<string, unknown>)['minAdminiumVersion'] = '0.4.0-rc.10';
  manifest['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name' }];
  (manifest['outbox'] as Record<string, unknown>)['classes'] = { 'order-placed': 'service' };
  return manifest;
}

const isDoc = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

describe.each(LEGS)('a row staff make finds its new person — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let served: Served;
  let admin: string;
  let blind: string;
  let limited: string;
  let orders: string;
  let customers: string;

  const create = (cookie: string, table: string, values: Record<string, unknown>) =>
    served.composed.app.inject({ method: 'POST', url: `/api/v1/data/${h.connectionId}/${encodeURIComponent(table)}`, headers: { cookie }, payload: { values } });
  const people = () => h.rows(`select id, email, name from ${h.real('customers')} order by id`);
  const orderRow = async (id: unknown) => (await h.rows(`select customer_id from ${h.real('orders')} where id = ${String(id)}`))[0]!;
  const idOf = (res: { json: () => unknown }) => (res.json() as { data: { id: unknown } }).data.id;
  /** The people the audit says were made, by key. */
  const peopleMade = async () =>
    (await auditRepo(h.meta).list({ limit: 500 }))
      .filter((entry) => entry.action === 'record.create' && (entry.entity as { table?: string } | null)?.table?.endsWith(h.real('customers')))
      .map((entry) => String(((entry.entity as { pk: Record<string, unknown> }).pk)['id']));

  beforeAll(async () => {
    if (!available) return;
    h = await installInvoicing(dialect, staffShop());
    const made = h.reply['publicAccess'] as { keyId: string };
    await h.rows(`insert into ${h.real('customers')} (email, name) values ('lena@example.com', 'Lena')`);
    served = await servePublic(h, made.keyId);
    const hash = await adminPasswordHash();
    const roles = rolesRepo(h.meta);
    const user = async (email: string, slug: string) => {
      const made = await usersRepo(h.meta).create({ email, name: email.split('@')[0]!, passwordHash: hash });
      await roles.assignToUser(made.id, (await roles.findBySlug(slug))!.id);
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email, password: ADMIN_PASSWORD } });
      return sessionCookie(login.headers['set-cookie']);
    };
    admin = await user('desk@studio.dev', 'super-admin');
    const view = (await createPublicViews(h.meta).viewFor(h.connectionId))!;
    orders = view.model.tables.find((t) => t.name === h.real('orders'))!.id;
    customers = view.model.tables.find((t) => t.name === h.real('customers'))!.id;
    // Makes orders, and reads no people.
    const ordersOnly = await roles.create({ slug: 'orders-only', name: 'Orders only' });
    await permissionsRepo(h.meta).grant(ordersOnly.id, 'table', `${h.connectionId}/${orders}`, { read: true, create: true, update: false, delete: false, export: false, import: false } as never);
    blind = await user('blind@studio.dev', 'orders-only');
    // Reads and adds people, and some rows limit them: the reply goes through their reach.
    const desk = await roles.create({ slug: 'limited-desk', name: 'Limited desk' });
    const all = { read: true, create: true, update: false, delete: false, export: false, import: false };
    await permissionsRepo(h.meta).grant(desk.id, 'table', `${h.connectionId}/${orders}`, { ...all, rowLimit: { read: { reach: 'all' } } } as never);
    await permissionsRepo(h.meta).grant(desk.id, 'table', `${h.connectionId}/${customers}`, all as never);
    limited = await user('limited@studio.dev', 'limited-desk');
  }, 180_000);
  afterAll(async () => {
    if (!available) return;
    await served?.close();
    await h?.close();
  });

  it.skipIf(!available)('makes the walk-in a person from the address typed, filled as a guest\'s would be, and links the row', async () => {
    const before = await people();
    const res = await create(admin, orders, { email: 'Walk.In@Example.com', name: 'Walk-in Wes' });
    expect(res.statusCode, res.body).toBe(201);
    const after = await people();
    expect(after).toHaveLength(before.length + 1);
    const made = after.at(-1)!;
    expect(made).toMatchObject({ email: 'walk.in@example.com', name: 'Walk-in Wes' });
    expect(String((await orderRow(idOf(res)))['customer_id'])).toBe(String(made['id']));
    // The next row for the same address finds them on file: linked by nobody but the desk.
    const again = await create(admin, orders, { email: 'walk.in@example.com', name: 'Wes' });
    expect(again.statusCode, again.body).toBe(201);
    expect((await orderRow(idOf(again)))['customer_id']).toBeNull();
    expect(await people()).toHaveLength(after.length);
  });

  it.skipIf(!available)('links nobody, and makes nobody, for an address on file in any case', async () => {
    const before = await people();
    const res = await create(admin, orders, { email: ' LENA@example.com ', name: 'Lena?' });
    expect(res.statusCode, res.body).toBe(201);
    expect((await orderRow(idOf(res)))['customer_id']).toBeNull();
    expect(await people()).toEqual(before);
  });

  it.skipIf(!available)('leaves a row that names its person already alone', async () => {
    const before = await people();
    const res = await create(admin, orders, { email: 'someone.else@example.com', name: 'For Lena', customer_id: 1 });
    expect(res.statusCode, res.body).toBe(201);
    expect(String((await orderRow(idOf(res)))['customer_id'])).toBe('1');
    expect(await people()).toEqual(before);
  });

  it.skipIf(!available)('makes nobody for a caller who may not read people', async () => {
    const before = await people();
    const res = await create(blind, orders, { email: 'blind.typed@example.com', name: 'Typed blind' });
    expect(res.statusCode, res.body).toBe(201);
    expect((await orderRow(idOf(res)))['customer_id']).toBeNull();
    expect(await people()).toEqual(before);
  });

  it.skipIf(!available)('makes nobody from a table whose entry does not say staff', async () => {
    const before = await people();
    const res = await create(admin, customers, { email: 'direct@example.com', name: 'Direct' });
    expect(res.statusCode, res.body).toBe(201);
    expect(await people()).toHaveLength(before.length + 1);
  });

  it.skipIf(!available)('answers a caller some rows limit with the row they made, as any create', async () => {
    // Orders for a person on file make nobody: the next order's key is past every person's.
    const most = Math.max(...(await people()).map((one) => Number(one['id'])));
    for (let i = 0; i <= most; i += 1) expect((await create(admin, orders, { email: 'lena@example.com', name: 'Lena' })).statusCode).toBe(201);
    const res = await create(limited, orders, { email: 'limited.walk.in@example.com', name: 'Limited Lou' });
    expect(res.statusCode, res.body).toBe(201);
    const data = (res.json() as { data: Record<string, unknown> }).data;
    const made = (await people()).at(-1)!;
    expect(made).toMatchObject({ email: 'limited.walk.in@example.com', name: 'Limited Lou' });
    expect(String((await orderRow(data['id']))['customer_id'])).toBe(String(made['id']));
    // No person holds the row's key, so a reply judged as the people table would be the key alone.
    expect((await people()).some((one) => String(one['id']) === String(data['id']))).toBe(false);
    expect(data['_handedOver']).toBeUndefined();
    // Told as the same caller's plain create is told (its columns, masked alike).
    const plain = (await create(limited, orders, { email: 'lena@example.com', name: 'Lena' })).json() as { data: Record<string, unknown> };
    expect(Object.keys(data).sort()).toEqual(Object.keys(plain.data).sort());
    expect(data).toMatchObject({ name: 'Limited Lou', email: plain.data['email'] === null ? null : 'limited.walk.in@example.com' });
  });
  it.skipIf(!available)('takes back the person a refused save made, so the second try links them', async () => {
    const before = await people();
    const told = await peopleMade();
    // Refused by the database, after the address made its person: the retry key is another order's.
    expect((await create(admin, orders, { email: 'lena@example.com', name: 'Lena', client_key: 'taken-key-1' })).statusCode).toBe(201);
    const refused = await create(admin, orders, { email: 'second.try@example.com', name: 'Second Try', client_key: 'taken-key-1' });
    expect(refused.statusCode, refused.body).toBeGreaterThanOrEqual(400);
    // Taken back right after the answer, not before it.
    await vi.waitFor(async () => expect(await people()).toEqual(before));
    const again = await create(admin, orders, { email: 'second.try@example.com', name: 'Second Try', client_key: 'own-key-1' });
    expect(again.statusCode, again.body).toBe(201);
    const made = (await people()).at(-1)!;
    expect(made).toMatchObject({ email: 'second.try@example.com', name: 'Second Try' });
    expect(String((await orderRow(idOf(again)))['customer_id'])).toBe(String(made['id']));
    expect(await people()).toHaveLength(before.length + 1);
    // Announced once, when the row was saved: the person taken back never was.
    await vi.waitFor(async () => expect(await peopleMade()).toEqual([String(made['id']), ...told]));
  });

  it.skipIf(!available)('takes back the person of a refused row in a one-by-one create, and keeps the saved row\'s', async () => {
    expect((await create(admin, orders, { email: 'lena@example.com', name: 'Lena', client_key: 'taken-key-2' })).statusCode).toBe(201);
    const before = await people();
    const res = await served.composed.app.inject({
      method: 'POST',
      url: `/api/v1/data/${h.connectionId}/${encodeURIComponent(orders)}/one-by-one`,
      headers: { cookie: admin },
      payload: { creates: [{ email: 'bulk.refused@example.com', name: 'Bulk Refused', client_key: 'taken-key-2' }, { email: 'bulk.saved@example.com', name: 'Bulk Saved' }] },
    });
    expect(res.statusCode, res.body).toBeLessThan(300);
    const results = (res.json() as { results: { ok: boolean; id?: unknown }[] }).results;
    expect(results.map((one) => one.ok)).toEqual([false, true]);
    const after = await people();
    expect(after.map((one) => one['email'])).toEqual([...before.map((one) => one['email']), 'bulk.saved@example.com']);
    expect(String((await orderRow(results[1]!.id))['customer_id'])).toBe(String(after.at(-1)!['id']));
  });
});
