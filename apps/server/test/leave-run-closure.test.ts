// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COMPANY CLOSURE through the routes, on SQLite, Postgres and MySQL: the
 * calendar's company days come out of each person's annual leave on the slots
 * they would have worked; somebody short takes the rest from next year and is
 * told; HR leaves somebody out by not applying their line; undo hands the days
 * and the loan back. Never recorded as unpaid.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { LEGS, said } from './whole-server.helpers.js';
import { clearLeave, inPersonTransaction, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

const CLOSED = ['2026-12-29', '2026-12-30', '2026-12-31'];

interface Line {
  id: string;
  name: string;
  employee_id: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a company closure [${dialect}]`, () => {
    let w: LeaveWorld;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = async (): Promise<{ id: string; lines: Line[]; sampleSkipped: number }> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'closure', year: 2026 });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[]; sampleSkipped: number } }).data;
      return { id: data.run.id, lines: data.lines, sampleSkipped: data.sampleSkipped };
    };
    const apply = async (id: string, lines?: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), lines === undefined ? {} : { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string }[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string }[] } }).data;
    };
    const lineOf = (run: { lines: Line[] }, person: number): Line | undefined => run.lines.find((line) => line.employee_id === String(person));
    const closureDays = async (person: number) => (await w.rows(`SELECT day, part, units, state, live FROM ${w.real('leave_days')} WHERE employee_id = '${String(person)}' AND kind = 'closure' ORDER BY day, part`)).filter((row) => row['live'] !== null).map((row) => `${String(row['day']).slice(0, 10)}:${String(row['part'])}`);
    const lots = async (person: number) => (await w.rows(`SELECT source_year, amount, ${left} AS remaining, post_key FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`)).map((row) => ({ key: String(row['post_key']).split(':')[0], year: Number(row['source_year']), amount: Number(row['amount']), left: Number(row['remaining']) }));
    const advances = async (person: number) => (await w.rows(`SELECT out_units FROM ${w.real('leave_entries')} WHERE employee_id = '${String(person)}' AND kind = 'advance' AND out_units > 0`)).map((row) => Number(row['out_units']));
    const told = async () => (await w.rows(`SELECT employee_id FROM ${w.real('notices')} WHERE kind = 'adjusted' ORDER BY employee_id`)).map((row) => String(row['employee_id']));
    /** Bob with one day of 2026 left. */
    const bobShort = async () => {
      await inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      });
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 1000, ${left} = 1000 WHERE employee_id = '${String(PERSON.bob)}' AND source_year = 2026`);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      for (const [index, day] of CLOSED.entries()) await w.rows(`INSERT INTO ${w.real(refOf('days'))} (id, location_id, day, name, kind) VALUES (${String(100 + index)}, '1', '${day}', 'Closed for the holidays', 'company')`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('books the closed days each person would have worked, on the slots nothing else holds, and touches nothing on a preview', async () => {
      // Ann's slots on the 30th are already held (a day recorded before the closure was set).
      for (const part of ['am', 'pm']) await w.rows(`INSERT INTO ${w.real('leave_days')} (request_id, employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('9001', '${String(PERSON.ann)}', '${w.ids['ann']!}', '1', '2026-12-30', '${part}', 500, 1, 'approved', 'leave')`);
      const run = await preview();
      expect(run.lines.map((line) => line.name).sort()).toEqual(['Ann', 'Bob', 'Hana', 'Max']);
      expect(lineOf(run, PERSON.ann)!.figures).toMatchObject({ year: 2026, units: 2000, shortBy: 0, nextYear: null });
      expect(lineOf(run, PERSON.bob)!.figures).toMatchObject({ units: 3000, shortBy: 0 });
      expect(await closureDays(PERSON.bob)).toEqual([]);
      const done = await apply(run.id);
      expect(done.applied).toHaveLength(4);
      expect(await closureDays(PERSON.ann)).toEqual(['2026-12-29:am', '2026-12-29:pm', '2026-12-31:am', '2026-12-31:pm']);
      expect(await closureDays(PERSON.bob)).toHaveLength(6);
      expect(await told()).toEqual([String(PERSON.max), String(PERSON.ann), String(PERSON.bob), String(PERSON.hana)].sort());
      // Applied twice, nothing more.
      expect((await apply(run.id)).applied).toEqual([]);
      expect(await closureDays(PERSON.bob)).toHaveLength(6);
    });

    it('lends what somebody is short of from next year, and tells them', async () => {
      await bobShort();
      const run = await preview();
      const bob = lineOf(run, PERSON.bob)!;
      expect(bob.figures).toMatchObject({ units: 3000, shortBy: 2000, nextYear: 2027 });
      expect((await apply(run.id, [bob.id])).applied).toEqual([bob.id]);
      const held = await lots(PERSON.bob);
      expect(held.find((lot) => lot.key === 'advance')).toEqual({ key: 'advance', year: 2026, amount: 2000, left: 0 });
      expect(await advances(PERSON.bob)).toEqual([2000]);
      const next = held.filter((lot) => lot.key === 'grant' && lot.year === 2027);
      expect(next.reduce((sum, lot) => sum + lot.amount - lot.left, 0)).toBe(2000);
      // Nobody's 2026 is overdrawn and nothing is unpaid.
      expect(held.some((lot) => lot.key === 'overdraft' && lot.amount > 0)).toBe(false);
      expect(await told()).toEqual([String(PERSON.bob)]);
    });

    it('leaves somebody out whose line HR does not apply', async () => {
      const run = await preview();
      const others = run.lines.filter((line) => line.employee_id !== String(PERSON.hana)).map((line) => line.id);
      expect((await apply(run.id, others)).applied).toHaveLength(3);
      expect(await closureDays(PERSON.hana)).toEqual([]);
      expect(await told()).not.toContain(String(PERSON.hana));
    });

    it('is undone: the days and the loan back, as they were', async () => {
      await bobShort();
      const before = await lots(PERSON.bob);
      const run = await preview();
      const bob = lineOf(run, PERSON.bob)!;
      await apply(run.id, [bob.id]);
      const done = await undo(run.id, [bob.id]);
      expect(done.refused).toEqual([]);
      expect(await closureDays(PERSON.bob)).toEqual([]);
      expect(await advances(PERSON.bob)).toEqual([]);
      const after = await lots(PERSON.bob);
      expect(after.filter((lot) => lot.year === 2026)).toEqual(before.filter((lot) => lot.year === 2026));
      expect(after.filter((lot) => lot.year === 2027).every((lot) => lot.left === lot.amount)).toBe(true);
    });

    it('refuses a run with no year', async () => {
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'closure' }))).toBe('422 VALIDATION_FAILED');
    });

  });
}
