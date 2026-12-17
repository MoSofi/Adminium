// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A POSTING POSTED AGAIN WHEN WHAT IT READ CHANGES (`onChange: 'repost'`).
 *
 * A member is kept in a group while their membership counts. The group is a
 * copy of their plan's: a move to a plan with another group changes it while
 * the round stands. Without the word that change is refused; with it the
 * round is given back as it was posted (planned on the row as it WAS, so the
 * add-on takes the member out of the old group) and posted again on the row
 * as it is (the new group) — in the same save.
 *
 * What the add-on's code is told is recorded here: its give-back must name
 * the old account, its new post the new one.
 */
import { overridesRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { postingsRuleIssue } from '../src/connections/column-rules-validation.js';
import { LEGS } from './invoicing-install.helpers.js';
import { ledgerWorld, refusal, type LedgerWorld } from './ledger.helpers.js';

/** Each plan the add-on's code was asked for: its phase, round and the accounts its lines name. */
const asked = vi.hoisted(() => [] as { posting: string; phase: string; mode: string; accounts: unknown[] }[]);
vi.mock('../src/add-ons/decide.js', async (load) => {
  const real = await load<typeof import('../src/add-ons/decide.js')>();
  return {
    ...real,
    callDecider: (kind: Parameters<typeof real.callDecider>[0], decider: Parameters<typeof real.callDecider>[1], input: unknown, opts?: Parameters<typeof real.callDecider>[3]) => {
      const told = input as { posting?: string; phase?: string; mode?: string; lines?: { inputs: Record<string, unknown> }[] };
      if (kind === 'rows' && told.posting !== undefined) asked.push({ posting: told.posting, phase: String(told.phase), mode: String(told.mode), accounts: (told.lines ?? []).map((line) => line.inputs['account']) });
      return real.callDecider(kind, decider, input, opts);
    },
  };
});

const MEMBER = {
  id: 'member',
  into: { addOn: 'ledger-kit', ledger: 'units', action: 'count' },
  map: { account: 'account_id', quantity: 'qty' },
  only: { column: 'account_id', set: true },
  post: { on: { column: 'status', in: ['on'] } },
  reverse: { on: { column: 'status', in: ['off'], from: ['on'] } },
  onChange: 'repost',
};
/** The same rule without the word: a change of what it read is refused while it stands. */
const FIXED = { ...MEMBER, id: 'fixed', onChange: undefined };
const BULK = { origin: 'bulk', hops: 0, actor: { kind: 'user', id: 'usr_ivy', label: 'Ivy' }, request: null } as const;

describe.each(LEGS)('a posting posted again when what it read changes — %s', (dialect, available) => {
  let w: LedgerWorld;
  const saved = (run: Promise<unknown>) => run.then(() => 'saved', (error: { details?: { reason?: string } }) => error.details?.reason ?? String(error));
  const member = async (plan: number | null, status = 'on') => Number((await w.create('members', { plan_id: plan, qty: '1', status }))['id']);
  const taken = async () => Object.fromEntries((await w.h.rows('SELECT id, taken FROM ledger_kit_accounts ORDER BY id')).map((row) => [Number(row['id']), Number(row['taken'])]));
  const plans = () => asked.filter((one) => one.mode === 'save').map((one) => `${one.phase}:${one.accounts.map(String).join(',')}`);

  beforeAll(async () => {
    if (!available) return;
    const columns = 'plan_id INT NULL REFERENCES plans(id), account_id INT NULL, qty DECIMAL(12,3) NULL, note VARCHAR(40) NULL, status VARCHAR(20) NULL';
    w = await ledgerWorld(
      dialect,
      {
        plans: { columns: 'grp INT NULL', postings: [] },
        members: { columns, postings: [MEMBER] },
        fixed_members: { columns, postings: [FIXED] },
      },
      undefined,
      async (h, idOf) => {
        // The member's account is their plan's, whatever plan they move to: a copy that always wins.
        for (const table of ['members', 'fixed_members']) {
          await overridesRepo(h.meta).create({ connectionId: h.connectionId, op: 'column.copy', tableName: idOf(table), columnName: 'account_id', value: { via: 'plan_id', from: 'grp', mode: 'always' }, origin: 'user' } as never);
        }
      },
    );
    await w.h.rows(`INSERT INTO ledger_kit_accounts (id, name, opening, taken, balance, allow_below, reorder_at) VALUES (1, 'Gold', 100, 0, 100, ${w.flag(false)}, 2), (2, 'Silver', 100, 0, 100, ${w.flag(false)}, 2)`);
    // Plan 3 has no group: a member of it is handed to nobody.
    await w.h.rows('INSERT INTO plans (id, grp) VALUES (1, 1), (2, 2), (3, NULL)');
  }, 180_000);
  afterAll(async () => {
    if (available) await w.close();
  });
  beforeEach(() => {
    asked.length = 0;
  });

  it.skipIf(!available)('a move to a plan with another group gives the round back on the old group and posts it on the new, in one save', async () => {
    const before = await taken();
    const id = await member(1);
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1']);
    asked.length = 0;

    expect(await saved(w.update('members', id, { plan_id: 2 }))).toBe('saved');
    expect((await w.h.rows(`SELECT account_id FROM members WHERE id = ${String(id)}`))[0]!['account_id']).toBe(2);
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:planned:1']);
    // The give-back was planned on the row as it was posted (Gold), the new post on the row as it is (Silver).
    expect(plans()).toEqual(['reverse:1', 'post:2']);
    // The save answers both.
    expect(w.posted().map((one) => `${one.phase}:${String(one.round)}`)).toEqual(['reverse:1', 'post:2']);
    const after = await taken();
    expect(after[1]! - before[1]!).toBe(0);
    expect(after[2]! - before[2]!).toBe(1);

    // And back again: round 2 given back on Silver, round 3 posted on Gold.
    asked.length = 0;
    await w.update('members', id, { plan_id: 1 });
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:planned:1', 'reverse:2:planned:1', 'post:3:planned:1']);
    expect(plans()).toEqual(['reverse:2', 'post:1']);
  });

  it.skipIf(!available)('a change of a column the rule does not read posts nothing, and the same change without the word is refused as ever', async () => {
    const id = await member(1);
    asked.length = 0;
    await w.update('members', id, { note: 'seen' });
    expect(asked).toEqual([]);
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1']);

    const fixed = Number((await w.create('fixed_members', { plan_id: 1, qty: '1', status: 'on' }))['id']);
    expect(await refusal(w.update('fixed_members', fixed, { plan_id: 2 }))).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'mapped-changed', column: 'account_id' } });
    expect((await w.h.rows(`SELECT plan_id FROM fixed_members WHERE id = ${String(fixed)}`))[0]!['plan_id']).toBe(1);
  });

  it.skipIf(!available)('a move to a plan with no group only gives back; a move to one with a group again posts', async () => {
    const id = await member(1);
    await w.update('members', id, { plan_id: 3 });
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
    // A member with no group who joins one while their membership counts is posted at once.
    asked.length = 0;
    await w.update('members', id, { plan_id: 2 });
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1', 'post:2:planned:1']);
    expect(plans()).toEqual(['post:2']);
    // Made with no group at all, and given one later: posted then.
    const late = await member(3);
    expect(await w.receiptsOf('member', late)).toEqual([]);
    await w.update('members', late, { plan_id: 1 });
    expect(await w.receiptsOf('member', late)).toEqual(['post:1:planned:1']);
  });

  it.skipIf(!available)('a row that no longer stands where it posts is not posted again; one that stops in the same save gives back once, as it was', async () => {
    const id = await member(1);
    await w.update('members', id, { status: 'off' });
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
    asked.length = 0;
    await w.update('members', id, { plan_id: 2 });
    expect(await w.receiptsOf('member', id)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
    expect(plans()).toEqual([]);

    // Moved and stopped together: the round is given back on the plan it was posted on, and nothing is posted.
    const both = await member(1);
    asked.length = 0;
    await w.update('members', both, { plan_id: 2, status: 'off' });
    expect(await w.receiptsOf('member', both)).toEqual(['post:1:planned:1', 'reverse:1:planned:1']);
    expect(plans()).toEqual(['reverse:1']);
  });

  it.skipIf(!available)('a door of many refuses a change it would post again, and lets one through that has nothing standing', async () => {
    const id = await member(1);
    const rows = (values: Record<string, unknown>, at: number) => w.writes.beforeEach('update', w.target('members'), BULK as never, [{ match: { id: at }, values }], { capacity: 'unchecked' } as never);
    expect(await refusal(rows({ plan_id: 2, account_id: 2 }, id))).toMatchObject({ code: 'POSTING_REFUSED', details: { reason: 'one-at-a-time', posting: 'member' } });
    const idle = await member(1, 'draft');
    expect((await rows({ plan_id: 2, account_id: 2 }, idle)).map((row) => row.issues)).toEqual([null]);
  });
});

describe('the word is said only where it can be kept', () => {
  const table = { id: 't_lines', name: 'lines', primaryKey: ['id'], columns: ['id', 'order_id', 'account_id', 'qty', 'status'].map((name) => ({ name })) } as never;
  const model = { tables: [table, { id: 't_orders', name: 'orders', primaryKey: ['id'], columns: [{ name: 'id' }, { name: 'status' }] }], relations: [{ through: null, from: { tableId: 't_lines', columns: ['order_id'] }, to: { tableId: 't_orders', columns: ['id'] } }] } as never;
  const issue = (over: Record<string, unknown>) => postingsRuleIssue({ postings: [{ ...MEMBER, only: undefined, ...over }] }, table, model);

  it('a row\'s own posting with a post and a reverse may say it', () => {
    expect(issue({})).toBeNull();
  });
  it('a posting of lines, one that holds first, or one with no give-back may not', () => {
    expect(issue({ via: 'order_id' })).toMatch(/only a row's own posting/);
    expect(issue({ reserve: { on: { column: 'status', in: ['held'] } } })).toMatch(/holds first/);
    expect(issue({ reverse: undefined })).toMatch(/when it is given back/);
    expect(issue({ onChange: 'again' })).toMatch(/not spelled as Adminium stores them/);
  });
});
