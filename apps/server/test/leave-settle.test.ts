// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A LOT SAYS IS WHAT ITS ROWS ADD UP TO, on SQLite, Postgres and MySQL:
 * `used`, `moved` and `left` equal a recount, a shortfall nobody may refuse
 * sits on an overdraft lot of exactly that size, and a second replay writes
 * nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../src/connections/manager.js';
import { settleChain } from '../src/crud/write-service.js';
import type { WriteTarget } from '../src/crud/write-context.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { applyReplay, type ApplyContext } from '../src/leave/apply.js';
import { readSetup } from '../src/leave/facts.js';
import { keptRows } from '../src/leave/rows.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, LEAVE_NOW, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a lot's figures [${dialect}]`, () => {
    let w: LeaveWorld;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const lotsOf = async (person: number) => w.rows(`SELECT id, amount, used, moved, ${left} AS remaining, post_key FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`);
    const recount = async (person: number) => {
      for (const lot of await lotsOf(person)) {
        const charged = await w.rows(`SELECT COALESCE(SUM(units), 0) AS n FROM ${w.real('leave_day_lots')} WHERE lot_id = ${String(lot['id'])}`);
        const moved = await w.rows(`SELECT COALESCE(SUM(out_units), 0) AS n FROM ${w.real('leave_entries')} WHERE lot_id = ${String(lot['id'])}`);
        expect(Number(lot['used']), String(lot['post_key'])).toBe(Number(charged[0]!['n']));
        expect(Number(lot['moved']), String(lot['post_key'])).toBe(Number(moved[0]!['n']));
        expect(Number(lot['remaining']), String(lot['post_key'])).toBe(Number(lot['amount']) - Number(lot['moved']) - Number(lot['used']));
      }
    };
    /** Run the replay as the save does, in one transaction. */
    const replay = async (person: number, mode: 'judge' | 'absorb') => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const rule = view.table(w.t('leave_requests')).table!.leave!;
      const { db } = await w.manager.data(w.connectionId);
      return (db as unknown as Kysely<SourceDatabase>).transaction().execute(async (trx) => {
        const setup = await readSetup(trx, rule, LEAVE_NOW);
        const ctx: ApplyContext = {
          target: { connectionId: w.connectionId, view, table: view.table(w.t('leave_requests')), db: trx, dialect } as unknown as WriteTarget,
          rule,
          kept: keptRows(trx, view, rule, dialect),
          setup,
          personId: String(person),
          userId: setup.people.get(String(person))!.userId,
          type: setup.types.get(String(TYPE.annual))!,
          policy: null,
          today: '2026-11-17',
          at: new Date(LEAVE_NOW).toISOString(),
          settle: (starts) => settleChain(trx, dialect, starts, async () => null, { cap: 'strict' }),
        };
        return applyReplay(ctx, { mode });
      });
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      for (const [first, last] of [['2026-12-07', '2026-12-09'], ['2026-12-14', '2026-12-14']] as const) {
        const reply = await w.ask('ann', asking({ first_day: first, last_day: last }));
        expect(reply.statusCode, reply.body).toBe(201);
      }
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('equal a recount from the charges and the entries', async () => {
      await recount(PERSON.ann);
      expect((await lotsOf(PERSON.ann)).map((lot) => Number(lot['used']))).toEqual([4000]);
    });

    it('a second replay changes nothing', async () => {
      const before = JSON.stringify([await lotsOf(PERSON.ann), await w.rows(`SELECT * FROM ${w.real('leave_day_lots')} ORDER BY id`)]);
      const out = await replay(PERSON.ann, 'absorb');
      expect(out.overdraft).toEqual([]);
      expect(JSON.stringify([await lotsOf(PERSON.ann), await w.rows(`SELECT * FROM ${w.real('leave_day_lots')} ORDER BY id`)])).toBe(before);
    });

    it('puts what nobody may refuse on an overdraft lot of exactly that size, and takes it off again', async () => {
      // 22 more full days recorded directly, past what is left (21).
      const bound = (day: string) => `('${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.annual)}', '${day}', 'am', 1000, 1, 'approved', 'leave')`;
      const days = Array.from({ length: 22 }, (_, i) => `2026-0${String(1 + Math.floor(i / 20))}-${String((i % 20) + 5).padStart(2, '0')}`);
      await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ${days.map(bound).join(', ')}`);
      const out = await replay(PERSON.ann, 'absorb');
      expect(out.overdraft.map((one) => [one.year, one.units])).toEqual([[2026, 1000]]);
      const overdraft = (await lotsOf(PERSON.ann)).find((lot) => String(lot['post_key']).startsWith('overdraft:'))!;
      expect([Number(overdraft['amount']), Number(overdraft['used']), Number(overdraft['remaining'])]).toEqual([1000, 1000, 0]);
      await recount(PERSON.ann);
      // One of those days is gone: the overdraft goes with it.
      const gone = (await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE day = '2026-01-05'`)).map((row) => `'${String(row['id'])}'`);
      await w.rows(`DELETE FROM ${w.real('leave_day_lots')} WHERE day_id IN (${gone.join(', ')})`);
      await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE day = '2026-01-05'`);
      const after = await replay(PERSON.ann, 'absorb');
      expect(after.overdraft).toEqual([]);
      const emptied = (await lotsOf(PERSON.ann)).find((lot) => String(lot['post_key']).startsWith('overdraft:'))!;
      expect([Number(emptied['amount']), Number(emptied['used']), Number(emptied['remaining'])]).toEqual([0, 0, 0]);
      await recount(PERSON.ann);
    });
  });
}
