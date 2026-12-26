// SPDX-License-Identifier: MIT
/**
 * WHAT WAS SOLD WHILE THE STOCK COULD NOT BE ASKED.
 *
 * An item that may go below zero is sold also when Inventory gives no answer,
 * and what it writes for the sale is worked out afterwards by Adminium. The
 * books must then say what they would have said: the same batches in the same
 * order, the same quantities and costs, and nothing twice, also when two
 * servers and an operator work it out at the same time.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadDecider } from '../../../src/add-ons/decide.js';
import { normalizeWriteValue } from '../../../src/crud/write-values.js';
import { runCatchUp } from '../../../src/ledgers/catch-up.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { inDays, item, movementsOf, n, opening, place, pointOf } from './world.js';

const inventory = builtAddOn('inventory');
/** Asked, and never done. */
const ENDLESS = loadDecider({ key: 'inventory', version: inventory?.version ?? '0.0.0', path: 'dist/server.js', bytes: Buffer.from('module.exports = { rows: function () { for (;;) {} } };') });

describe.each(LEGS)('sold while the stock could not be asked — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let room: number;
  const books = async (of: number) => ({
    moves: await movementsOf(w, of),
    levels: (await w.rowsOf('levels', `item_id = ${String(of)} order by id`)).map((row) => [row['batch_code'], n(row['qty'])]),
    costs: (await w.rowsOf('movements', `item_id = ${String(of)} order by id`)).map((row) => (row['unit_cost'] === null ? null : n(row['unit_cost']))),
    onHand: n((await pointOf(w, of, room))['on_hand']),
    average: n((await w.one('items', of))['cost_avg']),
  });
  const stocked = async (name: string): Promise<number> => {
    const made = await item(w, name, { tracks_batches: true, allow_short: true });
    await opening(w, room, [
      { item_id: made, qty_typed: 50, unit_cost: 1.1, batch_code: `${name}-late`, expires_on: inDays(200) },
      { item_id: made, qty_typed: 14, unit_cost: 1.3, batch_code: `${name}-soon`, expires_on: inDays(13) },
    ]);
    return made;
  };
  /** The same names on both items, so the books can be laid side by side. */
  const alike = (value: unknown, name: string): unknown => JSON.parse(JSON.stringify(value).toLowerCase().replaceAll(name, 'item'));

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory));
    room = await place(w, 'Front room');
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });

  it.skipIf(!run).each([
    ['switched off', null],
    ['asked and never done', ENDLESS],
  ])('%s: the books say in the end what they would have said', async (_why, code) => {
    // (Inventory keeps a batch's code in capitals and without dashes.)
    const names = code === null ? (['livea', 'kepta'] as const) : (['liveb', 'keptb'] as const);
    const [live, kept] = [await stocked(names[0]), await stocked(names[1])];
    const sales = [3, 13, 20, 5, 40, 1];
    for (const qty of sales) await w.create('uses', { item_id: live, qty, place_id: room });
    const other = w.answering(code);
    const at = w.target('uses');
    for (const qty of sales) {
      const values = { item_id: kept, qty, place_id: room };
      await other.writes.create({ target: at, values: Object.fromEntries(Object.entries(values).map(([name, value]) => [name, normalizeWriteValue(at.table.columns.get(name)!, value)])), context: DESK, announce: async () => undefined });
    }
    expect((await books(kept)).moves).toHaveLength(2);
    const one = () => runCatchUp({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => at.view, ...w.answering() }, w.h.connectionId);
    await Promise.all([one(), one(), one()]);
    for (let again = 0; again < 4; again += 1) await one();
    expect(await w.rowsOf('postings', `state = 'unplanned'`)).toEqual([]);
    expect(alike(await books(kept), names[1])).toEqual(alike(await books(live), names[0]));
  }, 120_000);
});
