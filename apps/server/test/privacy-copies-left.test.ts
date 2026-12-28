// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON STILL HOLDS OF PEOPLE REMOVED WHILE IT DIDN'T SAY SO, on
 * SQLite, Postgres and MySQL: the app's rows as a removal left them, the
 * add-on's stops, hand-overs, messages, photos and days off still full.
 *
 *  - They are emptied by themselves where both rows are sure: the person was
 *    removed, and their order was emptied with them, or the law keeps it and it
 *    was handed over before the app wrote down that they were removed. Photos go
 *    with their files, and the log says no more than the row.
 *  - NOBODY ELSE'S ROW MOVES: another customer's, an order with somebody's
 *    name again, a customer who never gave one.
 *  - What isn't sure is on the list for a person: a customer whose fields are
 *    blank and nothing says why, an order kept by law with no word of when, a
 *    stop two orders are on. Emptied on their word, or right for good.
 *  - A hold keeps it all, and it is looked at again when the hold ends.
 *  - Once for each add-on and each time it says something else; never on a
 *    database that is read-only; a database that is away waits.
 */
import { auditRepo, filesRepo, holdsRepo, settingsRepo, sharedRowsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPIES_EMPTIED, COPIES_LEFT, createCopiesLeft, type CopiesLeftDeps } from '../src/privacy/copies-left.js';
import { createMaybeRemoved, type MaybeRow } from '../src/privacy/maybe-removed.js';
import { HOLDS_PEOPLE, vanKit, vanKitFiles } from './fixtures/van-kit/index.js';
import { createTestFileStore } from './helpers/file-store.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, maxLength = 120, extra: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...extra });
const status = { ref: 'status', type: 'enum', enum: ['paid', 'packed', 'cancelled'], default: 'paid' };
const states = { column: 'status', initial: 'paid', moves: { paid: ['packed', 'cancelled'], packed: ['paid', 'cancelled'], cancelled: ['paid'] } };
const van = (id: string) => ({ id, needs: 'own-van', into: { addOn: 'van-kit', ledger: 'stops', action: 'stop' }, post: { on: { to: ['packed'] } }, reverse: { on: { to: ['paid', 'cancelled'], from: ['packed'] } }, onChange: 'repost', map: { name: 'ship_name', email: 'email', phone: 'phone', line1: 'line1', town: 'town' } });
const orderColumns = [pk, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, text('ship_name', 80), text('email'), text('phone', 40), text('line1'), text('town', 80), status];
const copiesOf = (table: string, posting: string) => [{ table, column: 'email', holds: 'email', via: 'customer_id' }, { table, column: 'ship_name', holds: 'name', via: 'customer_id' }, { posting }];

/** A shop whose orders may go and whose sales the law keeps; it writes down when somebody was removed. */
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
      { ref: 'customers', keyField: 'name', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, text('email', 120, { unique: true, semantic: 'email' }), { ref: 'forgotten_at', type: 'timestamptz', nullable: true }] },
      { ref: 'orders', states, columns: orderColumns, postings: [van('van')] },
      { ref: 'sales', keep: { law: 'tax' }, states, columns: orderColumns, postings: [van('sold')] },
      { ref: 'visits', columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'day', type: 'date', nullable: true }], postings: [{ id: 'away', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'days', action: 'away' }, post: { on: { create: true } }, map: { person: 'customer_id', first_day: 'day', last_day: 'day' } }] },
    ],
  },
  pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 'mft.shop.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  addOns: { features: [{ id: 'own-van', label: { 'en-US': 'Own van' }, requires: ['van-kit'] }], suggests: [{ key: 'van-kit', range: '^1.0.0', reason: { 'en-US': 'Plans your own van.' } }] },
  people: [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [...copiesOf('orders', 'van'), ...copiesOf('sales', 'sold'), { posting: 'away' }] }],
  publicAccess: [{ table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true, forget: { columns: ['email'], stamp: 'forgotten_at' } }],
});

const ERASED = 'Erased person';
const LONG_AGO = '2020-01-01 10:00:00';
const LATER = '2036-01-01 10:00:00';

describe.each(LEGS)('what an add-on still holds of people removed before — %s', (dialect, available) => {
  let s: LedgerApp;
  let boss: string;
  const url = '/api/v1/privacy/texts-left';
  const deps = (more: Partial<CopiesLeftDeps> = {}): CopiesLeftDeps => ({
    meta: s.h.meta,
    manager: s.h.manager,
    letGo: { storage: createTestFileStore({ dataDir: s.h.dataDir, meta: s.h.meta }) },
    enqueue: (job) => s.served.composed.jobs.enqueue(job),
    ...more,
  });
  const look = (more: Partial<CopiesLeftDeps> = {}) => createCopiesLeft(deps(more)).settle();
  const state = () => settingsRepo(s.h.meta).get(COPIES_LEFT);
  const entries = async () => (await auditRepo(s.h.meta).list({ action: COPIES_EMPTIED })).map((one) => one.changes);
  const listed = async () => ((await state())?.maybe ?? []).map((one) => `${one.table.split('.').at(-1)!.replace('van_kit_', '')} ${one.key}`).sort();
  /** An order packed for the van, and its stop with a hand-over and a message. */
  const packed = async (table: 'orders' | 'sales', customer: number | null, name: string): Promise<{ order: number; stop: number }> => {
    const email = `${name.split(' ')[0]!.toLowerCase()}@example.com`;
    const order = await s.made(s.make('boss', `shop_${table}`, { customer_id: customer, ship_name: name, email, phone: '+49 431 1234', line1: 'Elm Row 1', town: 'Kiel' }));
    const moved = await s.change('boss', `shop_${table}`, order, { status: 'packed' });
    expect(moved.statusCode, moved.body).toBe(200);
    const stop = Number((await s.rows(`SELECT id FROM van_kit_stops WHERE source_table = 'shop:${table}' AND source_row = '${String(order)}'`))[0]!['id']);
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) VALUES (${String(stop)}, ${String(stop)}, '${name}', 'porch', 'self')`);
    return { order, stop };
  };
  const customer = (id: number, name: string) => s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (${String(id)}, '${name}', '${name.split(' ')[0]!.toLowerCase()}@example.com')`);
  /** What a removal before left: the customer's row, and their orders, but nothing of the add-on's. */
  const removed = async (id: number, at: string | null = null, name = ERASED) => {
    await s.rows(`UPDATE shop_customers SET name = '${name}', email = NULL, forgotten_at = ${at === null ? 'NULL' : `'${at}'`} WHERE id = ${String(id)}`);
    await s.rows(`UPDATE shop_orders SET ship_name = NULL, email = NULL WHERE customer_id = ${String(id)}`);
  };
  const stop = async (id: number) => (await s.rows(`SELECT * FROM van_kit_stops WHERE id = ${String(id)}`))[0]!;
  const handover = async (id: number) => (await s.rows(`SELECT to_name, left_where, kind FROM van_kit_handovers WHERE id = ${String(id)}`))[0]!;
  const readOnly = (on: boolean) => s.h.manager.connections.update(s.h.connectionId, { readOnly: on });
  const place = (personKey: string) => holdsRepo(s.h.meta).place({ connectionId: s.h.connectionId, personTable: s.t('shop_customers'), personKey, appKey: 'shop', reason: 'A dispute', placedBy: boss });

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit(HOLDS_PEOPLE, '1.0.0', { days_off: ['person_table', 'person_row'] });
    s = await ledgerApp(dialect, shop(), { kit, files: vanKitFiles(kit), attach: true });
    boss = (await usersRepo(s.h.meta).findByEmail('boss@ledger-app.test'))!.id;
    // The server's own look after its start is over before the first row is there.
    await vi.waitFor(async () => expect((await state())?.by).toBeNull(), { timeout: 60_000, interval: 50 });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });
  beforeEach(async () => {
    if (!available) return;
    await readOnly(false);
    const { db } = s.h.meta;
    await db.deleteFrom('adminium_settings').where('key', '=', COPIES_LEFT).execute();
    await db.deleteFrom('adminium_audit_log').execute();
    for (const table of ['adminium_holds', 'adminium_shared_rows']) await db.deleteFrom(table as never).execute();
    for (const table of ['van_kit_proofs', 'van_kit_tries', 'van_kit_messages', 'van_kit_handovers', 'van_kit_stops', 'van_kit_days_off', 'van_kit_postings', 'shop_orders', 'shop_sales', 'shop_visits', 'shop_customers']) await s.rows(`DELETE FROM ${table}`);
  });

  it.skipIf(!available)('empties what was made of an order that was emptied with its customer, and nobody else’s, once', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Ben Other');
    const [hers, his] = [await packed('orders', 1, 'Lea Brandt'), await packed('orders', 2, 'Ben Other')];
    await s.rows(`INSERT INTO van_kit_messages (id, stop_id, to_email, kind) VALUES (1, ${String(hers.stop)}, 'lea@example.com', 'soon'), (2, ${String(his.stop)}, 'ben@example.com', 'soon')`);
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) VALUES (1, ${String(hers.stop)}, 'photo'), (2, ${String(his.stop)}, 'photo')`);
    const files: string[] = [];
    for (const id of [1, 2]) {
      const file = await filesRepo(s.h.meta).create({ filename: `door${String(id)}.jpg`, mime: 'image/jpeg', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'upload', uploadedBy: null, entity: { connectionId: s.h.connectionId, table: s.t('van_kit_proofs'), pk: { id }, label: String(id) } } as never);
      await s.rows(`UPDATE van_kit_proofs SET file = '${file.id}' WHERE id = ${String(id)}`);
      files.push(file.id);
    }
    // Her name in the log of the stop, as staff changed it.
    for (const one of [hers, his]) expect((await s.change('boss', 'van_kit_stops', one.stop, { note: `For ${String((await stop(one.stop))['name'])}` })).statusCode).toBe(200);
    await removed(1);
    const before = [await stop(his.stop), await handover(his.stop)];
    await look();

    expect(await stop(hers.stop)).toMatchObject({ email: null, phone: null, line1: null, town: null, note: null, state: 'waiting', source_row: String(hers.order) });
    expect(String((await stop(hers.stop))['name'])).not.toMatch(/Lea/);
    expect(await handover(hers.stop)).toEqual({ to_name: null, left_where: null, kind: 'self' });
    expect((await s.rows('SELECT to_email FROM van_kit_messages ORDER BY id')).map((row) => row['to_email'])).toEqual([null, 'ben@example.com']);
    expect((await s.rows('SELECT id FROM van_kit_proofs')).map((row) => Number(row['id']))).toEqual([2]);
    const there = (await s.h.meta.db.selectFrom('adminium_files').select('id').execute()).map((row) => row.id);
    expect([there.includes(files[0]!), there.includes(files[1]!)]).toEqual([false, true]);
    expect([await stop(his.stop), await handover(his.stop)]).toEqual(before);
    const log = JSON.stringify(await s.h.meta.db.selectFrom('adminium_audit_log').select(['entityTable', 'changes']).where('entityTable', 'like', '%van_kit_stops%').execute());
    expect([log.includes('For Lea'), log.includes('For Ben')]).toEqual([false, true]);
    expect(await entries()).toEqual([{ after: { addOn: 'van-kit', rows: 4 } }]);
    expect(await state()).toEqual({ by: null, seen: [{ connection: s.h.connectionId, addOn: 'van-kit', says: expect.any(String) }] });

    // Done: what is written from now on is nobody's work here.
    await s.rows(`UPDATE van_kit_stops SET town = 'Bonn' WHERE id = ${String(hers.stop)}`);
    await look();
    expect((await stop(hers.stop))['town']).toBe('Bonn');
    expect(await entries()).toHaveLength(1);
  });

  it.skipIf(!available)('of an order the law keeps, only what was handed over before they were removed; the rest is asked', async () => {
    for (const [id, name] of [[1, 'Lea Brandt'], [2, 'Mia Second'], [3, 'Ola Third'], [4, 'Ben Other']] as const) await customer(id, name);
    const [lea, mia, ola, ben] = [await packed('sales', 1, 'Lea Brandt'), await packed('sales', 2, 'Mia Second'), await packed('sales', 3, 'Ola Third'), await packed('sales', 4, 'Ben Other')];
    await removed(1, LATER);
    // No word of when, and handed over since.
    await removed(2);
    await removed(3, LONG_AGO);
    await look();
    expect((await stop(lea.stop))['email']).toBeNull();
    expect((await handover(lea.stop))['to_name']).toBeNull();
    expect((await s.rows(`SELECT ship_name FROM shop_sales WHERE id = ${String(lea.order)}`))[0]).toEqual({ ship_name: 'Lea Brandt' });
    for (const [one, name] of [[mia, 'Mia Second'], [ola, 'Ola Third'], [ben, 'Ben Other']] as const) expect([(await stop(one.stop))['name'], (await handover(one.stop))['to_name']]).toEqual([name, name]);
    expect(await listed()).toEqual([mia, ola].flatMap((one) => [`handovers ${String(one.stop)}`, `stops ${String(one.stop)}`]).sort());
    expect(await entries()).toEqual([{ after: { addOn: 'van-kit', rows: 2, unsure: 4 } }]);
  });

  it.skipIf(!available)('leaves an order that names somebody again, and a customer who never gave a name', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Kim Later');
    const [again, blank] = [await packed('orders', 1, 'Kai Newer'), await packed('orders', 2, 'Kim Later')];
    // The row is somebody's again: their name stands on the order and on the stop.
    await s.rows(`UPDATE shop_customers SET name = '${ERASED}', email = NULL WHERE id = 1`);
    // Nothing says that this one was removed, and the order still names them.
    await s.rows(`UPDATE shop_customers SET name = '', email = NULL WHERE id = 2`);
    await look();
    expect([(await stop(again.stop))['name'], (await stop(blank.stop))['name']]).toEqual(['Kai Newer', 'Kim Later']);
    expect(await state()).toMatchObject({ by: null, seen: [expect.anything()] });
    expect(await listed()).toEqual([]);
    expect(await entries()).toEqual([]);
  });

  it.skipIf(!available)('asks where fields are blank and nothing says why: of a customer, of a guest’s order, of a sale kept by law', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Mia Second');
    const [lea, guest, mia] = [await packed('orders', 1, 'Lea Brandt'), await packed('orders', null, 'Gil Guest'), await packed('sales', 2, 'Mia Second')];
    await removed(1, null, '');
    await removed(2, null, '');
    await s.rows(`UPDATE shop_orders SET ship_name = NULL, email = NULL WHERE id = ${String(guest.order)}`);
    await look();
    for (const [one, name] of [[lea, 'Lea Brandt'], [guest, 'Gil Guest'], [mia, 'Mia Second']] as const) expect((await stop(one.stop))['name']).toBe(name);
    expect(await listed()).toEqual([lea, guest, mia].flatMap((one) => [`handovers ${String(one.stop)}`, `stops ${String(one.stop)}`]).sort());
    // By their keys, never what they say.
    expect(JSON.stringify([await state(), await entries()])).not.toMatch(/Lea|Gil|Mia|example/);
  });

  it.skipIf(!available)('empties a day that names the person by their key, also when what it was made of is gone', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Ben Other');
    for (const id of [1, 2, 1]) await s.made(s.make('boss', 'shop_visits', { customer_id: id, day: '2026-12-01' }));
    await s.rows('DELETE FROM shop_visits WHERE id = (SELECT * FROM (SELECT min(id) FROM shop_visits) AS one)');
    await removed(1, LATER);
    await look();
    expect((await s.rows('SELECT person_row FROM van_kit_days_off ORDER BY id')).map((row) => row['person_row'])).toEqual([null, '2', null]);
    expect(await listed()).toEqual([]);
  });

  it.skipIf(!available)('never empties a stop somebody else’s order is on as well: it is asked, without what the other one says', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Ben Other');
    const [hers, his] = [await packed('orders', 1, 'Lea Brandt'), await packed('orders', 2, 'Ben Other')];
    for (const order of [hers.order, his.order]) await sharedRowsRepo(s.h.meta).add({ connectionId: s.h.connectionId, table: s.t('van_kit_stops'), key: String(hers.stop) }, { table: s.t('shop_orders'), key: String(order) }, Date.now());
    await removed(1);
    await look();
    expect(await stop(hers.stop)).toMatchObject({ name: 'Lea Brandt', email: 'lea@example.com', town: 'Kiel' });
    const mine = (await state())!.maybe!.find((one) => one.table === s.t('van_kit_stops'))!;
    // The street, the town and the number stand on Ben's order as well.
    expect([mine.key, [...mine.columns].sort()]).toEqual([String(hers.stop), ['email', 'name']]);
    expect((await stop(his.stop))['name']).toBe('Ben Other');
  });

  it.skipIf(!available)('keeps to a hold, and looks again when it has ended', async () => {
    await customer(1, 'Lea Brandt');
    await customer(2, 'Mia Second');
    const [lea, mia] = [await packed('orders', 1, 'Lea Brandt'), await packed('orders', 2, 'Mia Second')];
    await removed(1);
    await removed(2);
    const hold = await place('1');
    await look();
    expect([(await stop(lea.stop))['name'], (await stop(mia.stop))['email']]).toEqual(['Lea Brandt', null]);
    expect((await state())!.held).toEqual([{ connection: s.h.connectionId, addOn: 'van-kit', holds: [hold.id] }]);
    await look();
    expect((await stop(lea.stop))['name']).toBe('Lea Brandt');
    await holdsRepo(s.h.meta).lift(hold.id, boss);
    await look();
    expect((await stop(lea.stop))['email']).toBeNull();
    expect((await state())!.held).toBeUndefined();
  });

  it.skipIf(!available)('writes to no read-only database, and waits for one that is away', async () => {
    await customer(1, 'Lea Brandt');
    const { stop: id } = await packed('orders', 1, 'Lea Brandt');
    await removed(1);
    await readOnly(true);
    await look();
    expect([(await stop(id))['name'], await state()]).toEqual(['Lea Brandt', null]);
    await readOnly(false);
    await look({ manager: { ...s.h.manager, data: async () => Promise.reject(new Error('away')) } as never });
    expect([(await stop(id))['name'], await state()]).toEqual(['Lea Brandt', null]);
    await Promise.all([look(), look()]);
    expect((await stop(id))['email']).toBeNull();
    expect(await entries()).toHaveLength(1);
  });

  describe.skipIf(!available)('the list for a person', () => {
    interface Shown { table: string; key: string; addOn: string | null; whole: boolean; texts: { column: string; text: string; after: string | null }[] }
    const shown = async () => ((await s.send('boss', 'GET', url)).json() as { data: { total: number; more: number; rows: Shown[] } }).data;
    const decide = async (action: 'empty' | 'keep', keys: [string, number][]) => (await s.send('boss', 'POST', url, { action, rows: keys.map(([table, key]) => ({ connectionId: s.h.connectionId, table: s.t(table), key: String(key) })) })).json();
    const two = async () => {
      await customer(1, 'Lea Brandt');
      await customer(2, 'Mia Second');
      const both = [await packed('orders', 1, 'Lea Brandt'), await packed('orders', 2, 'Mia Second')] as const;
      await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) VALUES (1, ${String(both[0].stop)}, 'photo')`);
      await removed(1, null, '');
      await removed(2, null, '');
      await look();
      return both;
    };

    it('shows whose row it is, empties on somebody’s word, and never asks again of one that is right', async () => {
      const [lea, mia] = await two();
      const { total, rows } = await shown();
      expect([total, new Set(rows.map((one) => one.addOn))]).toEqual([5, new Set(['Van kit'])]);
      const hers = rows.find((one) => one.table === s.t('van_kit_stops') && one.key === String(lea.stop))!;
      expect(hers.whole).toBe(false);
      expect(hers.texts).toEqual(expect.arrayContaining([expect.objectContaining({ column: 'name', text: 'Lea Brandt', after: ERASED }), expect.objectContaining({ column: 'email', text: 'lea@example.com', after: null })]));
      expect(rows.find((one) => one.table === s.t('van_kit_proofs'))).toMatchObject({ key: '1', whole: true });

      expect(await decide('empty', [['van_kit_stops', lea.stop], ['van_kit_proofs', 1]])).toEqual({ data: { rows: 2, kept: 0 } });
      expect([(await stop(lea.stop))['email'], await s.rows('SELECT id FROM van_kit_proofs'), (await handover(lea.stop))['to_name']]).toEqual([null, [], 'Lea Brandt']);
      expect(await decide('keep', [['van_kit_stops', mia.stop], ['van_kit_handovers', mia.stop]])).toEqual({ data: { rows: 2, kept: 0 } });
      expect(await listed()).toEqual([`handovers ${String(lea.stop)}`]);

      // The add-on says something else in its next version: looked through again, and those stay right.
      const { seen: _seen, ...rest } = (await state())!;
      await settingsRepo(s.h.meta).set(COPIES_LEFT, { ...rest, seen: [] });
      await look();
      expect(await listed()).toEqual([`handovers ${String(lea.stop)}`]);
      expect((await stop(mia.stop))['name']).toBe('Mia Second');
    });

    /** Many more hand-overs of one stop, each with the name. */
    const many = (count: number, from: number, to: number, name: string) => s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) VALUES ${Array.from({ length: count }, (_, at) => `(${String(from + at)}, ${String(to)}, '${name}', 'porch', 'self')`).join(', ')}`);
    const named = async (name: string) => Number((await s.rows(`SELECT count(*) AS n FROM van_kit_handovers WHERE to_name = '${name}'`))[0]!['n']);
    /** What a person does: empties all of those shown, until nothing is there any more. */
    const decideAll = async (lists: ReturnType<typeof createMaybeRemoved>): Promise<number> => {
      let decided = 0;
      for (let round = 0; round < 80; round += 1) {
        const { rows, more, looking } = await lists.list(null);
        if (looking || (rows.length === 0 && more > 0)) await new Promise((next) => setTimeout(next, 50));
        else if (rows.length === 0) return decided;
        else decided += (await lists.decide(null, 'empty', rows)).rows;
      }
      throw new Error('it never ends');
    };

    /** Orders of one customer, each with a stop and 101 hand-overs: 102 rows an order. */
    const orders = async (count: number, id: number, name: string) => {
      await customer(id, name);
      const out = [];
      for (let at = 0; at < count; at += 1) {
        const one = await packed('orders', id, name);
        await many(100, one.stop * 1_000 + 10_000, one.stop, name);
        out.push(one);
      }
      await removed(id, null, '');
      return out;
    };
    const again = async () => {
      const { seen: _seen, ...rest } = (await state())!;
      await settingsRepo(s.h.meta).set(COPIES_LEFT, { ...rest, seen: [] });
      await look();
    };

    it('goes on after the list was full: once those on it are decided the next are looked for, until none is left', async () => {
      const stops = await orders(6, 1, 'Lea Brandt');
      await look();
      // What was made of one order stays together, so the fifth is there whole and nothing of the sixth.
      expect(await shown()).toMatchObject({ total: 510, more: 102 });
      expect((await state())!.more).toEqual([{ connection: s.h.connectionId, addOn: 'van-kit', app: 'shop', count: 102 }]);
      // Somebody who has another app's people is told nothing of it.
      expect(await createMaybeRemoved(deps()).list(new Set(['another']))).toMatchObject({ rows: [], total: 0, more: 0 });
      // Nothing is looked through again while there is something to decide.
      await look();
      expect(await entries()).toHaveLength(1);
      expect(await decideAll(createMaybeRemoved({ ...deps(), lookOn: () => void look() }))).toBe(612);
      expect(await named('Lea Brandt')).toBe(0);
      for (const one of stops) expect((await stop(one.stop))['email']).toBeNull();
      expect(await shown()).toMatchObject({ rows: [], total: 0, more: 0 });
      expect((await state())!.more).toBeUndefined();
    }, 240_000);

    it('goes on at the next hour where nobody could look on at once, and by the page’s own answer', async () => {
      await orders(6, 1, 'Lea Brandt');
      await look();
      const lists = createMaybeRemoved(deps());
      const first = async (decide: (rows: MaybeRow[]) => Promise<unknown>) => {
        for (let at = 0; at < 11; at += 1) await decide((await lists.list(null)).rows);
      };
      await first((rows) => lists.decide(null, 'empty', rows));
      expect(await lists.list(null)).toMatchObject({ rows: [], total: 0, more: 102 });
      await look();
      expect(await lists.list(null)).toMatchObject({ total: 102, more: 0 });
      await decideAll(lists);

      await orders(6, 2, 'Mia Second');
      await again();
      expect(await shown()).toMatchObject({ total: 510, more: 102 });
      await first(async (rows) => expect((await s.send('boss', 'POST', url, { action: 'empty', rows: rows.map(({ connectionId, table, key }) => ({ connectionId, table, key })) })).statusCode).toBe(200));
      await vi.waitFor(async () => expect(await shown()).toMatchObject({ total: 102, more: 0 }), { timeout: 30_000, interval: 100 });
      await vi.waitFor(async () => expect((await state())!.by).toBeNull(), { timeout: 30_000, interval: 50 });
      await decideAll(lists);
      expect(await named('Mia Second')).toBe(0);
    }, 240_000);

    it('keeps one that was asked about on a full list, and one on hold takes nobody’s room', async () => {
      const [lea, mia] = await two();
      expect(await decide('empty', [['van_kit_stops', lea.stop], ['van_kit_proofs', 1], ['van_kit_stops', mia.stop]])).toEqual({ data: { rows: 3, kept: 0 } });
      expect(await listed()).toEqual([lea, mia].map((one) => `handovers ${String(one.stop)}`).sort());
      const hold = await place('2');
      await orders(6, 3, 'Ola Third');
      await again();
      const now = await listed();
      expect([now.length, now.includes(`handovers ${String(lea.stop)}`), now.includes(`handovers ${String(mia.stop)}`)]).toEqual([512, true, true]);
      expect(await shown()).toMatchObject({ total: 511, more: 102 });
      expect(await decideAll(createMaybeRemoved({ ...deps(), lookOn: () => void look() }))).toBe(613);
      expect([await named('Lea Brandt'), await named('Ola Third'), await named('Mia Second')]).toEqual([0, 0, 1]);
      // Hers is asked again once the hold has ended.
      expect(await shown()).toMatchObject({ rows: [], more: 0 });
      await holdsRepo(s.h.meta).lift(hold.id, boss);
      expect((await shown()).rows.map((one) => one.key)).toEqual([String(mia.stop)]);
    }, 240_000);

    it('leaves a row on hold, and one whose order names them again; and reaches only its app’s people', async () => {
      const [lea, mia] = await two();
      await place('1');
      await s.rows(`UPDATE shop_orders SET ship_name = 'Mia Second' WHERE id = ${String(mia.order)}`);
      expect((await shown()).rows.map((one) => [one.table, one.key])).toEqual([[s.t('van_kit_handovers'), String(mia.stop)]]);
      expect(await decide('empty', [['van_kit_stops', lea.stop], ['van_kit_stops', mia.stop]])).toEqual({ data: { rows: 0, kept: 2 } });
      expect([(await stop(lea.stop))['name'], (await stop(mia.stop))['name']]).toEqual(['Lea Brandt', 'Mia Second']);
      const rows = [{ connectionId: s.h.connectionId, table: s.t('van_kit_handovers'), key: String(mia.stop) }];
      const others = createMaybeRemoved(deps());
      expect(await others.list(new Set(['another']))).toMatchObject({ rows: [], total: 0 });
      expect(await others.decide(new Set(['another']), 'empty', rows)).toMatchObject({ rows: 0, kept: 0 });
      expect((await handover(mia.stop))['to_name']).toBe('Mia Second');
    });
  });
});
