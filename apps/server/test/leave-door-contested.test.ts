// SPDX-License-Identifier: AGPL-3.0-only
/** Contested days: who sees whom, and in what order they are decided, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const NED = 7;
const DAYS = ['2026-12-14', '2026-12-15'];

interface Line {
  id: string;
  as: string;
  name: string;
  days: string[];
  fits: boolean;
  may: string[];
  updated_at: string;
  balanceAfter?: number;
  hadLastYear?: boolean;
}
interface Preview {
  days: { day: string; places: number; taken: number; left: number }[];
  rows: Line[];
  others: number;
  hrSeesMore?: true;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`contested days [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const ask = async (who: string, employee: number, over: Record<string, unknown> = {}) => {
      const reply = await w.ask(who, asking({ employee_id: employee, first_day: DAYS[0], last_day: DAYS[1], ...over }));
      expect(reply.statusCode, reply.body).toBe(201);
      return String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    };
    const preview = (who: string, days: string[] = DAYS, limitId = '1') => w.send(who, 'POST', door('/contested/preview'), { limitId, days });
    const read = async (who: string) => {
      const reply = await preview(who);
      expect(reply.statusCode, reply.body).toBe(200);
      return { raw: reply.body, data: (JSON.parse(reply.body) as { data: Preview }).data };
    };

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
      await w.rows(`INSERT INTO ${w.real('absence_limits')} (id, department_id, first_day, last_day, places, requests_close_on) VALUES (1, NULL, '2026-12-14', '2026-12-18', 1, '2026-11-30')`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
      await ask('ann', PERSON.ann);
      await ask('bob', PERSON.bob);
      await ask('ned', NED);
    });

    it('gives HR the whole side-by-side, with the fairness columns', async () => {
      const { data } = await read('hana');
      expect(data.rows.map((row) => row.name)).toEqual(['Ann', 'Bob', 'Ned']);
      expect(data.others).toBe(0);
      expect(data.hrSeesMore).toBeUndefined();
      expect(data.days).toEqual(DAYS.map((day) => ({ day, places: 1, taken: 0, left: 1 })));
      for (const row of data.rows) {
        expect(row.days).toEqual(DAYS);
        expect(row.balanceAfter).toEqual(expect.any(Number));
        expect(row.hadLastYear).toBe(false);
      }
    });

    it('gives a manager their own people, and says how many more are elsewhere', async () => {
      const max = (await read('max')).data;
      expect(max.rows.map((row) => row.name)).toEqual(['Ann', 'Bob']);
      expect(max.others).toBe(1);
      expect(max.hrSeesMore).toBe(true);
      expect(max.rows[0]).toMatchObject({ as: 'manager', may: ['approve', 'decline'], hadLastYear: false });
      const nia = (await read('nia')).data;
      expect(nia.rows.map((row) => row.name)).toEqual(['Ned']);
      expect(nia.others).toBe(2);
    });

    it('gives a cover names, days and fit, and no fairness columns', async () => {
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      await awayToday(w, PERSON.max, 'max');
      const { data, raw } = await read('nia');
      const ann = data.rows.find((row) => row.name === 'Ann')!;
      expect(Object.keys(ann).sort()).toEqual(['as', 'days', 'first_day', 'fits', 'id', 'last_day', 'may', 'name', 'status', 'step', 'units', 'updated_at']);
      expect(ann.as).toBe('cover');
      expect(data.hrSeesMore).toBe(true);
      expect(data.rows.find((row) => row.name === 'Ned')!.hadLastYear).toBe(false);
      expect(raw).not.toMatch(/annual|leave_type/);
    });

    it('says nothing at all to somebody who decides none of them', async () => {
      for (const who of ['ann', 'bob', 'ned', 'cora']) expect((await preview(who)).statusCode, who).toBe(404);
    });

    it('knows who had these days last year', async () => {
      await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.annual)}', '2025-12-15', 'am', 500, 1, 'approved', 'leave')`);
      const { data } = await read('max');
      expect(data.rows.find((row) => row.name === 'Ann')!.hadLastYear).toBe(true);
      expect(data.rows.find((row) => row.name === 'Bob')!.hadLastYear).toBe(false);
    });

    it('counts places in the limited types alone, and approved', async () => {
      await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind, request_id) VALUES ('4', '${w.ids['hana']!}', '${String(TYPE.parental)}', '2026-12-14', 'am', 500, 1, 'approved', 'leave', '9001'), ('5', '${w.ids['cora']!}', '${String(TYPE.annual)}', '2026-12-15', 'am', 500, 1, 'approved', 'leave', '9002')`);
      const { data } = await read('hana');
      expect(data.days).toEqual([{ day: '2026-12-14', places: 1, taken: 0, left: 1 }, { day: '2026-12-15', places: 1, taken: 1, left: 0 }]);
    });

    it('lists unpaid leave too, because a limit binds it', async () => {
      await ask('cora', 5, { leave_type_id: TYPE.unpaid });
      expect((await read('hana')).data.rows.map((row) => row.name)).toContain('Cora');
    });

    describe('apply', () => {
      /** What the screen read of each waiting request. */
      const seenNow = async () => Object.fromEntries((await read('hana')).data.rows.map((row) => [row.id, { status: 'pending', updated_at: row.updated_at }]));
      const apply = async (who: string, approve: string[], decline: string[], extra: Record<string, unknown> = {}) => {
        const all = await seenNow();
        const seen = Object.fromEntries(Object.entries(all).filter(([id]) => [...approve, ...decline].includes(id)));
        const reply = await w.send(who, 'POST', door('/contested/apply'), { approve, decline, seen, ...extra });
        return { reply, data: reply.statusCode === 200 ? (JSON.parse(reply.body) as { data: { approved: string[]; advanced: string[]; declined: string[]; skipped: string[]; notDone: string[]; stopped?: { id: string; code: string } } }).data : null };
      };
      const idOf = async (employee: number) => String((await w.rows(`SELECT id FROM ${w.real('leave_requests')} WHERE employee_id = ${String(employee)}`))[0]!['id']);
      const statusOf = async (id: string) => String((await w.rows(`SELECT status FROM ${w.real('leave_requests')} WHERE id = ${id}`))[0]!['status']);

      it('approves first, then declines', async () => {
        const [ann, bob] = [await idOf(PERSON.ann), await idOf(PERSON.bob)];
        const { data } = await apply('max', [ann], [bob]);
        expect(data).toEqual({ approved: [ann], advanced: [], declined: [bob], skipped: [], notDone: [] });
        expect([await statusOf(ann), await statusOf(bob)]).toEqual(['approved', 'declined']);
        expect((await read('hana')).data.days[0]).toMatchObject({ taken: 1, left: 0 });
      });

      it('stops at the first refusal, and declines nobody for a place not taken', async () => {
        const [ann, bob, ned] = [await idOf(PERSON.ann), await idOf(PERSON.bob), await idOf(NED)];
        const { data } = await apply('hana', [ann, bob], [ned], { note: 'Splitting the week' });
        expect(data).toMatchObject({ approved: [ann], declined: [], notDone: [ned], stopped: { id: bob, code: 'LEAVE_LIMIT' } });
        expect([await statusOf(ann), await statusOf(bob), await statusOf(ned)]).toEqual(['approved', 'pending', 'pending']);
      });

      it('is safe to repeat: a decided row is skipped', async () => {
        const [ann, bob] = [await idOf(PERSON.ann), await idOf(PERSON.bob)];
        const stale = await seenNow();
        const body = { approve: [ann], decline: [bob], seen: { [ann]: stale[ann], [bob]: stale[bob] } };
        expect((await w.send('max', 'POST', door('/contested/apply'), body)).statusCode).toBe(200);
        const again = JSON.parse((await w.send('max', 'POST', door('/contested/apply'), body)).body) as { data: unknown };
        expect(again.data).toEqual({ approved: [], advanced: [], declined: [], skipped: [ann, bob], notDone: [] });
        expect(Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('request_events')} WHERE request_id = '${ann}'`))[0]!['n'])).toBe(2);
      });

      it('holds the declines while an approval waits on its second step', async () => {
        await w.rows(`UPDATE ${w.real('leave_policies')} SET threshold_days = 1`);
        try {
          const [ann, bob] = [await idOf(PERSON.ann), await idOf(PERSON.bob)];
          const { data } = await apply('max', [ann], [bob]);
          expect(data).toEqual({ approved: [], advanced: [ann], declined: [], skipped: [], notDone: [bob] });
          expect(await statusOf(bob)).toBe('pending');
        } finally {
          await w.rows(`UPDATE ${w.real('leave_policies')} SET threshold_days = 5`);
        }
      });

      it('stops at a row that is not this person\'s, with nothing written', async () => {
        const [ann, ned] = [await idOf(PERSON.ann), await idOf(NED)];
        const { data } = await apply('max', [ned, ann], []);
        expect(data).toMatchObject({ approved: [], notDone: [ann], stopped: { id: ned, code: 'NOT_FOUND' } });
        expect([await statusOf(ned), await statusOf(ann)]).toEqual(['pending', 'pending']);
      });

      it('makes HR say why when stepping in', async () => {
        const ann = await idOf(PERSON.ann);
        const { data } = await apply('hana', [ann], []);
        expect(data).toMatchObject({ stopped: { id: ann, code: 'VALIDATION_FAILED' } });
        expect(await statusOf(ann)).toBe('pending');
      });

      it('refuses an empty list, a row twice, and a row with no sight of it', async () => {
        const ann = await idOf(PERSON.ann);
        expect((await apply('max', [], [])).reply.statusCode).toBe(422);
        expect((await apply('max', [ann], [ann])).reply.statusCode).toBe(422);
        expect((await w.send('max', 'POST', door('/contested/apply'), { approve: [ann], decline: [], seen: {} })).statusCode).toBe(422);
      });
    });

    it('refuses days outside the limit, and a limit that is not there', async () => {
      expect((await preview('hana', ['2026-12-21'])).statusCode).toBe(422);
      expect((await preview('hana', DAYS, '999')).statusCode).toBe(404);
    });
  });
}
