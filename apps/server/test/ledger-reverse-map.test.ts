// SPDX-License-Identifier: MIT
/**
 * THE GIVE-BACK'S OWN INPUTS (`reverse.map`): what an add-on is told when a
 * round is given back and never before, read from the row as it is given
 * back. A mapped column is frozen while the round stands; one only the
 * give-back reads is not, so the save that calls something off can say so.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { postingsRuleIssue } from '../src/connections/column-rules-validation.js';
import { frozenColumns } from '../src/crud/ledger-points.js';
import { holdsChanged } from '../src/ledgers/rules.js';
import { renamedInRule } from '../src/schema-ddl/rename-repair.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerWorld, refusal, type LedgerWorld } from './ledger.helpers.js';

const asked = vi.hoisted(() => [] as { phase: string; note: unknown }[]);
vi.mock('../src/add-ons/decide.js', async (load) => {
  const real = await load<typeof import('../src/add-ons/decide.js')>();
  return {
    ...real,
    callDecider: (kind: Parameters<typeof real.callDecider>[0], decider: Parameters<typeof real.callDecider>[1], input: unknown, opts?: Parameters<typeof real.callDecider>[3]) => {
      const told = input as { phase?: string; mode?: string; lines?: { inputs: Record<string, unknown> }[] };
      if (kind === 'rows' && told.mode === 'save') asked.push({ phase: String(told.phase), note: told.lines?.[0]?.inputs['note'] ?? null });
      return real.callDecider(kind, decider, input, opts);
    },
  };
});

const PLACE = {
  id: 'place',
  into: { addOn: 'ledger-kit', ledger: 'units', action: 'use' },
  map: { account: 'account_id', quantity: 'qty' },
  post: { on: { column: 'status', in: ['on'] } },
  reverse: { on: { column: 'status', in: ['off'] }, map: { note: 'why' } },
};
/** The same column handed over from the start: it can no longer change. */
const MAPPED = { ...PLACE, id: 'mapped', map: { ...PLACE.map, note: 'why' }, reverse: { on: PLACE.reverse.on } };

describe("the give-back's own inputs, as a rule is read", () => {
  it('are not frozen, are held to the table, and may be added while rows hold', () => {
    expect(frozenColumns(PLACE as never).row).toEqual(['account_id', 'qty']);
    expect(frozenColumns(MAPPED as never).row).toEqual(['account_id', 'qty', 'why']);
    const table = { name: 'places', primaryKey: ['id'], columns: ['id', 'account_id', 'qty', 'status', 'why'].map((name) => ({ name })) };
    const issue = (postings: unknown[]) => postingsRuleIssue({ postings }, table as never, { tables: [table], relations: [] } as never);
    expect(issue([PLACE])).toBeNull();
    expect(issue([{ ...PLACE, reverse: { ...PLACE.reverse, map: { note: 'gone' } } }])).toContain('"gone", which is not a column of places');
    const bare = { ...PLACE, reverse: { on: PLACE.reverse.on } };
    expect(holdsChanged(bare as never, PLACE as never)).toBe(false);
    expect(holdsChanged(PLACE as never, { ...PLACE, map: { ...PLACE.map, note: 'why' } } as never)).toBe(true);
  });
});

it('follow a column renamed, and stay as they are when another one is', () => {
  const renamed = (from: string, to: string) => (renamedInRule('table.postings', { postings: [PLACE] }, from, to) as { postings: (typeof PLACE)[] }).postings[0]!.reverse;
  expect(renamed('why', 'reason')).toEqual({ on: PLACE.reverse.on, map: { note: 'reason' } });
  expect(renamed('status', 'state')).toEqual({ on: { column: 'state', in: ['off'] }, map: { note: 'why' } });
  expect(renamed('qty', 'quantity')).toEqual(PLACE.reverse);
});

describe.each(LEGS)("a give-back told something of its own — %s", (dialect, available) => {
  let w: LedgerWorld;
  beforeAll(async () => {
    if (!available) return;
    const columns = 'account_id INT NULL, qty DECIMAL(12,3) NULL, why VARCHAR(40) NULL, status VARCHAR(20) NULL';
    w = await ledgerWorld(dialect, { places: { columns, postings: [PLACE] }, mapped_places: { columns, postings: [MAPPED] } });
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Gold', 100, 0, 100, ${w.flag(false)}, 2)`);
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });
  beforeEach(() => {
    asked.length = 0;
  });

  it.skipIf(!available)('says it at the give-back alone, read from the row as it is given back', async () => {
    const id = Number((await w.create('places', { account_id: 1, qty: '1', status: 'on', why: 'first' }))['id']);
    expect(asked).toEqual([{ phase: 'post', note: null }]);
    // Never frozen: it changes while the round stands, and in the very save that gives it back.
    await w.update('places', id, { why: 'second' });
    await w.update('places', id, { status: 'off', why: 'called off' });
    expect(asked).toEqual([{ phase: 'post', note: null }, { phase: 'reverse', note: 'called off' }]);
    expect(await w.receiptsOf('place', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
  });

  it.skipIf(!available)('…where a column handed over from the start refuses that save', async () => {
    const id = Number((await w.create('mapped_places', { account_id: 1, qty: '1', status: 'on', why: 'first' }))['id']);
    expect(await refusal(w.update('mapped_places', id, { status: 'off', why: 'called off' }))).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'mapped-changed', column: 'why' } });
  });
});
