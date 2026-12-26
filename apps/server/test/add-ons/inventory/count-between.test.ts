// SPDX-License-Identifier: MIT
/**
 * A COUNT BETWEEN A SALE AND ITS WORKING OUT.
 *
 * A sale is kept while Inventory gives no answer. Whoever counts then finds
 * the shelf without it and the books with it: written down so, and the sale
 * taken off afterwards, it would be gone twice. So a count has what waits
 * worked out first.
 */
import { jobsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadDecider } from '../../../src/add-ons/decide.js';
import { normalizeWriteValue } from '../../../src/crud/write-values.js';
import { CATCH_UP_JOB, HOLDS_TRIES, runCatchUp, type Wait } from '../../../src/ledgers/catch-up.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { BUYER, DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { item, levelOf, movementsOf, n, opening, place, pointOf } from './world.js';

/** The add-on as it is built, its counts needing what waits first (a build from before that word is given it here). */
const inventory = ((built) => {
  if (built === null) return null;
  const manifest = structuredClone(built.manifest) as Doc & { compatibility: Doc; outbox: Doc & { kinds: Doc; classes?: Doc }; addOn: { ledgers: { actions: Record<string, Doc> }[] } };
  const mark = manifest.addOn.ledgers[0]!.actions['count-mark']!;
  if (mark['settledFirst'] !== true) {
    mark['settledFirst'] = true;
    manifest.compatibility = { ...manifest.compatibility, minAdminiumVersion: '0.4.17' };
    // (An add-on of that floor says of each mail it sends that it is no advertising.)
    manifest.outbox.classes ??= Object.fromEntries(Object.keys(manifest.outbox.kinds).map((kind) => [kind, 'service']));
  }
  return { ...built, manifest };
})(builtAddOn('inventory'));
/** Inventory's own code, which cannot work out a sale. */
const NO_SALES =
  inventory === null
    ? null
    : loadDecider({
        key: 'inventory',
        version: inventory.version,
        path: 'dist/server.js',
        bytes: Buffer.from(`${Object.entries(inventory.files).find(([path]) => path.endsWith('server.js'))![1]}
;(function () { var own = module.exports; module.exports = Object.assign({}, own, { rows: function (input) { if (input.action === 'use-item') throw new Error('no sales today'); return own.rows(input); } }); })();`),
      });

type Doc = Record<string, unknown>;

describe.each(LEGS)('a count in between — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let shelf: number;
  beforeAll(async () => {
    if (!run) return;
    w = await writing(await installBuilt(dialect, inventory));
    shelf = await place(w, 'Shelf');
  }, 240_000);
  afterAll(async () => {
    if (run) await w.h.close();
  });
  const stocked = async (name: string) => {
    const made = await item(w, name);
    await opening(w, shelf, [{ item_id: made, qty_typed: 100, unit_cost: 1 }]);
    return made;
  };
  const keep = async (of: number, qty: number) => {
    const at = w.target('uses');
    await w.answering(null).writes.create({ target: at, values: Object.fromEntries(Object.entries({ item_id: of, qty, place_id: shelf, kind: 'sold' }).map(([name, value]) => [name, normalizeWriteValue(at.table.columns.get(name)!, value)])), context: DESK, announce: async () => undefined });
  };
  const count = async (of: number, counted: number) => {
    const id = n((await w.create('counts', { place_id: shelf, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: id, level_id: (await levelOf(w, of, shelf, null))!['id'] })).row['id']);
    await w.create('count_marks', { count_line_id: line, counted });
    return async () => {
      await w.update('counts', id, { status: 'posting' });
      await w.update('count_lines', line, { status: 'posted' });
      await w.update('counts', id, { status: 'posted' });
    };
  };
  const work = (before: Wait[] = []) => runCatchUp({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => w.target('uses').view, ...w.answering() }, w.h.connectionId, before);
  const onHand = async (of: number) => n((await pointOf(w, of, shelf))['on_hand']);

  it.skipIf(!run)('30 sold and kept, 70 counted on the shelf, then worked out: the books say 70', async () => {
    const pen = await stocked('Pen');
    await keep(pen, 30);
    const post = await count(pen, 70);
    await post();
    await work();
    expect(await onHand(pen)).toBe(70);
  }, 120_000);

  it.skipIf(!run)('counted while it waits, posted only after it was worked out: the books say 70', async () => {
    const cup = await stocked('Cup');
    await keep(cup, 30);
    const post = await count(cup, 70);
    await work();
    await post();
    expect(await onHand(cup)).toBe(70);
  }, 120_000);

  it.skipIf(!run)('a sale that cannot be worked out yet: the count is refused and says so, for somebody outside without a try', async () => {
    const lid = await stocked('Lid');
    await keep(lid, 30);
    const id = n((await w.create('counts', { place_id: shelf, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: id, level_id: (await levelOf(w, lid, shelf, null))!['id'] })).row['id']);
    const at = w.target('count_marks');
    const mark = { target: at, values: { count_line_id: line, counted: 70 }, announce: async () => undefined };
    const waits = { code: 'POSTING_REFUSED', details: { reason: 'rows-waiting', waiting: 1 } };
    await expect(w.answering(NO_SALES).writes.create({ ...mark, context: DESK })).rejects.toMatchObject(waits);
    await expect(w.writes.create({ ...mark, context: BUYER })).rejects.toMatchObject(waits);
    expect(await onHand(lid)).toBe(100);
    expect((await w.create('count_marks', { count_line_id: line, counted: 70 })).posted).toMatchObject([{ state: 'planned' }]);
    expect(await onHand(lid)).toBe(70);
  }, 120_000);

  it.skipIf(!run)('one that could not be worked out for long: the count is taken, and the sale is not taken off after it by itself', async () => {
    const jar = await stocked('Jar');
    await keep(jar, 30);
    const [receipt] = await w.rowsOf('postings', `state = 'unplanned'`);
    const tired: Wait = { addOn: 'inventory', ledger: 'stock', receipt: String(receipt!['id']), tries: HOLDS_TRIES, next: 1, reason: 'planner-failed' };
    const job = await jobsRepo(w.h.meta).enqueue({ kind: CATCH_UP_JOB, payload: { connectionId: w.h.connectionId, looked: Date.now(), waits: [tired] }, dedupeKey: `${CATCH_UP_JOB}:${w.h.connectionId}` });
    await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: Date.now(), dedupeKey: null }).where('id', '=', job.id).execute();
    await (await count(jar, 70))();
    expect(await onHand(jar)).toBe(70);
    expect(await work([tired])).toMatchObject({ planned: 0, waits: [{ next: null, reason: 'counted-since' }] });
    expect(await onHand(jar)).toBe(70);
  }, 120_000);
});
