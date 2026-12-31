// SPDX-License-Identifier: MIT
/**
 * A READ THAT ASKS FOR SOME COLUMNS, AND A COLUMN ONLY THE LEDGER WRITES.
 *
 * A ledger's read may name the columns its code needs: it is handed those,
 * and what Adminium goes by itself, so a cap is still judged and a row still
 * locked where the add-on named neither. And a column of its own the add-on
 * keeps for its code (`ledgerOnly`) takes no value from anybody else: the
 * rest of the save stands, the column as it was.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { WriteContext } from '../src/crud/write-context.js';
import { ledgerKitManifest } from './fixtures/ledger-kit/index.js';
import { LEGS } from './invoicing-install.helpers.js';
import { DESK, ledgerWorld, refusal, type LedgerWorld } from './ledger.helpers.js';

type Doc = Record<string, unknown>;

const ADOPT = { id: 'adopt', into: { addOn: 'ledger-kit', ledger: 'units', action: 'adopt' }, map: { what: { row: true }, name: 'name' }, post: { on: { create: true } } };
const TALLY = { id: 'tally', into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' }, map: { account: 'account_id', quantity: 'qty' }, post: { on: { create: true } } };

/** The kit: its reads of the accounts ask for the name alone, and a thing's name is the ledger's to write. */
function kit(): Doc {
  const doc = structuredClone(ledgerKitManifest()) as Doc & { compatibility: Doc; addOn: { ledgers: { actions: Record<string, { reads: Doc[] }> }[] }; requiredSchema: { tables: { ref: string; columns: Doc[] }[] } };
  doc.compatibility = { ...doc.compatibility, minAdminiumVersion: '0.4.33' };
  for (const action of Object.values(doc.addOn.ledgers[0]!.actions)) for (const read of action.reads) if (read['table'] === 'accounts') Object.assign(read, { columns: ['name'], limit: 3000 });
  const things = doc.requiredSchema.tables.find((table) => table.ref === 'things')!;
  things.columns = things.columns.map((column) => (column['ref'] === 'name' ? { ...column, nullable: true, rules: { ledgerOnly: true } } : column));
  things.columns.push({ ref: 'remark', type: 'text', maxLength: 80, nullable: true });
  return doc;
}

describe.each(LEGS)('columns a ledger asks for, and one it keeps — %s', (dialect, available) => {
  let w: LedgerWorld;
  const thing = async (id: number) => (await w.h.rows(`SELECT name, remark FROM ledger_kit_things WHERE id = ${String(id)}`))[0];
  const lastThing = async () => Number((await w.h.rows('SELECT MAX(id) AS id FROM ledger_kit_things'))[0]!['id']);

  beforeAll(async () => {
    if (!available) return;
    w = await ledgerWorld(
      dialect,
      { finds: { columns: 'name VARCHAR(80) NULL', postings: [ADOPT] }, tallies: { columns: 'account_id INT NULL, qty DECIMAL(12,3) NULL', postings: [TALLY] } },
      kit(),
    );
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Flour', 10, 0, 10, ${w.flag(false)}, 2), (2, 'Sugar', 1, 0, 1, ${w.flag(true)}, 1)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });

  it.skipIf(!available)('a dry run still judges the cap by a balance the read did not ask for, and its switch', async () => {
    const quote = async (account: number, qty: number) => {
      const answered = await w.writes.createTree({
        root: { name: 'tallies', target: w.target('tallies'), values: { account_id: account, qty }, at: [], children: [] },
        context: DESK,
        mode: 'dry',
        announce: async () => undefined,
        mapError: (error) => {
          throw error;
        },
      });
      return (answered.postings ?? []).map((call) => call.quote);
    };
    expect(await quote(1, 4)).toEqual([{ state: 'ok' }]);
    expect(await quote(1, 11)).toEqual([expect.objectContaining({ state: 'refused', reason: 'out-of-stock', left: '10' })]);
    // Sugar may go below: the switch is read with the balance.
    expect(await quote(2, 11)).toEqual([{ state: 'ok' }]);
  });

  it.skipIf(!available)('and a save is held to it', async () => {
    await w.create('tallies', { account_id: 1, qty: 4 });
    expect((await refusal(w.create('tallies', { account_id: 1, qty: 7 }))).details).toMatchObject({ reason: 'out-of-stock' });
    expect(Number((await w.h.rows('SELECT balance FROM ledger_kit_accounts WHERE id = 1'))[0]!['balance'])).toBe(6);
  });

  it.skipIf(!available)('the ledger writes its own column; nobody else changes it, and the rest of their save stands', async () => {
    await w.create('finds', { name: 'Lamp' });
    const id = await lastThing();
    expect(await thing(id)).toMatchObject({ name: 'Lamp', remark: null });
    const by: [string, WriteContext][] = [
      ['a person', DESK],
      ['an automation', { ...DESK, origin: 'automation' }],
      ['many rows at once', { ...DESK, origin: 'bulk' }],
      ['a file somebody brings in', { ...DESK, origin: 'import', stamps: 'left-out' }],
    ];
    for (const [who, context] of by) {
      await w.update('ledger_kit_things', id, { name: 'Mine', remark: who }, context);
      expect(await thing(id), who).toEqual({ name: 'Lamp', remark: who });
    }
    // An undo puts back what stood.
    await w.update('ledger_kit_things', id, { name: 'Lantern' }, { ...DESK, origin: 'undo' });
    expect(await thing(id)).toMatchObject({ name: 'Lantern' });
  });

  it.skipIf(!available)('a row added by hand has the column empty', async () => {
    await w.create('ledger_kit_things', { name: 'Mine', remark: 'by hand' });
    expect(await thing(await lastThing())).toEqual({ name: null, remark: 'by hand' });
  });
});
