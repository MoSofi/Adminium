// SPDX-License-Identifier: MIT
/** Two rules on one row, one of which cannot be asked for a while: other rows pass it by, and each row's own steps stay in order. */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RecordWriteService } from '../src/crud/write-service.js';
import { runCatchUp, type Away, type CatchUpDeps, type Wait } from '../src/ledgers/catch-up.js';
import { createLedgerRuntime } from '../src/ledgers/registry.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, type LedgerWorld } from './ledger.helpers.js';

const into = { addOn: 'ledger-kit', ledger: 'units', action: 'use' };
const map = { account: 'account_id', quantity: 'qty' };
const at = (...status: string[]) => ({ on: { column: 'status', in: status } });
const HOLD = { id: 'hold', into, map, reserve: at('sent'), post: at('done'), reverse: at('cancelled') };
const GIFT = { id: 'gift', into, map: { account: 'account_id', quantity: 'gift' }, post: at('done'), reverse: at('cancelled') };

describe.each(LEGS)('two rules of one row, one of them away — %s', (dialect, available) => {
  let w: LedgerWorld;
  let deaf: RecordWriteService;
  const setRules = async (postings: unknown[]) => {
    const found = (await overridesRepo(w.h.meta).listForConnection(w.h.connectionId, { status: 'active' })).find((one) => one.op === 'table.postings' && String(one.tableName) === w.target('asks').table.id)!;
    await w.h.meta.db.updateTable('adminium_schema_overrides' as never).set({ value: JSON.stringify({ postings }) } as never).where('id' as never, '=', found.id as never).execute();
    await w.reload();
  };
  const deps = (): CatchUpDeps => ({ meta: w.h.meta, manager: w.h.manager, viewFor: async () => w.target('asks').view, ledgers: createLedgerRuntime({ ...w.runtimeDeps }), writes: w.service({}) });
  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(dialect, { asks: { columns: 'account_id INT NULL, qty DECIMAL(12,3) NULL, gift DECIMAL(12,3) NULL, status VARCHAR(20) NULL', postings: [HOLD, GIFT] } });
    deaf = w.service({ decider: () => null });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Salt', 1000, 0, 1000, ${w.flag(true)}, 1)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });
  it.skipIf(!available)('three rows, each held, taken, one cancelled; the gift rule cannot be asked for a while', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 3; i += 1) ids.push(Number((await w.create('asks', { account_id: 1, qty: '3', gift: '2', status: 'draft' }))['id']));
    for (const status of ['sent', 'done']) for (const id of ids) await w.update('asks', id, { status }, DESK, deaf);
    await w.update('asks', ids[2]!, { status: 'cancelled' }, DESK, deaf);
    const receipts = async () => (await w.h.rows('SELECT source_row, posting, phase, state, rows FROM ledger_kit_postings ORDER BY id'.replace(' rows ', ` ${w.q('rows')} `))).map((one) => `${String(ids.indexOf(Number(one['source_row'])))}:${String(one['posting'])}:${String(one['phase'])}:${String(one['state'])}`);
    await setRules([HOLD, { ...GIFT, map: { ...GIFT.map, colour: 'status' } }]);
    let state: { waits: Wait[]; away: Away[] } = { waits: [], away: [] };
    for (let hour = 0; hour < 3; hour += 1) state = await runCatchUp(deps(), w.h.connectionId, state.waits, { away: state.away, now: () => Date.now() + hour * 3_600_000 });
    const between = await receipts();
    await setRules([HOLD, GIFT]);
    state = await runCatchUp(deps(), w.h.connectionId, state.waits, { away: state.away, now: () => Date.now() + 4 * 3_600_000 });
    const balance = Number((await w.h.rows('SELECT balance FROM ledger_kit_accounts WHERE id = 1'))[0]!['balance']);
    // The holds are worked out past them; only the gifts, and what comes after a gift on the same row, wait.
    expect(between.filter((one) => one.endsWith('unplanned')).map((one) => one.split(':').slice(0, 3).join(':'))).toEqual(['0:gift:post', '0:hold:post', '1:gift:post', '1:hold:post']);
    expect((await receipts()).filter((one) => one.endsWith('unplanned'))).toEqual([]);
    expect(balance).toBe(1000 - 2 * (3 + 2));
  }, 120_000);
});
