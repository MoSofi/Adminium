// SPDX-License-Identifier: MIT
/**
 * CLOSED AT THE VERY MOMENT IT IS WORKED OUT.
 *
 * One server works a kept row out while a person closes it on another. Either
 * may be first. Whoever it is, the row ends in exactly one state: closed with
 * nothing taken for it, or worked out with its quantity taken once. Never
 * both, and the books say the same as the receipt.
 */
import type { KyselyPlugin } from 'kysely';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { RecordWriteService } from '../src/crud/write-service.js';
import { catchUpOne, runCatchUp, waitingReceipts, type CatchUpDeps } from '../src/ledgers/catch-up.js';
import { closeReceipts } from '../src/ledgers/close-receipts.js';
import { createLedgerRuntime } from '../src/ledgers/registry.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

const TAKE = { id: 'take', into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' }, map: { account: 'account_id', quantity: 'qty' }, post: { on: { column: 'status', in: ['counted'] } } };
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe.each(LEGS)('closed and worked out at once — %s', (dialect, available) => {
  let w: LedgerWorld;
  let deaf: RecordWriteService;
  const ledger = () => w.runtime.ledgersHere!(w.target('tallies').view)[0]!;
  /** A server of its own: its own add-on runtime and write service, over the same database. `done` is told after each of its statements. */
  const server = (done?: () => Promise<void>): CatchUpDeps => {
    const plugin: KyselyPlugin = {
      transformQuery: ({ node }) => node,
      transformResult: async ({ result }) => {
        await done?.();
        return result;
      },
    };
    const manager = done === undefined ? w.h.manager : ({ connections: w.h.manager.connections, data: async (id: string) => ((handle) => ({ ...handle, db: handle.db.withPlugin(plugin) }))(await w.h.manager.data(id)) } as unknown as CatchUpDeps['manager']);
    return { meta: w.h.meta, manager, viewFor: async () => w.target('tallies').view, ledgers: createLedgerRuntime({ ...w.runtimeDeps }), writes: w.service({}) };
  };
  const keep = async (qty: string) => Number((await w.create('tallies', { account_id: 1, qty, status: 'counted' }, DESK, deaf))['id']);
  const books = async () => {
    const [account] = await w.h.rows('SELECT taken, balance FROM ledger_kit_accounts WHERE id = 1');
    return { taken: Number(account!['taken']), balance: Number(account!['balance']), entries: await w.count('ledger_kit_entries') };
  };
  const waiting = async () => waitingReceipts(w.target('tallies').db, ledger(), { limit: 100 });
  const close = async (ids: readonly (string | number)[]) => closeReceipts(w.target('tallies').db, ledger(), ids);
  const again = (deps: CatchUpDeps, receipt: Awaited<ReturnType<typeof waiting>>[number]) => catchUpOne(deps, { view: w.target('tallies').view, ledger: ledger(), receipt, context: { ...DESK, origin: 'automation' }, tell: async () => undefined });

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(dialect, { tallies: { columns: 'account_id INT NULL, qty DECIMAL(12,3) NULL, status VARCHAR(20) NULL', postings: [TAKE] } });
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Salt', 1000, 0, 1000, ${w.flag(true)}, 1)`);
  }, 180_000);
  const clear = async () => {
    for (const table of ['ledger_kit_entries', 'ledger_kit_postings', 'tallies']) await w.h.rows(`DELETE FROM ${table}`);
    await w.h.rows('UPDATE ledger_kit_accounts SET balance = 1000, taken = 0 WHERE id = 1');
  };
  afterEach(async () => {
    if (available) await clear();
  });
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('closed after any one of the statements it is worked out with: first or second, it ends in one state, and stays there', async () => {
    const first = { closed: 0, worked: 0 };
    let after = 1;
    for (; after < 200; after += 1) {
      const id = await keep('3');
      const [receipt] = await waiting();
      let statements = 0;
      let closing: Promise<number> | undefined;
      const worked = await again(
        server(async () => {
          statements += 1;
          if (statements !== after) return;
          closing = close([receipt!.id]);
          // Where its row is held already (on SQLite the whole file), closing waits for the save to end: so nobody waits for it here.
          await Promise.race([closing, pause(60)]);
        }),
        receipt!,
      );
      // Worked out with fewer statements than that: every place has been tried.
      if (closing === undefined) break;
      const closed = await closing;
      const at = `after statement ${String(after)}`;
      if (closed === 1) first.closed += 1;
      else first.worked += 1;
      expect(worked.state === 'answered', at).toBe(closed === 0);
      const ends = closed === 1 ? { books: { taken: 0, balance: 1000, entries: 0 }, receipts: ['post:1:planned:0'] } : { books: { taken: 3, balance: 997, entries: 1 }, receipts: ['post:1:planned:1'] };
      expect({ books: await books(), receipts: await w.receiptsOf('take', id) }, at).toEqual(ends);
      // Asked for once more on either server, it stays as it is.
      expect(await again(server(), receipt!), at).toEqual({ state: 'elsewhere' });
      expect(await close([receipt!.id]), at).toBe(0);
      expect({ books: await books(), receipts: await w.receiptsOf('take', id) }, at).toEqual(ends);
      await clear();
    }
    expect(after).toBeLessThan(200);
    // Both orders were met.
    expect(first.closed).toBeGreaterThan(0);
    expect(first.worked).toBeGreaterThan(0);
  }, 120_000);

  it.skipIf(!available)('many rows, two servers working them out and two people closing them: each ends once, and the books agree', async () => {
    for (let round = 0; round < 3; round += 1) {
      const before = await books();
      for (let i = 0; i < 12; i += 1) await keep('1');
      const all = await waiting();
      const closing = async (rows: typeof all) => {
        let closed = 0;
        for (const receipt of rows) closed += await close([receipt.id]);
        return closed;
      };
      const [, , one, two] = await Promise.all([runCatchUp(server(), w.h.connectionId), runCatchUp(server(), w.h.connectionId), closing([...all].reverse()), closing(all.filter((_, i) => i % 2 === 0))]);
      // Whoever lost a race for a row leaves it to the next run.
      for (let more = 0; more < 5 && (await waiting()).length > 0; more += 1) await runCatchUp(server(), w.h.connectionId);
      expect(await waiting()).toEqual([]);
      const ids = new Set(all.map((receipt) => String(receipt.id)));
      const ended = (await w.h.rows(`SELECT id, state, ${w.q('rows')} AS written FROM ledger_kit_postings`)).filter((row) => ids.has(String(row['id'])));
      const worked = ended.filter((row) => Number(row['written']) === 1).length;
      expect(ended).toHaveLength(12);
      // Closed or worked out: together all of them, so none was both and none neither.
      expect(worked + one + two).toBe(12);
      expect(await books()).toEqual({ taken: before.taken + worked, balance: before.balance - worked, entries: before.entries + worked });
      const doubled = await w.h.rows('SELECT receipt_id FROM ledger_kit_entries GROUP BY receipt_id HAVING COUNT(*) > 1');
      expect(doubled).toEqual([]);
    }
  }, 120_000);
});
