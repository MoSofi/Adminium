// SPDX-License-Identifier: MIT
/**
 * A WORD BEFORE AN ITEM HAS TOO MANY BATCHES.
 *
 * A sale reads 1,000 batches of an item that hold stock, and no more. The
 * item counts them, and the morning after it has reached 800 the stock manager
 * is told, once.
 */
import { automationRunsRepo, automationsRepo, type Automation } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { walkRule } from '../../../src/automations/runner.js';
import { scanDueSchedules } from '../../../src/automations/schedule.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { inDays, item, n, opening, place, pointOf } from './world.js';

const inventory = builtAddOn('inventory');
const has = inventory !== null && JSON.stringify(inventory.manifest).includes('batches_here');

describe.each(LEGS)('an item with very many batches that hold stock — %s', (dialect, available) => {
  const run = available && has;
  let w: Writing;
  let rule: Automation;
  let shop: number;
  let loaf: number;
  const counted = async () => n((await w.rowsOf('items', `id = ${String(loaf)}`))[0]!['batches_here']);
  /** The next mornings: what the rule on the clock starts, done. */
  const walked = new Set<string>();
  const morning = async (days: number) => {
    const { meta, manager } = w.h;
    let job = 0;
    await scanDueSchedules({ meta, manager, enqueue: async () => ({ id: `job_${String(days)}_${String((job += 1))}` }), now: () => Date.now() + days * 86_400_000 } as never);
    const runs = (await automationRunsRepo(meta).listPending('schedule')).filter((one) => one.automationId === rule.id && !walked.has(one.id));
    for (const one of runs) {
      expect(await walkRule({ meta, manager, secret: 'x'.repeat(40), writes: w.writes } as never, { rule, runId: one.id, event: one.triggerEvent })).toMatchObject({ kind: 'finished', status: 'succeeded' });
      walked.add(one.id);
    }
  };
  const told = async () => (await w.h.meta.db.selectFrom('adminium_notifications').select(['title', 'body']).execute()).filter((one) => String(one.title).includes('Rye loaf'));
  const load = (code: string, qty: number) => opening(w, shop, [{ item_id: loaf, qty_typed: qty, unit_cost: 1, batch_code: code, expires_on: inDays(9) }]);

  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory));
    rule = (await automationsRepo(w.h.meta).listManagedBy('inventory', w.h.connectionId)).find((one) => one.name.startsWith('Very many batches'))!;
    shop = await place(w, 'Shop');
    loaf = await item(w, 'Rye loaf', { tracks_batches: true });
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });

  it.skipIf(!run)('counts the batches that hold stock: one more with a delivery, one less when it is sold out', async () => {
    await load('A1', 2);
    await load('A2', 3);
    expect(await counted()).toBe(2);
    await w.create('uses', { item_id: loaf, qty: 2, place_id: shop });
    expect(await counted()).toBe(1);
    await morning(1);
    expect(await told()).toEqual([]);
  }, 120_000);

  it.skipIf(!run)('reaches 800 with a delivery; the manager is told the next morning, once, and it sells on', async () => {
    const point = n((await pointOf(w, loaf, shop))['id']);
    const [batches, levels] = [w.real('batches'), w.real('levels')];
    await w.h.rows(`INSERT INTO ${batches} (item_id, code, unassigned, expires_on) VALUES ${Array.from({ length: 798 }, (_unused, index) => `(${String(loaf)}, 'B${String(index).padStart(4, '0')}', false, '${inDays(20)}')`).join(', ')}`);
    await w.h.rows(`INSERT INTO ${levels} (stock_point_id, batch_id, item_id, place_id, unassigned, batch_code, expires_on, item_name, place_name, opening, qty) SELECT ${String(point)}, id, item_id, ${String(shop)}, false, code, expires_on, 'Rye loaf', 'Shop', 1, 1 FROM ${batches} WHERE item_id = ${String(loaf)} AND code >= 'B'`);
    await load('A3', 5);
    expect(await counted()).toBe(800);
    await morning(2);
    expect((await told()).map((one) => one.title)).toEqual(['Rye loaf has 800 batches with stock']);
    await w.create('uses', { item_id: loaf, qty: 1, place_id: shop });
    await morning(3);
    expect(await told()).toHaveLength(1);
  }, 240_000);
});
