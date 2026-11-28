// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DRY-RUN OF A LEAVE REQUEST, on SQLite, Postgres and MySQL: what the form
 * shows while a person picks days. It writes nothing and waits on nothing, and
 * a refusal comes back as data, naming nobody else who is away.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { withNamedLocks } from '../src/crud/capacity/locks.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import { personLock } from '../src/leave/locks.js';
import { LEGS } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Quote {
  days: string;
  skipped: { day: string; why: string; name?: string; inAllowance?: true }[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
  years: { year: number; days: string; before: string | null; after: string | null }[];
  deciders: ({ step: number; userId: string; name: string } | { step: number; role: string })[];
  startsAs: string | null;
  refusal: { code: string; message: string; details?: Record<string, unknown> } | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave quote [${dialect}]`, () => {
    let w: LeaveWorld;
    const url = () => `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}/dry-run`;
    const quote = async (values: Record<string, unknown>, who = 'ann'): Promise<Quote> => {
      const reply = await w.send(who, 'POST', url(), { values });
      expect(reply.statusCode, reply.body).toBe(200);
      const body = JSON.parse(reply.body) as { data: unknown; leave: Quote };
      expect(body.data).toBeNull();
      return body.leave;
    };
    const written = async () => {
      const out: number[] = [];
      for (const ref of ['leave_requests', 'leave_days', 'leave_day_lots', 'leave_lots', 'leave_entries', 'leave_balances', 'request_events', 'notices']) out.push(Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n']));
      return out;
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('shows the days, what is skipped, the balance either side and who decides, with nothing written', async () => {
      const before = await written();
      const out = await quote(asking({ first_day: '2026-12-24', last_day: '2026-12-29' }));
      expect(out).toMatchObject({ days: '3', balanceBefore: '25', balanceAfter: '22', shortBy: null, year: 2026, refusal: null });
      expect(out.skipped).toEqual([
        { day: '2026-12-25', why: 'holiday', name: 'Christmas Day' },
        { day: '2026-12-26', why: 'weekend' },
        { day: '2026-12-27', why: 'weekend' },
      ]);
      expect(out.deciders).toEqual([{ step: 1, userId: w.ids['max'], name: 'Max' }]);
      expect(out.startsAs).toBe('pending');
      expect(await written()).toEqual(before);
    });

    it('names a second step by its role, past the policy\'s threshold', async () => {
      const out = await quote(asking({ first_day: '2026-12-07', last_day: '2026-12-14' }));
      expect(out.days).toBe('6');
      expect(out.deciders).toEqual([{ step: 1, userId: w.ids['max'], name: 'Max' }, { step: 2, role: 'hr' }]);
    });

    it('says the state a save would start it in', async () => {
      await w.rows(`UPDATE ${w.real('leave_types')} SET needs_approval = 0 WHERE id = ${String(TYPE.unpaid)}`);
      try {
        expect(await quote(asking({ leave_type_id: TYPE.unpaid, first_day: '2026-12-07', last_day: '2026-12-07' }))).toMatchObject({ startsAs: 'approved', deciders: [] });
      } finally {
        await w.rows(`UPDATE ${w.real('leave_types')} SET needs_approval = 1 WHERE id = ${String(TYPE.unpaid)}`);
      }
      expect((await quote(asking({ leave_type_id: TYPE.sick, first_day: '2026-11-17', last_day: '2026-11-17' }))).startsAs).toBe('reported');
      expect((await quote(asking({ first_day: '2026-01-05', last_day: '2026-03-27' }))).startsAs).toBeNull();
    });

    it('says when nobody can decide it, rather than naming nobody', async () => {
      const set = (status: string) => w.meta.db.updateTable('adminium_users').set({ status } as never).where('id', 'in', [w.ids['max']!, w.ids['hana']!]).execute();
      await set('suspended');
      try {
        expect(await quote(asking({ first_day: '2026-12-07', last_day: '2026-12-07' }))).toMatchObject({ startsAs: 'undecidable', deciders: [] });
      } finally {
        await set('active');
      }
    });

    it('answers each leave year it touches, the first one\'s as before', async () => {
      const out = await quote(asking({ first_day: '2026-12-28', last_day: '2027-01-05' }));
      expect(out).toMatchObject({ days: '7', year: 2026, balanceBefore: '25', balanceAfter: '21' });
      expect(out.years).toEqual([
        { year: 2026, days: '4', before: '25', after: '21' },
        { year: 2027, days: '3', before: '25', after: '22' },
      ]);
      expect((await quote(asking({ first_day: '2026-12-07', last_day: '2026-12-08' }))).years).toEqual([{ year: 2026, days: '2', before: '25', after: '23' }]);
    });

    it('marks a public holiday already inside a part-timer\'s allowance, and nobody else\'s', async () => {
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 600 WHERE employee_id = ${String(PERSON.bob)}`);
      try {
        const bob = await quote(asking({ employee_id: PERSON.bob, first_day: '2026-12-24', last_day: '2026-12-28' }), 'bob');
        expect(bob.skipped.find((one) => one.day === '2026-12-25')).toEqual({ day: '2026-12-25', why: 'holiday', name: 'Christmas Day', inAllowance: true });
        expect(bob.skipped.filter((one) => one.inAllowance === true)).toHaveLength(1);
        // Asked alone, nothing is booked, and the form can still say why.
        const alone = await quote(asking({ employee_id: PERSON.bob, first_day: '2026-12-25', last_day: '2026-12-25' }), 'bob');
        expect(alone.refusal?.code).toBe('LEAVE_NOTHING_TO_BOOK');
        expect(alone.skipped).toEqual([{ day: '2026-12-25', why: 'holiday', name: 'Christmas Day', inAllowance: true }]);
        const ann = await quote(asking({ first_day: '2026-12-24', last_day: '2026-12-28' }));
        expect(ann.skipped.find((one) => one.day === '2026-12-25')).toEqual({ day: '2026-12-25', why: 'holiday', name: 'Christmas Day' });
        const unpaid = await quote(asking({ employee_id: PERSON.bob, leave_type_id: TYPE.unpaid, first_day: '2026-12-24', last_day: '2026-12-28' }), 'bob');
        expect(unpaid.skipped.some((one) => one.inAllowance === true)).toBe(false);
      } finally {
        await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 1000 WHERE employee_id = ${String(PERSON.bob)}`);
      }
    });

    it('answers for a year nobody has opened, and does not open it', async () => {
      const before = await written();
      const out = await quote(asking({ first_day: '2027-02-01', last_day: '2027-02-02' }));
      expect(out).toMatchObject({ balanceBefore: '25', balanceAfter: '23', year: 2027 });
      expect(await written()).toEqual(before);
    });

    it('gives a refusal as data, with the figure', async () => {
      const short = await quote(asking({ first_day: '2026-01-05', last_day: '2026-03-27' }));
      expect(short.refusal?.code).toBe('LEAVE_SHORT');
      expect(short).toMatchObject({ days: '60', shortBy: '35', balanceBefore: '25', balanceAfter: null });
      // Short of days, it still says who would have decided.
      expect(short.deciders).toEqual([{ step: 1, userId: w.ids['max'], name: 'Max' }, { step: 2, role: 'hr' }]);
      expect((await quote(asking({ first_day: '2026-12-25', last_day: '2026-12-25' }))).refusal?.code).toBe('LEAVE_NOTHING_TO_BOOK');
      expect((await quote(asking({ first_day: '2028-01-05', last_day: '2028-01-05' }))).refusal?.code).toBe('LEAVE_CALENDAR_UNCONFIRMED');
    });

    it('tells a form half filled in what is missing', async () => {
      const out = await quote({ employee_id: PERSON.ann, leave_type_id: TYPE.annual, first_day: '2026-12-07' });
      expect(out.refusal?.code).toBe('VALIDATION_FAILED');
    });

    it('says a limit is full without saying who took the places', async () => {
      await w.rows(`INSERT INTO ${w.real('absence_limits')} (id, department_id, first_day, last_day, places, requests_close_on) VALUES (1, '10', '2026-12-21', '2026-12-23', 1, '2026-11-01')`);
      await w.rows(`INSERT INTO ${w.real('leave_days')} (employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(PERSON.bob)}', '${w.ids['bob']!}', '${String(TYPE.annual)}', '2026-12-22', 'am', 500, 1, 'approved', 'leave')`);
      const out = await quote(asking({ first_day: '2026-12-22', last_day: '2026-12-22' }));
      expect(out.refusal?.code).toBe('LEAVE_LIMIT');
      expect(out.refusal?.details).toEqual({ day: '2026-12-22' });
      expect(JSON.stringify(out)).not.toContain(w.ids['bob']!);
    });

    describe('a change of approved leave', () => {
      const approved = async (first: string, last: string, who: 'ann' | 'bob' = 'ann') => {
        const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last }));
        expect(reply.statusCode, reply.body).toBe(201);
        const id = String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
        await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
        return id;
      };
      const changing = async (id: string, values: Record<string, unknown>, who = 'ann') => {
        const reply = await w.send(who, 'POST', url(), { values: asking(values), changing: id });
        return { status: reply.statusCode, leave: (JSON.parse(reply.body) as { leave?: Quote }).leave };
      };
      const gone = async (id: string) => {
        await w.rows(`UPDATE ${w.real('leave_days')} SET live = NULL, state = 'cancelled' WHERE request_id = '${id}'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'cancelled' WHERE id = ${id}`);
      };

      it('judges the new days with the request\'s own released, as the change would be', async () => {
        const id = await approved('2027-03-01', '2027-03-03');
        const before = await written();
        // Overlapping its own days: a plain quote is refused, the change is not.
        expect((await quote(asking({ first_day: '2027-03-02', last_day: '2027-03-05' }))).refusal?.code).toBe('LEAVE_OVERLAP');
        const { status, leave } = await changing(id, { first_day: '2027-03-02', last_day: '2027-03-05' });
        expect(status).toBe(200);
        expect(leave).toMatchObject({ days: '4', balanceBefore: '22', balanceAfter: '21', refusal: null, startsAs: 'pending', deciders: [{ step: 1, userId: w.ids['max'], name: 'Max' }] });
        expect(leave?.years).toEqual([{ year: 2027, days: '4', before: '22', after: '21' }]);
        expect(await written()).toEqual(before);
        await gone(id);
      });

      it('says when the new days no longer fit, and who would decide', async () => {
        const id = await approved('2027-04-05', '2027-04-06');
        const { leave } = await changing(id, { first_day: '2027-04-05', last_day: '2027-06-30' });
        expect(leave?.refusal?.code).toBe('LEAVE_SHORT');
        expect(leave?.deciders).toEqual([{ step: 1, userId: w.ids['max'], name: 'Max' }]);
        await gone(id);
      });

      it('refuses what change/ask refuses, as data', async () => {
        const id = await approved('2027-05-03', '2027-05-04');
        expect((await changing(id, { first_day: '2027-05-03', last_day: '2027-05-04' })).leave?.refusal).toMatchObject({ code: 'VALIDATION_FAILED', details: { fields: { first_day: { code: 'unchanged' } } } });
        await w.rows(`UPDATE ${w.real('leave_requests')} SET proposal_first_day = '2027-05-10', proposal_last_day = '2027-05-10' WHERE id = ${id}`);
        expect((await changing(id, { first_day: '2027-05-11', last_day: '2027-05-11' })).leave?.refusal?.code).toBe('LEAVE_MOVED');
        await gone(id);
        expect((await changing(id, { first_day: '2027-05-11', last_day: '2027-05-11' })).leave?.refusal?.code).toBe('LEAVE_MOVED');
      });

      it('is the person\'s own request alone; anybody else\'s is not there', async () => {
        const id = await approved('2027-06-07', '2027-06-08', 'bob');
        expect((await changing(id, { employee_id: PERSON.ann, first_day: '2027-06-09', last_day: '2027-06-09' })).status).toBe(404);
        expect((await changing('999999', { first_day: '2027-06-09', last_day: '2027-06-09' })).status).toBe(404);
        // The request's own person and type stand, whatever was sent.
        const own = await changing(id, { employee_id: PERSON.bob, leave_type_id: TYPE.unpaid, first_day: '2027-06-09', last_day: '2027-06-09' }, 'bob');
        expect(own.status).toBe(200);
        expect(own.leave).toMatchObject({ days: '1', refusal: null, balanceBefore: '23', balanceAfter: '24' });
        await gone(id);
      });
    });

    it('quotes a person\'s own leave only', async () => {
      const reply = await w.send('bob', 'POST', url(), { values: asking() });
      expect(reply.statusCode, reply.body).toBe(403);
    });

    it.skipIf(dialect === 'sqlite')('answers while a save holds the person\'s lock', async () => {
      const view = await loadSnapshotView(w.meta, w.connectionId);
      const { db } = await w.manager.data(w.connectionId);
      const target = { connectionId: w.connectionId, view, table: view.table(w.t('leave_requests')), db, dialect } as never;
      const answered = await withNamedLocks(target, [personLock(w.connectionId, PERSON.ann)], async () => quote(asking({ first_day: '2026-12-07', last_day: '2026-12-07' })));
      expect(answered.days).toBe('1');
    });
  });
}
