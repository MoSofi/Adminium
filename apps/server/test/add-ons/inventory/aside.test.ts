// SPDX-License-Identifier: MIT
/**
 * STOCK SET ASIDE FOR ONE JOB, AND WAITED FOR.
 *
 * An owner's table of job parts posts into `hold-item`: a part is set aside
 * when the job wants it, used when it is fitted and let go when the job gives
 * it back. One that is not there is waited for, ordered from the supplier
 * with the job's number on the draft, and set aside in the save that books
 * the delivery in. Run over a real install, through real saves: the locks,
 * the totals and the checks are the database's own.
 */
import { automationsRepo, rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { walkRule } from '../../../src/automations/runner.js';
import { runCatchUp } from '../../../src/ledgers/catch-up.js';
import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from '../../auth-helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { servePublic, type Served } from '../../public-lane.helpers.js';
import { BUYER, builtAddOn, CLERK, DESK, installBuilt, writing, type Writing } from '../harness.js';
import { inDays, item, levelOf, movementsOf, n, notes, opening, place, pointOf, receive } from './world.js';

const inventory = builtAddOn('inventory');
type Doc = Record<string, unknown>;

const into = (action: string) => ({ addOn: 'inventory', ledger: 'stock', action });
const PART = { id: 'part', into: into('hold-item'), reserve: { on: { column: 'status', in: ['wanted'] } }, post: { on: { column: 'status', in: ['fitted'] } }, reverse: { on: { column: 'status', in: ['back'] } } };
const MAP = { item: 'item_id', quantity: 'qty', place: 'place_id', batch: 'batch_id', for: 'job' };
const COLUMNS = 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, batch_id INT NULL, job VARCHAR(80) NULL, status VARCHAR(20) NULL';
const HOSTS = {
  // Waits when it is not there.
  job_parts: { columns: COLUMNS, postings: [{ ...PART, map: { ...MAP, wait: { value: true } } }] },
  // Is refused when it is not there.
  desk_parts: { columns: COLUMNS, postings: [{ ...PART, map: MAP }] },
  // A till: takes, and never heard of jobs.
  till_lines: { columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL', postings: [{ id: 'sold', into: into('use-item'), post: { on: { create: true } }, map: { item: 'item_id', quantity: 'qty', place: 'place_id', kind: { value: 'sold' } } }] },
};

/** What a stock point says of its stock, in the order the tests read it. */
const FIGURES = ['on_hand', 'reserved', 'available', 'set_aside', 'waiting', 'coming', 'on_order', 'to_order', 'not_covered'] as const;

describe.each(LEGS)('stock set aside for a job — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let back: number;
  let shop: number;
  let supplier: number;
  const made = async (name: string, qty: number, values: Doc = {}) => {
    const id = await item(w, name, values);
    await w.create('item_suppliers', { item_id: id, supplier_id: supplier, pack_size: 1, price: '12.00', rank: 'preferred' });
    if (qty > 0) await opening(w, back, [{ item_id: id, qty_typed: qty, unit_cost: 2 }]);
    return id;
  };
  const want = async (of: number, qty = 1, job = 'J-1', table = 'job_parts', more: Doc = {}, context = DESK) => n((await w.create(table, { item_id: of, qty, place_id: back, job, status: 'wanted', ...more }, context)).row['id']);
  const figures = async (of: number, at = back) => {
    const row = await pointOf(w, of, at);
    return Object.fromEntries(FIGURES.map((name) => [name, n(row[name])])) as Record<(typeof FIGURES)[number], number>;
  };
  /** The holds of a job's row, oldest first, as "state qty got/wanted". */
  const holds = async (table: string, id: number) => (await w.rowsOf('reservations', `source_row = '${String(id)}' and source_table = '${w.storedName(table)}' order by id`)).map((row) => `${String(row['state'])} ${String(n(row['qty']))} ${String(n(row['got']))}/${String(n(row['wanted']))}`);
  const day = (value: unknown): string => (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10);
  const order = async (of: number, packs: number) => {
    const po = n((await w.create('purchase_orders', { supplier_id: supplier, place_id: back })).row['id']);
    const line = n((await w.create('po_lines', { po_id: po, item_id: of, packs, pack_size: 1, price: 2 })).row['id']);
    return { po, line, send: () => w.update('purchase_orders', po, { status: 'sent', sent_how: 'none' }), arrive: (qty: number) => receive(w, { po_id: po, place_id: back }, [{ po_line_id: line, item_id: of, packs: qty, pack_size: 1 }]) };
  };

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory, {}, HOSTS));
    back = await place(w, 'Back room');
    shop = await place(w, 'Shop floor');
    supplier = n((await w.create('suppliers', { name: 'Northgate Wholesale', email: 'orders@northgate.example', lead_days: 3 })).row['id']);
  }, 240_000);
  afterAll(async () => {
    if (run) {
      // Nothing the add-on answered was ever refused by Adminium's own checks (one save was refused because it could not be asked).
      expect(w.refused.filter((one) => one.reason !== 'add-on-unavailable')).toEqual([]);
      await w.h.close();
    }
  });

  it.skipIf(!run)('set aside, used, given back', async () => {
    const pump = await made('Pump', 3);
    const one = await want(pump);
    expect(await holds('desk_parts', one)).toEqual([]);
    expect(await holds('job_parts', one)).toEqual(['held 1 1/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 3, reserved: 1, available: 2, set_aside: 1 });
    await w.update('job_parts', one, { status: 'fitted' });
    expect(await holds('job_parts', one)).toEqual(['fulfilled 1 1/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, reserved: 0, available: 2, set_aside: 0 });
    await w.update('job_parts', one, { status: 'back' });
    expect(await figures(pump)).toMatchObject({ on_hand: 3, reserved: 0, available: 3 });
    // Wanted again: a round of its own.
    await w.update('job_parts', one, { status: 'wanted' });
    expect(await holds('job_parts', one)).toEqual(['fulfilled 1 1/1', 'held 1 1/1']);
    await w.update('job_parts', one, { status: 'back' });
    expect(await figures(pump)).toMatchObject({ on_hand: 3, reserved: 0, available: 3, set_aside: 0 });
    expect(await movementsOf(w, pump)).toEqual(['opening 3', 'used -1', 'used 1']);
  });

  it.skipIf(!run)('twenty at once for the last one: one gets it', async () => {
    const pump = await made('Pump, the last', 1);
    const tried = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => want(pump, 1, `J-${String(i)}`, 'desk_parts')));
    expect(tried.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    for (const one of tried) if (one.status === 'rejected') expect(one.reason).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock', left: '0' } });
    expect(await figures(pump)).toMatchObject({ on_hand: 1, reserved: 1, available: 0, set_aside: 1, not_covered: 0 });
    expect(await w.rowsOf('reservations', `item_id = ${String(pump)}`)).toHaveLength(1);
    // A refused save leaves no row of the job's either.
    expect(await w.h.rows(`select id from desk_parts where item_id = ${String(pump)}`)).toHaveLength(1);
  });

  it.skipIf(!run)('twenty at once, jobs and customers mixed, for the last three: three', async () => {
    const pump = await made('Pump, the last three', 3, { when_out: 'stop' });
    const tried = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => (i % 2 === 0 ? want(pump, 1, `J-${String(i)}`, 'desk_parts') : w.create('till_lines', { item_id: pump, qty: 1, place_id: back }, BUYER))));
    expect(tried.filter((one) => one.status === 'fulfilled')).toHaveLength(3);
    const at = await figures(pump);
    expect(at.available).toBe(0);
    expect(at.on_hand).toBe(at.set_aside);
  });

  it.skipIf(!run)('twenty strangers at once for the last one, asking to wait: one gets it, nobody waits', async () => {
    const pump = await made('Pump, asked for online', 1);
    const tried = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => want(pump, 1, `J-${String(i)}`, 'job_parts', {}, BUYER)));
    expect(tried.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    expect(await figures(pump)).toMatchObject({ on_hand: 1, set_aside: 1, waiting: 0, to_order: 0, not_covered: 0 });
    expect(await w.rowsOf('reservations', `item_id = ${String(pump)}`)).toHaveLength(1);
  });

  it.skipIf(!run)('twenty at once that wait: one has it, nineteen are in line, and a delivery serves the oldest', async () => {
    const pump = await made('Pump, waited for', 1);
    const jobs = await Promise.all(Array.from({ length: 20 }, (_, i) => want(pump, 1, `J-${String(i)}`)));
    expect(new Set(jobs).size).toBe(20);
    expect(await figures(pump)).toMatchObject({ on_hand: 1, set_aside: 1, waiting: 19, coming: 0, to_order: 19, available: 0 });
    const line = async () => (await w.rowsOf('reservations', `item_id = ${String(pump)} order by id`)).map((row) => row['state']);
    const before = await line();
    expect(before.filter((state) => state === 'held')).toHaveLength(1);
    await receive(w, { place_id: back }, [{ item_id: pump, qty_typed: 5, unit_cost: 2 }]);
    const after = await line();
    // Six held in all: the one that had it, and the five oldest of the others.
    expect(after.slice(0, 6)).toEqual(Array(6).fill('held'));
    expect(after.slice(6)).toEqual(Array(14).fill('waiting'));
    expect(await figures(pump)).toMatchObject({ on_hand: 6, set_aside: 6, waiting: 14, available: 0 });
  });

  it.skipIf(!run)('an item that may go below zero is still never promised twice, and a customer never waits', async () => {
    const pump = await made('Pump, sold short', 1, { when_out: 'allow' });
    await expect(want(pump, 2, 'J-1', 'desk_parts')).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock', left: '1' } });
    await expect(want(pump, 2, 'J-1', 'job_parts', {}, BUYER)).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock' } });
    expect(await figures(pump)).toMatchObject({ reserved: 0, waiting: 0, to_order: 0 });
  });

  it.skipIf(!run)('one serial number: kept for its job, passed over by everybody else, and used by the job', async () => {
    const charger = await item(w, 'Charger', { tracks_batches: true });
    await opening(w, back, [{ item_id: charger, qty_typed: 1, unit_cost: 9, batch_code: 'SN1' }, { item_id: charger, qty_typed: 1, unit_cost: 9, batch_code: 'SN2' }]);
    const first = await levelOf(w, charger, back, 'SN1');
    const job = await want(charger, 1, 'J-9', 'desk_parts', { batch_id: n(first?.['batch_id']) });
    expect(n((await levelOf(w, charger, back, 'SN1'))?.['set_aside'])).toBe(1);
    await expect(want(charger, 1, 'J-10', 'desk_parts', { batch_id: n(first?.['batch_id']) })).rejects.toMatchObject({ details: { reason: 'out-of-stock', left: '0' } });
    // Earliest first would have been SN1: the sale takes the other.
    await w.create('till_lines', { item_id: charger, qty: 1, place_id: back });
    expect([n((await levelOf(w, charger, back, 'SN1'))?.['qty']), n((await levelOf(w, charger, back, 'SN2'))?.['qty'])]).toEqual([1, 0]);
    await w.update('desk_parts', job, { status: 'fitted' });
    expect(n((await levelOf(w, charger, back, 'SN1'))?.['qty'])).toBe(0);
    expect(await figures(charger)).toMatchObject({ on_hand: 0, reserved: 0, set_aside: 0 });
  });

  it.skipIf(!run)('Inventory\'s own screens leave it be; what broke is written off; a till goes through and staff are told', async () => {
    const pump = await made('Pump, in a box', 2);
    await want(pump, 2);
    await expect(w.create('uses', { item_id: pump, qty: 1, place_id: back, kind: 'used' })).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock', left: '0' } });
    const transfer = n((await w.create('transfers', { from_place_id: back, to_place_id: shop })).row['id']);
    const moved = n((await w.create('transfer_lines', { transfer_id: transfer, item_id: pump, qty: 1 })).row['id']);
    await w.update('transfers', transfer, { status: 'posting' });
    await expect(w.update('transfer_lines', moved, { status: 'posted' })).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock', left: '0' } });
    expect(await figures(pump)).toMatchObject({ on_hand: 2, not_covered: 0 });
    const [broken] = await w.rowsOf('reasons', "code = 'broken' or label = 'Broken'").catch(async () => w.rowsOf('reasons'));
    await w.create('uses', { item_id: pump, qty: 1, place_id: back, kind: 'written_off', reason_id: n(broken?.['id']) });
    expect(await figures(pump)).toMatchObject({ on_hand: 1, set_aside: 2, not_covered: 1 });
    const sold = await w.create('till_lines', { item_id: pump, qty: 1, place_id: back });
    expect(notes(sold)).toContain('to-check');
    expect(await figures(pump)).toMatchObject({ on_hand: 0, set_aside: 2, not_covered: 2 });
  });

  it.skipIf(!run)('ordered for a job: on the draft with its number, ordered once sent, set aside on arrival, part by part', async () => {
    const pump = await made('Pump, ordered', 0);
    const first = await want(pump, 3, 'J-1042');
    const second = await want(pump, 1, 'J-1077');
    expect(await holds('job_parts', first)).toEqual(['waiting 3 0/3']);
    expect(await figures(pump)).toMatchObject({ waiting: 4, to_order: 4 });
    const point = await pointOf(w, pump, back);
    const ask = () => w.create('reorder_requests', { stock_point_id: point['id'], because: 'waiting' });
    await ask();
    const [line] = await w.rowsOf('po_lines', `item_id = ${String(pump)}`);
    expect([n(line?.['packs']), line?.['waiting_for'], n(line?.['waiting_qty'])]).toEqual([4, 'J-1042, J-1077', 4]);
    // Asked twice, ordered once.
    await ask();
    expect((await w.rowsOf('po_lines', `item_id = ${String(pump)}`)).map((row) => n(row['packs']))).toEqual([4]);

    const po = line?.['po_id'];
    await w.update('purchase_orders', po, { status: 'sent', sent_how: 'none' });
    expect([await holds('job_parts', first), await holds('job_parts', second)]).toEqual([['ordered 3 0/3'], ['ordered 1 0/1']]);
    const [held] = await w.rowsOf('reservations', `source_row = '${String(first)}' and item_id = ${String(pump)}`);
    expect([n(held?.['po_line_id']), day(held?.['expected_on'])]).toEqual([n(line?.['id']), inDays(3)]);
    expect(await figures(pump)).toMatchObject({ waiting: 0, coming: 4, on_order: 4, to_order: 0 });

    // Two of four arrive: the older job has two of its three.
    const some = await receive(w, { po_id: po, place_id: back }, [{ po_line_id: line?.['id'], item_id: pump, packs: 2, pack_size: 1 }]);
    expect(await holds('job_parts', first)).toEqual(['ordered 1 2/3', 'held 2 2/2']);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, available: 0, set_aside: 2, coming: 2, on_order: 2 });
    // That delivery was a mistake: undone, the job waits for three again.
    await w.update('receipts', some.receipt, { status: 'reversing' });
    await w.update('receipt_lines', some.lines[0], { status: 'reversed' });
    await w.update('receipts', some.receipt, { status: 'reversed' });
    expect(await holds('job_parts', first)).toEqual(['ordered 3 0/3', 'released 2 2/2']);
    expect(await figures(pump)).toMatchObject({ on_hand: 0, reserved: 0, coming: 4, on_order: 4, not_covered: 0 });

    // Three, then the last: each job has what it wanted, and the first is used in one go.
    await receive(w, { po_id: po, place_id: back }, [{ po_line_id: line?.['id'], item_id: pump, packs: 3, pack_size: 1 }]);
    expect(await holds('job_parts', first)).toEqual(['held 3 3/3', 'released 2 2/2']);
    await receive(w, { po_id: po, place_id: back }, [{ po_line_id: line?.['id'], item_id: pump, packs: 1, pack_size: 1 }]);
    expect(await holds('job_parts', second)).toEqual(['held 1 1/1']);
    await w.update('job_parts', first, { status: 'fitted' });
    expect(await figures(pump)).toMatchObject({ on_hand: 1, set_aside: 1, waiting: 0, coming: 0, on_order: 0, available: 0 });
  });

  it.skipIf(!run)('pieces of two deliveries are used together, and let go together', async () => {
    const pump = await made('Pump, in pieces', 1);
    const job = await want(pump, 3, 'J-1');
    expect(await holds('job_parts', job)).toEqual(['waiting 2 1/3', 'held 1 1/1']);
    await receive(w, { place_id: back }, [{ item_id: pump, qty_typed: 1, unit_cost: 2 }]);
    expect(await holds('job_parts', job)).toEqual(['waiting 1 2/3', 'held 1 1/1', 'held 1 1/1']);
    await w.update('job_parts', job, { status: 'back' });
    expect((await holds('job_parts', job)).map((one) => one.split(' ')[0])).toEqual(['released', 'released', 'released']);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, reserved: 0, available: 2, waiting: 0, to_order: 0 });
    // And used: three are taken, though one never came.
    const again = await want(pump, 3, 'J-2');
    const fitted = await w.update('job_parts', again, { status: 'fitted' });
    expect(notes(fitted)).toContain('short');
    expect((await holds('job_parts', again)).map((one) => one.split(' ')[0])).toEqual(['fulfilled', 'fulfilled']);
    expect(await figures(pump)).toMatchObject({ on_hand: -1, reserved: 0, set_aside: 0, waiting: 0 });
  });

  it.skipIf(!run)('a job that lets go hands its part to the next in line, in the same save', async () => {
    const pump = await made('Pump, handed on', 1);
    const [first, second] = [await want(pump, 1, 'J-1'), await want(pump, 1, 'J-2')];
    await w.update('job_parts', first, { status: 'back' });
    expect([await holds('job_parts', first), await holds('job_parts', second)]).toEqual([['released 1 1/1'], ['held 1 1/1']]);
    expect(await figures(pump)).toMatchObject({ on_hand: 1, set_aside: 1, waiting: 0, available: 0 });
  });

  it.skipIf(!run)('an order cancelled, closed short, opened again, and a line sent back: the job reads what is true', async () => {
    const pump = await made('Pump, back and forth', 0);
    const job = await want(pump, 2, 'J-1');
    const gone = await order(pump, 2);
    await gone.send();
    expect(await holds('job_parts', job)).toEqual(['ordered 2 0/2']);
    await w.update('purchase_orders', gone.po, { status: 'cancelled' });
    expect(await holds('job_parts', job)).toEqual(['waiting 2 0/2']);
    const [row] = await w.rowsOf('reservations', `source_row = '${String(job)}' and item_id = ${String(pump)}`);
    expect([row?.['po_line_id'] ?? null, row?.['expected_on'] ?? null]).toEqual([null, null]);

    // Fewer sent than wanted covers nobody, and the rest is still to be ordered.
    const fewer = await order(pump, 1);
    await fewer.send();
    expect(await holds('job_parts', job)).toEqual(['waiting 2 0/2']);
    expect(await figures(pump)).toMatchObject({ on_order: 1, to_order: 1 });
    const more = await order(pump, 1);
    await more.send();
    expect(await holds('job_parts', job)).toEqual(['ordered 2 0/2']);
    const got = await more.arrive(1);
    expect(await holds('job_parts', job)).toEqual(['ordered 1 1/2', 'held 1 1/1']);
    // The supplier takes that one back: expected again.
    await w.update('purchase_orders', more.po, { status: 'part_received' });
    await w.update('receipt_lines', got.lines[0], { status: 'sent_back' });
    expect((await holds('job_parts', job))[0]).toBe('ordered 2 0/2');
    expect(await figures(pump)).toMatchObject({ on_hand: 0, set_aside: 0, on_order: 2, not_covered: 0 });
    // Closed: what is left of it will not come. Opened again: it will.
    await w.update('purchase_orders', more.po, { status: 'received' });
    expect((await holds('job_parts', job))[0]).toBe('waiting 2 0/2');
    await w.update('purchase_orders', more.po, { status: 'part_received' });
    expect((await holds('job_parts', job))[0]).toBe('ordered 2 0/2');
  });

  it.skipIf(!run)('goods moved in from another place serve who waits there, and undoing the move takes them back', async () => {
    const pump = await item(w, 'Pump, moved in');
    await opening(w, shop, [{ item_id: pump, qty_typed: 2, unit_cost: 2 }]);
    const job = await want(pump, 1, 'J-1');
    expect(await holds('job_parts', job)).toEqual(['waiting 1 0/1']);
    const transfer = n((await w.create('transfers', { from_place_id: shop, to_place_id: back })).row['id']);
    const line = n((await w.create('transfer_lines', { transfer_id: transfer, item_id: pump, qty: 2 })).row['id']);
    await w.update('transfers', transfer, { status: 'posting' });
    await w.update('transfer_lines', line, { status: 'posted' });
    await w.update('transfers', transfer, { status: 'done' });
    expect(await holds('job_parts', job)).toEqual(['held 1 1/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, available: 1 });
    await w.update('transfers', transfer, { status: 'reversing' });
    await w.update('transfer_lines', line, { status: 'reversed' });
    expect(await holds('job_parts', job)).toEqual(['waiting 1 0/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 0, set_aside: 0, waiting: 1 });
  });

  it.skipIf(!run)('a delivery nobody waited for, undone after a job took from it: the job waits', async () => {
    const pump = await made('Pump, delivered by mistake', 0);
    const got = await receive(w, { place_id: back }, [{ item_id: pump, qty_typed: 1, unit_cost: 2 }]);
    const job = await want(pump, 1, 'J-1');
    expect(await holds('job_parts', job)).toEqual(['held 1 1/1']);
    await w.update('receipts', got.receipt, { status: 'reversing' });
    await w.update('receipt_lines', got.lines[0], { status: 'reversed' });
    expect(await holds('job_parts', job)).toEqual(['waiting 1 0/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 0, set_aside: 0, waiting: 1, to_order: 1, not_covered: 0 });
  });

  it.skipIf(!run)('a count says what is set aside, and finding none is never refused', async () => {
    const pump = await made('Pump, counted', 1);
    await want(pump);
    const level = await levelOf(w, pump, back, null);
    const count = n((await w.create('counts', { place_id: back, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: count, level_id: level?.['id'] })).row['id']);
    expect(n((await w.one('count_lines', line))['set_aside'])).toBe(1);
    await w.create('count_marks', { count_line_id: line, counted: 0 });
    await w.update('counts', count, { status: 'posting' });
    await w.update('count_lines', line, { status: 'posted' });
    expect(await figures(pump)).toMatchObject({ on_hand: 0, set_aside: 1, not_covered: 1 });
  });

  it.skipIf(!run)('nobody but the add-on moves a hold, except to let it go, and only a manager does that', async () => {
    const pump = await made('Pump, let go', 1);
    const [first, second] = [await want(pump, 1, 'J-1'), await want(pump, 1, 'J-2')];
    const [held] = await w.rowsOf('reservations', `source_row = '${String(first)}' and item_id = ${String(pump)}`);
    const [waits] = await w.rowsOf('reservations', `source_row = '${String(second)}' and item_id = ${String(pump)}`);
    await expect(w.update('reservations', waits?.['id'], { state: 'held' })).rejects.toMatchObject({ code: 'STATE_MOVE_REFUSED' });
    await expect(w.update('reservations', held?.['id'], { state: 'fulfilled' })).rejects.toMatchObject({ code: 'STATE_MOVE_REFUSED' });
    await expect(w.update('reservations', held?.['id'], { state: 'released' }, CLERK)).rejects.toMatchObject({ code: 'STATE_MOVE_REFUSED' });
    await w.update('reservations', held?.['id'], { state: 'released' });
    // Whoever waits has it in the same save.
    expect(await holds('job_parts', second)).toEqual(['held 1 1/1']);
    expect(await figures(pump)).toMatchObject({ on_hand: 1, reserved: 1, set_aside: 1, waiting: 0, to_order: 0, available: 0 });
    await w.update('job_parts', second, { status: 'back' });
    expect(await figures(pump)).toMatchObject({ on_hand: 1, reserved: 0, set_aside: 0, available: 1 });
    // The job uses its part all the same: nothing is stuck, and nothing is taken twice.
    await w.update('job_parts', first, { status: 'fitted' });
    expect(await figures(pump)).toMatchObject({ on_hand: 0, reserved: 0 });
  });

  it.skipIf(!run)('jobs called off, new jobs, a delivery and the till at the same moment: every part is somebody\'s once', async () => {
    const pump = await made('Pump, all at once', 6);
    const jobs = await Promise.all(Array.from({ length: 10 }, (_, i) => want(pump, 1, `J-${String(i)}`)));
    expect(await figures(pump)).toMatchObject({ on_hand: 6, set_aside: 6, waiting: 4 });
    const at = n((await w.create('receipts', { place_id: back })).row['id']);
    const came = n((await w.create('receipt_lines', { receipt_id: at, item_id: pump, qty_typed: 2, unit_cost: 2 })).row['id']);
    await w.update('receipts', at, { status: 'posting' });
    const all = await Promise.allSettled([
      ...jobs.slice(0, 3).map((job) => w.update('job_parts', job, { status: 'back' })),
      ...jobs.slice(3, 5).map((job) => w.update('job_parts', job, { status: 'fitted' })),
      ...[20, 21, 22].map((i) => want(pump, 1, `J-${String(i)}`)),
      w.update('receipt_lines', came, { status: 'posted' }),
      w.create('till_lines', { item_id: pump, qty: 1, place_id: back }),
    ]);
    // A crossing save may be told to try again; none may be refused for another reason.
    const again = all.flatMap((one) => (one.status === 'rejected' ? [String((one.reason as { code?: string }).code)] : []));
    expect(again.filter((code) => code !== 'WRITE_CONFLICT')).toEqual([]);
    const rows = await w.rowsOf('reservations', `item_id = ${String(pump)}`);
    const sum = (state: string) => rows.filter((row) => row['state'] === state).reduce((total, row) => total + n(row['qty']), 0);
    const now = await figures(pump);
    const taken = (await movementsOf(w, pump)).reduce((total, one) => total + n(one.split(' ')[1]), 0);
    expect(now).toMatchObject({ on_hand: taken, reserved: sum('held'), set_aside: sum('held'), waiting: sum('waiting'), coming: sum('ordered') });
    // Whoever still waits does so because nothing is left; a job's own part is there once for each.
    if (now.waiting > 0) expect(now.available).toBeLessThanOrEqual(0);
    for (const job of jobs.slice(0, 5)) expect((await holds('job_parts', job)).length, String(job)).toBe(1);
  });

  it.skipIf(!run)('while Inventory cannot be asked a job is kept and asked for later, in its turn; a strict item is refused; what was held is given back', async () => {
    const pump = await made('Pump, asked for later', 2);
    const strict = await made('Pump, strict', 2, { when_out: 'stop' });
    const held = await want(pump, 1, 'J-1');
    const away = w.answering(null).writes;
    const at = w.target('job_parts');
    const late = async (of: number, job: string) => n(((await away.create({ target: at, values: { item_id: of, qty: 1, place_id: back, job, status: 'wanted' }, context: DESK, announce: async () => undefined })) as Doc)['id']);
    await expect(late(strict, 'J-2')).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'add-on-unavailable' } });
    const [second, third] = [await late(pump, 'J-3'), await late(pump, 'J-4')];
    expect(await holds('job_parts', second)).toEqual([]);
    const catchUp = () => runCatchUp({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => at.view, ...w.answering() }, w.h.connectionId);
    await Promise.all([catchUp(), catchUp()]);
    for (let again = 0; again < 3; again += 1) await catchUp();
    expect([await holds('job_parts', second), await holds('job_parts', third)]).toEqual([['held 1 1/1'], ['waiting 1 0/1']]);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, set_aside: 2, waiting: 1, to_order: 1, available: 0 });
    // Given back unasked, and worked out as soon as Inventory answers: the next in line has it.
    await away.update({ target: at, pk: { id: held }, values: { status: 'back' }, context: DESK, announce: async () => undefined });
    for (let again = 0; again < 3; again += 1) await catchUp();
    expect([await holds('job_parts', held), await holds('job_parts', third)]).toEqual([['released 1 1/1'], ['held 1 1/1']]);
    expect(await figures(pump)).toMatchObject({ on_hand: 2, set_aside: 2, waiting: 0, available: 0 });
  });
});

describe.each(LEGS)('the automation for who waits — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let back: number;
  let supplier: number;
  let runs = 0;
  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory, {}, HOSTS));
    back = await place(w, 'Back room');
    supplier = n((await w.create('suppliers', { name: 'Northgate Wholesale', lead_days: 3 })).row['id']);
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });
  const told = async () => w.h.meta.db.selectFrom('adminium_notifications').select(['title', 'body']).execute();
  /** The rule walked over a stock point, its minute's wait included. */
  const walk = async (id: unknown) => {
    const rule = (await automationsRepo(w.h.meta).listManagedBy('inventory', w.h.connectionId)).find((one) => one.name.startsWith('Somebody waits'))!;
    const event = { event: 'record.updated', origin: 'dashboard', hops: 0, record: { connectionId: w.h.connectionId, table: (rule.trigger as { table: string }).table, pk: { id }, label: 'a stock point' }, snapshot: {}, occurredAt: Date.now() };
    const deps = { meta: w.h.meta, manager: w.h.manager, secret: 'x'.repeat(40), writes: w.writes } as never;
    const first = await walkRule(deps, { rule, runId: `run_${String((runs += 1))}`, event: event as never });
    expect(first.kind, JSON.stringify(first).slice(0, 700)).toBe('waiting');
    const trace = (first as unknown as { trace: { resume: number[] } }).trace;
    const second = await walkRule(deps, { rule, runId: `run_${String(runs)}`, event: event as never, resume: trace.resume, trace: trace as never });
    expect(second, JSON.stringify(second).slice(0, 900)).toMatchObject({ kind: 'finished', status: 'succeeded' });
  };

  it.skipIf(!run)('drafts it, tells the manager once, says nothing once it is ordered, and takes the names off when nobody waits', async () => {
    const pump = await item(w, 'Pump');
    await w.create('item_suppliers', { item_id: pump, supplier_id: supplier, pack_size: 1, price: '12.00', rank: 'preferred' });
    const want = async (job: string) => n((await w.create('job_parts', { item_id: pump, qty: 1, place_id: back, job, status: 'wanted' })).row['id']);
    const [first, second] = [await want('J-1'), await want('J-2')];
    const point = (await pointOf(w, pump, back))['id'];
    const line = async () => (await w.rowsOf('po_lines', `item_id = ${String(pump)}`)).map((row) => [n(row['packs']), row['waiting_for'] ?? null]);
    const start = (await told()).length;
    await walk(point);
    expect(await line()).toEqual([[2, 'J-1, J-2']]);
    expect((await told()).slice(start)).toEqual([{ title: 'Pump is waited for in Back room', body: '2 to order. It is on a draft order for Northgate Wholesale.' }]);
    await w.update('job_parts', first, { status: 'back' });
    await w.update('job_parts', second, { status: 'back' });
    await walk(point);
    // The names are off; the quantity is a person's to lower.
    expect(await line()).toEqual([[2, null]]);
    expect((await told()).slice(start + 1)).toEqual([{ title: 'Nobody waits for Pump any more', body: 'It is still on a draft order for Northgate Wholesale. Lower or remove the line if you do not need it.' }]);
    await want('J-3');
    await walk(point);
    const [draft] = await w.rowsOf('purchase_orders', "status = 'draft'");
    await w.update('purchase_orders', draft?.['id'], { status: 'sent', sent_how: 'none' });
    const before = (await told()).length;
    await walk(point);
    expect((await told()).length).toBe(before);
  });

  it.skipIf(!run)('with no supplier set, the manager is told that', async () => {
    const odd = await item(w, 'Odd screw');
    await w.create('job_parts', { item_id: odd, qty: 1, place_id: back, job: 'J-7', status: 'wanted' });
    await walk((await pointOf(w, odd, back))['id']);
    expect((await told()).at(-1)).toEqual({ title: 'Odd screw is waited for in Back room', body: 'No supplier is set for it, so no order was drafted. Choose a preferred supplier on the item.' });
    expect(await w.rowsOf('po_lines', `item_id = ${String(odd)}`)).toEqual([]);
  });
});

describe.each(LEGS)('who may let a hold go, signed in — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let served: Served;
  let hold: number;
  const cookies = new Map<string, string>();
  const as = (who: string, method: string, url: string, payload?: unknown) => served.composed.app.inject({ method: method as 'GET', url, headers: { cookie: cookies.get(who)! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
  const table = async (who: string) => {
    const kit = (await as(who, 'GET', '/api/v1/add-ons/inventory/kit')).json() as { connectionId: string; tables: Record<string, { id: string; can: Record<string, boolean> }> };
    return { can: kit.tables['reservations']!.can, url: `/api/v1/data/${kit.connectionId}/${encodeURIComponent(kit.tables['reservations']!.id)}` };
  };
  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory, {}, HOSTS));
    const back = await place(w, 'Back room');
    const pump = await item(w, 'Pump');
    await opening(w, back, [{ item_id: pump, qty_typed: 1, unit_cost: 2 }]);
    await w.create('job_parts', { item_id: pump, qty: 1, place_id: back, job: 'J-1', status: 'wanted' });
    hold = n((await w.rowsOf('reservations'))[0]?.['id']);
    served = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir });
    const roles = rolesRepo(w.h.meta);
    for (const [i, [name, slug]] of ([['max', 'inventory-manager'], ['cal', 'inventory-clerk'], ['vera', 'inventory-viewer'], ['nora', null]] as const).entries()) {
      const user = await usersRepo(w.h.meta).create({ email: `${name}@stock.dev`, name, passwordHash: await adminPasswordHash() });
      const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.4.0.${String(i + 1)}`, payload: { email: `${name}@stock.dev`, password: ADMIN_PASSWORD } });
      cookies.set(name, sessionCookie(login.headers['set-cookie']));
      if (slug !== null) await roles.assignToUser(user.id, (await roles.findBySlug(slug))!.id);
    }
  }, 240_000);
  afterAll(async () => {
    if (!run) return;
    await served?.close();
    await w.h.close();
  });

  it.skipIf(!run)('a clerk and a viewer read the holds and change none; somebody with no role reads none', async () => {
    for (const who of ['cal', 'vera']) {
      const at = await table(who);
      expect(at.can, who).toMatchObject({ read: true, create: false, update: false, delete: false });
      expect((await as(who, 'GET', at.url)).statusCode, who).toBe(200);
      expect((await as(who, 'PATCH', `${at.url}/${String(hold)}`, { values: { state: 'released' } })).statusCode, who).toBe(403);
    }
    const at = await table('max');
    expect((await as('nora', 'GET', at.url)).statusCode).toBe(403);
  });

  it.skipIf(!run)('a manager may write "let go" and nothing else of a hold', async () => {
    const at = await table('max');
    expect(at.can).toMatchObject({ create: false, delete: false });
    for (const values of [{ qty: 99 }, { state: 'fulfilled' }, { state: 'waiting' }, { for_label: 'me' }, { state: 'released', qty: 5 }]) {
      const res = await as('max', 'PATCH', `${at.url}/${String(hold)}`, { values });
      expect(res.statusCode, `${JSON.stringify(values)}: ${res.body.slice(0, 200)}`).toBeGreaterThanOrEqual(400);
    }
    expect((await w.one('reservations', hold))['state']).toBe('held');
    const res = await as('max', 'PATCH', `${at.url}/${String(hold)}`, { values: { state: 'released' } });
    // Theirs to write. This server runs without the add-on's code: who waits next cannot be worked out, so nothing is saved by halves.
    expect(res.statusCode, res.body.slice(0, 300)).toBe(409);
    expect(res.json()).toMatchObject({ error: { code: 'POSTING_REFUSED', details: { reason: 'add-on-unavailable' } } });
    expect((await w.one('reservations', hold))['state']).toBe('held');
  });
});
