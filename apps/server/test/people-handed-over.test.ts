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
import { filesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.17' }));

import { createConsentService } from '../src/consent/service.js';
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
});
