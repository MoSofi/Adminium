// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON HOLDS OF AN ORDER THAT IS GONE, let go of by the period of the
 * order's own class: a stop whose order went in its time, or was deleted by
 * hand, is emptied once the period is over since it was handed over, its
 * photos deleted. One whose order is still there stays, and one of somebody on
 * hold, known by their address or by the key of their row. On every engine.
 */
import { auditRepo, holdsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { HOLDS_PEOPLE, vanKit, vanKitFiles } from './fixtures/van-kit/index.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';
import { weekIsOver } from './record-classes.helpers.js';

type Doc = Record<string, unknown>;
const DAY = 86_400_000;
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, maxLength = 120) => ({ ref, type: 'text', maxLength, nullable: true });
const date = (ref: string) => ({ ref, type: 'date', nullable: true });
const customer = { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true };

const shop = (): Doc => ({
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
      { ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), text('email')] },
      { ref: 'orders', columns: [pk, customer, text('ship_name', 80), text('email'), text('line1'), date('placed_on')], postings: [{ id: 'van', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'stops', action: 'stop' }, post: { on: { create: true } }, map: { name: 'ship_name', email: 'email', line1: 'line1' } }] },
      { ref: 'visits', columns: [pk, customer, date('day')], postings: [{ id: 'away', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'days', action: 'away' }, post: { on: { create: true } }, map: { person: 'customer_id', first_day: 'day', last_day: 'day' } }] },
    ],
  },
  recordClasses: [
    { key: 'orders', label: { 'en-US': 'Orders' }, tables: ['orders'], person: { orders: 'customer_id' }, keep: { n: 30, unit: 'days', from: ['placed_on'] }, then: 'delete' },
    { key: 'visits', label: { 'en-US': 'Visits' }, tables: ['visits'], person: { visits: 'customer_id' }, keep: { n: 30, unit: 'days', from: ['day']}, then: 'delete' },
  ],
  pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 'mft.shop.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  addOns: { features: [{ id: 'own-van', label: { 'en-US': 'Own van' }, requires: ['van-kit'] }], suggests: [{ key: 'van-kit', range: '^1.0.0', reason: { 'en-US': 'Plans your own van.' } }] },
  people: [
    {
      table: 'customers',
      kind: 'people',
      email: 'email',
      name: 'name',
      copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'ship_name', holds: 'name', via: 'customer_id' }, { posting: 'van' }, { posting: 'away' }],
    },
  ],
});

describe.each(LEGS)('what is left at an add-on of rows that are gone — %s', (dialect, available) => {
  let s: LedgerApp;
  const NOW = Date.now();
  const day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10);
  const nobody = { users: new Set<string>(), rows: new Set<string>(), subjects: new Set<string>() };
  const night = async (days: number) => {
    const run = () => sweepRecordClasses({ meta: s.h.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.h.manager }, NOW + days * DAY, nobody);
    await run();
    await weekIsOver(s.h.meta, NOW + days * DAY);
    const out = await run();
    expect(Object.values(out).map((one) => one!.failed)).toEqual([false, false]);
  };
  const order = (customer: number, name: string, email: string, placed = day(0)) => s.made(s.make('boss', 'shop_orders', { customer_id: customer, ship_name: name, email, line1: `${name}'s door`, placed_on: placed }));
  const doors = async () => (await s.rows('SELECT line1 FROM van_kit_stops ORDER BY id')).map((row) => row['line1']);
  const days = async () => (await s.rows('SELECT person_row FROM van_kit_days_off ORDER BY id')).map((row) => row['person_row']);

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit(HOLDS_PEOPLE, '1.0.0', { days_off: ['person_table', 'person_row'] });
    s = await ledgerApp(dialect, shop(), { kit, files: vanKitFiles(kit), attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea', 'lea@example.com'), (2, 'Ben', 'ben@example.com'), (3, 'Ada', 'ada@example.com')`);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('goes with the period of its class, and not before; not while its order is there, nor of somebody on hold', async () => {
    const deleted = await order(1, 'Lea', 'lea@example.com');
    const held = await order(2, 'Ben', 'ben@example.com');
    // Placed far ahead: its time does not come here.
    await order(3, 'Ada', 'ada@example.com', '2999-01-01');
    const stop = Number((await s.rows('SELECT id FROM van_kit_stops ORDER BY id'))[0]!['id']);
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) VALUES (1, ${String(stop)}, 'Ida', 'porch', 'other')`);
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) VALUES (1, 1, 'photo')`);
    const hold = await holdsRepo(s.h.meta).place({ connectionId: s.h.connectionId, appKey: 'shop', personTable: s.t('shop_customers'), personKey: '2', reason: 'A claim', placedBy: 'usr_owner' });
    for (const id of [deleted, held]) await s.rows(`DELETE FROM shop_orders WHERE id = ${String(id)}`);

    await night(20);
    expect(await doors()).toEqual(["Lea's door", "Ben's door", "Ada's door"]);
    await night(40);
    expect(await doors()).toEqual([null, "Ben's door", "Ada's door"]);
    expect((await s.rows('SELECT to_name, left_where, kind FROM van_kit_handovers'))[0]).toEqual({ to_name: null, left_where: null, kind: 'other' });
    expect(await s.rows('SELECT id FROM van_kit_proofs')).toEqual([]);
    // How many, and never whose.
    const said = (await auditRepo(s.h.meta).list({ limit: 200 })).filter((row) => row.action === 'privacy.records.swept').map((row) => (row.changes as { after: Doc & { copiesAtAddOns: Record<string, number> } }).after)
      .map((after) => ({ ...after, copiesAtAddOns: Object.fromEntries(Object.entries(after.copiesAtAddOns).map(([table, count]) => [table.replace(/^.*van_kit_/, ''), count])) }));
    expect(said).toEqual([{ app: 'shop', class: 'orders', then: 'delete', rows: 0, copiesAtAddOns: { stops: 1, handovers: 1, proofs: 1 } }]);

    await holdsRepo(s.h.meta).lift(hold.id, 'usr_owner');
    await night(41);
    expect(await doors()).toEqual([null, null, "Ada's door"]);
  });

  it.skipIf(!available)('goes after an order that went in its own time', async () => {
    await order(1, 'Lea', 'lea@example.com', day(-1));
    await night(60);
    expect((await s.rows('SELECT id FROM shop_orders')).length).toBe(1);
    expect(await doors()).toEqual([null, null, "Ada's door", null]);
  });

  it.skipIf(!available)('knows somebody on hold by the key of their row too', async () => {
    for (const id of [1, 2]) await s.made(s.make('boss', 'shop_visits', { customer_id: id, day: day(0) }));
    await s.rows('DELETE FROM shop_visits');
    const hold = await holdsRepo(s.h.meta).place({ connectionId: s.h.connectionId, appKey: 'shop', personTable: s.t('shop_customers'), personKey: '1', reason: 'A claim', placedBy: 'usr_owner' });
    await night(80);
    expect(await days()).toEqual(['1', null]);
    await holdsRepo(s.h.meta).lift(hold.id, 'usr_owner');
    await night(81);
    expect(await days()).toEqual([null, null]);
  });
});
