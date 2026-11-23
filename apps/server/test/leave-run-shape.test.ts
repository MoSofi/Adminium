// SPDX-License-Identifier: AGPL-3.0-only
/** The one shape of a leave run, with a kind made up here, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createPeriods, hashLine } from '../src/leave/periods/run.js';
import type { Periods, PlannedLine, RunKind } from '../src/leave/periods/types.js';
import { leaveAccounts } from '../src/leave/runtime.js';
import { LEGS } from './whole-server.helpers.js';
import { clearLeave, LEAVE_NOW, leaveTarget, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave run [${dialect}]`, () => {
    let w: LeaveWorld;
    let periods: Periods;
    let figure = 1000;
    let posted: string[] = [];
    let failFor: string | null = null;
    const planFor = (personId: string, value: number): PlannedLine => ({ personId, typeId: String(TYPE.annual), hash: { kind: 'test', person: personId, type: String(TYPE.annual), year: 2026, policyVersion: 1, termVersion: null, noticeId: null, carry: value, lapse: 0, held: 0, sources: [] }, figures: { value } });
    const kind: RunKind = {
      people: () => [String(PERSON.ann), String(PERSON.bob)],
      plan: (ctx) => Promise.resolve(ctx.person.id === String(PERSON.bob) && ctx.request.input?.['bobHasNothing'] === true ? [{ ...planFor(ctx.person.id, 0), empty: true }] : [planFor(ctx.person.id, figure)]),
      post: async (ctx, line) => {
        if (ctx.person.id === failFor) throw new Error('This person cannot be applied.');
        await ctx.kept.insert('notices', { employee_id: ctx.person.id, kind: 'recorded', reason: 'yours', post_key: `test-post:${ctx.person.id}:${String(line.figures['value'])}:${String(posted.length)}`, at: ctx.at });
        posted.push(ctx.person.id);
        return [];
      },
      undo: async (ctx) => {
        posted = posted.filter((one) => one !== ctx.person.id);
        return Promise.resolve([]);
      },
    };
    const asHr = async () => ({ ...(await leaveTarget(w, dialect)), userId: w.ids['hana']! });

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      periods = createPeriods({ accounts: (connection, id) => leaveAccounts(w.meta, connection, id), isSamplePerson: () => Promise.resolve(false), now: () => LEAVE_NOW, settleOn: () => () => Promise.resolve() }, { test: kind });
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
      figure = 1000;
      posted = [];
      failFor = null;
    });

    it('previews to a run and its lines, and touches nobody\'s leave', async () => {
      const { target, rule, userId } = await asHr();
      const { run, lines, nextCursor } = await periods.preview(target, rule, userId, { kind: 'test', year: 2026 });
      expect(run).toMatchObject({ kind: 'test', year: 2026, state: 'previewed', counts: { previewed: 2 } });
      expect(lines.map((line) => line.name)).toEqual(['Ann', 'Bob']);
      expect(lines[0]).toMatchObject({ outcome: 'previewed', figures: { value: 1000 } });
      expect(lines[0]!.figures['request']).toBeUndefined();
      expect(nextCursor).toBeNull();
      expect(posted).toEqual([]);
      expect(await w.rows(`SELECT id FROM ${w.real('notices')}`)).toEqual([]);
    });

    it('stores the hash of the line\'s result and rules', async () => {
      const { target, rule, userId } = await asHr();
      await periods.preview(target, rule, userId, { kind: 'test', year: 2026 });
      const [row] = await w.rows(`SELECT hash FROM ${w.real('period_run_lines')} WHERE employee_id = '${String(PERSON.ann)}'`);
      expect(row!['hash']).toBe(hashLine(planFor(String(PERSON.ann), 1000).hash));
    });

    it('is HR\'s alone: to anyone else it is not there', async () => {
      const { target, rule } = await asHr();
      await expect(periods.preview(target, rule, w.ids['max']!, { kind: 'test' })).rejects.toMatchObject({ statusCode: 404 });
      const { run } = await periods.preview(target, rule, w.ids['hana']!, { kind: 'test' });
      await expect(periods.read(target, rule, w.ids['ann']!, run.id, {})).rejects.toMatchObject({ statusCode: 404 });
    });

    it('refuses a kind it does not know', async () => {
      const { target, rule, userId } = await asHr();
      await expect(periods.preview(target, rule, userId, { kind: 'nonsense' })).rejects.toMatchObject({ statusCode: 422 });
    });
  });
}
