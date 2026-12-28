// SPDX-License-Identifier: MIT
/**
 * A PERSON HANDED TO AN ADD-ON, FOUND AND ERASED WITH THEIR ROWS THERE.
 *
 * A shop hands its packed orders to an add-on that plans a van. The stop then
 * holds the customer's name, address and number, the hand-over the name of
 * whoever took the parcel, and a photo shows their door. The shop says only
 * that the posting carries its people (`copies: [{ "posting": "van" }]`), the
 * add-on which of its rows and columns hold them (`holdsPeople`). Shown here,
 * on every engine this run can reach:
 *
 *  - the search finds her stops, what is linked to them two steps on, and no
 *    one else's: not another customer's, and not a stop somebody typed in
 *    under her name;
 *  - an erasure empties the listed columns, deletes the rows listed `delete`
 *    with their files, and leaves the rest of each row; the order the law
 *    keeps stays whole;
 *  - all of it also while the add-on is switched off for the shop, and for a
 *    stop that was called off;
 *  - of a row that names two people, only what is hers goes, and only that is
 *    handed to her: Ben's stop stays Ben's though her address was on his order;
 *  - what was made of an order that is gone is found by what stands in it: her
 *    address, or the key of her row;
 *  - an add-on that does not say what its rows hold is not put together with
 *    such a shop, whichever of the two comes last.
 */
import { filesRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { createConsentService } from '../src/consent/service.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { DeclaredCopy } from '../src/people/declared.js';
import { peopleTablesOf } from '../src/people/tables-of.js';
import { createCopiesLeft } from '../src/privacy/copies-left.js';
import { theirCopyRows } from '../src/privacy/copy-rows.js';
import { findPersonRows, plannedRows, rowsOnList, writePersonRows } from '../src/privacy/erase-rows.js';
import { findPerson } from '../src/privacy/sources.js';
import { addOnHarness } from './app-add-ons.helpers.js';
import { HOLDS_PEOPLE, vanKit, vanKitFiles } from './fixtures/van-kit/index.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerApp, type LedgerApp } from './ledger-app.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, maxLength = 120, extra: Doc = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...extra });
const LEA = 'lea@example.com';
const BEN = 'ben@example.com';

const van = (map: Doc): Doc => ({
  id: 'van',
  needs: 'own-van',
  into: { addOn: 'van-kit', ledger: 'stops', action: 'stop' },
  post: { on: { to: ['packed'] } },
  reverse: { on: { to: ['paid', 'cancelled'], from: ['packed'] } },
  onChange: 'repost',
  map,
});

const VISITS = {
  ref: 'visits',
  columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'day', type: 'date', nullable: true }],
  postings: [{ id: 'away', needs: 'own-van', into: { addOn: 'van-kit', ledger: 'days', action: 'away' }, post: { on: { create: true } }, map: { person: 'customer_id', first_day: 'day', last_day: 'day' } }],
};

/** The shop. `kept: false`: its orders may be deleted, and a visit of a customer goes to the add-on's days. */
function shop(kept = true): Doc {
  const status = { ref: 'status', type: 'enum', enum: ['paid', 'packed', 'cancelled'], default: 'paid' };
  const states = { column: 'status', initial: 'paid', moves: { paid: ['packed', 'cancelled'], packed: ['paid', 'cancelled'], cancelled: ['paid'] } };
  return {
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
        {
          ref: 'orders',
          ...(kept ? { keep: { law: 'tax' } } : {}),
          states,
          columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true }, text('ship_name', 80), text('email'), text('phone', 40), text('line1'), text('town', 80), text('note'), status],
          postings: [van({ name: 'ship_name', email: 'email', phone: 'phone', line1: 'line1', town: 'town', note: 'note' })],
        },
        // Reached by its link to the order, itself no copy of anyone.
        { ref: 'pickups', states, columns: [pk, { ref: 'order_id', type: 'fk', references: 'orders' }, text('who', 80), status], postings: [{ ...van({ name: 'who' }), id: 'fetch' }] },
        ...(kept ? [] : [VISITS]),
      ],
    },
    pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 'mft.shop.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
    addOns: { features: [{ id: 'own-van', label: { 'en-US': 'Own van' }, requires: ['van-kit'] }], suggests: [{ key: 'van-kit', range: '^1.0.0', reason: { 'en-US': 'Plans your own van.' } }] },
    people: [
      {
        table: 'customers',
        kind: 'people',
        email: 'email',
        name: 'name',
        copies: [{ table: 'orders', column: 'email', holds: 'email', via: 'customer_id' }, { table: 'orders', column: 'ship_name', holds: 'name', via: 'customer_id' }, { posting: 'van' }, { posting: 'fetch' }, ...(kept ? [] : [{ posting: 'away' }])],
      },
    ],
  };
}

interface Source {
  id: string;
  kind: string;
  table: string | null;
  keys: string[];
}

describe.each(LEGS)('a person handed to an add-on — %s', (dialect, available) => {
  let s: LedgerApp;
  let photo: string;
  let other: string;
  const orders: Record<string, number> = {};
  const all = (table: string, columns: string) => s.rows(`SELECT ${columns} FROM ${table} ORDER BY id`);
  const post = async (url: string, payload: Doc) => {
    const res = await s.send('boss', 'POST', `/api/v1/privacy/${url}`, payload);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: Doc }).data;
  };
  const sourcesOf = async (address: string) => ((await post('find', { address }))['sources'] as Source[]).filter((source) => source.id.includes('van-kit'));
  const image = async (id: number): Promise<string> => {
    const file = await filesRepo(s.h.meta).create({ filename: `door${String(id)}.jpg`, mime: 'image/jpeg', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'upload', uploadedBy: null, entity: { connectionId: s.h.connectionId, table: s.t('van_kit_proofs'), pk: { id }, label: String(id) } } as never);
    await s.rows(`UPDATE van_kit_proofs SET file = '${file.id}' WHERE id = ${String(id)}`);
    return file.id;
  };

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit();
    s = await ledgerApp(dialect, shop(), { kit, files: vanKitFiles(kit), attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea Brandt', '${LEA}'), (2, 'Ben Other', '${BEN}')`);
    const order = async (name: string, values: Doc) => (orders[name] = await s.made(s.make('boss', 'shop_orders', { town: 'Kiel', line1: 'Elm Row 1', phone: '+49 431 1234', ...values })));
    await order('lea', { customer_id: 1, ship_name: 'Lea Brandt', email: LEA, note: 'Ring twice, Lea' });
    await order('called off', { customer_id: 1, ship_name: 'Lea B.', email: LEA });
    // Ben lives at the same address and has the same number.
    await order('ben', { customer_id: 2, ship_name: 'Ben Other', email: BEN });
    for (const id of Object.values(orders)) expect((await s.change('boss', 'shop_orders', id, { status: 'packed' })).statusCode).toBe(200);
    expect((await s.change('boss', 'shop_orders', orders['called off'], { status: 'cancelled' })).statusCode).toBe(200);
    const pickup = await s.made(s.make('boss', 'shop_pickups', { order_id: orders['lea'], who: 'Lea at the door' }));
    expect((await s.change('boss', 'shop_pickups', pickup, { status: 'packed' })).statusCode).toBe(200);
    // A stop typed in by hand under her name: no posting made it.
    await s.rows(`INSERT INTO van_kit_stops (id, name, email, state) VALUES (90, 'Lea Brandt', '${LEA}', 'waiting')`);
    const stops = await all('van_kit_stops', 'id, name');
    const stop = (name: string) => Number(stops.find((row) => row['name'] === name)!['id']);
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) VALUES (1, ${String(stop('Lea Brandt'))}, 'Her neighbour Ida', 'porch', 'other'), (2, ${String(stop('Ben Other'))}, 'Ben Other', 'porch', 'self')`);
    await s.rows(`INSERT INTO van_kit_messages (id, stop_id, to_email, kind) VALUES (1, ${String(stop('Lea Brandt'))}, '${LEA}', 'soon'), (2, ${String(stop('Ben Other'))}, '${BEN}', 'soon')`);
    await s.rows(`INSERT INTO van_kit_tries (id, stop_id, why) VALUES (1, ${String(stop('Lea B.'))}, 'nobody in')`);
    // One photo by the hand-over, one by a try (two different ways from the stop), one of Ben's.
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, try_id, kind) VALUES (1, 1, NULL, 'photo'), (2, NULL, 1, 'photo'), (3, 2, NULL, 'photo')`);
    photo = await image(1);
    other = await image(3);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('the search finds what was made of her orders, and nothing of anyone else', async () => {
    const by = Object.fromEntries((await sourcesOf(LEA)).map((source) => [source.id, source.keys]));
    const named = async (names: string[]) => (await all('van_kit_stops', 'id, name')).filter((row) => names.includes(String(row['name'])) && Number(row['id']) !== 90).map((row) => String(row['id'])).sort();
    expect((by['copy-shop-customers-van-kit-stops-van'] ?? []).sort()).toEqual(await named(['Lea Brandt', 'Lea B.']));
    expect(by['copy-shop-customers-van-kit-stops-fetch']).toEqual(await named(['Lea at the door']));
    expect(by['copy-shop-customers-van-kit-handovers-van']).toEqual(['1']);
    expect(by['copy-shop-customers-van-kit-messages-van']).toEqual(['1']);
    expect((by['copy-shop-customers-van-kit-proofs-van'] ?? []).sort()).toEqual(['1', '2']);
    // A table that is only a way further holds nothing of hers itself.
    expect(Object.keys(by).filter((id) => id.includes('tries'))).toEqual([]);
  });

  it.skipIf(!available)('is found and erased the same while the add-on is switched off for the shop', async () => {
    const before = (await sourcesOf(LEA)).map((source) => [source.id, source.keys]);
    const off = await s.h.inject({ method: 'PATCH', url: '/add-ons/van-kit', payload: { attachedTo: 'shop', enabled: false } });
    expect(off.statusCode, off.body).toBe(200);
    expect((await sourcesOf(LEA)).map((source) => [source.id, source.keys])).toEqual(before);
  });

  it.skipIf(!available)('an erasure empties the listed columns, deletes the photos and leaves the rest', async () => {
    const goes = (await post('erase/preview', { address: LEA }))['goes'] as { kind: string; table?: string; count: number }[];
    expect(goes.filter((item) => item.table === s.t('van_kit_stops')).reduce((sum, item) => sum + item.count, 0)).toBe(3);
    expect(goes.find((item) => item.table === s.t('van_kit_proofs'))?.count).toBe(2);
    await post('erase', { address: LEA, confirm: LEA });

    const stops = await all('van_kit_stops', 'id, source_row, name, email, phone, line1, town, note, state');
    const hers = stops.filter((row) => Number(row['id']) !== 90 && row['line1'] === null);
    expect(hers).toHaveLength(3);
    for (const row of hers) {
      expect([row['email'], row['phone'], row['line1'], row['town'], row['note']]).toEqual([null, null, null, null, null]);
      expect(String(row['name'])).not.toMatch(/Lea/);
      // What the plan needs stays: which row it came from, and what became of it.
      expect(row['source_row']).not.toBeNull();
    }
    expect(hers.map((row) => row['state']).sort()).toEqual(['cancelled', 'waiting', 'waiting']);
    expect(stops.find((row) => row['name'] === 'Ben Other')).toMatchObject({ email: BEN, line1: 'Elm Row 1', town: 'Kiel' });
    // Typed in by hand, never handed over: a name alone makes nobody's row theirs.
    expect(stops.find((row) => Number(row['id']) === 90)).toMatchObject({ name: 'Lea Brandt', email: LEA });
    expect(await all('van_kit_handovers', 'id, to_name, left_where, kind')).toEqual([expect.objectContaining({ to_name: null, left_where: null, kind: 'other' }), expect.objectContaining({ to_name: 'Ben Other', left_where: 'porch' })]);
    expect((await all('van_kit_messages', 'id, to_email')).map((row) => row['to_email'])).toEqual([null, BEN]);
    expect((await all('van_kit_tries', 'id, why')).map((row) => row['why'])).toEqual(['nobody in']);
    expect((await all('van_kit_proofs', 'id')).map((row) => Number(row['id']))).toEqual([3]);
    const files = (await s.h.meta.db.selectFrom('adminium_files').select('id').execute()).map((row) => row.id);
    expect(files).not.toContain(photo);
    expect(files).toContain(other);
    // The order is the shop's record of a sale: it stays whole.
    expect((await all('shop_orders', 'id, ship_name')).map((row) => row['ship_name'])).toEqual(['Lea Brandt', 'Lea B.', 'Ben Other']);
  });

  it.skipIf(!available)('her words are gone from the log of changes too', async () => {
    const logged = await s.h.meta.db.selectFrom('adminium_audit_log').select(['entityTable', 'changes']).execute();
    const onStops = logged.filter((entry) => String(entry.entityTable ?? '').includes('van_kit_'));
    expect(JSON.stringify(onStops)).not.toMatch(/Ring twice|Lea B|neighbour/);
  });
});

describe.each(LEGS)('a row that names two people, or whose order is gone — %s', (dialect, available) => {
  let s: LedgerApp;
  const post = async (url: string, payload: Doc) => {
    const res = await s.send('boss', 'POST', `/api/v1/privacy/${url}`, payload);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: Doc }).data;
  };
  const erase = (address: string) => post('erase', { address, confirm: address });
  /** What somebody is handed as their data: the privacy download's search, and a signed-in customer's "My data". */
  const handed = async (address: string) => {
    const found = await findPerson({ meta: s.h.meta, manager: s.h.manager, consent: createConsentService({ meta: s.h.meta, secret: TEST_SECRET }) } as never, address);
    return { ids: found.sources.map((source) => source.id).filter((id) => id.includes('van-kit')), text: JSON.stringify(found.sources.map((source) => source.rows)) };
  };
  const packed = async (values: Doc) => {
    const id = await s.made(s.make('boss', 'shop_orders', values));
    expect((await s.change('boss', 'shop_orders', id, { status: 'packed' })).statusCode).toBe(200);
    return id;
  };
  const gone = async (table: string, id: unknown) => {
    const res = await s.remove('boss', table, id as never);
    expect(res.statusCode, res.body).toBeLessThan(300);
  };
  const stopOf = async (order: unknown) => (await s.rows(`SELECT * FROM van_kit_stops WHERE source_table = 'shop:orders' AND source_row = '${String(order)}'`))[0]!;

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit(HOLDS_PEOPLE, '1.0.0', { days_off: ['person_table', 'person_row'] });
    s = await ledgerApp(dialect, shop(false), { kit, files: vanKitFiles(kit), attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea Brandt', '${LEA}'), (2, 'Ben Other', '${BEN}'), (3, 'Ada Third', 'ada@example.com')`);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)("leaves another customer's stop his, though her address was on the order", async () => {
    // Ben's order, to Ben's door; the mails go to Lea.
    const his = await packed({ customer_id: 2, ship_name: 'Ben Other', email: LEA, phone: '+49 30 555', line1: 'Oak Street 9', town: 'Berlin', note: 'Back door' });
    const stop = await stopOf(his);
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, left_where, kind) VALUES (1, ${String(stop['id'])}, 'Ben Other', 'porch', 'self')`);
    await s.rows(`INSERT INTO van_kit_messages (id, stop_id, to_email, kind) VALUES (1, ${String(stop['id'])}, '${LEA}', 'soon')`);
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) VALUES (1, 1, 'photo')`);
    // And one of her own, which goes whole.
    const hers = await packed({ customer_id: 1, ship_name: 'Lea Brandt', email: LEA, line1: 'Elm Row 1', town: 'Kiel' });
    const { ids, text } = await handed(LEA);
    expect(ids).toEqual(['copy-shop-customers-van-kit-stops-van', 'copy-shop-customers-van-kit-messages-van']);
    expect(text).toContain('Elm Row 1');
    expect(text).not.toMatch(/Oak Street|\+49 30 555|Back door|Ben Other|porch/);
    await erase(LEA);
    expect(await stopOf(his)).toMatchObject({ email: null, name: 'Ben Other', phone: '+49 30 555', line1: 'Oak Street 9', town: 'Berlin', note: 'Back door' });
    expect((await s.rows('SELECT to_name, left_where FROM van_kit_handovers'))[0]).toEqual({ to_name: 'Ben Other', left_where: 'porch' });
    expect((await s.rows('SELECT to_email FROM van_kit_messages'))[0]).toEqual({ to_email: null });
    expect(await s.rows('SELECT id FROM van_kit_proofs')).toHaveLength(1);
    expect(await stopOf(hers)).toMatchObject({ email: null, line1: null, town: null });
    // Then Ben: the whole of his.
    await erase(BEN);
    expect(await stopOf(his)).toMatchObject({ phone: null, line1: null, town: null, note: null });
    expect(String((await stopOf(his))['name'])).not.toContain('Ben');
    expect(await s.rows('SELECT id FROM van_kit_proofs')).toEqual([]);
  });

  it.skipIf(!available)('finds what is left of an order that was called off and deleted', async () => {
    const ADA = 'ada@example.com';
    const hers = await packed({ customer_id: 3, ship_name: 'Ada Third', email: ADA, phone: '+49 431 1234', line1: 'Elm Row 1', town: 'Kiel' });
    // Made of an order of hers too, for somebody else's door: whose it is, nobody can say any more.
    const gift = await packed({ customer_id: 3, ship_name: 'Cem Fourth', email: ADA, line1: 'Pine Lane 4', town: 'Kiel' });
    for (const id of [hers, gift]) {
      expect((await s.change('boss', 'shop_orders', id, { status: 'cancelled' })).statusCode).toBe(200);
      await gone('shop_orders', id);
    }
    // Typed in by hand under her address: no posting made it.
    await s.rows(`INSERT INTO van_kit_stops (id, name, email, state) VALUES (90, 'Ada Third', '${ADA}', 'waiting')`);
    const { ids, text } = await handed(ADA);
    expect(ids).toEqual(['copy-shop-customers-van-kit-stops-van']);
    expect(text).toContain('Elm Row 1');
    expect(text).not.toMatch(/Pine Lane|Cem Fourth/);
    await erase(ADA);
    for (const id of [hers, gift]) expect(await stopOf(id)).toMatchObject({ email: null, phone: null, line1: null, town: null });
    expect((await s.rows('SELECT email FROM van_kit_stops WHERE id = 90'))[0]).toEqual({ email: ADA });
  });

  it.skipIf(!available)('finds a copy that names her by her key, and leaves the ones that name others', async () => {
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (11, 'Dee Fifth', 'dee@example.com'), (12, 'Eli Sixth', 'eli@example.com')`);
    const visit = await s.made(s.make('boss', 'shop_visits', { customer_id: 11, day: '2026-12-01' }));
    const other = await s.made(s.make('boss', 'shop_visits', { customer_id: 12, day: '2026-12-01' }));
    await s.rows('DELETE FROM shop_visits');
    expect((await handed('dee@example.com')).ids).toEqual(['copy-shop-customers-van-kit-days_off-away']);
    await erase('dee@example.com');
    const days = await s.rows('SELECT source_row, person_table, person_row FROM van_kit_days_off ORDER BY id');
    expect(days).toEqual([
      { source_row: String(visit), person_table: null, person_row: null },
      { source_row: String(other), person_table: 'shop:customers', person_row: '12' },
    ]);
  });
});

describe.each(LEGS)('two people at one address, and an erasure gone on with — %s', (dialect, available) => {
  let s: LedgerApp;
  const HOUSE = 'house@example.com';
  const post = async (url: string, payload: Doc) => {
    const res = await s.send('boss', 'POST', `/api/v1/privacy/${url}`, payload);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: Doc }).data;
  };
  const packed = async (values: Doc) => {
    const id = await s.made(s.make('boss', 'shop_orders', values));
    expect((await s.change('boss', 'shop_orders', id, { status: 'packed' })).statusCode).toBe(200);
    return id;
  };
  const stopOf = async (order: unknown) => (await s.rows(`SELECT * FROM van_kit_stops WHERE source_table = 'shop:orders' AND source_row = '${String(order)}'`))[0]!;

  beforeAll(async () => {
    if (!available) return;
    const kit = vanKit(HOLDS_PEOPLE, '1.0.0', { days_off: ['person_table', 'person_row'] });
    s = await ledgerApp(dialect, shop(false), { kit, files: vanKitFiles(kit), attach: true });
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (21, 'Gil Seventh', '${HOUSE}'), (22, 'Hana Eighth', '${HOUSE}'), (23, 'Ivo Ninth', 'ivo@example.com')`);
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('what was made of the other one’s order stays theirs, the address on it too', async () => {
    const his = await packed({ customer_id: 21, ship_name: 'Gil Seventh', email: HOUSE, line1: 'Elm Row 1' });
    const hers = await packed({ customer_id: 22, ship_name: 'Hana Eighth', email: HOUSE, line1: 'Elm Row 1' });
    const people = (await post('find', { address: HOUSE }))['people'] as { id: string; name: string }[];
    expect(people.map((one) => one.name).sort()).toEqual(['Gil Seventh', 'Hana Eighth']);
    const gil = people.find((one) => one.name.startsWith('Gil'))!;
    const goes = (await post('erase/preview', { address: HOUSE, people: [gil.id] }))['goes'] as { table?: string; count: number }[];
    expect(goes.filter((one) => one.table === s.t('van_kit_stops')).map((one) => one.count)).toEqual([1]);
    await post('erase', { address: HOUSE, people: [gil.id], confirm: 'Gil Seventh' });
    expect(await stopOf(his)).toMatchObject({ email: null, line1: null });
    expect(await stopOf(hers)).toMatchObject({ name: 'Hana Eighth', email: HOUSE, line1: 'Elm Row 1' });
  });

  it.skipIf(!available)('a row that goes whole is on the written list as one, still to do until it is gone', async () => {
    const order = await packed({ customer_id: 23, ship_name: 'Ivo Ninth', email: 'ivo@example.com' });
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, kind) VALUES (71, ${String((await stopOf(order))['id'])}, 'Ivo Ninth', 'self')`);
    await s.rows(`INSERT INTO van_kit_proofs (id, handover_id, kind) VALUES (71, 71, 'photo')`);
    const deps = { meta: s.h.meta, manager: s.h.manager, erasedName: 'Erased person', now: Date.now };
    const list = plannedRows(await findPersonRows(deps, { address: 'ivo@example.com', rows: [], except: [] }));
    expect(list.filter((row) => row.whole === true).map((row) => [row.table, row.key])).toEqual([[s.t('van_kit_proofs'), '71']]);
    const read = await rowsOnList(deps, list);
    expect(read.databases.flatMap((one) => one.sources).filter((source) => source.whole === true).map((source) => source.rows.length)).toEqual([1]);
    await writePersonRows(read);
    expect(await s.rows('SELECT id FROM van_kit_proofs WHERE id = 71')).toEqual([]);
    expect((await s.rows('SELECT to_name FROM van_kit_handovers WHERE id = 71'))[0]).toEqual({ to_name: null });
    expect((await rowsOnList(deps, list)).databases.flatMap((one) => one.sources).filter((source) => source.whole === true)).toEqual([]);
  });

  it.skipIf(!available)('a row the app also links to itself is found once, with all of theirs on it', async () => {
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (24, 'Jo Tenth', 'jo@example.com')`);
    const order = await packed({ customer_id: 24, ship_name: 'Jo Tenth', email: 'jo@example.com' });
    const stop = String((await stopOf(order))['id']);
    // The link stands in for one the app has into the add-on's table.
    await s.rows(`UPDATE shop_orders SET note = '${stop}' WHERE id = ${String(order)}`);
    const { connectionId, meta } = s.h;
    const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    const entry = (await peopleTablesOf(meta).all(connectionId, view.model)).find((one) => one.ref === 'customers')!;
    const { db } = await s.h.manager.data(connectionId);
    const link = { table: s.t('van_kit_stops'), ref: 'stops', column: 'was_state', holds: 'details', via: null, through: { line: s.t('shop_orders'), link: 'note', up: null } } as unknown as DeclaredCopy;
    const found = await theirCopyRows({ db, view, shared: { meta, connectionId }, copies: [...entry.copies, link], posted: entry.posted, address: 'jo@example.com', pks: [24], ownRows: await s.rows('SELECT * FROM shop_customers WHERE id = 24'), ownTable: view.table(entry.table), tableOf: (id) => view.table(id) });
    const stops = found.filter((one) => one.table.id === s.t('van_kit_stops')).flatMap((one) => one.rows);
    expect(stops.map((row) => row.key)).toEqual([stop]);
    expect([...stops[0]!.columns.keys()]).toEqual(expect.arrayContaining(['name', 'email', 'was_state']));
  });
});

/** The kit again, whose stop is worth something to whoever is on it until it is called off or driven. */
function heldKit(): Doc {
  const kit = vanKit({ ...HOLDS_PEOPLE, stops: [] }, '1.0.0', { days_off: ['person_table', 'person_row'] });
  const stops = kit['requiredSchema'].tables.find((one: Doc) => one['ref'] === 'stops');
  stops.columns.push({ ref: 'uses', type: 'int', default: 1 }, { ref: 'forgotten', type: 'bool', default: false });
  stops.holders = { live: { status: 'state', open: ['waiting', 'on_way'], left: 'uses' }, people: [{ email: 'email', phone: 'phone', forgotten: 'forgotten' }] };
  return kit;
}

describe.each(LEGS)('a row of the add-on that says itself who holds it — %s', (dialect, available) => {
  let s: LedgerApp;
  const MAX = 'max@example.com';
  const post = async (url: string, payload: Doc) => {
    const res = await s.send('boss', 'POST', `/api/v1/privacy/${url}`, payload);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as { data: Doc }).data;
  };

  beforeAll(async () => {
    if (!available) return;
    const kit = heldKit();
    s = await ledgerApp(dialect, shop(false), { kit, files: vanKitFiles(kit), attach: true });
  }, 240_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!available)('is listed once and let go of once, and so is what hangs on it', async () => {
    await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (31, 'Max Eleventh', '${MAX}')`);
    const orders: unknown[] = [];
    for (const to of ['packed', 'cancelled']) {
      const id = await s.made(s.make('boss', 'shop_orders', { customer_id: 31, ship_name: 'Max Eleventh', email: MAX, line1: 'Elm Row 1' }));
      expect((await s.change('boss', 'shop_orders', id, { status: 'packed' })).statusCode).toBe(200);
      if (to !== 'packed') expect((await s.change('boss', 'shop_orders', id, { status: to })).statusCode).toBe(200);
      orders.push(id);
    }
    const stop = async (order: unknown) => (await s.rows(`SELECT * FROM van_kit_stops WHERE source_table = 'shop:orders' AND source_row = '${String(order)}'`))[0]!;
    const [waiting, ended] = [String((await stop(orders[0]))['id']), String((await stop(orders[1]))['id'])];
    await s.rows(`INSERT INTO van_kit_handovers (id, stop_id, to_name, kind) VALUES (81, ${ended}, 'Max Eleventh', 'self')`);

    const sources = ((await post('find', { address: MAX }))['sources'] as Source[]).filter((source) => source.id.includes('van-kit'));
    const rows = sources.flatMap((source) => source.keys.map((key) => `${String(source.table)} ${key}`));
    expect(rows.sort()).toEqual([...new Set(rows)].sort());
    expect(rows).toEqual(expect.arrayContaining([`${s.t('van_kit_stops')} ${waiting}`, `${s.t('van_kit_stops')} ${ended}`, `${s.t('van_kit_handovers')} 81`]));
    const goes = (await post('erase/preview', { address: MAX }))['goes'] as { table?: string; count: number }[];
    expect(goes.filter((one) => one.table === s.t('van_kit_stops')).map((one) => one.count)).toEqual([1]);
    expect(goes.filter((one) => one.table === s.t('van_kit_handovers')).map((one) => one.count)).toEqual([1]);

    await post('erase', { address: MAX, confirm: MAX });
    // Worth something still: kept until it ends. Over: their address goes now.
    expect((await stop(orders[0]))['email']).toBe(MAX);
    expect((await stop(orders[1]))['email']).toBeNull();
    expect((await s.rows('SELECT to_name FROM van_kit_handovers WHERE id = 81'))[0]).toEqual({ to_name: null });
  });
});

describe('an add-on that does not say what its rows hold of people', () => {
  const [dialect] = LEGS[0]!;

  it('is refused beside a shop that hands it people', async () => {
    const h = await addOnHarness(dialect, { unbuiltWords: {} });
    try {
      const silent = vanKit(null);
      await h.stageAddOn(silent, { bundled: true, files: vanKitFiles(silent) });
      await h.stageApp(shop());
      // Brought by the install itself, then there already: refused both ways.
      const brought = await h.install('shop', '1.0.0', { addOns: [{ key: 'van-kit', version: '1.0.0' }] });
      expect(brought.statusCode, brought.body).toBe(422);
      expect(brought.body).toContain('does not say which of its rows hold the people');
      expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'van-kit', version: '1.0.0', attachTo: [] } })).statusCode).toBe(200);
      const connected = await h.install('shop', '1.0.0', { addOns: [{ key: 'van-kit', version: '1.0.0' }] });
      expect(connected.statusCode, connected.body).toBe(422);
      expect(connected.body).toContain('PEOPLE_NOT_REACHED');
      // Without it the shop may be there: nothing is handed over.
      const alone = await h.install('shop', '1.0.0');
      expect(alone.statusCode, alone.body).toBe(200);
      const later = await h.inject({ method: 'POST', url: '/add-ons/van-kit/attachments', payload: { app: 'shop' } });
      expect(later.statusCode, later.body).toBe(422);
      expect(later.body).toContain('PEOPLE_NOT_REACHED');
    } finally {
      await h.close();
    }
  }, 120_000);

  it('may not take the place of one that did, nor come after the shop', async () => {
    const h = await addOnHarness(dialect, { unbuiltWords: {} });
    try {
      const says = vanKit(HOLDS_PEOPLE, '1.0.0');
      const silent = vanKit(null, '1.1.0');
      await h.stageAddOn(says, { bundled: true, files: vanKitFiles(says) });
      await h.stageAddOn(silent, { bundled: true, files: vanKitFiles(silent) });
      await h.stageApp(shop());
      const app = await h.install('shop', '1.0.0');
      expect(app.statusCode, app.body).toBe(200);
      const beside = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'van-kit', version: '1.1.0', attachTo: ['shop'] } });
      expect(beside.statusCode, beside.body).not.toBe(200);
      expect(beside.body).toContain('PEOPLE_NOT_REACHED');
      const good = await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'van-kit', version: '1.0.0', attachTo: ['shop'] } });
      expect(good.statusCode, good.body).toBe(200);
      const later = await h.inject({ method: 'POST', url: '/add-ons/van-kit/upgrade', payload: { version: '1.1.0' } });
      expect(later.statusCode, later.body).not.toBe(200);
      expect(later.body).toContain('PEOPLE_NOT_REACHED');
    } finally {
      await h.close();
    }
  }, 120_000);

  it('may not stay behind at its old version when the shop moves to one that hands it people', async () => {
    const h = await addOnHarness(dialect, { unbuiltWords: {} });
    try {
      const silent = vanKit(null, '1.0.0');
      const says = vanKit(HOLDS_PEOPLE, '1.1.0');
      const { people: _people, ...before } = shop();
      const next = shop();
      const newer = { ...next, addOns: { ...(next['addOns'] as Doc), suggests: [{ key: 'van-kit', range: '^1.1.0', reason: { 'en-US': 'Plans your own van.' } }] } };
      await h.stageAddOn(silent, { bundled: true, files: vanKitFiles(silent) });
      await h.stageApp({ ...before, version: '0.9.0' });
      const first = await h.install('shop', '0.9.0', { addOns: [{ key: 'van-kit', version: '1.0.0' }] });
      expect(first.statusCode, first.body).toBe(200);
      // Downloaded, and not ticked: the one connected is still 1.0.0.
      await h.stageAddOn(says, { bundled: true, files: vanKitFiles(says) });
      await h.stageApp(newer);
      const plan = await h.inject({ method: 'POST', url: '/apps/plan', payload: { key: 'shop', version: '1.0.0', connectionId: h.connectionId } });
      expect(plan.statusCode, plan.body).toBe(200);
      const checked = (plan.json() as { data?: Doc; plan?: Doc })['plan'] as { installable: boolean; problems: Doc[]; addOns: Doc[] };
      expect(checked.problems).toEqual([]);
      expect(checked.installable).toBe(true);
      expect(checked.addOns.find((row) => row['key'] === 'van-kit')).toMatchObject({ action: 'update', leftBehind: { code: 'PEOPLE_NOT_REACHED' } });
      const left = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} });
      expect(left.statusCode, left.body).toBe(409);
      expect(left.body).toContain('PEOPLE_NOT_REACHED');
      expect((await h.meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'version', 'status']).where('manifestKey', '=', 'shop').execute())).toEqual([{ manifestKey: 'shop', version: '0.9.0', status: 'installed' }]);
      const both = await h.inject({ method: 'POST', url: '/apps/shop/update', payload: { addOns: [{ key: 'van-kit', version: '1.1.0', update: true }] } });
      expect(both.statusCode, both.body).toBe(200);
    } finally {
      await h.close();
    }
  }, 120_000);

  /*
   * Switched off, it holds no update up. On again beside the new version it would be handed people no erasure reaches:
   * the switch refuses, by whichever door, until the add-on is updated.
   */
  it.each(LEGS)('may stay behind while it is switched off, and comes on again only once it is updated — %s', async (engine, available) => {
    if (!available) return;
    const next = shop();
    const person = (next['people'] as [Doc])[0];
    // The version before already erased its people, and said nothing of what the van was handed.
    const before = { ...next, version: '0.9.0', people: [{ ...person, copies: (person['copies'] as Doc[]).filter((copy) => copy['posting'] === undefined) }] };
    const s = await ledgerApp(engine, before, { kit: vanKit(null, '1.0.0'), files: vanKitFiles(vanKit(null, '1.0.0')), attach: true });
    const send = (method: 'POST' | 'PATCH', url: string, payload: Doc) => s.h.inject({ method, url, payload });
    const flip = (enabled: boolean) => send('PATCH', '/add-ons/van-kit', { attachedTo: 'shop', enabled });
    const isOn = async () => (await s.h.meta.db.selectFrom('adminium_manifest_attachments').select('disabledAt').where('attachedTo', '=', 'shop').execute()).map((row) => row.disabledAt === null);
    const erase = async (address: string) => {
      const res = await s.send('boss', 'POST', '/api/v1/privacy/erase', { address, confirm: address });
      expect(res.statusCode, res.body).toBe(200);
    };
    const names = async () => (await s.rows('SELECT name FROM van_kit_stops ORDER BY id')).map((row) => row['name']);
    try {
      await s.rows(`INSERT INTO shop_customers (id, name, email) VALUES (1, 'Lea Brandt', '${LEA}'), (2, 'Ben Other', '${BEN}')`);
      for (const [customer, name, email] of [[1, 'Lea Brandt', LEA], [2, 'Ben Other', BEN]] as const) {
        const id = await s.made(s.make('boss', 'shop_orders', { customer_id: customer, ship_name: name, email, town: 'Kiel' }));
        expect((await s.change('boss', 'shop_orders', id, { status: 'packed' })).statusCode).toBe(200);
      }
      // Removed while neither said it: her name stays with the van, as it did.
      await erase(LEA);
      expect(await names()).toEqual(['Lea Brandt', 'Ben Other']);

      expect((await flip(false)).statusCode).toBe(200);
      await s.h.stageApp(next);
      const plan = await send('POST', '/apps/plan', { key: 'shop', version: '1.0.0', connectionId: s.h.connectionId });
      const checked = (plan.json() as { plan: { installable: boolean; addOns: Doc[] } }).plan;
      expect(checked.installable).toBe(true);
      const row = checked.addOns.find((one) => one['key'] === 'van-kit')!;
      expect(row).toMatchObject({ enabled: false, updateBeforeOn: { code: 'PEOPLE_NOT_REACHED' } });
      expect((row['updateBeforeOn'] as { message: string }).message).toMatch(/^Van kit is switched off, and has to be updated before it is switched on again: /);
      const moved = await send('POST', '/apps/shop/update', {});
      expect(moved.statusCode, moved.body).toBe(200);

      const on = await flip(true);
      expect(on.statusCode, on.body).toBe(409);
      expect(on.json()).toMatchObject({ error: { code: 'PEOPLE_NOT_REACHED', details: { addOn: 'van-kit', app: 'shop', version: '1.0.0' } } });
      expect(on.body).toContain('Update Van kit first, then switch it on.');
      // Connected anew, or named in an update of the app: no way round it.
      const anew = await send('POST', '/add-ons/van-kit/attachments', { app: 'shop' });
      expect(anew.statusCode, anew.body).toBe(422);
      expect(anew.body).toContain('PEOPLE_NOT_REACHED');
      expect(await isOn()).toEqual([false]);

      const says = vanKit(HOLDS_PEOPLE, '1.1.0');
      await s.h.stageAddOn(says, { bundled: true, files: vanKitFiles(says) });
      const updated = await send('POST', '/add-ons/van-kit/upgrade', { version: '1.1.0' });
      expect(updated.statusCode, updated.body).toBe(200);
      expect(await isOn()).toEqual([false]);
      expect((await flip(true)).statusCode).toBe(200);
      expect(await isOn()).toEqual([true]);

      // From here an erasure reaches the van, for a stop made before too.
      await erase(BEN);
      expect((await names())[1]).not.toMatch(/Ben/);
      // What stayed of somebody removed before that is not found again: nothing of the shop leads from her address to it any more.
      await erase(LEA);
      expect((await names())[0]).toBe('Lea Brandt');
      // The add-on is looked through once, now that it says it. Her order is kept by law and her row is blank: a person decides.
      const { meta, manager, connectionId } = s.h;
      await createCopiesLeft({ meta, manager, letGo: {}, enqueue: (job) => s.served.composed.jobs.enqueue(job) }).settle();
      expect((await settingsRepo(meta).get('privacy.copiesLeft'))?.maybe).toEqual([expect.objectContaining({ connection: connectionId, addOn: 'van-kit', app: 'shop', table: s.t('van_kit_stops') })]);
      expect((await names())[0]).toBe('Lea Brandt');
    } finally {
      await s.close();
    }
  }, 180_000);

  it('is not on beside the new version when it is switched on while the app is updated', async () => {
    const next = shop();
    const person = (next['people'] as [Doc])[0];
    const before = { ...next, version: '0.9.0', people: [{ ...person, copies: (person['copies'] as Doc[]).filter((copy) => copy['posting'] === undefined) }] };
    const silent = vanKit(null, '1.0.0');
    for (const wait of [0, 5, 20, 60]) {
      const h = await addOnHarness(dialect, { unbuiltWords: {} });
      try {
        await h.stageAddOn(silent, { bundled: true, files: vanKitFiles(silent) });
        await h.stageApp(before);
        const first = await h.install('shop', '0.9.0', { addOns: [{ key: 'van-kit', version: '1.0.0' }] });
        expect(first.statusCode, first.body).toBe(200);
        await h.stageApp(next);
        const flip = (enabled: boolean) => h.inject({ method: 'PATCH', url: '/add-ons/van-kit', payload: { attachedTo: 'shop', enabled } });
        expect((await flip(false)).statusCode).toBe(200);
        const [moved, on] = await Promise.all([h.inject({ method: 'POST', url: '/apps/shop/update', payload: {} }), new Promise((go) => setTimeout(go, wait)).then(() => flip(true))]);
        expect([200, 409], on.body).toContain(on.statusCode);
        const at = (await h.meta.db.selectFrom('adminium_manifests').select('version').where('manifestKey', '=', 'shop').execute()).map((row) => row.version);
        const links = (await h.meta.db.selectFrom('adminium_manifest_attachments').select('disabledAt').execute()).map((row) => row.disabledAt === null);
        // Whichever came first: on beside the old version, or off beside the new one.
        expect([at, links], `${String(wait)} ms: ${moved.body.slice(0, 300)}`).toEqual(moved.statusCode === 200 ? [['1.0.0'], [false]] : [['0.9.0'], [true]]);
      } finally {
        await h.close();
      }
    }
  }, 300_000);

  it('is no matter while it is there and not connected to the shop', async () => {
    const h = await addOnHarness(dialect, { unbuiltWords: {} });
    try {
      const silent = vanKit(null, '1.0.0');
      const next = shop();
      const newer = { ...next, addOns: { ...(next['addOns'] as Doc), suggests: [{ key: 'van-kit', range: '^2.0.0', reason: { 'en-US': 'Plans your own van.' } }] } };
      await h.stageAddOn(silent, { bundled: true, files: vanKitFiles(silent) });
      expect((await h.inject({ method: 'POST', url: '/add-ons', payload: { key: 'van-kit', version: '1.0.0', attachTo: [] } })).statusCode).toBe(200);
      await h.stageApp(newer);
      const alone = await h.install('shop', '1.0.0');
      expect(alone.statusCode, alone.body).toBe(200);
    } finally {
      await h.close();
    }
  }, 120_000);
});
