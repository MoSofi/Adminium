// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", AT AN ADD-ON THE PERSON WAS HANDED TO: with
 * `forget.copies`, what a posting made of their own orders goes in the same
 * save, its photos too. Found by the receipts of the rows linked to them,
 * never by the address on their row: they could have typed anybody's there.
 */
import { publicKeysRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { HOLDS_PEOPLE, vanKit, vanKitFiles } from './fixtures/van-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, maxLength = 120, more: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const [LEA, BEN, MIA] = ['lea@example.com', 'ben@example.com', 'mia@example.com'];

const shop: Doc = {
  manifestVersion: 1,
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  kind: 'app',
  key: 'shop',
  name: 'Shop',
  version: '1.0.0',
  description: { key: 'mft.shop.desc', fallback: 'A shop.' },
  categories: ['commerce'],
  compatibility: { minAdminiumVersion: '0.4.17', engines: ['postgres', 'mysql', 'sqlite'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), text('email', 200, { rules: { normalize: 'email' } }), text('phone', 40)] },
      {
        ref: 'orders',
        columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, text('ship_name', 80), text('email'), text('line1')],
        postings: [{ id: 'van', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'stops', action: 'stop' }, post: { on: { create: true } }, map: { name: 'ship_name', email: 'email', line1: 'line1' } }],
      },
    ],
  },
  pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 'mft.shop.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }, { side: 'customer', kind: 'spa', entry: 'index.html' }],
  addOns: { features: [{ id: 'own-van', label: { 'en-US': 'Own van' }, requires: ['van-kit'] }], suggests: [{ key: 'van-kit', range: '^1.0.0', reason: { 'en-US': 'Plans your own van.' } }] },
  people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'ship_name', holds: 'name', via: 'customer_id' }, { posting: 'van' }] }],
  publicAccess: [{ table: 'customers', methods: ['GET', 'PATCH'], select: ['name', 'email'], writable: ['name', 'phone'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true, forget: { columns: ['email', 'name', 'phone'], copies: true } }],
};

describe.each(LEGS)('a person who deletes their details, at an add-on — %s', (dialect, available) => {
  let s: LedgerApp;
  let served: Served;
  let g: ReturnType<typeof guest>;
  const stops = async () => (await s.rows('SELECT name, email, line1 FROM van_kit_stops ORDER BY id')).map((row) => [row['name'], row['email'], row['line1']]);

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit(HOLDS_PEOPLE);
    s = await ledgerApp(dialect, shop, { kit, files: vanKitFiles(kit), attach: true, install: { publicAccess: true } });
    await mailReady(s.h.meta);
    const key = (await publicKeysRepo(s.h.meta).list()).find((one) => one.managedBy === 'shop')!;
    served = await servePublic(s.h as never, key.id, { ADMINIUM_DATA_DIR: s.h.dataDir });
    g = guest(served, s.h as never);
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea', '${LEA}'), (2, 'Ben', '${BEN}'), (3, 'Mia', '${MIA}')`);
    const order = (customer: number | null, name: string, email: string) => s.made(s.make('boss', 'shop_orders', { customer_id: customer, ship_name: name, email, line1: `${name}'s door` }));
    await order(1, 'Lea', LEA);
    await order(2, 'Ben', BEN);
    // Nobody's: ordered as a guest, with Lea's address typed in.
    await order(null, 'Somebody', LEA);
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) SELECT id, id, 'Ida', 'porch', 'other' FROM van_kit_stops WHERE name <> 'Somebody'`);
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) SELECT id, id, 'photo' FROM van_kit_handovers`);
  }, 240_000);
  afterAll(async () => {
    await served?.close();
    await s?.close();
  });

  it.skipIf(!available)('takes their own along, with the photos, and nobody else\'s', async () => {
    const session = await g.signIn(LEA);
    const gone = await g.request('DELETE', '/account', { session });
    expect(gone.statusCode, gone.body).toBe(200);
    const [hers, ben, unknown] = await stops();
    expect(hers!.slice(1)).toEqual([null, null]);
    expect(String(hers![0])).not.toContain('Lea');
    expect([ben, unknown]).toEqual([['Ben', BEN, "Ben's door"], ['Somebody', LEA, "Somebody's door"]]);
    expect((await s.rows('SELECT to_name, left_where FROM van_kit_handovers ORDER BY id')).map((row) => [row['to_name'], row['left_where']])).toEqual([[null, null], ['Ida', 'porch']]);
    expect(await s.rows('SELECT id FROM van_kit_proofs')).toHaveLength(1);
  });

  it.skipIf(!available)('is not led to somebody else\'s by an address that is on their row now', async () => {
    const session = await g.signIn(MIA);
    await s.rows(`UPDATE shop_customers SET email = '${BEN}' WHERE id = 3`);
    await g.request('DELETE', '/account', { session });
    expect((await stops())[1]).toEqual(['Ben', BEN, "Ben's door"]);
  });
});
