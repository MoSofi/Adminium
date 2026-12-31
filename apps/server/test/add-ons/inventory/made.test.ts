// SPDX-License-Identifier: MIT
/**
 * MADE HERE, TAKEN IN PARTS, AND A BATCH STOPPED.
 *
 * An owner's tables of a workshop: a job sets its material aside, takes it in
 * as many steps as it likes with the batch in hand, and puts what it makes on
 * the shelf. A batch that must not be used is stopped and let go again from
 * Inventory's own table. Run over a real install, through real saves.
 */
import { rolesRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ADMIN_PASSWORD, adminPasswordHash, sessionCookie } from '../../auth-helpers.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { servePublic, type Served } from '../../public-lane.helpers.js';
import { BUYER, builtAddOn, DESK, installBuilt, writing, type Writing } from '../harness.js';
import { inDays, item, levelOf, movementsOf, n, notes, opening, place, pointOf, receive, said, yes } from './world.js';

const inventory = builtAddOn('inventory');
type Doc = Record<string, unknown>;
/** Older builds of Inventory have no such actions. */
const able = inventory !== null && 'take' in ((inventory.manifest['addOn'] as { ledgers: { actions: Doc }[] }).ledgers[0]?.actions ?? {});

const into = (action: string) => ({ addOn: 'inventory', ledger: 'stock', action });
const on = (...status: string[]) => ({ on: { column: 'status', in: status } });
const HOSTS = {
  job_parts: {
    columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, batch_id INT NULL, job VARCHAR(80) NULL, status VARCHAR(20) NULL',
    postings: [{ id: 'part', into: into('hold-item'), reserve: on('wanted'), post: on('fitted'), reverse: on('back'), map: { item: 'item_id', quantity: 'qty', place: 'place_id', batch: 'batch_id', for: 'job', wait: { value: true } } }],
  },
  job_takes: {
    columns: "part_id INT NULL, item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, batch_id INT NULL, status VARCHAR(20) NOT NULL DEFAULT 'taken', FOREIGN KEY (part_id) REFERENCES job_parts(id)",
    postings: [{ id: 'take', into: into('take'), post: on('taken'), reverse: on('undone'), map: { item: 'item_id', quantity: 'qty', place: 'place_id', batch: 'batch_id', held: 'part_id', kind: { value: 'consumed' }, paper: { value: true } } }],
  },
  job_outs: {
    columns: "item_id INT NOT NULL, qty INT NOT NULL, place_id INT NOT NULL, code VARCHAR(40) NULL, best DATE NULL, cost DECIMAL(12,4) NOT NULL DEFAULT 0, state VARCHAR(20) NULL, status VARCHAR(20) NOT NULL DEFAULT 'done'",
    postings: [{ id: 'make', into: into('make'), post: on('done'), reverse: on('undone'), map: { item: 'item_id', quantity: 'qty', place: 'place_id', batch_code: 'code', expires: 'best', cost: 'cost', state: 'state', unnamed: { value: '-' } } }],
  },
  web_lines: { columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL, batch_id INT NULL', postings: [{ id: 'bought', into: into('use-item'), post: { on: { create: true } }, map: { item: 'item_id', quantity: 'qty', place: 'place_id', batch: 'batch_id', kind: { value: 'sold' } } }] },
  till_lines: { columns: 'item_id INT NOT NULL, qty INT NOT NULL, place_id INT NULL', postings: [{ id: 'sold', into: into('use-item'), post: { on: { create: true } }, map: { item: 'item_id', quantity: 'qty', place: 'place_id', kind: { value: 'sold' } } }] },
};
const FIGURES = ['on_hand', 'reserved', 'blocked', 'available', 'set_aside', 'waiting', 'not_covered'] as const;

describe.each(LEGS)('made here, taken in parts, stopped — %s', (dialect, available) => {
  const run = available && able;
  let w: Writing;
  let back: number;
  let shop: number;
  const want = async (of: number, qty: number, job = 'J-1', more: Doc = {}) => n((await w.create('job_parts', { item_id: of, qty, place_id: back, job, status: 'wanted', ...more }, DESK)).row['id']);
  const take = (of: number, qty: number, more: Doc = {}) => w.create('job_takes', { item_id: of, qty, place_id: back, ...more }, DESK);
  const make = (of: number, qty: number, more: Doc = {}) => w.create('job_outs', { item_id: of, qty, place_id: back, ...more }, DESK);
  const figures = async (of: number, at = back) => {
    const row = await pointOf(w, of, at);
    return Object.fromEntries(FIGURES.map((name) => [name, n(row[name])]));
  };
  const holds = async (id: number) => (await w.rowsOf('reservations', `source_row = '${String(id)}' and source_table = '${w.storedName('job_parts')}' order by id`)).map((row) => `${String(row['state'])} ${String(n(row['qty']))} taken ${String(n(row['taken']))}`);
  const mark = (batch: unknown, state: string, more: Doc = {}) => w.create('batch_marks', { batch_id: batch, state, ...more }, DESK);
  const batchOf = async (of: number, code: string) => (await w.rowsOf('batches', `item_id = ${String(of)} and code = '${code}'`))[0]!;
  /** Every figure of the item adds up from what lies under it. */
  const sound = async (of: number) => {
    for (const point of await w.rowsOf('stock_points', `item_id = ${String(of)}`)) {
      const levels = await w.rowsOf('levels', `stock_point_id = ${String(n(point['id']))}`);
      const sum = (rows: Doc[], of1: string) => rows.reduce((total, row) => total + n(row[of1]), 0);
      expect(n(point['on_hand'])).toBe(sum(levels, 'qty'));
      expect(n(point['on_hand'])).toBe(sum(await w.rowsOf('movements', `stock_point_id = ${String(n(point['id']))}`), 'qty'));
      expect(n(point['blocked'])).toBe(levels.filter((one) => yes(one['held_back'])).reduce((total, one) => total + Math.max(0, n(one['qty'])), 0));
      expect(n(point['reserved'])).toBe(sum(await w.rowsOf('reservations', `stock_point_id = ${String(n(point['id']))} and state = 'held'`), 'qty'));
      // What is set aside from the stopped goods themselves is taken off once, not twice.
      const both = levels.filter((one) => yes(one['held_back'])).reduce((total, one) => total + Math.max(0, Math.min(n(one['qty']), n(one['set_aside']))), 0);
      expect(n(point['available'])).toBe(n(point['on_hand']) - n(point['reserved']) - n(point['blocked']) + both);
    }
  };
  /** Two batches on the shelf: A, the older, and B. */
  const twoBatches = async (name: string, a: number, b: number) => {
    const of = await item(w, name, { tracks_batches: true });
    await opening(w, back, [{ item_id: of, qty_typed: a, unit_cost: 2, batch_code: 'A', expires_on: inDays(30) }, { item_id: of, qty_typed: b, unit_cost: 2, batch_code: 'B', expires_on: inDays(60) }]);
    return { of, a: (await batchOf(of, 'A'))['id'], b: (await batchOf(of, 'B'))['id'] };
  };

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory!, {}, HOSTS));
    back = await place(w, 'Back room');
    shop = await place(w, 'Shop floor');
  }, 240_000);
  afterAll(async () => {
    if (!run) return;
    expect(w.refused.filter((one) => one.reason !== 'add-on-unavailable')).toEqual([]);
    await w.h.close();
  });

  it.skipIf(!run)('a job takes what it set aside in parts, goes over it, undoes a step, and lets the rest go', async () => {
    const { of, a, b } = await twoBatches('Beech board', 6, 10);
    const part = await want(of, 5);
    expect(await holds(part)).toEqual(['held 5 taken 0']);
    const one = await take(of, 2, { part_id: part, batch_id: a });
    expect(one.posted.map(said)).toEqual(['stock take post planned']);
    expect(await holds(part)).toEqual(['held 3 taken 2']);
    expect(await figures(of)).toMatchObject({ on_hand: 14, reserved: 3, available: 11 });
    const two = await take(of, 4, { part_id: part, batch_id: b });
    expect(await holds(part)).toEqual(['held 0 taken 6']);
    expect(await figures(of)).toMatchObject({ on_hand: 10, reserved: 0, available: 10 });
    await w.update('job_takes', two.row['id'], { status: 'undone' });
    expect(await figures(of)).toMatchObject({ on_hand: 14, reserved: 3, available: 11 });
    expect(await holds(part)).toEqual(['held 3 taken 2']);
    await sound(of);
    // The job is called off: what it had not taken goes back to everybody.
    await w.update('job_parts', part, { status: 'back' });
    expect(await figures(of)).toMatchObject({ on_hand: 14, reserved: 0, available: 14 });
    expect((await movementsOf(w, of)).slice(2)).toEqual(['consumed -2', 'consumed -4', 'consumed 4']);
    await sound(of);
  });

  it.skipIf(!run)('an app\'s row is named by a movement only where the app says so', async () => {
    const of = await item(w, 'Linseed oil', { source: 'made' });
    const papers = async () => (await w.rowsOf('movements', `item_id = ${String(of)} order by id`)).map((one) => [String(one['kind']), one['by_app'], one['source_table'], one['source_row'] === null ? null : String(one['source_row'])]);
    const out = await make(of, 9, { cost: 1 });
    const part = await want(of, 2, 'J-7');
    await w.update('job_parts', part, { status: 'fitted' });
    const step = await take(of, 1);
    await w.update('job_takes', step.row['id'], { status: 'undone' });
    // Undone, a movement says what it said when it was booked: one that kept its row to itself, and one from before papers were noted.
    for (const booked of ["by_app = '-', source_table = NULL, source_row = NULL", 'by_app = NULL, source_table = NULL, source_row = NULL']) {
      const later = await take(of, 1);
      await w.h.rows(`UPDATE ${w.real('movements')} SET ${booked} WHERE id = ${String((await w.rowsOf('movements', `item_id = ${String(of)} order by id desc`))[0]!['id'])}`);
      await w.update('job_takes', later.row['id'], { status: 'undone' });
    }
    await w.create('till_lines', { item_id: of, qty: 1, place_id: back }, DESK);
    const used = await w.create('uses', { item_id: of, qty: 1, place_id: back, kind: 'used' });
    const [parts, takes] = ['job_parts', 'job_takes'].map((name) => w.storedName(name));
    expect(await papers()).toEqual([
      // Goods made say that they came in from outside Inventory ('-': a table no app made), not for which row.
      ['made', '-', null, null],
      // The job gave its name, and the step says `paper`: undone too.
      ['used', '-', parts, String(part)],
      ['consumed', '-', takes, String(step.row['id'])],
      ['consumed', '-', takes, String(step.row['id'])],
      ['consumed', '-', null, null],
      ['consumed', '-', null, null],
      ['consumed', null, null, null],
      ['consumed', '-', null, null],
      // The till says nothing: what was sold, and no more.
      ['sold', '-', null, null],
      ['used', null, 'inventory:uses', String(used.row['id'])],
    ]);
    expect(n(out.row['id'])).toBeGreaterThan(0);
  });

  it.skipIf(!run)('a job that is done takes only what it had not taken yet', async () => {
    const { of, a } = await twoBatches('Oak board', 6, 10);
    const part = await want(of, 5);
    await take(of, 2, { part_id: part, batch_id: a });
    await w.update('job_parts', part, { status: 'fitted' });
    expect(await figures(of)).toMatchObject({ on_hand: 11, reserved: 0, available: 11 });
    await sound(of);
  });

  it.skipIf(!run)('material nobody had set aside is taken all the same, without a job', async () => {
    const { of, b } = await twoBatches('Glue', 3, 3);
    await take(of, 2, { batch_id: b });
    expect(n((await levelOf(w, of, back, 'B'))?.['qty'])).toBe(1);
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(3);
    await expect(take(of, 1)).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'needs-batch' } });
    await sound(of);
  });

  it.skipIf(!run)('twenty hands at one job at the same moment: what was set aside goes down once for each', async () => {
    const { of, a } = await twoBatches('Screw', 30, 5);
    const part = await want(of, 12);
    const tried = await Promise.allSettled(Array.from({ length: 20 }, () => take(of, 1, { part_id: part, batch_id: a })));
    const done = tried.filter((one) => one.status === 'fulfilled').length;
    expect(tried.flatMap((one) => (one.status === 'rejected' ? [String((one.reason as { code?: string }).code)] : [])).filter((code) => code !== 'WRITE_CONFLICT')).toEqual([]);
    expect(await holds(part)).toEqual([`held ${String(Math.max(0, 12 - done))} taken ${String(done)}`]);
    expect(await figures(of)).toMatchObject({ on_hand: 35 - done });
    await sound(of);
  });

  it.skipIf(!run)('made: on the shelf with its batch and its cost, the average moved, and who waited has it; undone, they wait again', async () => {
    const jam = await item(w, 'Plum jam', { tracks_batches: true, source: 'made' });
    const part = await want(jam, 2, 'J-7');
    expect(await holds(part)).toEqual(['waiting 2 taken 0']);
    const out = await make(jam, 12, { code: 'P-1', best: inDays(200), cost: 1.5 });
    expect(out.posted.map(said)).toEqual(['stock make post planned']);
    expect(await holds(part)).toEqual(['held 2 taken 0']);
    expect(await figures(jam)).toMatchObject({ on_hand: 12, reserved: 2, available: 10, waiting: 0 });
    expect(n((await w.one('items', jam))['cost_avg'])).toBe(1.5);
    expect(await movementsOf(w, jam)).toEqual(['made 12']);
    await w.update('job_outs', out.row['id'], { status: 'undone' });
    expect(await holds(part)).toEqual(['waiting 2 taken 0']);
    expect(await figures(jam)).toMatchObject({ on_hand: 0, reserved: 0, available: 0, waiting: 2 });
    await sound(jam);
  });

  it.skipIf(!run)('two outputs with one new code at the same moment: one batch, both on it', async () => {
    const jam = await item(w, 'Pear jam', { tracks_batches: true, source: 'made' });
    const tried = await Promise.allSettled([make(jam, 5, { code: 'P-9', cost: 1 }), make(jam, 7, { code: 'P-9', cost: 2 })]);
    const made = tried.filter((one) => one.status === 'fulfilled').length;
    expect(tried.flatMap((one) => (one.status === 'rejected' ? [String((one.reason as { code?: string }).code)] : [])).filter((code) => code !== 'WRITE_CONFLICT')).toEqual([]);
    expect(await w.rowsOf('batches', `item_id = ${String(jam)} and code = 'P-9'`)).toHaveLength(1);
    if (made === 2) expect(await figures(jam)).toMatchObject({ on_hand: 12 });
    await sound(jam);
  });

  it.skipIf(!run)('made, waiting for a check: on hand and for nobody, until it is let go', async () => {
    const jam = await item(w, 'Quince jam', { tracks_batches: true, source: 'made', when_out: 'stop' });
    const part = await want(jam, 2);
    await make(jam, 6, { code: 'Q-1', cost: 1, state: 'waiting' });
    expect(await figures(jam)).toMatchObject({ on_hand: 6, blocked: 6, available: 0, waiting: 2 });
    await expect(w.create('till_lines', { item_id: jam, qty: 1, place_id: back }, BUYER)).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock' } });
    const batch = (await batchOf(jam, 'Q-1'))['id'];
    const saved = await mark(batch, 'clear', { note: 'Tasted, good' });
    expect(saved.posted.map(said)).toEqual(['stock batch-state post planned']);
    expect(await holds(part)).toEqual(['held 2 taken 0']);
    expect(await figures(jam)).toMatchObject({ on_hand: 6, blocked: 0, reserved: 2, available: 4, waiting: 0 });
    expect(await w.one('batches', batch)).toMatchObject({ state: 'clear', state_note: 'Tasted, good' });
    await sound(jam);
  });

  it.skipIf(!run)('put on the shelf by hand, on Inventory\'s own page, and taken back', async () => {
    const jam = await item(w, 'Cherry jam', { tracks_batches: true, source: 'made' });
    const row = await w.create('makings', { item_id: jam, qty: 12, place_id: back, batch_code: 'c-1', expires_on: inDays(300), unit_cost: 1.2 });
    expect(row.posted.map(said)).toEqual(['stock make post planned']);
    expect(await batchOf(jam, 'C1')).toMatchObject({ state: 'clear' });
    // The movement names its paper: by hand Inventory's own, by an app the app's. The page asks whoever books by hand after an app.
    const papers = async (of: number) => (await w.rowsOf('movements', `item_id = ${String(of)} and kind = 'made' order by id`)).map((one) => String(one['source_table']).split(':')[0]);
    expect(await papers(jam)).toEqual(['inventory']);
    const other = await item(w, 'Cherry jam, by the kitchen', { tracks_batches: true, source: 'made' });
    await make(other, 3, { code: 'K-1', cost: 1 });
    expect(await papers(other)).toEqual([expect.not.stringMatching(/^inventory$/)]);
    // No cost typed: the average stands.
    await w.create('makings', { item_id: jam, qty: 4, place_id: back, batch_code: 'C-2' });
    expect(n((await w.one('items', jam))['cost_avg'])).toBe(1.2);
    await w.update('makings', row.row['id'], { voided_at: new Date().toISOString() });
    expect(await figures(jam)).toMatchObject({ on_hand: 4 });
    await sound(jam);
  });

  it.skipIf(!run)('stopped: the till takes the next batch, the last job in line gives way, and goods carried off stay stopped', async () => {
    const { of, a } = await twoBatches('Serum', 5, 4);
    const first = await want(of, 3, 'J-1');
    const second = await want(of, 3, 'J-2');
    await mark(a, 'blocked', { note: 'Recalled' });
    expect(await figures(of)).toMatchObject({ on_hand: 9, blocked: 5 });
    expect(await holds(first)).toEqual(['held 3 taken 0']);
    expect((await holds(second)).join()).not.toBe('held 3 taken 0');
    await w.create('till_lines', { item_id: of, qty: 1, place_id: back }, DESK);
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(5);
    expect(n((await levelOf(w, of, back, 'B'))?.['qty'])).toBe(3);
    await sound(of);
    // Work already done with it goes through, and a person is told.
    expect(notes(await take(of, 1, { batch_id: a }))).toContain('blocked');
    await expect(w.create('uses', { item_id: of, qty: 1, place_id: back, batch_id: a })).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'blocked' } });
    // Let go again: whoever waits has it back.
    await mark(a, 'clear');
    expect((await holds(second)).filter((one) => one.startsWith('held')).reduce((sum, one) => sum + Number(one.split(' ')[1]), 0)).toBe(3);
    await sound(of);
  });

  it.skipIf(!run)('71 on hand, 39 stopped, 4 of those kept for one job and 6 others for another: 26 are left, and 26 are sold', async () => {
    const { of, a } = await twoBatches('Balm', 39, 32);
    await w.update('items', of, { when_out: 'stop' });
    const named = await want(of, 4, 'R-1001', { batch_id: a });
    const loose = await want(of, 6, 'R-1003');
    await mark(a, 'blocked');
    expect(await holds(named)).toEqual(['held 4 taken 0']);
    expect(await holds(loose)).toEqual(['held 6 taken 0']);
    expect(await figures(of)).toMatchObject({ on_hand: 71, blocked: 39, reserved: 10, available: 26 });
    await sound(of);
    const buy = (qty: number) => w.create('till_lines', { item_id: of, qty, place_id: back }, BUYER);
    await expect(buy(27)).rejects.toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'out-of-stock', left: '26' } });
    await buy(26);
    expect(await figures(of)).toMatchObject({ on_hand: 45, blocked: 39, available: 0 });
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(39);
    // Let go by its job, a stopped piece is still nobody's to buy.
    await w.update('job_parts', named, { status: 'back' });
    expect(await figures(of)).toMatchObject({ reserved: 6, available: 0 });
    await sound(of);
  });

  it.skipIf(!run)('stopped with some of it set aside by name: the good rest goes to the oldest to the last piece', async () => {
    const { of, a } = await twoBatches('Jelly', 48, 24);
    const named = await want(of, 4, 'R-1001', { batch_id: a });
    const oldest = await want(of, 30, 'R-1002');
    const last = await want(of, 38, 'R-1003');
    const heldOf = async (part: number): Promise<number> => (await holds(part)).filter((one) => one.startsWith('held')).reduce((sum, one) => sum + Number(one.split(' ')[1]), 0);
    await mark(a, 'blocked');
    expect([await heldOf(named), await heldOf(oldest), await heldOf(last)]).toEqual([4, 24, 0]);
    expect(await figures(of)).toMatchObject({ on_hand: 72, blocked: 48, reserved: 28, available: 0 });
    await sound(of);
    await mark(a, 'clear');
    expect([await heldOf(named), await heldOf(oldest), await heldOf(last)]).toEqual([4, 30, 38]);
    expect(await figures(of)).toMatchObject({ on_hand: 72, blocked: 0, reserved: 72, available: 0 });
    await sound(of);
  });

  it.skipIf(!run)('a stopped batch is still got rid of: thrown away, counted, and sent back to who brought it', async () => {
    const cream = await item(w, 'Cream', { tracks_batches: true });
    const supplier = n((await w.create('suppliers', { name: 'Dairy' })).row['id']);
    const came = await receive(w, { place_id: back, supplier_id: supplier }, [{ item_id: cream, qty_typed: 6, unit_cost: 1, batch_code: 'D1' }, { item_id: cream, qty_typed: 5, unit_cost: 1, batch_code: 'D2' }]);
    for (const code of ['D1', 'D2']) await mark((await batchOf(cream, code))['id'], 'blocked');
    expect(await figures(cream)).toMatchObject({ on_hand: 11, blocked: 11, available: 0 });
    const reason = n((await w.rowsOf('reasons', "active = true"))[0]?.['id']);
    await w.create('uses', { item_id: cream, qty: 2, place_id: back, batch_id: (await batchOf(cream, 'D1'))['id'], kind: 'written_off', reason_id: reason });
    expect(await figures(cream)).toMatchObject({ on_hand: 9, blocked: 9, available: 0 });
    await w.update('receipt_lines', came.lines[1], { status: 'sent_back' });
    expect(await figures(cream)).toMatchObject({ on_hand: 4, blocked: 4, available: 0 });
    const count = n((await w.create('counts', { place_id: back, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: count, level_id: (await levelOf(w, cream, back, 'D1'))?.['id'] })).row['id']);
    await w.create('count_marks', { count_line_id: line, counted: 0 });
    await w.update('counts', count, { status: 'posting' });
    await w.update('count_lines', line, { status: 'posted' });
    expect(await figures(cream)).toMatchObject({ on_hand: 0, blocked: 0, available: 0 });
    await sound(cream);
  });

  it.skipIf(!run)('stopped in one place only: the other place goes on', async () => {
    const { of, a } = await twoBatches('Syrup', 6, 2);
    const moved = n((await w.create('transfers', { from_place_id: back, to_place_id: shop })).row['id']);
    const line = n((await w.create('transfer_lines', { transfer_id: moved, item_id: of, qty: 2, batch_id: a })).row['id']);
    await w.update('transfers', moved, { status: 'posting' });
    await w.update('transfer_lines', line, { status: 'posted' });
    await mark(a, 'waiting', { place_id: shop });
    expect(await figures(of, shop)).toMatchObject({ on_hand: 2, blocked: 2, available: 0 });
    expect(await figures(of)).toMatchObject({ on_hand: 6, blocked: 0, available: 6 });
    expect(await w.one('batches', a)).toMatchObject({ state: 'clear' });
    await sound(of);
  });

  it.skipIf(!run)('stopped while twenty customers buy: nobody gets a piece of it after the stop', async () => {
    const { of, a } = await twoBatches('Drops', 10, 4);
    await w.update('items', of, { when_out: 'stop' });
    const all = await Promise.allSettled([...Array.from({ length: 10 }, () => w.create('till_lines', { item_id: of, qty: 1, place_id: back }, BUYER)), mark(a, 'blocked'), ...Array.from({ length: 10 }, () => w.create('till_lines', { item_id: of, qty: 1, place_id: back }, BUYER))]);
    const codes = all.flatMap((one) => (one.status === 'rejected' ? [String((one.reason as { code?: string }).code)] : []));
    expect(codes.filter((code) => code !== 'WRITE_CONFLICT' && code !== 'POSTING_REFUSED')).toEqual([]);
    if (all[10]?.status === 'rejected') await mark(a, 'blocked');
    const left = n((await levelOf(w, of, back, 'A'))?.['qty']);
    await Promise.allSettled(Array.from({ length: 6 }, () => w.create('till_lines', { item_id: of, qty: 1, place_id: back }, BUYER)));
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(left);
    await sound(of);
  });

  it.skipIf(!run)('goods that wait for a check never join a batch on sale, sold out or not; stopped in one place, they join it there', async () => {
    const { of, a } = await twoBatches('Quince jelly', 2, 4);
    const waits = await want(of, 9);
    const before = await figures(of);
    for (const code of ['A', 'B']) await expect(make(of, 5, { code, cost: 2, state: 'waiting' })).rejects.toMatchObject({ details: { reason: 'needs-batch' } });
    expect(await figures(of)).toEqual(before);
    expect(await holds(waits)).toEqual(['waiting 3 taken 0', 'held 6 taken 0']);
    await mark(a, 'blocked', { place_id: back });
    const lies = n((await levelOf(w, of, back, 'A'))?.['qty']);
    await make(of, 5, { code: 'A', cost: 2, state: 'waiting' });
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(lies + 5);
    expect((await figures(of))['blocked']).toBe(lies + 5);
    await sound(of);
  });

  it.skipIf(!run)('a customer never gets a stopped batch by naming it; at the till it goes through, and a person is told what lies there', async () => {
    const { of, a, b } = await twoBatches('Elder syrup', 3, 1);
    await mark(a, 'blocked');
    await expect(w.create('web_lines', { item_id: of, qty: 1, place_id: back, batch_id: a }, BUYER)).rejects.toMatchObject({ details: { reason: 'blocked' } });
    await w.create('web_lines', { item_id: of, qty: 1, place_id: back, batch_id: b }, BUYER);
    const sold = await w.create('till_lines', { item_id: of, qty: 1, place_id: back }, DESK);
    expect(notes(sold).sort()).toEqual(['batch-unknown', 'blocked', 'short']);
    expect(n((await levelOf(w, of, back, 'A'))?.['qty'])).toBe(3);
    await sound(of);
  });

  it.skipIf(!run)('a batch is stopped by its own act only: its row says nothing the shelf does not', async () => {
    const { of, a } = await twoBatches('Rose water', 3, 1);
    for (const state of ['waiting', 'blocked']) await expect(w.update('batches', a, { state })).rejects.toMatchObject({ code: 'STATE_MOVE_REFUSED' });
    await w.update('batches', a, { expires_on: inDays(45) });
    await mark(a, 'blocked');
    await expect(w.update('batches', a, { state: 'clear' })).rejects.toMatchObject({ code: 'STATE_MOVE_REFUSED' });
    expect([(await w.one('batches', a))['state'], (await figures(of))['available']]).toEqual(['blocked', 1]);
    await mark(a, 'clear');
    expect((await figures(of))['available']).toBe(4);
  });

  it.skipIf(!run)('goods made all set aside by name, and made undone: whoever keeps goods of another batch keeps them', async () => {
    const of = await item(w, 'Pear vinegar', { tracks_batches: true });
    await opening(w, back, [{ item_id: of, qty_typed: 5, unit_cost: 2, batch_code: 'B', expires_on: inDays(60) }]);
    const loose = await want(of, 5);
    const out = await make(of, 10, { code: 'A', cost: 2 });
    const named = await want(of, 10, 'J-2', { batch_id: (await batchOf(of, 'A'))['id'] });
    await w.update('job_outs', out.row['id'], { status: 'undone' });
    expect([await holds(loose), await holds(named)]).toEqual([['held 5 taken 0'], ['held 10 taken 0']]);
    expect(await figures(of)).toMatchObject({ on_hand: 5, not_covered: 10 });
  });

  it.skipIf(!run)('made here and low: how much to make is said, and nothing is ordered', async () => {
    const jam = await item(w, 'Fig jam', { source: 'made' });
    const supplier = n((await w.create('suppliers', { name: 'Northgate Wholesale' })).row['id']);
    await w.create('item_suppliers', { item_id: jam, supplier_id: supplier, pack_size: 1, price: 1, rank: 'preferred' });
    await opening(w, back, [{ item_id: jam, qty_typed: 1, unit_cost: 1 }]);
    const point = (await pointOf(w, jam, back))['id'];
    await w.update('stock_points', point, { reorder_level: 6, reorder_qty: 12 });
    const asked = await w.create('reorder_requests', { stock_point_id: point });
    const now = await w.one('reorder_requests', asked.row['id']);
    expect([now['status'], n(now['qty'])]).toEqual(['to_make', 12]);
    expect((await pointOf(w, jam, back))['request_note']).toBe('to_make');
    expect(await w.rowsOf('po_lines', `item_id = ${String(jam)}`)).toHaveLength(0);
    // Bought from now on: the stock point follows, and an order is drafted.
    await w.update('items', jam, { source: 'bought' });
    expect((await pointOf(w, jam, back))['source']).toBe('bought');
    await w.create('reorder_requests', { stock_point_id: point });
    expect(await w.rowsOf('po_lines', `item_id = ${String(jam)}`)).toHaveLength(1);
  });

  describe('who may', () => {
    let served: Served | undefined;
    const cookies = new Map<string, string>();
    afterAll(async () => { await served?.close(); });
    it.skipIf(!run)('everybody in the stockroom stops a batch; the manager alone lets it go; a viewer does neither', async () => {
      const { of, a } = await twoBatches('Ampoule', 3, 3);
      served = await servePublic(w.h as never, null, { ADMINIUM_DATA_DIR: w.h.dataDir });
      const roles = rolesRepo(w.h.meta);
      for (const [name, slug] of [['max', 'inventory-manager'], ['cal', 'inventory-clerk'], ['vera', 'inventory-viewer']] as const) {
        const user = await usersRepo(w.h.meta).create({ email: `${name}@stock.dev`, name, passwordHash: await adminPasswordHash() });
        const login = await served.composed.app.inject({ method: 'POST', url: '/api/v1/auth/login', remoteAddress: `10.4.0.${String(cookies.size + 1)}`, payload: { email: `${name}@stock.dev`, password: ADMIN_PASSWORD } });
        cookies.set(name, sessionCookie(login.headers['set-cookie']));
        await roles.assignToUser(user.id, (await roles.findBySlug(slug))!.id);
      }
      const as = (who: string, method: string, url: string, payload?: unknown) => served!.composed.app.inject({ method: method as 'GET', url, headers: { cookie: cookies.get(who)! }, ...(payload === undefined ? {} : { payload: payload as Doc }) });
      const kit = (await as('max', 'GET', '/api/v1/add-ons/inventory/kit')).json() as { connectionId: string; tables: Record<string, { id: string }> };
      const url = `/api/v1/data/${kit.connectionId}/${encodeURIComponent(kit.tables['batch_marks']!.id)}`;
      // Theirs to write, where nothing but the add-on's code is missing: this server runs without it, and so saves nothing by halves.
      const mayWrite = (res: { statusCode: number; body: string }) => res.statusCode < 300 || (res.statusCode === 409 && res.body.includes('add-on-unavailable'));
      const by = async (who: string, state: string) => {
        const res = await as(who, 'POST', url, { values: { batch_id: a, state } });
        return mayWrite(res) ? 'may' : res.statusCode;
      };
      expect(await by('vera', 'blocked')).toBe(403);
      expect(await by('cal', 'blocked')).toBe('may');
      expect(await by('cal', 'waiting')).toBe('may');
      expect(await by('cal', 'clear')).toBe(403);
      expect(await by('max', 'clear')).toBe('may');
      // Goods made are put on the shelf by the stockroom too. It gives no cost and is told none: not in the answer, not in the row, not by asking for it.
      const makings = `/api/v1/data/${kit.connectionId}/${encodeURIComponent(kit.tables['makings']!.id)}`;
      const shelf = { item_id: of, qty: 2, place_id: back, batch_code: 'M1' };
      const put = await as('cal', 'POST', makings, { values: shelf });
      expect(mayWrite(put), put.body.slice(0, 300)).toBe(true);
      await w.create('makings', { ...shelf, unit_cost: 4 });
      const typed = await as('cal', 'POST', makings, { values: { ...shelf, unit_cost: 4 } });
      expect(typed.statusCode).toBe(403);
      const read = await as('cal', 'GET', makings);
      expect(read.statusCode).toBe(200);
      expect((read.json() as { data: Doc[] }).data).toHaveLength((await w.rowsOf('makings')).length);
      for (const row of (read.json() as { data: Doc[] }).data) expect(Object.keys(row).filter((key) => /cost|amount|price/.test(key))).toEqual([]);
      for (const column of ['unit_cost', 'avg_cost', 'cost_used']) {
        expect((await as('cal', 'GET', `${makings}?order=${column}.asc`)).statusCode, `sorted by ${column}`).toBeGreaterThanOrEqual(400);
        expect((await as('cal', 'GET', `${makings}?where=${encodeURIComponent(JSON.stringify({ column, op: 'gt', value: 1 }))}`)).statusCode, `asked for by ${column}`).toBeGreaterThanOrEqual(400);
      }
      // Only the manager takes it back.
      const row = (await w.rowsOf('makings', "batch_code = 'M1'"))[0];
      expect((await as('cal', 'PATCH', `${makings}/${String(row?.['id'])}`, { values: { voided_at: new Date().toISOString() } })).statusCode).toBe(403);
      expect(mayWrite(await as('max', 'PATCH', `${makings}/${String(row?.['id'])}`, { values: { voided_at: new Date().toISOString() } }))).toBe(true);
    });
  });
});
