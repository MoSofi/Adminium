// SPDX-License-Identifier: MIT
/**
 * WHAT A NEW ORDER NAMES BEFORE ITS LOCKS. An order that is its own one line
 * (a place in a class) is asked about before anything is locked, and names
 * only the offers it was answered: one offer kept in the add-on, that this
 * order does not use, never puts two orders in one line. An offer it does use
 * is still held for the whole save, and one that began to apply after the
 * look starts the save again.
 *
 * Postgres and MySQL legs gate on TEST_POSTGRES_URL / TEST_MYSQL_URL.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { withNamedLocks } from '../src/crud/capacity/locks.js';
import { priceWorld } from './adjust.helpers.js';
import { saveWorld, STAFF, type SaveWorld } from './adjust-save.helpers.js';
import { PRICE_KIT, marketManifest } from './fixtures/price-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const money = (ref: string, extra: Doc = {}): Doc => ({ ref, type: 'money', scale: 2, ...extra });

/** The shop, with places in a class beside it: each place its own order, its uses recorded as it is made. */
function studio(): Doc {
  const base = marketManifest({}, undefined, { uncapped: true, uses: 'made' }) as { requiredSchema: { prefixed: boolean; tables: Doc[] } };
  return {
    ...base,
    requiredSchema: {
      ...base.requiredSchema,
      tables: [
        ...base.requiredSchema.tables,
        {
          ref: 'places',
          adjust: {
            by: { addOn: PRICE_KIT },
            lines: [{ self: true, price: 'price', discount: 'line_discount', what: [{ column: 'item_id', as: 'item' }] }],
            order: { discount: 'discount' },
            codes: { table: 'place_codes', via: 'place_id', typed: 'typed', code: 'code_id', voucher: 'voucher_id' },
            uses: 'taken',
            frozen: { column: 'gone', in: [1] },
          },
          postings: [{ id: 'taken', into: { addOn: PRICE_KIT, ledger: 'uses', action: 'redeem' }, post: { on: { create: true } }, reverse: { on: { column: 'back', in: [1] } }, map: { label: 'note' } }],
          columns: [
            pk,
            { ref: 'item_id', type: 'fk', references: 'items' },
            { ref: 'note', type: 'text', maxLength: 80, nullable: true },
            { ref: 'back', type: 'int', default: 0 },
            { ref: 'gone', type: 'int', default: 0 },
            { ref: 'seat', type: 'int', nullable: true },
            money('price', { default: 0 }),
            money('line_discount', { default: 0 }),
            money('discount', { default: 0 }),
            money('total', { nullable: true, rules: { formula: { sub: ['price', 'discount'] } } }),
          ],
        },
        // A row that keeps in step with a place, and is no line of it.
        { ref: 'place_marks', columns: [pk, { ref: 'place_id', type: 'fk', references: 'places' }, { ref: 'seat', type: 'int', nullable: true, rules: { copy: { via: 'place_id', from: 'seat', mode: 'always', follow: true } } }] },
        {
          ref: 'place_codes',
          columns: [
            pk,
            { ref: 'place_id', type: 'fk', references: 'places' },
            { ref: 'typed', type: 'text', maxLength: 40, nullable: true },
            { ref: 'code_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: PRICE_KIT, table: 'codes' } } },
            { ref: 'voucher_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: PRICE_KIT, table: 'vouchers' } } },
          ],
        },
      ],
    },
  };
}

describe.each(LEGS)('what a new order names before its locks — %s', (dialect, available) => {
  let w: SaveWorld;
  const offer: Record<string, number> = {};
  const nameOf = (id: number) => ({ name: `${w.h.connectionId}|led|${PRICE_KIT}|offers|${String(id)}`, busy: 'CAPACITY_BUSY' as const });
  const placed = async (item: 'Mug, speckled' | 'Notebook, A5', codes: string[] = []) =>
    (await w.tree({ table: 'market_places', values: { item_id: w.items[item], price: '20.00' }, lists: { codes: { table: 'market_place_codes', via: 'place_id', rows: codes.map((typed) => ({ typed })) } } })).root;
  /** Runs `run` while another writer of this server holds an offer's name, and says how long it waited. */
  const whileHeld = async <T>(id: number, ms: number, run: () => Promise<T>): Promise<{ out: T; waited: number }> => {
    let holding!: () => void;
    const held = new Promise<void>((resolve) => (holding = resolve));
    const other = withNamedLocks({ db: w.db as never, dialect }, [nameOf(id)], async () => {
      holding();
      await new Promise((resolve) => setTimeout(resolve, ms));
    });
    await held;
    const started = Date.now();
    const out = await run();
    const waited = Date.now() - started;
    await other;
    return { out, waited };
  };

  beforeAll(async () => {
    if (!available) return;
    w = saveWorld(await priceWorld(dialect, { market: studio() }));
    const items = w.refOf('market_items');
    // Live, and for another thing than the places below are made for.
    offer['idle'] = await w.insert('price_kit_offers', { name: 'Notebooks', kind: 'percent', value: '50.00', trigger: 'auto', scope: 'lines', target_as: 'item', target_table: items, target_row: String(w.items['Notebook, A5']), max_uses: 100 });
    offer['ended'] = await w.insert('price_kit_offers', { name: 'Over', status: 'ended', kind: 'percent', value: '25.00', trigger: 'auto', scope: 'order' });
    offer['code'] = await w.insert('price_kit_offers', { name: 'By code', kind: 'percent', value: '10.00', trigger: 'code', scope: 'order' });
    await w.insert('price_kit_codes', { code: 'TENTH', offer_id: offer['code'], max_uses: 3 });
  }, 240_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  const uses = async (id: number) => Number((await w.rows(`SELECT count(*) AS n FROM price_kit_redemptions WHERE offer_id = ${String(id)}`))[0]!['n']);

  // (SQLite has one writer: whoever holds any name holds the database.)
  it.skipIf(!available || dialect === 'sqlite')('an offer this order does not use is not waited for', async () => {
    for (const other of ['idle', 'ended', 'code'] as const) {
      const { waited, out } = await whileHeld(offer[other]!, 1500, () => placed('Mug, speckled'));
      expect(waited, other).toBeLessThan(1000);
      expect(Number(out['total'])).toBe(20);
    }
  });

  it.skipIf(!available || dialect === 'sqlite')('an offer it uses is held: the save waits its turn, and records the use', async () => {
    const before = await uses(offer['idle']!);
    const { waited, out } = await whileHeld(offer['idle']!, 700, () => placed('Notebook, A5'));
    expect(waited).toBeGreaterThan(400);
    expect(Number(out['total'])).toBe(10);
    expect(await uses(offer['idle']!)).toBe(before + 1);
  });

  it.skipIf(!available)('a code typed is priced and recorded with the order; its last use is taken once by many at a time', async () => {
    const sent = await Promise.allSettled(Array.from({ length: 6 }, () => placed('Mug, speckled', ['TENTH'])));
    expect(sent.filter((one) => one.status === 'fulfilled')).toHaveLength(3);
    expect(sent.flatMap((one) => (one.status === 'rejected' ? [(one.reason as { code?: string }).code] : []))).toEqual(['ADJUST_REFUSED', 'ADJUST_REFUSED', 'ADJUST_REFUSED']);
    expect(await uses(offer['code']!)).toBe(3);
  });

  it.skipIf(!available)('an offer switched on between the look and the save is found by the next look', async () => {
    // Everybody's from now on: ten orders at once while it is switched on, and each is priced as it stood when it was saved.
    const late = await w.insert('price_kit_offers', { name: 'Late', status: 'paused', kind: 'amount', value: '1.00', trigger: 'auto', scope: 'order' });
    const orders = Array.from({ length: 10 }, () => placed('Mug, speckled'));
    await w.db.updateTable('price_kit_offers' as never).set({ status: 'active' } as never).where('id' as never, '=', late as never).execute();
    const rows = await Promise.all(orders);
    expect(rows.every((row) => [19, 20].includes(Number(row['total'])))).toBe(true);
    expect(await uses(late)).toBe(rows.filter((row) => Number(row['total']) === 19).length);
  });

  it.skipIf(!available)('what it used is not asked about again as its price comes to stand: not a pack taken back since, whose use it still gives back', async () => {
    const pack = await w.insert('price_kit_vouchers', { code: 'M9RD5PTC2HVT', worth: 'pack', uses_left: 5, what_table: w.refOf('market_items'), what_row: String(w.items['Mug, speckled']) });
    const out = await placed('Mug, speckled', ['PK-M9RD5PTC2HVT']);
    expect(Number(out['total'])).toBe(0);
    await w.db.updateTable('price_kit_vouchers' as never).set({ status: 'voided' } as never).where('id' as never, '=', pack as never).execute();
    await w.update('market_places', out['id'], { gone: 1, back: 1 });
    expect(await w.rows(`SELECT gone, back, discount FROM market_places WHERE id = ${String(out['id'])}`)).toMatchObject([{ gone: 1, back: 1 }]);
    expect((await w.rows(`SELECT state FROM price_kit_redemptions WHERE voucher_id = ${String(pack)}`)).map((row) => row['state'])).toEqual(['back']);
  });

  it.skipIf(!available)('the packs asked for are all read, however many: by their keys, by the lines that sold them, and by who holds them', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 230; i += 1) ids.push(String(await w.insert('price_kit_vouchers', { code: `H${String(i).padStart(11, '0')}`, worth: 'pack', uses_left: 1, holder_key: i < 120 ? 'one' : 'other', sale_table: 'market:lines', sale_row: String(i) })));
    const packs = (await w.writes.packsOf(w.target('market_places'), STAFF))!;
    const read = async (input: Parameters<typeof packs.held>[1]) => (await packs.held(w.db as never, input)).map((pack) => pack.id).sort((a, b) => Number(a) - Number(b));
    expect(await read({ keys: [], ids })).toEqual(ids);
    expect(await read({ keys: [], sold: { table: 'market:lines', rows: ids.map((_, i) => String(i)) } })).toEqual(ids);
    expect(await read({ keys: ['one'] })).toEqual(ids.slice(0, 120));
    // Each once, whichever way it was asked for.
    expect(await read({ keys: ['one'], ids })).toEqual(ids);
  });

  it.skipIf(!available)('a row that keeps in step with it, and is no line of it, does not move a price that stands', async () => {
    const out = await placed('Mug, speckled');
    await w.update('market_places', out['id'], { gone: 1 });
    await w.insert('market_place_marks', { place_id: out['id'], seat: null });
    await w.update('market_places', out['id'], { seat: 4 });
    expect(Number((await w.rows(`SELECT seat FROM market_place_marks WHERE place_id = ${String(out['id'])}`))[0]!['seat'])).toBe(4);
  });
});
