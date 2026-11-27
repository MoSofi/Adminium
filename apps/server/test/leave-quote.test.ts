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
  skipped: { day: string; why: string; name?: string }[];
  balanceBefore: string | null;
  balanceAfter: string | null;
  shortBy: string | null;
  year: number | null;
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
