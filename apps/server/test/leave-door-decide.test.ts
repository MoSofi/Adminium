// SPDX-License-Identifier: AGPL-3.0-only
/** `decide` on the real write path, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Made {
  id: string;
  updated_at: string;
  status: string;
  step: number | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`deciding a request [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const dataOf = (reply: Reply) => (JSON.parse(reply.body) as { data: Made }).data;
    const make = async (over: Record<string, unknown> = {}, who = 'ann'): Promise<Made> => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      const made = dataOf(reply);
      return { ...made, id: String(made.id) };
    };
    const decide = (who: string, row: Made, to: 'approved' | 'declined', note?: string) => w.send(who, 'POST', door(`/${row.id}/decide`), { to, ...(note === undefined ? {} : { note }), seen: { status: row.status, updated_at: row.updated_at } });
    const days = async (id: string) => (await w.rows(`SELECT state, live FROM ${w.real('leave_days')} WHERE request_id = '${id}' ORDER BY id`)).map((row) => `${String(row['state'])}:${row['live'] === null ? 'dead' : 'live'}`);
    const events = async (id: string) => (await w.rows(`SELECT kind, as_role, to_state FROM ${w.real('request_events')} WHERE request_id = '${id}' ORDER BY id`)).map((row) => `${String(row['kind'])}/${String(row['as_role'])}/${String(row['to_state'])}`);
    const notices = async (id: string, kind: string) => (await w.rows(`SELECT employee_id FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = '${kind}'`)).map((row) => Number(row['employee_id']));
    const stored = async (id: string) => (await w.rows(`SELECT status, step, units, units_frozen FROM ${w.real('leave_requests')} WHERE id = ${id}`))[0]!;
    const charged = async () => Number((await w.rows(`SELECT COALESCE(SUM(units), 0) AS n FROM ${w.real('leave_day_lots')}`))[0]!['n']);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect, undefined, [{ id: 8, who: 'hal', manager: null, roles: ['staff', 'hr'] }]);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('approves: the days settle, the count freezes, and the person is told', async () => {
      const row = await make();
      const reply = await decide('max', row, 'approved');
      expect(said(reply), reply.body).toBe('ok');
      expect(dataOf(reply)).toMatchObject({ status: 'approved', step: null });
      expect(await stored(row.id)).toMatchObject({ status: 'approved', step: null, units: 3000, units_frozen: 3000 });
      expect(new Set(await days(row.id))).toEqual(new Set(['approved:live']));
      expect(await charged()).toBe(3000);
      expect(await events(row.id)).toEqual(['asked/person/pending', 'approved/manager/approved']);
      expect(await notices(row.id, 'decided')).toEqual([PERSON.ann]);
    });

    it('declines: the days and the balance come back', async () => {
      const row = await make();
      expect(said(await decide('max', row, 'declined', 'Too busy'))).toBe('ok');
      expect(await stored(row.id)).toMatchObject({ status: 'declined', step: null });
      expect(new Set(await days(row.id))).toEqual(new Set(['declined:dead']));
      expect(await charged()).toBe(0);
      expect(await notices(row.id, 'decided')).toEqual([PERSON.ann]);
    });

    it('is nobody\'s to decide for themselves', async () => {
      const row = await make();
      expect(said(await decide('ann', row, 'approved'))).toBe('403 LEAVE_NOT_DECIDER');
      expect(await stored(row.id)).toMatchObject({ status: 'pending' });
    });

    it('is not there for somebody with no part in it', async () => {
      const row = await make();
      expect(said(await decide('bob', row, 'approved'))).toBe('404 NOT_FOUND');
      expect(said(await decide('ned', row, 'approved'))).toBe('404 NOT_FOUND');
      expect(await events(row.id)).toEqual(['asked/person/pending']);
    });

    it('does not tell somebody with no part in it that the row moved', async () => {
      const row = await make();
      expect(said(await decide('max', row, 'approved'))).toBe('ok');
      expect(said(await decide('bob', row, 'declined'))).toBe('404 NOT_FOUND');
      expect(said(await w.send('bob', 'POST', door(`/${row.id}/cancel`), { seen: { status: 'pending', updated_at: row.updated_at } }))).toBe('404 NOT_FOUND');
      expect(said(await decide('max', row, 'declined'))).toBe('409 LEAVE_MOVED');
    });

    it('goes to a cover while the manager is away, and to nobody once the cover ends', async () => {
      const row = await make();
      await awayToday(w, PERSON.max, 'max');
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-01', '2026-11-16')`);
      expect(said(await decide('nia', row, 'approved'))).toBe('404 NOT_FOUND');
      await w.rows(`UPDATE ${w.real('covers')} SET to_day = '2026-11-20'`);
      expect(said(await decide('nia', row, 'approved'))).toBe('ok');
      expect(await events(row.id)).toEqual(['asked/person/pending', 'approved/cover/approved']);
    });

    it('gives a second decider 409 and writes nothing', async () => {
      const row = await make();
      await awayToday(w, PERSON.max, 'max');
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      expect(said(await decide('nia', row, 'approved'))).toBe('ok');
      expect(said(await decide('nia', row, 'declined'))).toBe('409 LEAVE_MOVED');
      expect(await stored(row.id)).toMatchObject({ status: 'approved' });
      expect(await events(row.id)).toHaveLength(2);
    });

    it('lets one of two sent together through', async () => {
      const row = await make();
      const replies = await Promise.all([decide('max', row, 'approved'), decide('max', row, 'declined')]);
      expect(replies.map((one) => one.statusCode).sort()).toEqual([200, 409]);
      expect(await events(row.id)).toHaveLength(2);
    });

    it('counts again: a holiday added since takes its day back', async () => {
      const row = await make();
      await w.rows(`INSERT INTO ${w.real('days')} (id, location_id, day, name, kind) VALUES (900, '1', '2026-12-08', 'A new holiday', 'holiday')`);
      try {
        expect(said(await decide('max', row, 'approved'))).toBe('ok');
        expect(await stored(row.id)).toMatchObject({ units: 2000, units_frozen: 2000 });
        expect(await charged()).toBe(2000);
      } finally {
        await w.rows(`DELETE FROM ${w.real('days')} WHERE id = 900`);
      }
    });

    it('takes the move back when the leave no longer fits', async () => {
      const row = await make();
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 1000`);
      expect(said(await decide('max', row, 'approved'))).toBe('422 LEAVE_SHORT');
      expect(await stored(row.id)).toMatchObject({ status: 'pending', units_frozen: null });
      expect(new Set(await days(row.id))).toEqual(new Set(['pending:live']));
      expect(await events(row.id)).toEqual(['asked/person/pending']);
    });

    it('leaves a day sickness took displaced, and still charging', async () => {
      const row = await make({ first_day: '2026-11-16', last_day: '2026-11-18' });
      const sick = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-decide-sick-0001' });
      expect(sick.statusCode, sick.body).toBe(201);
      const held = (await w.rows(`SELECT updated_at FROM ${w.real('leave_requests')} WHERE id = ${row.id}`))[0]!;
      expect(said(await decide('max', { ...row, updated_at: new Date(String(held['updated_at'])).toISOString() }, 'approved'))).toBe('ok');
      const states = await days(row.id);
      expect(states.filter((one) => one === 'displaced:dead')).toHaveLength(2);
      expect(states.filter((one) => one === 'approved:live')).toHaveLength(4);
      expect(await charged()).toBe(3000);
    });

    describe('two steps', () => {
      /** Six working days: over the policy's five. */
      const long = { first_day: '2026-12-07', last_day: '2026-12-14' };
      const suspended = async (people: string[], body: () => Promise<void>) => {
        const set = (status: string) => w.meta.db.updateTable('adminium_users').set({ status } as never).where('id', 'in', people.map((one) => w.ids[one]!)).execute();
        await set('suspended');
        try {
          await body();
        } finally {
          await set('active');
        }
      };

      it('waits for HR after the manager, holding its days, and only then is approved', async () => {
        const row = await make(long);
        const first = await decide('max', row, 'approved');
        expect(said(first), first.body).toBe('ok');
        expect(dataOf(first)).toMatchObject({ status: 'pending', step: 2 });
        expect(await stored(row.id)).toMatchObject({ status: 'pending', step: 2, units_frozen: null });
        expect(new Set(await days(row.id))).toEqual(new Set(['pending:live']));
        expect((await notices(row.id, 'step')).sort()).toEqual([4, 8]);
        expect(await notices(row.id, 'decided')).toEqual([]);
        const second = await decide('hana', dataOf(first), 'approved');
        expect(said(second), second.body).toBe('ok');
        expect(await stored(row.id)).toMatchObject({ status: 'approved', step: null, units: 6000, units_frozen: 6000 });
        expect(await events(row.id)).toEqual(['asked/person/pending', 'step-approved/manager/pending', 'approved/hr/approved']);
        expect(await notices(row.id, 'decided')).toEqual([PERSON.ann]);
      });

      it('holds whoever read the first step to it, even in the same second', async () => {
        const row = await make(long);
        expect(said(await decide('max', row, 'approved'))).toBe('ok');
        expect(said(await decide('hana', row, 'approved'))).toBe('409 LEAVE_MOVED');
        expect(await stored(row.id)).toMatchObject({ status: 'pending', step: 2 });
      });

      it('never lets the first signer sign the second step, even as HR', async () => {
        const row = await make(long);
        const first = dataOf(await decide('hana', row, 'approved', 'Max is out'));
        expect(first).toMatchObject({ status: 'pending', step: 2 });
        expect(said(await decide('hana', first, 'approved', 'Again'))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await decide('max', first, 'approved'))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await decide('hal', first, 'approved'))).toBe('ok');
      });

      it('a sole HR who signs first does not strand it: one step, as both', async () => {
        await suspended(['hal'], async () => {
          const row = await make(long);
          expect(said(await decide('hana', row, 'approved', 'Max is out'))).toBe('ok');
          expect(await stored(row.id)).toMatchObject({ status: 'approved', step: null });
          const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${row.id}' AND kind = 'approved'`);
          expect(JSON.stringify(event!['data'])).toContain('as-both');
        });
      });

      it('a manager who is also HR signs once, as both', async () => {
        await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 4 WHERE id = 2`);
        try {
          const row = await make(long);
          expect(said(await decide('hana', row, 'approved'))).toBe('ok');
          expect(await stored(row.id)).toMatchObject({ status: 'approved' });
          expect(await events(row.id)).toEqual(['asked/person/pending', 'approved/manager/approved']);
        } finally {
          await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 1 WHERE id = 2`);
        }
      });

      it('with no HR at all goes to the next person up', async () => {
        await suspended(['hana', 'hal'], async () => {
          const row = await make(long);
          const first = dataOf(await decide('max', row, 'approved'));
          expect(first).toMatchObject({ status: 'pending', step: 2 });
          expect(await notices(row.id, 'step')).toEqual([5]);
          expect(said(await decide('cora', first, 'approved'))).toBe('ok');
          expect(await events(row.id)).toEqual(['asked/person/pending', 'step-approved/manager/pending', 'approved/next-up/approved']);
        });
      });

      it('with nobody left to sign is one step, and says so', async () => {
        await suspended(['hana', 'hal', 'cora', 'nia'], async () => {
          const row = await make(long);
          expect(said(await decide('max', row, 'approved'))).toBe('ok');
          expect(await stored(row.id)).toMatchObject({ status: 'approved' });
          const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${row.id}' AND kind = 'approved'`);
          expect(JSON.stringify(event!['data'])).toContain('no-second-signer');
        });
      });

      it('takes one step when a new holiday brings it under the line', async () => {
        const row = await make(long);
        await w.rows(`INSERT INTO ${w.real('days')} (id, location_id, day, name, kind) VALUES (901, '1', '2026-12-08', 'A new holiday', 'holiday')`);
        try {
          expect(said(await decide('max', row, 'approved'))).toBe('ok');
          expect(await stored(row.id)).toMatchObject({ status: 'approved', units: 5000 });
        } finally {
          await w.rows(`DELETE FROM ${w.real('days')} WHERE id = 901`);
        }
      });

      it('declined at the second step gives everything back', async () => {
        const row = await make(long);
        const first = dataOf(await decide('max', row, 'approved'));
        expect(said(await decide('hana', first, 'declined'))).toBe('ok');
        expect(await stored(row.id)).toMatchObject({ status: 'declined', step: null });
        expect(await charged()).toBe(0);
      });
    });

    it('lets HR step in only with a reason', async () => {
      const row = await make();
      expect(said(await decide('hana', row, 'approved'))).toBe('422 VALIDATION_FAILED');
      expect(await stored(row.id)).toMatchObject({ status: 'pending' });
      expect(said(await decide('hana', row, 'approved', 'Max is unreachable'))).toBe('ok');
      expect(await events(row.id)).toEqual(['asked/person/pending', 'approved/hr/approved']);
    });

    it('never tells the cover a type', async () => {
      const row = await make({ leave_type_id: TYPE.unpaid });
      await awayToday(w, PERSON.max, 'max');
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      const reply = await decide('nia', row, 'approved');
      expect(said(reply), reply.body).toBe('ok');
      expect(reply.body).not.toMatch(/unpaid|leave_type|balance/);
    });
  });
}
