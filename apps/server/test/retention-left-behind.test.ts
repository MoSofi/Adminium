// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON HOLDS OF AN ORDER THAT IS GONE, let go of by the period of the
 * order's own class: a stop whose order went in its time, or was deleted by
 * hand, is emptied once the period is over since it was handed over, its
 * photos deleted. One whose order is still there stays, and one of somebody on
 * hold, known by their address, their number, the key of their row or the trace
 * of the order. In doubt it stays, and is counted. On every engine.
 */
import { auditRepo, holdsRepo, sharedRowsRepo } from '@adminium/meta';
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
      { ref: 'customers', keyField: 'name', columns: [pk, text('name', 80), text('email'), text('phone', 40)] },
      { ref: 'orders', columns: [pk, customer, text('ship_name', 80), text('email'), text('phone', 40), text('line1'), date('placed_on')], postings: [{ id: 'van', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'stops', action: 'stop' }, post: { on: { create: true } }, map: { name: 'ship_name', email: 'email', phone: 'phone', line1: 'line1' } }] },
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
      phone: 'phone',
      copies: [{ table: 'orders', column: 'phone', holds: 'phone', via: 'customer_id' }, { table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'ship_name', holds: 'name', via: 'customer_id' }, { posting: 'van' }, { posting: 'away' }],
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

/** The kit, with a stop that takes in the next order for the same door: it reads the door, and plans an update of the row that is there. */
function sharing(): { kit: Doc; files: Record<string, string> } {
  const kit = vanKit(HOLDS_PEOPLE, '1.0.0', { days_off: ['person_table', 'person_row'] });
  const ledger = (kit['addOn'] as { ledgers: { id: string; actions: Record<string, { reads: Doc[] }> }[] }).ledgers.find((one) => one.id === 'stops')!;
  ledger.actions['stop']!.reads.push({ as: 'door', table: 'stops', by: [{ column: 'line1', from: 'input.line1' }] });
  // A handover may be made of an order of its own: the parcel a neighbour's stop took in.
  (kit['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables.find((one) => one.ref === 'handovers')!.columns.push({ ref: 'receipt_id', type: 'fk', references: 'postings', nullable: true });
  const files = vanKitFiles(kit);
  const own = files['dist/server.js']!;
  const into = `
var alone = module.exports.rows;
module.exports = { rows: function (input) {
  var door = (input.reads.door || [])[0];
  if (input.phase !== 'post' || !door || own(input.reads.stop, input) !== null) return alone(input);
  return { rows: [{ op: 'update', table: 'stops', line: input.lines[0].line, key: { id: door.id }, set: { note: input.lines[0].inputs.name } }] };
} };
`;
  return { kit, files: { ...files, 'dist/server.js': `${own}${into}` } };
}

describe.each(LEGS)('while somebody is on hold, and a row two orders are on — %s', (dialect, available) => {
  let s: LedgerApp;
  const NOW = Date.now();
  const day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10);
  const nobody = { users: new Set<string>(), rows: new Set<string>(), subjects: new Set<string>() };
  const night = async (days: number) => {
    const run = () => sweepRecordClasses({ meta: s.h.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.h.manager }, NOW + days * DAY, nobody);
    await run();
    await weekIsOver(s.h.meta, NOW + days * DAY);
    expect(Object.values(await run()).map((one) => one!.failed)).toEqual([false, false]);
  };
  const order = (values: Doc) => s.made(s.make('boss', 'shop_orders', { placed_on: day(0), ...values }));
  const drop = async (id: number) => await s.rows(`DELETE FROM shop_orders WHERE id = ${String(id)}`);
  const doorOf = async (id: number) => (await s.rows(`SELECT line1 FROM van_kit_stops WHERE source_row = '${String(id)}'`))[0]!['line1'];
  /** What Record keeping says of the class. */
  const listed = async () => {
    const res = await s.send('boss', 'GET', '/api/v1/privacy/records/classes');
    expect(res.statusCode, res.body).toBe(200);
    const { apps } = (res.json() as { data: { apps: { classes: (Doc & { key: string })[] }[] } }).data;
    return apps.flatMap((app) => app.classes).find((one) => one.key === 'orders')!['copiesHeld'] as { rows: number } | null;
  };

  beforeAll(async () => {
    if (!available) return;
    const { kit, files } = sharing();
    s = await ledgerApp(dialect, shop(), { kit, files, attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email, phone) VALUES (1, 'Lea', 'lea@example.com', '+45 20 30 40 50'), (2, 'Ben', 'ben@example.com', '+45 60 70 80 90'), (3, 'Ada', 'ada@example.com', null)`);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('is known by the order it was made of, and by the number; in doubt it stays, and is counted', async () => {
    const orders = {
      // Ben, a known customer, with his address at work: only the order's own trace says so.
      work: await order({ customer_id: 2, ship_name: 'B.', email: 'ben@work.example', line1: 'work' }),
      // As a guest, with his number, written another way.
      number: await order({ ship_name: 'B.', email: 'b@else.example', phone: '60 70 80 90', line1: 'number' }),
      // As a guest, with an address he had once: the log keeps no addresses, so nobody can say.
      before: await order({ ship_name: 'B.', email: 'ben@before.example', line1: 'before' }),
      // A guest nobody knows: it may be Ben.
      guest: await order({ ship_name: 'Somebody', email: 'who@else.example', line1: 'guest' }),
      // Lea is known and not on hold: by the order's trace, and by her address.
      lea: await order({ customer_id: 1, ship_name: 'L.', email: 'lea@work.example', line1: 'lea' }),
      leaGuest: await order({ ship_name: 'Lea', email: 'LEA@example.com', line1: 'lea guest' }),
      // Her address, and his name.
      both: await order({ ship_name: 'Ben', email: 'lea@example.com', line1: 'both' }),
    };
    for (const email of ['ben@before.example', 'ben@example.com']) expect((await s.change('boss', 'shop_customers', 2, { email })).statusCode).toBe(200);
    for (const id of Object.values(orders)) await drop(id);
    const hold = await holdsRepo(s.h.meta).place({ connectionId: s.h.connectionId, appKey: 'shop', personTable: s.t('shop_customers'), personKey: '2', reason: 'A claim', placedBy: 'usr_owner' });
    await night(40);
    const left = async () => Object.fromEntries(await Promise.all(Object.entries(orders).map(async ([name, id]) => [name, await doorOf(id)] as const)));
    expect(await left()).toEqual({ work: 'work', number: 'number', before: 'before', guest: 'guest', lea: null, leaGuest: null, both: 'both' });
    expect(await listed()).toMatchObject({ rows: 3 });

    await holdsRepo(s.h.meta).lift(hold.id, 'usr_owner');
    await night(41);
    expect(new Set(Object.values(await left()))).toEqual(new Set([null]));
    expect(await listed()).toBeNull();
  });

  it.skipIf(!available)('a stop of two orders goes with the last of them', async () => {
    const adas = await order({ customer_id: 3, ship_name: 'Ada', email: 'ada@example.com', line1: 'Shared 1' });
    const leas = await order({ customer_id: 1, ship_name: 'Lea', email: 'lea@example.com', line1: 'Shared 1', placed_on: '2999-01-01' });
    const [stop, more] = await s.rows(`SELECT id, note, source_row FROM van_kit_stops WHERE line1 = 'Shared 1'`);
    expect([stop!['note'], stop!['source_row'], more]).toEqual(['Lea', String(adas), undefined]);
    const table = s.t('van_kit_stops');
    const door = async () => (await s.rows(`SELECT line1 FROM van_kit_stops WHERE id = ${String(stop!['id'])}`))[0]!['line1'];
    const on = async () => [...(await sharedRowsRepo(s.h.meta).of(s.h.connectionId, table, [String(stop!['id'])])).values()].flat().map(({ table: of, key }) => [of, key]);
    expect(await on()).toEqual([[s.t('shop_orders'), String(leas)]]);

    await drop(adas);
    await night(60);
    expect(await door()).toBe('Shared 1');
    await drop(leas);
    await night(61);
    expect(await door()).toBeNull();
    expect(await on()).toEqual([]);
  });

  it.skipIf(!available)('what hangs on a stop and is made of an order that is still there stays: at night, and when somebody else is erased', async () => {
    const receiptOf = async (id: number) => (await s.rows(`SELECT id, receipt_id FROM van_kit_stops WHERE source_row = '${String(id)}' ORDER BY id DESC`))[0]!;
    const adas = await order({ customer_id: 3, ship_name: 'Ada', email: 'ada@example.com', line1: 'Hers', placed_on: '2999-01-01' });
    const leas = [await order({ customer_id: 1, ship_name: 'Lea', email: 'lea@example.com', line1: 'Gone' }), await order({ customer_id: 1, ship_name: 'Lea', email: 'lea@example.com', line1: 'Erased', placed_on: '2999-01-01' })];
    const stops = await Promise.all(leas.map(receiptOf));
    const parcel = (await receiptOf(adas))['receipt_id'];
    for (const [index, stop] of stops.entries()) await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind, receipt_id) VALUES (${String(index + 1)}, ${String(stop['id'])}, 'Ada', 'porch', 'other', ${String(parcel)})`);
    const names = async () => (await s.rows('SELECT to_name FROM van_kit_handovers ORDER BY id')).map((row) => row['to_name']);
    const lines = async () => (await s.rows(`SELECT line1 FROM van_kit_stops WHERE id IN (${stops.map((stop) => String(stop['id'])).join(', ')}) ORDER BY id`)).map((row) => row['line1']);

    await drop(leas[0]!);
    await night(80);
    expect([await lines(), await names()]).toEqual([[null, 'Erased'], ['Ada', 'Ada']]);
    const erased = await s.send('boss', 'POST', '/api/v1/privacy/erase', { address: 'lea@example.com', confirm: 'lea@example.com' });
    expect(erased.statusCode, erased.body).toBe(200);
    expect([await lines(), await names()]).toEqual([[null, null], ['Ada', 'Ada']]);
  });
});

describe.each(LEGS)('a stop two orders are on, and whoever is erased — %s', (dialect, available) => {
  let s: LedgerApp;
  const order = (customerId: number, name: string, line1: string) => s.made(s.make('boss', 'shop_orders', { customer_id: customerId, ship_name: name, email: `${name.toLowerCase()}@example.com`, line1, placed_on: '2999-01-01' }));
  const erase = async (address: string) => {
    const res = await s.send('boss', 'POST', '/api/v1/privacy/erase', { address, confirm: address });
    expect(res.statusCode, res.body).toBe(200);
  };
  /** Two orders for one door: the first makes the stop, the second is put into it, with the name on it as a note. */
  const shared = async (line1: string, first: [number, string], second: [number, string]) => {
    const maker = await order(...first, line1);
    await order(...second, line1);
    const rows = await s.rows(`SELECT id FROM van_kit_stops WHERE source_row = '${String(maker)}'`);
    expect(rows).toHaveLength(1);
    return Number(rows[0]!['id']);
  };
  const stop = async (id: number) => (await s.rows(`SELECT name, email, note, line1 FROM van_kit_stops WHERE id = ${String(id)}`))[0];
  const on = async (ids: readonly number[]) => [...(await sharedRowsRepo(s.h.meta).of(s.h.connectionId, s.t('van_kit_stops'), ids.map(String))).values()].flat().length;

  beforeAll(async () => {
    if (!available) return;
    const { kit, files } = sharing();
    s = await ledgerApp(dialect, shop(), { kit, files, attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea', 'lea@example.com'), (2, 'Ben', 'ben@example.com'), (3, 'Ada', 'ada@example.com'), (4, 'Kim', 'kim@example.com')`);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('hers goes, the other one keeps the delivery; the door goes with the last of them', async () => {
    const made = await shared('Door 1', [1, 'Lea'], [3, 'Ada']);
    const joined = await shared('Door 2', [2, 'Ben'], [1, 'Lea']);
    await erase('lea@example.com');
    expect(await stop(made)).toEqual({ name: 'Erased person', email: null, note: 'Ada', line1: 'Door 1' });
    expect(await stop(joined)).toEqual({ name: 'Ben', email: 'ben@example.com', note: null, line1: 'Door 2' });
    await erase('ada@example.com');
    expect(await stop(made)).toMatchObject({ note: null });
    expect(await stop(joined)).toEqual({ name: 'Ben', email: 'ben@example.com', note: null, line1: 'Door 2' });
  });

  it.skipIf(!available)('the notes of it go with it: when it is deleted, and when its table is dropped', async () => {
    const [deleted, dropped] = [await shared('Door 3', [2, 'Ben'], [4, 'Kim']), await shared('Door 4', [2, 'Ben'], [4, 'Kim'])];
    expect(await on([deleted, dropped])).toBe(2);
    const res = await s.remove('boss', 'van_kit_stops', deleted);
    expect(res.statusCode, res.body).toBeLessThan(300);
    expect([await on([deleted]), await on([dropped])]).toEqual([0, 1]);
    for (const [path, payload] of [['apps/shop', { confirmKey: 'shop' }], ['add-ons/van-kit', { dropTables: true, confirmKey: 'van-kit' }]] as const) {
      const gone = await s.send('boss', 'DELETE', `/api/v1/${path}`, payload);
      expect(gone.statusCode, gone.body).toBe(200);
    }
    expect(await on([dropped])).toBe(0);
  });
});
