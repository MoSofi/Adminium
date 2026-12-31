// SPDX-License-Identifier: MIT
/** A count and the sales that wait: two people counting, a sale kept between typing and posting, some that are never worked out, and an Inventory from before a count could say that it waits. */
import { jobsRepo, readJson } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadDecider } from '../../../src/add-ons/decide.js';
import { normalizeWriteValue } from '../../../src/crud/write-values.js';
import { CATCH_UP_JOB, catchUpOne, runCatchUp, waitingReceipts, type Wait } from '../../../src/ledgers/catch-up.js';
import { closeReceipts } from '../../../src/ledgers/close-receipts.js';
import { LEGS } from '../../invoicing-install.helpers.js';
import { BUYER, CLERK, DESK, builtAddOn, installBuilt, writing, type Writing } from '../harness.js';
import { item, levelOf, n, opening, place, pointOf } from './world.js';

const inventory = builtAddOn('inventory');
type Kept = { compatibility: { minAdminiumVersion: string }; requiredSchema: { tables: { columns: { rules?: Record<string, unknown> }[]; postings?: { into: { ledger?: string; action: string } }[] }[] }; addOn: { ledgers: { actions: Record<string, Record<string, unknown>> }[] } };
/** What counting and selling need, by the names it had then: the rest came later, or reads more than an Adminium of then lets it. */
const THEN = ['use', 'use-item', 'return', 'hold', 'count-mark', 'count', 'on-order', 'on-order-close', 'order-progress', 'reorder', 'serve-waiting'];
/** How many rows a read took then, and how many reads an action had: what came with batches and shelves is what it can do without here. */
const ROWS_THEN = 1000;
const READS_THEN = 6;
const LATER = ['spots', 'reasons', 'others', 'moved', 'beside', 'idle'];
type Read = { as: string; limit?: number; columns?: unknown; by: { from: string | string[] }[] };
/** The kept manifest as shops had it before: for an older Adminium, and without the words the engine then has to supply. */
const longAgo = (manifest: Kept): Kept => {
  const { actions } = manifest.addOn.ledgers[0]!;
  delete actions['count-mark']!['settledFirst'];
  delete (actions['hold']!['unavailable'] as { allow: { unless?: unknown } }).allow.unless;
  for (const name of Object.keys(actions)) if (!THEN.includes(name)) delete actions[name];
  for (const action of Object.values(actions) as { reads?: Read[]; locks: { read: string }[] }[]) {
    if ((action.reads?.length ?? 0) > READS_THEN) {
      action.reads = action.reads!.filter((read) => !LATER.includes(read.as));
      action.locks = action.locks.filter((lock) => !LATER.includes(lock.read));
    }
    for (const read of action.reads ?? []) {
      delete read.columns;
      if (read.limit !== undefined) read.limit = Math.min(read.limit, ROWS_THEN);
      for (const by of read.by) {
        if (!Array.isArray(by.from)) continue;
        const left = by.from.filter((from) => !LATER.includes(from.split('.')[0]!));
        by.from = left.length === 1 ? left[0]! : left;
      }
    }
  }
  // The books of numbered pieces came later altogether.
  manifest.addOn.ledgers.splice(1);
  for (const table of manifest.requiredSchema.tables) {
    for (const column of table.columns) delete column.rules?.['ledgerOnly'];
    const left = table.postings?.filter((posting) => (posting.into.ledger ?? 'stock') === 'stock' && THEN.includes(posting.into.action)) ?? [];
    if (left.length > 0) table.postings = left;
    else delete table.postings;
  }
  manifest.compatibility.minAdminiumVersion = '0.4.16';
  return manifest;
};
const broken = (test: string) =>
  loadDecider({ key: 'inventory', version: inventory!.version, path: 'dist/server.js', bytes: Buffer.from(`${Object.entries(inventory!.files).find(([path]) => path.endsWith('server.js'))![1]}
;(function () { var own = module.exports; module.exports = Object.assign({}, own, { rows: function (input) { if (input.action === 'use-item' && ${test}) throw new Error('no'); return own.rows(input); } }); })();`) });

describe.each(LEGS)('a count and the sales that wait — %s', (dialect, available) => {
  const run = available && inventory !== null;
  let w: Writing;
  let shelf: number;
  const world = async () => {
    w = await writing(await installBuilt(dialect, inventory!));
    shelf = await place(w, 'Shelf');
  };
  /** From here on the engine finds the Inventory of before, with the tables and the stock it has. */
  const withTheOldOne = async () => {
    const { db } = w.h.meta;
    const row = await db.selectFrom('adminium_manifests').select(['id', 'manifest']).where('manifestKey', '=', 'inventory').executeTakeFirstOrThrow();
    await db.updateTable('adminium_manifests').set({ manifest: JSON.stringify(longAgo(readJson<Kept>(row.manifest))) } as never).where('id', '=', row.id).execute();
    w = await writing(w);
    // It is read and sound: one the engine refuses would leave no ledger, and this test would prove nothing.
    const { ledgers } = w.answering();
    await ledgers.refresh?.();
    const found = ledgers.manifestOf(w.h.connectionId, 'inventory') as unknown as Kept | null;
    expect(found?.compatibility.minAdminiumVersion).toBe('0.4.16');
  };
  const stocked = async (name: string, qty = 100) => {
    const made = await item(w, name);
    await opening(w, shelf, [{ item_id: made, qty_typed: qty, unit_cost: 1 }]);
    return made;
  };
  const keep = async (of: number, qty: number, writes = w.answering(null).writes) => {
    const at = w.target('uses');
    return n(((await writes.create({ target: at, values: Object.fromEntries(Object.entries({ item_id: of, qty, place_id: shelf, kind: 'sold' }).map(([name, value]) => [name, normalizeWriteValue(at.table.columns.get(name)!, value)])), context: DESK, announce: async () => undefined })) as Record<string, unknown>)['id']);
  };
  const sheet = async (of: number) => {
    const id = n((await w.create('counts', { place_id: shelf, scope: 'all' })).row['id']);
    const line = n((await w.create('count_lines', { count_id: id, level_id: (await levelOf(w, of, shelf, null))!['id'] })).row['id']);
    return {
      type: (counted: number, by = DESK) => w.create('count_marks', { count_line_id: line, counted }, by),
      post: async () => {
        await w.update('counts', id, { status: 'posting' });
        await w.update('count_lines', line, { status: 'posted' });
        await w.update('counts', id, { status: 'posted' });
      },
    };
  };
  const deps = (decider?: ReturnType<typeof broken>) => ({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => w.target('uses').view, ...w.answering(decider) });
  const work = (waits: Wait[] = [], decider?: ReturnType<typeof broken>, now?: () => number) => runCatchUp(deps(decider), w.h.connectionId, waits, { now });
  /** The server's clock, moved. */
  const setClock = (to: number) => vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(to);
  afterEach(() => void vi.useRealTimers());
  const remember = async (waits: Wait[]) => {
    const job = await jobsRepo(w.h.meta).enqueue({ kind: CATCH_UP_JOB, payload: { connectionId: w.h.connectionId, looked: Date.now(), waits }, dedupeKey: `${CATCH_UP_JOB}:${w.h.connectionId}` });
    await w.h.meta.db.updateTable('adminium_jobs').set({ status: 'succeeded', finishedAt: Date.now(), dedupeKey: null }).where('id', '=', job.id).execute();
  };
  const onHand = async (of: number) => n((await pointOf(w, of, shelf))['on_hand']);
  const answer = (work: Promise<unknown>) => work.then(() => 'taken', (error: { details?: { reason?: string; waiting?: number }; code?: string; message?: string }) => `refused ${String(error.details?.reason ?? error.code ?? error.message)} ${String(error.details?.waiting ?? '')}`);

  describe('with the new Inventory', () => {
    beforeAll(async () => {
      if (run) await world();
    }, 240_000);
    afterAll(async () => {
      if (run) await w.h.close();
    });

    it.skipIf(!run)('two people counting at once while forty sales wait', async () => {
      const [ink, cap] = [await stocked('Ink', 200), await stocked('Cap', 200)];
      for (let i = 0; i < 20; i += 1) for (const one of [ink, cap]) await keep(one, 1);
      const [a, b] = [await sheet(ink), await sheet(cap)];
      const said = await Promise.all([answer(a.type(180)), answer(b.type(180, CLERK))]);
      // Whoever was told to wait does so, and types it again.
      if (said[0] !== 'taken') await a.type(180);
      if (said[1] !== 'taken') await b.type(180, CLERK);
      await Promise.all([a.post(), work()]);
      await b.post();
      await work();
      expect([await onHand(ink), await onHand(cap)]).toEqual([180, 180]);
    }, 240_000);

    it.skipIf(!run).each([['worked out before the sheet is posted', true], ['worked out after it', false]])('90 of 100 typed, then 30 sold and kept, %s: 60', async (_name, first) => {
      const cup = await stocked(`Cup ${String(first)}`);
      const count = await sheet(cup);
      await count.type(90);
      await keep(cup, 30);
      if (first) await work();
      await count.post();
      if (!first) await work();
      expect(await onHand(cup)).toBe(60);
    }, 120_000);

    it.skipIf(!run)('a sale taken back while nobody could be asked, then everything counted: 100', async () => {
      const mug = await stocked('Mug');
      const sold = n((await w.create('uses', { item_id: mug, qty: 30, place_id: shelf, kind: 'sold' })).row['id']);
      const undone = await answer(w.answering(null).writes.delete({ target: w.target('uses'), pk: { id: sold }, context: DESK, announce: async () => undefined } as never));
      const count = await sheet(mug);
      await count.type(undone === 'taken' ? 100 : 70);
      await count.post();
      await work();
      expect(await onHand(mug)).toBe(undone === 'taken' ? 100 : 70);
    }, 120_000);

    it.skipIf(!run)('one that can never be worked out: when a count is let past, and what a person then gets', async () => {
      const no = broken(`JSON.stringify(input.lines).indexOf('31') >= 0`);
      const [jar, lid, tin] = [await stocked('Jar'), await stocked('Lid'), await stocked('Tin')];
      const writes = w.answering(no).writes;
      await keep(jar, 31, writes);
      await keep(lid, 31, writes);
      let waits: Wait[] = [];
      const said: string[] = [];
      const jars = await sheet(jar);
      const lids = await sheet(lid);
      const at = w.target('count_marks');
      const lineOf = async (of: number) => n((await w.rowsOf('count_lines', `item_id = ${String(of)} order by id desc`))[0]!['id']);
      const mark = async (of: number) => answer(w.answering(no).writes.create({ target: at, values: { count_line_id: await lineOf(of), counted: 69 }, context: DESK, announce: async () => undefined }));
      const began = Date.now();
      let clock = began;
      let passed = 0;
      for (let round = 0; round < 12 && passed === 0; round += 1) {
        const one = await mark(jar);
        said.push(one);
        if (one === 'taken') passed = clock;
        else {
          const out = await work(waits, no, () => clock);
          waits = out.waits;
          await remember(waits);
          clock = Math.max(clock + 60_000, Math.min(...waits.map((wait) => wait.next ?? Infinity)));
          setClock(clock);
        }
      }
      expect((passed - began) / 60_000, said.join()).toBeLessThanOrEqual(31);
      await jars.post();
      said.push(`lid ${await mark(lid)}`);
      await lids.post();
      // From now on the add-on answers: neither is written by itself.
      setClock(clock + 7 * 3_600_000);
      expect((await work(waits)).planned).toBe(0);
      const by = { view: at.view, ledger: w.answering().ledgers.ledgersHere!(at.view)[0]! };
      const left = await waitingReceipts(at.db, by.ledger, { limit: 10 });
      const own = [await onHand(jar), await onHand(lid)];
      // The jars were in the count: closed. The lids were still on the shelf when they were counted: worked out.
      expect(await closeReceipts(at.db, by.ledger, [left[0]!.id])).toBe(1);
      await catchUpOne(deps(), { ...by, receipt: left[1]!, context: { ...DESK, origin: 'automation' }, tell: async () => undefined });
      // Closed is closed: worked out a moment later, it writes nothing.
      await catchUpOne(deps(), { ...by, receipt: left[0]!, context: { ...DESK, origin: 'automation' }, tell: async () => undefined });
      expect(own).toEqual([69, 69]);
      expect([await onHand(jar), await onHand(lid)]).toEqual([69, 38]);
      // A third thing is counted as ever.
      const count = await sheet(tin);
      await count.type(99);
      await count.post();
      expect(await onHand(tin)).toBe(99);
    }, 240_000);

    it.skipIf(!run)('six sales that can never be worked out hold up a count of another thing for a quarter of an hour together, not each', async () => {
      const no = broken(`JSON.stringify(input.lines).indexOf('33') >= 0`);
      const [bun, oil] = [await stocked('Bun', 1000), await stocked('Oil')];
      for (let i = 0; i < 6; i += 1) await keep(bun, 33, w.answering(no).writes);
      await sheet(oil);
      const line = n((await w.rowsOf('count_lines', `item_id = ${String(oil)}`))[0]!['id']);
      const began = Date.now();
      let waits: Wait[] = [];
      let minutes = 0;
      let last = '';
      for (; minutes < 600; minutes += 1) {
        const clock = began + minutes * 60_000;
        setClock(clock);
        if (minutes === 0 || waits.some((wait) => wait.next !== null && wait.next <= clock)) {
          waits = (await work(waits, no)).waits;
          await remember(waits);
        }
        if (minutes % 5 === 0) {
          last = await answer(w.answering(no).writes.create({ target: w.target('count_marks'), values: { count_line_id: line, counted: 100 }, context: DESK, announce: async () => undefined }));
          if (last === 'taken') break;
        }
      }
      expect(minutes, last).toBeLessThanOrEqual(20);
    }, 240_000);

    it.skipIf(!run)('a sale kept after a line was typed, which is then typed again: 95', async () => {
      const pot = await stocked('Pot');
      const count = await sheet(pot);
      await count.type(100);
      await keep(pot, 5);
      await answer(count.type(95, BUYER));
      await answer(count.type(95));
      await count.post();
      await work();
      expect(await onHand(pot)).toBe(95);
    }, 120_000);
  });

  describe('with an Inventory of before, the engine updated first', () => {
    beforeAll(async () => {
      if (run) await world();
    }, 240_000);
    afterAll(async () => {
      if (run) await w.h.close();
    });
    it.skipIf(!run)('30 sold and kept, 70 counted, then the engine works out what waits: 70', async () => {
      const pen = await stocked('Pen');
      await withTheOldOne();
      await keep(pen, 30);
      const count = await sheet(pen);
      await count.type(70);
      await count.post();
      await work();
      expect(await onHand(pen)).toBe(70);
    }, 120_000);
  });
});
