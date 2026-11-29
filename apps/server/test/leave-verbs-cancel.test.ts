// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TAKING LEAVE BACK, on SQLite, Postgres and MySQL: the person's cancel before
 * approval, and a decider's or HR's withdrawal after it. The days return, the
 * figures follow, and who may do it is judged under the lock.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

interface Card {
  id: string;
  status: string;
  updated_at: string | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`leave taken back [${dialect}]`, () => {
    let w: LeaveWorld;
    let nextDay = 1;
    const days = () => {
      const day = `2026-12-${String(nextDay).padStart(2, '0')}`;
      nextDay += 1;
      return day;
    };
    const verb = (who: string, id: string, name: string, body: Record<string, unknown>) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/${name}`, body);
    const card = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Card }).data;
    const lot = async (person: number) => Number((await w.rows(`SELECT used FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}'`))[0]!['used']);
    const rowsOf = (id: string) => w.rows(`SELECT state, live FROM ${w.real('leave_days')} WHERE request_id = '${id}'`);
    /** A waiting request on the next free weekday. */
    const ask = async (who: 'ann' | 'bob' = 'ann') => {
      let day = days();
      while ([0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()) || day === '2026-12-25') day = days();
      const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: day, last_day: day }));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;
      return { id: String(row.id), seen: { status: 'pending', updated_at: String(row.updated_at) } };
    };
    const approve = async (id: string) => {
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      // Signed by Max, their manager, as the door would have it.
      await w.rows(`INSERT INTO ${w.real('request_events')} (request_id, kind, by_user_id, as_role, from_state, to_state) VALUES ('${id}', 'approved', '${w.ids['max']!}', 'manager', 'pending', 'approved')`);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    describe('cancel', () => {
      it('takes the days back at once', async () => {
        const { id, seen } = await ask();
        expect(await lot(PERSON.ann)).toBe(1000);
        const reply = await verb('ann', id, 'cancel', { seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply).status).toBe('cancelled');
        expect(await lot(PERSON.ann)).toBe(0);
        expect((await rowsOf(id)).every((row) => row['state'] === 'cancelled' && row['live'] === null)).toBe(true);
        const events = await w.rows(`SELECT kind, to_state, by_user_id FROM ${w.real('request_events')} WHERE request_id = '${id}' ORDER BY id`);
        expect(events.at(-1)).toEqual({ kind: 'cancelled', to_state: 'cancelled', by_user_id: w.ids['ann'] });
      });

      it('frees the slot for a new request', async () => {
        const { id, seen } = await ask();
        const [{ first_day: day }] = (await w.rows(`SELECT first_day FROM ${w.real('leave_requests')} WHERE id = ${id}`)) as [{ first_day: unknown }];
        const text = day instanceof Date ? `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}` : String(day).slice(0, 10);
        expect(said(await verb('ann', id, 'cancel', { seen }))).toBe('ok');
        const again = await w.ask('ann', asking({ first_day: text, last_day: text }));
        expect(again.statusCode, again.body).toBe(201);
      });

      it('is the person\'s alone', async () => {
        const { id, seen } = await ask();
        expect(said(await verb('max', id, 'cancel', { seen }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('hana', id, 'cancel', { seen }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', id, 'cancel', { seen }))).toBe('404 NOT_FOUND');
        expect((await w.rows(`SELECT status FROM ${w.real('leave_requests')} WHERE id = ${id}`))[0]!['status']).toBe('pending');
      });

      it('is refused once approved, and for a state or a moment not as seen', async () => {
        const stale = await ask();
        expect(said(await verb('ann', stale.id, 'cancel', { seen: { ...stale.seen, updated_at: '2020-01-01T00:00:00.000Z' } }))).toBe('409 LEAVE_MOVED');
        const { id, seen } = await ask();
        await approve(id);
        expect(said(await verb('ann', id, 'cancel', { seen }))).toBe('409 STATE_MOVE_REFUSED');
        // Seen as it is, approved leave offers no cancel: refused as not hers to do, never as moved.
        expect(said(await verb('ann', id, 'cancel', { seen: { ...seen, status: 'approved' } }))).toBe('403 LEAVE_NOT_DECIDER');
      });

      it('answers a request that is not there', async () => {
        expect(said(await verb('ann', '999999', 'cancel', { seen: { status: 'pending' } }))).toBe('404 NOT_FOUND');
      });

      it('holds no type in its reply', async () => {
        const { id, seen } = await ask();
        const reply = await verb('ann', id, 'cancel', { seen });
        expect(Object.keys(card(reply))).not.toContain('leave_type_id');
      });
    });

    describe('withdraw', () => {
      const approved = async (who: 'ann' | 'bob' = 'ann') => {
        const made = await ask(who);
        await approve(made.id);
        return { id: made.id, seen: { ...made.seen, status: 'approved' } };
      };

      it('lets the person who decides take approval back, with a reason, and the days return', async () => {
        const before = await lot(PERSON.bob).catch(() => 0);
        const { id, seen } = await approved('bob');
        const reply = await verb('max', id, 'withdraw', { reason: 'Approved by mistake', seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply).status).toBe('withdrawn');
        expect(await lot(PERSON.bob)).toBe(before);
        expect((await rowsOf(id)).every((row) => row['state'] === 'withdrawn' && row['live'] === null)).toBe(true);
        const [event] = await w.rows(`SELECT kind, as_role, data FROM ${w.real('request_events')} WHERE request_id = '${id}' AND kind = 'withdrawn'`);
        expect(event).toMatchObject({ kind: 'withdrawn', as_role: 'decider' });
        expect(JSON.stringify(event!['data'])).toContain('Approved by mistake');
      });

      it('lets HR do it too', async () => {
        const { id, seen } = await approved();
        const reply = await verb('hana', id, 'withdraw', { reason: 'Payroll error', seen });
        expect(said(reply), reply.body).toBe('ok');
        const [event] = await w.rows(`SELECT as_role FROM ${w.real('request_events')} WHERE request_id = '${id}' AND kind = 'withdrawn'`);
        expect(event!['as_role']).toBe('hr');
      });

      it('tells the person, and nobody else', async () => {
        const { id, seen } = await approved();
        expect(said(await verb('max', id, 'withdraw', { reason: 'Changed plans', seen }))).toBe('ok');
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'withdrawn'`);
        expect(told).toEqual([{ person_user_id: w.ids['ann'], reason: 'yours' }]);
      });

      it('is not the person\'s own, nor a colleague\'s', async () => {
        const { id, seen } = await approved();
        expect(said(await verb('ann', id, 'withdraw', { reason: 'Mine', seen }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', id, 'withdraw', { reason: 'Not mine', seen }))).toBe('404 NOT_FOUND');
      });

      it('is not HR\'s own either', async () => {
        const reply = await w.ask('hana', asking({ employee_id: PERSON.hana, first_day: '2027-03-01', last_day: '2027-03-01' }));
        expect(reply.statusCode, reply.body).toBe(201);
        const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;
        await approve(String(row.id));
        expect(said(await verb('hana', String(row.id), 'withdraw', { reason: 'Mine', seen: { status: 'approved', updated_at: String(row.updated_at) } }))).toBe('403 LEAVE_NOT_DECIDER');
      });

      it('needs a reason', async () => {
        const { id, seen } = await approved();
        expect((await verb('max', id, 'withdraw', { reason: '', seen })).statusCode).toBe(422);
        expect(said(await verb('max', id, 'withdraw', { reason: '   ', seen }))).toBe('422 VALIDATION_FAILED');
      });

      it('does not apply to a request still waiting', async () => {
        const { id, seen } = await ask();
        expect(said(await verb('max', id, 'withdraw', { reason: 'Too early', seen }))).toBe('403 LEAVE_NOT_DECIDER');
      });
    });
  });
}
