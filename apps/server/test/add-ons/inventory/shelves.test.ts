// SPDX-License-Identifier: MIT
/**
 * SHELVES, PALLETS, NUMBERS AND SOMEBODY ELSE'S GOODS.
 *
 * A store room with shelves, worked as Inventory's own pages work it, and an
 * app of the owner's beside it: a client list whose goods lie here, and a van
 * that takes pieces with it. Run over a real install, through real saves.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { isWriteConflict } from '../../../src/crud/db-errors.js';
import { PostingRefusedError } from '../../../src/errors.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn, DESK, installBuilt, writing, type Writing } from '../harness.js';
import { inDays, item, movementsOf, n, notes, opening, place, pointOf, receive, said, yes } from './world.js';

const inventory = builtAddOn('inventory');
type Doc = Record<string, unknown>;
/** Older builds of Inventory have no shelves. */
const able = inventory !== null && (inventory.manifest['requiredSchema'] as { tables: { ref: string }[] }).tables.some((table) => table.ref === 'spots');

const into = (action: string, ledger = 'stock') => ({ addOn: 'inventory', ledger, action });
const on = (...status: string[]) => ({ on: { column: 'status', in: status } });
const HOSTS = {
  job_parts: {
    columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, batch_id INT NULL, job VARCHAR(80) NULL, theirs INT NULL, status VARCHAR(20) NULL',
    postings: [{ id: 'part', into: into('hold-item'), reserve: on('wanted'), post: on('fitted'), reverse: on('back'), map: { item: 'item_id', quantity: 'qty', place: 'place_id', batch: 'batch_id', for: 'job', theirs: 'theirs' } }],
  },
  job_takes: {
    columns: "part_id INT NOT NULL, item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, spot_id INT NULL, reason_id INT NULL, status VARCHAR(20) NOT NULL DEFAULT 'taken', FOREIGN KEY (part_id) REFERENCES job_parts(id)",
    postings: [{ id: 'take', into: into('take'), post: on('taken'), reverse: on('undone'), map: { item: 'item_id', quantity: 'qty', place: 'place_id', held: 'part_id', spot: 'spot_id', reason: 'reason_id', kind: { value: 'consumed' } } }],
  },
  clients: { columns: 'name VARCHAR(80) NOT NULL', postings: [{ id: 'owner', into: into('owner', 'floor'), post: { on: { create: true } }, map: { who: { row: true }, name: 'name' } }] },
  articles: {
    columns: 'client_id INT NOT NULL, name VARCHAR(80) NOT NULL, code VARCHAR(40) NULL, FOREIGN KEY (client_id) REFERENCES clients(id)',
    postings: [{ id: 'keep', into: into('adopt'), post: { on: { create: true } }, map: { what: { row: true }, name: 'name', source: { value: 'theirs' }, owner: 'client_id', owner_number: 'code', asks_number: { value: 'in_out' }, unit: { value: 'kg' } } }],
  },
  till_lines: {
    columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NOT NULL',
    postings: [{ id: 'sold', into: into('use-item'), post: { on: { create: true } }, map: { item: 'item_id', quantity: 'qty', place: 'place_id', kind: { value: 'sold' } } }],
  },
  van_pieces: {
    columns: 'item_id INT NOT NULL, serial VARCHAR(60) NOT NULL, status VARCHAR(20) NULL',
    postings: [{ id: 'leaves', into: into('number-out', 'floor'), post: on('gone'), reverse: on('back'), map: { item: 'item_id', number: 'serial' } }],
  },
};

describe.each(LEGS)('shelves, pallets, numbers, somebody else\'s goods — %s', (dialect, available) => {
  const run = available && able;
  let w: Writing;
  let back: number;
  let shop: number;
  let a1: number;
  let a2: number;
  let pick: number;
  const spot = async (code: string, more: Doc = {}) => n((await w.create('spots', { place_id: back, code, ...more })).row['id']);
  /** Where an item lies: "shelf batch quantity", every level that holds something, in a fixed order. */
  const lies = async (of: number, at = back) =>
    (await w.rowsOf('levels', `item_id = ${String(of)} and place_id = ${String(at)}`))
      .filter((row) => n(row['qty']) !== 0)
      .map((row) => `${String(row['spot_code'] ?? '·')} ${yes(row['unassigned']) ? '-' : String(row['batch_code'])} ${String(n(row['qty']))}${yes(row['held_back']) ? ' stopped' : ''}`)
      .sort();
  const move = (of: number, qty: number, from: number | null, to: number | null, more: Doc = {}) => w.create('spot_moves', { item_id: of, qty, place_id: back, to_place_id: back, from_spot_id: from, to_spot_id: to, ...more });
  const use = (of: number, qty: number, more: Doc = {}) => w.create('uses', { item_id: of, qty, place_id: back, kind: 'used', ...more });
  const batchOf = async (of: number, code: string) => (await w.rowsOf('batches', `item_id = ${String(of)} and code = '${code}'`))[0]!['id'];
  /** What an item holds on a shelf, listed on a sheet. */
  const listed = async (count: number, of: number, at: number) => (await w.create('count_lines', { count_id: count, level_id: (await w.rowsOf('levels', `item_id = ${String(of)} and spot_id = ${String(at)}`))[0]!['id'] })).row;
  /** A row and the rows below it in one save, as a page saves them. */
  const together = async (root: string, values: Doc, child: string, via: string, rows: Doc[]) => {
    await w.writes.createTree({
      root: { name: root, target: w.target(root), values, at: [], children: rows.map((row, index) => ({ name: child, target: w.target(child), values: row, via: { column: via, parentKey: 'id' }, at: [child, index], children: [] })) },
      context: DESK,
      mode: 'save',
      announce: async () => undefined,
      mapError: (error) => {
        throw error;
      },
    });
    return n((await w.rowsOf(root, '1 = 1 order by id desc'))[0]!['id']);
  };
  const reasonOf = async (attempt: Promise<unknown>): Promise<string> => {
    try {
      await attempt;
      return 'saved';
    } catch (error) {
      if (error instanceof PostingRefusedError) return String((error.details as Doc | undefined)?.['reason'] ?? error.message);
      return `other: ${error instanceof Error ? error.message : String(error)}`;
    }
  };
  /** Every figure of the item adds up from what lies under it, on shelves or not. */
  const sound = async (of: number) => {
    for (const point of await w.rowsOf('stock_points', `item_id = ${String(of)}`)) {
      const at = String(n(point['id']));
      const levels = await w.rowsOf('levels', `stock_point_id = ${at}`);
      const sum = (rows: Doc[], column: string) => rows.reduce((total, row) => total + n(row[column]), 0);
      expect(n(point['on_hand'])).toBe(sum(levels, 'qty'));
      expect(n(point['on_hand'])).toBe(sum(await w.rowsOf('movements', `stock_point_id = ${at}`), 'qty'));
      expect(n(point['reserved'])).toBe(sum(await w.rowsOf('reservations', `stock_point_id = ${at} and state = 'held'`), 'qty'));
      // One level alone may stand below nothing: the one of no batch that lies nowhere.
      for (const level of levels) if (!(yes(level['unassigned']) && n(level['spot_key']) === 0)) expect(n(level['qty'])).toBeGreaterThanOrEqual(0);
      for (const level of levels) expect([level['spot_id'] === null ? 0 : n(level['spot_id']), n(level['in_use'])]).toEqual([n(level['spot_key']), n(level['qty']) !== 0 || n(level['set_aside']) > 0 || (yes(level['unassigned']) && n(level['spot_key']) === 0) ? 1 : 0]);
    }
  };

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory!, {}, HOSTS));
    back = await place(w, 'Back room', { shelves: true });
    shop = await place(w, 'Shop floor');
    a1 = await spot('A-01', { walk: 1 });
    a2 = await spot('A-02', { walk: 2 });
    pick = await spot('P-01', { walk: 9, first: true });
  }, 240_000);
  afterAll(async () => {
    if (!run) return;
    expect(w.refused.filter((one) => one.reason !== 'add-on-unavailable')).toEqual([]);
    await w.h.close();
  });

  it.skipIf(!run)('a delivery is put away, moved from shelf to shelf, and taken in the order somebody walks', async () => {
    const of = await item(w, 'Screws, box');
    await opening(w, back, [{ item_id: of, qty_typed: 12, unit_cost: 2 }]);
    expect(await lies(of)).toEqual(['· - 12']);
    const away = await move(of, 5, null, a2);
    expect(away.posted.map(said)).toEqual(['stock transfer post planned']);
    await move(of, 4, null, a1);
    await move(of, 2, a2, pick);
    expect(await lies(of)).toEqual(['A-01 - 4', 'A-02 - 3', 'P-01 - 2', '· - 3']);
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 1, unit_cost: 2, spot_id: a1 }]);
    expect(await lies(of)).toEqual(['A-01 - 5', 'A-02 - 3', 'P-01 - 2', '· - 3']);
    // The picking shelf first, then as one walks, last what lies nowhere yet.
    await use(of, 8);
    expect(await lies(of)).toEqual(['A-02 - 2', '· - 3']);
    await use(of, 2, { spot_id: a2 });
    const short = await use(of, 5);
    expect(notes(short)).toContain('short');
    expect(await lies(of)).toEqual(['· - -2']);
    expect((await w.rowsOf('movements', `item_id = ${String(of)} order by id`)).map((row) => (row['spot_id'] === null ? null : n(row['spot_id']))).slice(-6)).toEqual([pick, a1, a2, a2, null, null].slice(0, 6));
    await sound(of);
    // From a shelf, no more than it holds; onto itself, nothing.
    expect(await reasonOf(move(of, 1, a1, a2))).toBe('out-of-stock');
    expect(await reasonOf(move(of, 1, a1, a1))).toBe('not-allowed');
  });

  it.skipIf(!run)('a delivery that was put away is undone from where the goods lie now', async () => {
    const of = await item(w, 'Rail, 2 m');
    const { receipt, lines } = await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 10, unit_cost: 2 }]);
    await move(of, 6, null, a1);
    await move(of, 4, null, a2);
    await w.update('receipts', receipt, { status: 'reversing' });
    await w.update('receipt_lines', lines[0], { status: 'reversed' });
    await w.update('receipts', receipt, { status: 'reversed' });
    expect(await lies(of)).toEqual([]);
    await sound(of);
  });

  it.skipIf(!run)('a batch on two shelves: set aside in two pieces, stopped as one, and what joins it is stopped too', async () => {
    const of = await item(w, 'Plum jam', { tracks_batches: true });
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 6, unit_cost: 2, batch_code: 'E1', expires_on: inDays(30), spot_id: a1 }, { item_id: of, qty_typed: 4, unit_cost: 2, batch_code: 'E1', expires_on: inDays(30), spot_id: a2 }]);
    expect(await lies(of)).toEqual(['A-01 E1 6', 'A-02 E1 4']);
    const e1 = await batchOf(of, 'E1');
    const part = n((await w.create('job_parts', { item_id: of, qty: 8, place_id: back, batch_id: e1, status: 'wanted' }, DESK)).row['id']);
    const pieces = await w.rowsOf('reservations', `held_row = '${String(part)}' and held_table = '${w.storedName('job_parts')}' order by id`);
    expect(pieces.map((row) => [n(row['qty']), n(row['level_id']) > 0, row['part_of_id'] === null, row['source_row'], row['source_table']])).toEqual([[6, true, true, null, null], [2, true, false, null, null]]);
    expect(n((await pointOf(w, of, back))['available'])).toBe(2);
    // Its own may not be carried off the shelf by somebody else.
    expect(await reasonOf(move(of, 1, a1, pick, { batch_id: e1 }))).toBe('out-of-stock');
    await w.update('job_parts', part, { status: 'back' });
    expect(n((await pointOf(w, of, back))['available'])).toBe(10);
    // Stopped in this place alone.
    await w.create('batch_marks', { batch_id: e1, state: 'blocked', place_id: back });
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 3, unit_cost: 2, batch_code: 'E1', spot_id: pick }]);
    expect(await lies(of)).toEqual(['A-01 E1 6 stopped', 'A-02 E1 4 stopped', 'P-01 E1 3 stopped']);
    expect([n((await pointOf(w, of, back))['available']), n((await pointOf(w, of, back))['blocked'])]).toEqual([0, 13]);
    await w.create('batch_marks', { batch_id: e1, state: 'clear', place_id: back });
    expect(n((await pointOf(w, of, back))['available'])).toBe(13);
    await sound(of);
  });

  it.skipIf(!run)('a job takes what it set aside, found by its row though the stockroom does not read whose it is', async () => {
    const of = await item(w, 'Beech board');
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 9, unit_cost: 2, spot_id: a1 }]);
    const [kept, named] = await Promise.all([null, 'J-7'].map(async (job, i) => {
      for (let wait = 0; wait < i; wait += 1) await new Promise((done) => setTimeout(done, 50));
      return n((await w.create('job_parts', { item_id: of, qty: 3, place_id: back, job, status: 'wanted' }, DESK)).row['id']);
    }));
    const rows = await w.rowsOf('reservations', `item_id = ${String(of)} order by id`);
    expect(rows.map((row) => [row['for_label'], row['source_row'] === null ? null : n(row['source_row']), n(row['held_row'])]).sort()).toEqual([[null, null, kept], ['J-7', named, named]].sort());
    await w.create('job_takes', { part_id: kept, item_id: of, qty: 2, place_id: back, spot_id: a1 }, DESK);
    // A hold from before: only the names the stockroom reads.
    await w.h.rows(`UPDATE ${w.real('reservations')} SET held_table = NULL, held_row = NULL WHERE held_row = '${String(named)}' AND item_id = ${String(of)}`);
    // With a reason, as a workshop writes down why.
    const why = n((await w.rowsOf('reasons', '1 = 1 order by id'))[0]!['id']);
    await w.create('job_takes', { part_id: named, item_id: of, qty: 3, place_id: back, reason_id: why }, DESK);
    expect((await w.rowsOf('movements', `item_id = ${String(of)} and reason_id is not null`)).map((row) => [n(row['reason_id']), n(row['qty'])])).toEqual([[why, -3]]);
    expect((await w.rowsOf('reservations', `item_id = ${String(of)} order by id`)).map((row) => n(row['qty'])).sort()).toEqual([0, 1]);
    await sound(of);
  });

  it.skipIf(!run)('a pallet: made, filled, put on a shelf, carried to another place with all that lies on it', async () => {
    const jam = await item(w, 'Fig jam', { tracks_batches: true });
    const rope = await item(w, 'Rope');
    await w.create('pallet_moves', { code: 'P-0001', kind: 'pallet', place_id: back });
    const pallet = n((await w.rowsOf('spots', "code = 'P-0001'"))[0]!['id']);
    expect(await reasonOf(w.create('pallet_moves', { code: 'P-0001', kind: 'pallet', place_id: back }))).toBe('number-known');
    await receive(w, { place_id: back }, [{ item_id: jam, qty_typed: 40, unit_cost: 2, batch_code: 'F1', expires_on: inDays(90), spot_id: pallet }, { item_id: rope, qty_typed: 5, unit_cost: 1, spot_id: pallet }]);
    await w.create('pallet_moves', { pallet_id: pallet, place_id: back, to_spot_id: pick });
    const [level] = await w.rowsOf('levels', `item_id = ${String(jam)} and spot_id = ${String(pallet)}`);
    // Its goods read where it stands, and come first as that shelf does.
    expect([n(level!['lies_in_id']), n(level!['spot_walk']), yes(level!['spot_first'])]).toEqual([pick, 9, true]);
    expect(await reasonOf(w.create('pallet_moves', { pallet_id: pallet, place_id: back, gone: true }))).toBe('not-allowed');
    const f1 = await batchOf(jam, 'F1');
    await together('pallet_moves', { pallet_id: pallet, place_id: shop }, 'spot_moves', 'pallet_move_id', [
      { item_id: jam, batch_id: f1, qty: '40', place_id: back, to_place_id: shop, from_spot_id: pallet, to_spot_id: pallet },
      { item_id: rope, qty: '5', place_id: back, to_place_id: shop, from_spot_id: pallet, to_spot_id: pallet },
    ]);
    expect([await lies(jam), await lies(jam, shop), await lies(rope, shop)]).toEqual([[], ['P-0001 F1 40'], ['P-0001 - 5']]);
    expect(await w.one('spots', pallet)).toMatchObject({ lies_in_id: null, walk: null });
    expect(n((await w.one('spots', pallet))['place_id'])).toBe(shop);
    await use(jam, 40, { place_id: shop });
    await use(rope, 5, { place_id: shop });
    await w.create('pallet_moves', { pallet_id: pallet, place_id: shop, gone: true });
    expect((await w.one('spots', pallet))['state']).toBe('gone');
    await sound(jam);
    await sound(rope);
  });

  it.skipIf(!run)('a pallet goes to another place with exactly what lies on it, or not at all, and its goods never without it', async () => {
    const jam = await item(w, 'Quince jam', { tracks_batches: true });
    await w.create('pallet_moves', { code: 'P-0100', kind: 'pallet', place_id: back });
    const pallet = n((await w.rowsOf('spots', "code = 'P-0100'"))[0]!['id']);
    await receive(w, { place_id: back }, [{ item_id: jam, qty_typed: 40, unit_cost: 2, batch_code: 'Q1', expires_on: inDays(90), spot_id: pallet }]);
    const q1 = await batchOf(jam, 'Q1');
    const carry = (qty: string) => ({ item_id: jam, batch_id: q1, qty, place_id: back, to_place_id: shop, from_spot_id: pallet, to_spot_id: pallet });
    expect(await reasonOf(w.create('pallet_moves', { pallet_id: pallet, place_id: shop }))).toBe('not-allowed');
    expect(await reasonOf(together('pallet_moves', { pallet_id: pallet, place_id: shop }, 'spot_moves', 'pallet_move_id', [carry('30')]))).toBe('not-allowed');
    expect(await reasonOf(together('pallet_moves', { pallet_id: pallet, from_place_id: shop, place_id: shop }, 'spot_moves', 'pallet_move_id', [carry('40')]))).toBe('not-allowed');
    expect(await reasonOf(w.create('spot_moves', carry('40')))).toBe('not-allowed');
    expect([await lies(jam), n((await w.one('spots', pallet))['place_id'])]).toEqual([['P-0100 Q1 40'], back]);
    // Sold off it, then it is carried away; the sale undone puts the jars back where they were sold from, not put away.
    const sold = n((await use(jam, 5)).row['id']);
    await together('pallet_moves', { pallet_id: pallet, from_place_id: back, place_id: shop }, 'spot_moves', 'pallet_move_id', [carry('35')]);
    await w.update('uses', sold, { voided_at: new Date().toISOString() });
    expect([await lies(jam), await lies(jam, shop)]).toEqual([['· Q1 5'], ['P-0100 Q1 35']]);
    await sound(jam);
  });

  it.skipIf(!run)('a shelf is taken out of use when nothing lies or stands on it, and used again', async () => {
    const of = await item(w, 'Twine');
    const c1 = await spot('C-01', { walk: 40 });
    const away = (gone: boolean) => reasonOf(w.create('pallet_moves', { pallet_id: c1, place_id: back, gone }));
    await opening(w, back, [{ item_id: of, qty_typed: 3, unit_cost: 2 }]);
    await move(of, 3, null, c1);
    expect(await away(true)).toBe('not-allowed');
    const sold = n((await use(of, 3)).row['id']);
    expect([await away(true), (await w.one('spots', c1))['state'], n((await w.one('spots', c1))['walk'])]).toEqual(['saved', 'gone', 40]);
    // Undone, the goods are in the place and on no shelf that is not there.
    await w.update('uses', sold, { voided_at: new Date().toISOString() });
    expect(await lies(of)).toEqual(['· - 3']);
    expect([await away(false), (await w.one('spots', c1))['state']]).toEqual(['saved', 'in_use']);
    await sound(of);
  });

  it.skipIf(!run)('a transfer, a count and a find are undone from where the goods were put since', async () => {
    const of = await item(w, 'Cable ties');
    await opening(w, shop, [{ item_id: of, qty_typed: 10, unit_cost: 2 }]);
    const sheet = n((await w.create('transfers', { from_place_id: shop, to_place_id: back })).row['id']);
    const line = n((await w.create('transfer_lines', { transfer_id: sheet, item_id: of, qty: 10 })).row['id']);
    await w.update('transfers', sheet, { status: 'posting' });
    await w.update('transfer_lines', line, { status: 'posted' });
    await w.update('transfers', sheet, { status: 'done' });
    await move(of, 10, null, a1);
    await w.update('transfers', sheet, { status: 'reversing' });
    await w.update('transfer_lines', line, { status: 'reversed' });
    await w.update('transfers', sheet, { status: 'reversed' });
    expect([await lies(of), await lies(of, shop)]).toEqual([[], ['· - 10']]);
    await sound(of);

    const jam = await item(w, 'Cherry jam', { tracks_batches: true });
    const empty = await spot('C-02');
    const count = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: empty })).row['id']);
    const find = n((await w.create('finds', { count_id: count, item_id: jam, batch_code: 'K1', spot_id: empty, counted: 7 })).row['id']);
    await w.update('counts', count, { status: 'posting' });
    await w.update('finds', find, { status: 'posted' });
    await w.update('counts', count, { status: 'posted' });
    await move(jam, 7, empty, a2, { batch_id: await batchOf(jam, 'K1') });
    await w.update('counts', count, { status: 'reversing' });
    await w.update('finds', find, { status: 'reversed' });
    await w.update('counts', count, { status: 'reversed' });
    expect(await lies(jam)).toEqual([]);
    await sound(jam);
  });

  it.skipIf(!run)('what was found beside the list and put there by somebody meanwhile is not booked twice', async () => {
    const of = await item(w, 'Wall plugs');
    await opening(w, back, [{ item_id: of, qty_typed: 7, unit_cost: 2 }]);
    const c3 = await spot('C-03');
    const count = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: c3 })).row['id']);
    const find = n((await w.create('finds', { count_id: count, item_id: of, spot_id: c3, counted: 7 })).row['id']);
    await move(of, 7, null, c3);
    await w.update('counts', count, { status: 'posting' });
    expect(notes(await w.update('finds', find, { status: 'posted' }))).toEqual(['to-check']);
    await w.update('counts', count, { status: 'posted' });
    expect(await lies(of)).toEqual(['C-03 - 7']);
    expect(yes((await pointOf(w, of, back))['needs_count'])).toBe(true);
    await sound(of);
  });

  it.skipIf(!run)('a count posted after its pallet was carried away books nothing: what was more on it went along', async () => {
    const of = await item(w, 'Dowels');
    await w.create('pallet_moves', { code: 'P-0200', kind: 'pallet', place_id: back });
    const pallet = n((await w.rowsOf('spots', "code = 'P-0200'"))[0]!['id']);
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 10, unit_cost: 2, spot_id: pallet }]);
    const count = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: pallet })).row['id']);
    const line = await listed(count, of, pallet);
    await w.create('count_marks', { count_line_id: line['id'], counted: 12 });
    await together('pallet_moves', { pallet_id: pallet, from_place_id: back, place_id: shop }, 'spot_moves', 'pallet_move_id', [{ item_id: of, qty: '10', place_id: back, to_place_id: shop, from_spot_id: pallet, to_spot_id: pallet }]);
    await w.update('counts', count, { status: 'posting' });
    expect(notes(await w.update('count_lines', n(line['id']), { status: 'posted' }))).toEqual(['to-check']);
    await w.update('counts', count, { status: 'posted' });
    expect([await lies(of), await lies(of, shop)]).toEqual([[], ['P-0200 - 10']]);
    expect(yes((await pointOf(w, of, back))['needs_count'])).toBe(true);
    await sound(of);
    // A find may say why as well.
    const why = n((await w.rowsOf('reasons', '1 = 1 order by id'))[0]!['id']);
    const again = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: a1 })).row['id']);
    const find = n((await w.create('finds', { count_id: again, item_id: of, spot_id: a1, counted: 1, reason_id: why })).row['id']);
    await w.update('counts', again, { status: 'posting' });
    await w.update('finds', find, { status: 'posted' });
    await w.update('counts', again, { status: 'posted' });
    expect(await lies(of)).toEqual(['A-01 - 1']);
    await sound(of);
  });

  it.skipIf(!run)('two sheets open for the same shelf: the second books only what it says beyond the first', async () => {
    const of = await item(w, 'Hinges');
    const d1 = await spot('D-01');
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 10, unit_cost: 2, spot_id: d1 }]);
    const sheet = async (counted: number) => {
      const id = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: d1 })).row['id']);
      const line = n((await listed(id, of, d1))['id']);
      await w.create('count_marks', { count_line_id: line, counted });
      return { id, line };
    };
    const post = async (one: { id: number; line: number }) => {
      await w.update('counts', one.id, { status: 'posting' });
      await w.update('count_lines', one.line, { status: 'posted' });
      await w.update('counts', one.id, { status: 'posted' });
    };
    // One counted, and cancelled: it is told nothing, and stands in nobody's way.
    const dropped = await sheet(15);
    await w.update('counts', dropped.id, { status: 'cancelled' });
    const [first, second, third] = [await sheet(12), await sheet(12), await sheet(13)];
    await post(first);
    expect(await lies(of)).toEqual(['D-01 - 12']);
    expect((await w.rowsOf('count_lines', `id in (${String(second.line)}, ${String(third.line)}) order by id`)).map((row) => [n(row['qty_when_counted']), n(row['difference'])])).toEqual([[12, 0], [12, 1]]);
    expect(n((await w.one('count_lines', dropped.line))['qty_when_counted'])).toBe(10);
    await post(second);
    expect(await lies(of)).toEqual(['D-01 - 12']);
    // The first undone: what the third says beyond the books is three again, and that is what it books.
    await w.update('counts', first.id, { status: 'reversing' });
    await w.update('count_lines', first.line, { status: 'reversed' });
    await w.update('counts', first.id, { status: 'reversed' });
    expect(await lies(of)).toEqual(['D-01 - 10']);
    await post(third);
    expect(await lies(of)).toEqual(['D-01 - 13']);
    await sound(of);
  });

  it.skipIf(!run)('two managers post two sheets with the same lines at the same moment: every surplus is booked once', async () => {
    // What a page does with two saves that met: it sends the line once more, and only once.
    let met = 0;
    const sent = async (line: number) => {
      const post = () => w.update('count_lines', line, { status: 'posted' });
      try {
        await post();
      } catch (error) {
        const code = String((error as { code?: unknown }).code);
        if (!isWriteConflict(error) && code !== 'WRITE_CONFLICT' && code !== 'CAPACITY_BUSY') throw error;
        met += 1;
        await post();
      }
    };
    for (const round of [1, 2, 3, 4]) {
      const goods: number[] = [];
      for (let i = 1; i <= 8; i += 1) goods.push(await item(w, `Bracket ${String(round)}.${String(i)}`));
      await receive(w, { place_id: back }, goods.map((of) => ({ item_id: of, qty_typed: 10, unit_cost: 2, spot_id: a2 })));
      const sheet = async (of: readonly number[], counted: number) => {
        const id = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: a2 })).row['id']);
        const lines: number[] = [];
        for (const one of of) lines.push(n((await listed(id, one, a2))['id']));
        for (const line of lines) await w.create('count_marks', { count_line_id: line, counted });
        return { id, lines };
      };
      // The second lists them the other way round, so the two meet in the middle.
      const both = [await sheet(goods, 12), await sheet([...goods].reverse(), 12)];
      for (const one of both) await w.update('counts', one.id, { status: 'posting' });
      await Promise.all(both.map(async (one) => { for (const line of one.lines) await sent(line); }));
      for (const one of both) await w.update('counts', one.id, { status: 'posted' });
      for (const of of goods) {
        expect(await lies(of)).toEqual(['A-02 - 12']);
        await sound(of);
      }
      const totals = await w.rowsOf('counts', `id in (${both.map((one) => String(one.id)).join(', ')}) order by id`);
      expect(totals.reduce((sum, row) => sum + n(row['differences']), 0)).toBe(8);
      for (const row of totals) expect([n(row['unposted']), n(row['differences'])]).toEqual([0, (await w.rowsOf('count_lines', `count_id = ${String(row['id'])}`)).filter((line) => n(line['differs']) === 1).length]);
    }
    if (met > 0) console.info(`${dialect}: ${String(met)} of 64 lines met another save and were sent again`);
  }, 120_000);

  it.skipIf(!run)('goods of no batch are moved as such, and of a batch named what is set aside is left while there is more', async () => {
    const of = await item(w, 'Pear jam', { tracks_batches: true });
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 4, unit_cost: 2, batch_code: 'R1', spot_id: a1 }, { item_id: of, qty_typed: 6, unit_cost: 2, batch_code: 'R1', spot_id: a2 }]);
    await use(of, 1, { kind: 'put_back', spot_id: a1 });
    const none = (await w.rowsOf('levels', `item_id = ${String(of)} and qty > 0`)).find((row) => yes(row['unassigned']))!['batch_id'];
    await move(of, 1, a1, pick, { batch_id: none });
    expect(await lies(of)).toEqual(['A-01 R1 4', 'A-02 R1 6', 'P-01 - 1']);
    const r1 = await batchOf(of, 'R1');
    await w.create('job_parts', { item_id: of, qty: 4, place_id: back, batch_id: r1, status: 'wanted' }, DESK);
    await use(of, 6, { batch_id: r1 });
    expect(await lies(of)).toEqual(['A-01 R1 4', 'P-01 - 1']);
    await sound(of);
  });

  it.skipIf(!run)('a shelf the books call empty is counted: what was found is booked with the sheet, and taken back with it', async () => {
    const of = await item(w, 'Tea bags', { tracks_batches: true });
    const empty = await spot('B-09');
    const count = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: empty })).row['id']);
    // Nothing on the sheet, nothing to post.
    await expect(w.update('counts', count, { status: 'posting' })).rejects.toThrow();
    const find = n((await w.create('finds', { count_id: count, item_id: of, batch_code: 'T1', expires_on: inDays(200), spot_id: empty, counted: 7 })).row['id']);
    await w.update('counts', count, { status: 'posting' });
    await w.update('finds', find, { status: 'posted' });
    await w.update('counts', count, { status: 'posted' });
    expect(await lies(of)).toEqual(['B-09 T1 7']);
    await w.update('counts', count, { status: 'reversing' });
    await w.update('finds', find, { status: 'reversed' });
    await w.update('counts', count, { status: 'reversed' });
    expect(await lies(of)).toEqual([]);
    expect(await movementsOf(w, of)).toEqual(['adjusted 7', 'adjusted -7']);
    await sound(of);
  });

  it.skipIf(!run)('a delivery of numbered pieces waits for its numbers, and each piece is followed from then on', async () => {
    const of = await item(w, 'Tracker', { asks_number: 'in_out' });
    const receipt = n((await w.create('receipts', { place_id: back })).row['id']);
    const line = n((await w.create('receipt_lines', { receipt_id: receipt, item_id: of, qty_typed: 2, unit_cost: 50 })).row['id']);
    const mark = (number: string, more: Doc = {}) => w.create('serial_marks', { how: 'delivery', receipt_line_id: line, item_id: of, number, ...more });
    await mark('sn-1');
    await w.update('receipts', receipt, { status: 'posting' });
    // One number short: the line stays a draft.
    await expect(w.update('receipt_lines', line, { status: 'posted' })).rejects.toThrow();
    expect(await w.rowsOf('serials', `item_id = ${String(of)}`)).toEqual([]);
    await mark('SN 2');
    const posted = await w.update('receipt_lines', line, { status: 'posted' });
    expect(posted.posted.map(said).sort()).toEqual(['floor number-in post planned', 'floor number-in post planned', 'stock receive post planned'].slice(-posted.posted.length).sort());
    await w.update('receipts', receipt, { status: 'posted' });
    const pieces = async () => (await w.rowsOf('serials', `item_id = ${String(of)} order by number`)).map((row) => `${String(row['number'])} ${String(row['state'])}`);
    expect(await pieces()).toEqual(['SN1 here', 'SN2 here']);
    // It is here already; one nobody knows does not leave.
    expect(await reasonOf(w.create('serial_marks', { how: 'came', item_id: of, number: 'SN1' }))).toBe('number-known');
    expect(await reasonOf(w.create('serial_marks', { how: 'left', item_id: of, number: 'SN9' }))).toBe('number-unknown');
    // Used, with its number, in one save; and the use taken back.
    const used = await together('uses', { item_id: of, qty: '1', place_id: back, kind: 'sold' }, 'serial_marks', 'use_id', [{ how: 'use', item_id: of, number: 'SN1' }]);
    expect([await pieces(), n((await pointOf(w, of, back))['on_hand'])]).toEqual([['SN1 gone', 'SN2 here'], 1]);
    await w.update('uses', used, { voided_at: new Date().toISOString() });
    expect([await pieces(), n((await pointOf(w, of, back))['on_hand'])]).toEqual([['SN1 here', 'SN2 here'], 2]);
    // An app's piece leaves and comes back; one it never booked in is told, and stands.
    const van = n((await w.create('van_pieces', { item_id: of, serial: 'SN2', status: 'gone' }, DESK)).row['id']);
    expect((await w.rowsOf('serials', `item_id = ${String(of)} and number = 'SN2'`))[0]).toMatchObject({ state: 'gone', out_table: null, out_row: null });
    await w.update('van_pieces', van, { status: 'back' });
    const strange = await w.create('van_pieces', { item_id: of, serial: 'SN7', status: 'gone' }, DESK);
    expect(notes(strange)).toEqual(['number-unknown']);
    expect(await pieces()).toEqual(['SN1 here', 'SN2 here', 'SN7 never_in']);
    expect(await reasonOf(w.create('van_pieces', { item_id: of, serial: 'sn-1', status: 'gone' }, DESK))).toBe('not-allowed');
    // Two rows name the same piece: the second one undone brings nothing back, though the app names no paper.
    const [first, second] = [n((await w.create('van_pieces', { item_id: of, serial: 'SN1', status: 'gone' }, DESK)).row['id']), n((await w.create('van_pieces', { item_id: of, serial: 'SN1', status: 'gone' }, DESK)).row['id'])];
    await w.update('van_pieces', second, { status: 'back' });
    expect(await pieces()).toEqual(['SN1 gone', 'SN2 here', 'SN7 never_in']);
    // It came back by hand; that undone, it is gone as before.
    const came = n((await w.create('serial_marks', { how: 'came', item_id: of, number: 'SN1' })).row['id']);
    await w.update('serial_marks', came, { voided_at: new Date().toISOString() });
    expect(await pieces()).toEqual(['SN1 gone', 'SN2 here', 'SN7 never_in']);
    await w.update('van_pieces', first, { status: 'back' });
    expect(await pieces()).toEqual(['SN1 here', 'SN2 here', 'SN7 never_in']);
    // One order names it by mistake, another one sells it: the first corrected, it stays sold.
    const [wrong, right] = [n((await w.create('van_pieces', { item_id: of, serial: 'SN1', status: 'gone' }, DESK)).row['id']), n((await w.create('van_pieces', { item_id: of, serial: 'SN1', status: 'gone' }, DESK)).row['id'])];
    await w.update('van_pieces', wrong, { status: 'back' });
    expect(await pieces()).toEqual(['SN1 gone', 'SN2 here', 'SN7 never_in']);
    await w.update('van_pieces', right, { status: 'back' });
    expect(await pieces()).toEqual(['SN1 here', 'SN2 here', 'SN7 never_in']);
    // SN2 leaves and comes back by hand; the old delivery undone then leaves it here.
    await w.create('van_pieces', { item_id: of, serial: 'SN2', status: 'gone' }, DESK);
    await w.create('serial_marks', { how: 'came', item_id: of, number: 'SN2' });
    // The delivery taken back: what came with it was never here.
    await w.update('receipts', receipt, { status: 'reversing' });
    await w.update('receipt_lines', line, { status: 'reversed' });
    await w.update('receipts', receipt, { status: 'reversed' });
    expect(await pieces()).toEqual(['SN1 undone', 'SN2 here', 'SN7 never_in']);
  });

  it.skipIf(!run)('a client\'s goods: their name follows, they are worth nothing here, and nobody sells, makes or orders them', async () => {
    const client = n((await w.create('clients', { name: 'Holm' }, DESK)).row['id']);
    const article = n((await w.create('articles', { client_id: client, name: 'Pump head', code: '100' }, DESK)).row['id']);
    const linked = (await w.rowsOf('links', `source_row = '${String(article)}' and source_table = '${w.storedName('articles')}'`))[0]!;
    const of = n(linked['item_id']);
    expect(await w.one('items', of)).toMatchObject({ source: 'theirs', owner_name: 'Holm', owner_number: '100', asks_number: 'in_out', unit: 'kg', sku: null });
    // Bought at a price first, then somebody else's: what was paid is not theirs.
    await w.update('items', of, { asks_number: 'no', source: 'bought' });
    await opening(w, shop, [{ item_id: of, qty_typed: 1, unit_cost: 6 }]);
    await use(of, 1, { place_id: shop });
    expect([n((await w.one('items', of))['cost_avg']), n((await w.one('items', of))['on_hand'])]).toEqual([6, 0]);
    await w.update('items', of, { source: 'theirs' });
    await use(of, 1, { kind: 'put_back' });
    expect([n((await w.one('items', of))['on_hand']), n((await w.one('items', of))['value'])]).toEqual([1, 0]);
    await receive(w, { place_id: back }, [{ item_id: of, qty_typed: 3, unit_cost: 9, spot_id: a1 }]);
    const now = await w.one('items', of);
    expect([n(now['on_hand']), n(now['cost_avg']), n(now['value'])]).toEqual([4, 0, 0]);
    // With goods on the shelf it stays what it is, one way and the other.
    await expect(w.update('items', of, { source: 'bought' })).rejects.toThrow();
    const ours = await item(w, 'Our own pump');
    await opening(w, back, [{ item_id: ours, qty_typed: 1, unit_cost: 5 }]);
    await expect(w.update('items', ours, { source: 'theirs' })).rejects.toThrow();
    // Nor with one here and one short there: together that is nothing, but it is nobody else's.
    await w.create('till_lines', { item_id: ours, qty: 1, place_id: shop }, DESK);
    expect([n((await w.one('items', ours))['on_hand']), n((await w.one('items', ours))['places_held'])]).toEqual([0, 2]);
    await expect(w.update('items', ours, { source: 'theirs' })).rejects.toThrow();
    // Used up, and somebody else's now: found in a place that never held it, it is worth nothing there either.
    const crate = await item(w, 'Loan crate');
    await opening(w, shop, [{ item_id: crate, qty_typed: 1, unit_cost: 3 }]);
    await use(crate, 1, { place_id: shop });
    await w.update('items', crate, { source: 'theirs' });
    const count = n((await w.create('counts', { place_id: back, scope: 'shelf', spot_id: a1 })).row['id']);
    const find = n((await w.create('finds', { count_id: count, item_id: crate, spot_id: a1, counted: 5 })).row['id']);
    await w.update('counts', count, { status: 'posting' });
    await w.update('finds', find, { status: 'posted' });
    await w.update('counts', count, { status: 'posted' });
    expect([n((await pointOf(w, crate, back))['cost_avg']), n((await pointOf(w, crate, back))['value']), n((await w.one('items', crate))['cost_avg'])]).toEqual([0, 0, 0]);
    await w.update('items', ours, { source: 'made' });
    await w.update('items', ours, { source: 'bought' });
    expect(await reasonOf(w.create('job_parts', { item_id: of, qty: 1, place_id: back, status: 'wanted' }, DESK))).toBe('not-ours');
    await w.create('job_parts', { item_id: of, qty: 1, place_id: back, theirs: 1, status: 'wanted' }, DESK);
    await expect(w.create('makings', { item_id: of, qty: 1, place_id: back })).rejects.toThrow();
    // Low, it asks for no order.
    const point = (await pointOf(w, of, back))['id'];
    await w.update('stock_points', point, { reorder_level: 6 });
    expect([n((await pointOf(w, of, back))['low']), n((await pointOf(w, of, back))['to_reorder'])]).toEqual([1, 0]);
  });
});
