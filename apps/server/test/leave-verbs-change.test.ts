// SPDX-License-Identifier: AGPL-3.0-only
/**
 * CHANGING APPROVED LEAVE, on SQLite, Postgres and MySQL. A proposal holds no
 * days; a decision lets the old ones go and judges the new ones in one
 * transaction; and coming back early hands the remaining days back.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

interface Card {
  id: string;
  status: string;
  first_day: string | null;
  last_day: string | null;
  units: number;
  proposal_first_day: string | null;
  proposal_last_day: string | null;
  updated_at: string | null;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`changing leave [${dialect}]`, () => {
    let w: LeaveWorld;
    const verb = (who: string, id: string, name: string, body: Record<string, unknown>) => w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/${name}`, body);
    const card = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Card }).data;
    const used = async (person: number) => (await w.rows(`SELECT used FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}'`)).reduce((sum, row) => sum + Number(row['used']), 0);
    const liveDays = async (id: string) => (await w.rows(`SELECT day, live FROM ${w.real('leave_days')} WHERE request_id = '${id}'`)).filter((row) => row['live'] !== null).length;
    /** Approved leave of `who`, on those days. */
    const approved = async (who: 'ann' | 'bob', first: string, last: string) => {
      const reply = await w.ask(who, asking({ employee_id: PERSON[who], first_day: first, last_day: last }));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: unknown } }).data;
      const id = String(row.id);
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved' WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      // Signed by Max, their manager, as the door would have it.
      await w.rows(`INSERT INTO ${w.real('request_events')} (request_id, kind, by_user_id, as_role, from_state, to_state) VALUES ('${id}', 'approved', '${w.ids['max']!}', 'manager', 'pending', 'approved')`);
      return { id, seen: { status: 'approved', updated_at: String(row.updated_at) } };
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    describe('asking', () => {
      it('stores the new dates and holds no days', async () => {
        const { id, seen } = await approved('ann', '2026-12-01', '2026-12-02');
        const before = await used(PERSON.ann);
        const reply = await verb('ann', id, 'change/ask', { first_day: '2026-12-03', last_day: '2026-12-04', seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ status: 'approved', first_day: '2026-12-01', last_day: '2026-12-02', proposal_first_day: '2026-12-03', proposal_last_day: '2026-12-04' });
        expect(await used(PERSON.ann)).toBe(before);
        expect(await liveDays(id)).toBe(4);
        // Those days are still free: somebody asking for them is not refused by a proposal.
        const free = await w.ask('ann', asking({ first_day: '2026-12-03', last_day: '2026-12-03' }));
        expect(free.statusCode, free.body).toBe(201);
      });

      it('tells whoever decides, with no type', async () => {
        const { id, seen } = await approved('bob', '2026-12-07', '2026-12-07');
        expect(said(await verb('bob', id, 'change/ask', { first_day: '2026-12-08', last_day: '2026-12-08', seen }))).toBe('ok');
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'change-asked'`);
        expect(told).toEqual([{ person_user_id: w.ids['max'], reason: 'manager' }]);
      });

      it('is the person\'s alone, on approved leave, one at a time', async () => {
        const { id, seen } = await approved('ann', '2026-12-09', '2026-12-09');
        const body = { first_day: '2026-12-10', last_day: '2026-12-10', seen };
        expect(said(await verb('max', id, 'change/ask', body))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', id, 'change/ask', body))).toBe('404 NOT_FOUND');
        const first = await verb('ann', id, 'change/ask', body);
        expect(said(first), first.body).toBe('ok');
        expect(said(await verb('ann', id, 'change/ask', { ...body, first_day: '2026-12-11', last_day: '2026-12-11', seen: { status: 'approved', updated_at: card(first).updated_at } }))).toBe('403 LEAVE_NOT_DECIDER');
      });

      it('refuses dates that cannot be, and leaves the row as it was', async () => {
        const { id, seen } = await approved('ann', '2026-12-14', '2026-12-14');
        expect(said(await verb('ann', id, 'change/ask', { first_day: '2026-12-25', last_day: '2026-12-25', seen }))).toBe('422 LEAVE_NOTHING_TO_BOOK');
        expect(said(await verb('ann', id, 'change/ask', { first_day: '2028-01-05', last_day: '2028-01-05', seen }))).toBe('422 LEAVE_CALENDAR_UNCONFIRMED');
        expect(said(await verb('ann', id, 'change/ask', { first_day: '2026-12-16', last_day: '2026-12-15', seen }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('ann', id, 'change/ask', { first_day: '2026-12-14', last_day: '2026-12-14', seen }))).toBe('422 VALIDATION_FAILED');
        const [row] = await w.rows(`SELECT proposal_first_day FROM ${w.real('leave_requests')} WHERE id = ${id}`);
        expect(row!['proposal_first_day']).toBeNull();
      });
    });

    describe('deciding', () => {
      const asked = async (who: 'ann' | 'bob', from: [string, string], to: [string, string]) => {
        const made = await approved(who, from[0], from[1]);
        const reply = await verb(who, made.id, 'change/ask', { first_day: to[0], last_day: to[1], seen: made.seen });
        expect(said(reply), reply.body).toBe('ok');
        return { id: made.id, seen: { status: 'approved', updated_at: card(reply).updated_at } };
      };

      it('moves the days in one go, and tells the person', async () => {
        const { id, seen } = await asked('bob', ['2027-01-04', '2027-01-05'], ['2027-01-06', '2027-01-08']);
        const before = await used(PERSON.bob);
        const reply = await verb('max', id, 'change/decide', { to: 'approved', seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ status: 'approved', first_day: '2027-01-06', last_day: '2027-01-08', units: 3000, proposal_first_day: null, proposal_last_day: null });
        expect(await used(PERSON.bob)).toBe(before + 1000);
        expect(await liveDays(id)).toBe(6);
        const [row] = await w.rows(`SELECT units_frozen FROM ${w.real('leave_requests')} WHERE id = ${id}`);
        expect(Number(row!['units_frozen'])).toBe(3000);
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'decided'`);
        expect(told).toEqual([{ person_user_id: w.ids['bob'], reason: 'yours' }]);
      });

      it('may overlap its own old days', async () => {
        const { id, seen } = await asked('bob', ['2027-01-11', '2027-01-12'], ['2027-01-12', '2027-01-13']);
        const reply = await verb('max', id, 'change/decide', { to: 'approved', seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(await liveDays(id)).toBe(4);
      });

      it('declined, the original stands', async () => {
        const { id, seen } = await asked('bob', ['2027-01-18', '2027-01-19'], ['2027-01-20', '2027-01-20']);
        const before = await used(PERSON.bob);
        const reply = await verb('max', id, 'change/decide', { to: 'declined', seen });
        expect(said(reply), reply.body).toBe('ok');
        expect(card(reply)).toMatchObject({ first_day: '2027-01-18', last_day: '2027-01-19', proposal_first_day: null });
        expect(await used(PERSON.bob)).toBe(before);
        expect(await liveDays(id)).toBe(4);
      });

      it('leaves the original standing when the new days are no longer free', async () => {
        const { id, seen } = await asked('bob', ['2027-01-25', '2027-01-25'], ['2027-01-26', '2027-01-26']);
        const other = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2027-01-26', last_day: '2027-01-26' }));
        expect(other.statusCode, other.body).toBe(201);
        const before = await used(PERSON.bob);
        expect(said(await verb('max', id, 'change/decide', { to: 'approved', seen }))).toBe('409 LEAVE_OVERLAP');
        expect(await liveDays(id)).toBe(2);
        expect(await used(PERSON.bob)).toBe(before);
        const [row] = await w.rows(`SELECT proposal_first_day FROM ${w.real('leave_requests')} WHERE id = ${id}`);
        expect(row!['proposal_first_day']).not.toBeNull();
      });

      it('is for whoever decides; HR steps in with a note; never the person', async () => {
        const { id, seen } = await asked('bob', ['2027-02-01', '2027-02-01'], ['2027-02-02', '2027-02-02']);
        expect(said(await verb('bob', id, 'change/decide', { to: 'approved', seen }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('ann', id, 'change/decide', { to: 'approved', seen }))).toBe('404 NOT_FOUND');
        expect(said(await verb('hana', id, 'change/decide', { to: 'approved', seen }))).toBe('422 VALIDATION_FAILED');
        const reply = await verb('hana', id, 'change/decide', { to: 'approved', note: 'Max is off sick', seen });
        expect(said(reply), reply.body).toBe('ok');
      });

      it('goes when the leave is withdrawn, so it waits in nobody\'s queue', async () => {
        const { id, seen } = await asked('bob', ['2027-02-15', '2027-02-15'], ['2027-02-16', '2027-02-16']);
        expect(said(await verb('max', id, 'withdraw', { reason: 'Approved by mistake', seen }))).toBe('ok');
        const [row] = await w.rows(`SELECT status, proposal_first_day, proposal_last_day FROM ${w.real('leave_requests')} WHERE id = ${id}`);
        expect(row).toEqual({ status: 'withdrawn', proposal_first_day: null, proposal_last_day: null });
      });

      it('refuses a day the calendar does not have', async () => {
        const { id, seen } = await approved('bob', '2027-02-22', '2027-02-22');
        const reply = await verb('bob', id, 'change/ask', { first_day: '2027-02-30', last_day: '2027-02-31', seen });
        expect(reply.statusCode, reply.body).toBe(422);
      });

      it('needs a change to decide', async () => {
        const { id, seen } = await approved('bob', '2027-02-08', '2027-02-08');
        expect(said(await verb('max', id, 'change/decide', { to: 'approved', seen }))).toBe('403 LEAVE_NOT_DECIDER');
      });
    });

    describe('a reason', () => {
      it('is kept on the event and shown to whoever decides, on the card', async () => {
        const { id, seen } = await approved('ann', '2027-01-11', '2027-01-11');
        const asked = await verb('ann', id, 'change/ask', { first_day: '2027-01-12', last_day: '2027-01-12', reason: 'The school moved its holiday', seen });
        expect(said(asked), asked.body).toBe('ok');
        const [event] = await w.rows(`SELECT data FROM ${w.real('request_events')} WHERE request_id = '${id}' AND kind = 'change-asked'`);
        expect(JSON.stringify(typeof event!['data'] === 'string' ? JSON.parse(event!['data']) : event!['data'])).toContain('The school moved its holiday');
        const max = JSON.parse((await w.get('max', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/card`)).body) as { data: { proposal: Record<string, unknown> } };
        expect(max.data.proposal).toEqual({ kind: 'change', first_day: '2027-01-12', last_day: '2027-01-12', first_part: 'full', last_part: 'full', reason: 'The school moved its holiday', askedAt: expect.stringMatching(/^2026-11-17T09:4/) as unknown });
        expect(said(await verb('ann', id, 'change/ask', { first_day: '2027-01-12', last_day: '2027-01-12', reason: 'x'.repeat(501), seen }))).toBe('422 VALIDATION_FAILED');
      });
    });

    describe('giving approved leave up', () => {
      const cardOf = async (who: string, id: string) => JSON.parse((await w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/card`)).body) as { data: { status: string; may: string[]; proposal?: Record<string, unknown>; updated_at: string } };

      it('is asked by the person before it starts, holds and releases nothing, and the card offers it, never withdraw', async () => {
        const { id, seen } = await approved('ann', '2027-01-18', '2027-01-19');
        expect((await cardOf('ann', id)).data.may).toEqual(['change', 'back-early', 'ask-cancel']);
        const used0 = await used(PERSON.ann);
        const asked = await verb('ann', id, 'change/ask', { cancel: true, reason: 'Trip called off', seen });
        expect(said(asked), asked.body).toBe('ok');
        expect(card(asked)).toMatchObject({ status: 'approved', proposal_first_day: '2027-01-18', proposal_last_day: null });
        expect(await used(PERSON.ann)).toBe(used0);
        expect(await liveDays(id)).toBe(4);
        const max = await cardOf('max', id);
        expect(max.data).toMatchObject({ may: ['approve-change', 'decline-change', 'withdraw'], proposal: { kind: 'cancel', cancel: true, first_day: null, last_day: null, reason: 'Trip called off', askedAt: expect.stringMatching(/^2026-11-17T09:4/) as unknown } });
        expect((await cardOf('ann', id)).data.may).toEqual([]);
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'change-asked'`);
        expect(told).toEqual([{ person_user_id: w.ids['max'], reason: 'manager' }]);
        // Approved, the request is cancelled, its days return, and the person is told.
        const done = await verb('max', id, 'change/decide', { to: 'approved', seen: { status: 'approved', updated_at: max.data.updated_at } });
        expect(said(done), done.body).toBe('ok');
        expect(card(done)).toMatchObject({ status: 'cancelled', proposal_first_day: null });
        expect(await liveDays(id)).toBe(0);
        expect(await used(PERSON.ann)).toBe(used0 - 2000);
        const events = await w.rows(`SELECT kind, to_state FROM ${w.real('request_events')} WHERE request_id = '${id}' ORDER BY id`);
        expect(events.slice(-2)).toEqual([{ kind: 'cancel-asked', to_state: 'approved' }, { kind: 'cancel-approved', to_state: 'cancelled' }]);
        expect(await w.rows(`SELECT person_user_id FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'decided'`)).toEqual([{ person_user_id: w.ids['ann'] }]);
      });

      it('declined, leaves the leave as it was', async () => {
        const { id, seen } = await approved('ann', '2027-01-25', '2027-01-25');
        const asked = await verb('ann', id, 'change/ask', { cancel: true, seen });
        expect(said(asked), asked.body).toBe('ok');
        const done = await verb('max', id, 'change/decide', { to: 'declined', seen: { status: 'approved', updated_at: card(asked).updated_at } });
        expect(said(done), done.body).toBe('ok');
        expect(card(done)).toMatchObject({ status: 'approved', proposal_first_day: null });
        expect(await liveDays(id)).toBe(2);
        expect((await cardOf('ann', id)).data.may).toEqual(['change', 'back-early', 'ask-cancel']);
      });

      it('is not offered once the leave has started, nor to anybody but the person', async () => {
        const { id, seen } = await approved('ann', '2026-11-16', '2026-11-18');
        expect((await cardOf('ann', id)).data.may).toEqual(['change', 'back-early']);
        expect(said(await verb('ann', id, 'change/ask', { cancel: true, seen }))).toBe('403 LEAVE_NOT_DECIDER');
        await w.rows(`UPDATE ${w.real('leave_days')} SET live = NULL, state = 'cancelled' WHERE request_id = '${id}'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'cancelled' WHERE id = ${id}`);
        const later = await approved('ann', '2027-02-01', '2027-02-01');
        expect(said(await verb('max', later.id, 'change/ask', { cancel: true, seen: later.seen }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', later.id, 'change/ask', { cancel: true, seen: later.seen }))).toBe('404 NOT_FOUND');
        expect(said(await verb('ann', later.id, 'change/ask', { cancel: false, seen: later.seen }))).toBe('422 VALIDATION_FAILED');
      });
    });

    describe('back early', () => {
      /** Leave running today (Tue 17 Nov), to Fri 20 Nov. */
      const running = async (who: 'ann' | 'bob' = 'ann') => approved(who, '2026-11-16', '2026-11-20');
      const clear = async (id: string) => {
        await w.rows(`UPDATE ${w.real('leave_days')} SET live = NULL, state = 'cancelled' WHERE request_id = '${id}'`);
        await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'cancelled' WHERE id = ${id}`);
      };

      it('moves nothing when asked, and hands the remaining days back when confirmed', async () => {
        const { id, seen } = await running();
        const before = await used(PERSON.ann);
        const asked = await verb('ann', id, 'back-early/ask', { last_day: '2026-11-17', seen });
        expect(said(asked), asked.body).toBe('ok');
        expect(card(asked)).toMatchObject({ last_day: '2026-11-20', proposal_last_day: '2026-11-17' });
        expect(await used(PERSON.ann)).toBe(before);
        // Said as coming back early, not as a change of dates: whoever decides reads `kind`.
        const shown = JSON.parse((await w.get('max', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/card`)).body) as { data: { proposal: Record<string, unknown> } };
        expect(shown.data.proposal).toEqual({ kind: 'back-early', first_day: '2026-11-16', last_day: '2026-11-17', first_part: 'full', last_part: 'full', reason: null, askedAt: expect.stringMatching(/^2026-11-17T09:4/) as unknown });
        const done = await verb('max', id, 'back-early/confirm', { last_day: '2026-11-17', seen: { status: 'approved', updated_at: card(asked).updated_at } });
        expect(said(done), done.body).toBe('ok');
        expect(card(done)).toMatchObject({ last_day: '2026-11-17', units: 2000, proposal_last_day: null });
        expect(await used(PERSON.ann)).toBe(before - 3000);
        expect(await liveDays(id)).toBe(4);
        const told = await w.rows(`SELECT person_user_id FROM ${w.real('notices')} WHERE request_id = '${id}' AND kind = 'returned'`);
        expect(told).toEqual([{ person_user_id: w.ids['ann'] }]);
        await clear(id);
      });

      it('holds the day inside the leave, and leave that has started', async () => {
        const { id, seen } = await running();
        for (const last_day of ['2026-11-13', '2026-11-20', '2026-11-23']) expect(said(await verb('ann', id, 'back-early/ask', { last_day, seen })), last_day).toBe('422 VALIDATION_FAILED');
        await clear(id);
        const later = await approved('ann', '2026-11-23', '2026-11-24');
        expect(said(await verb('ann', later.id, 'back-early/ask', { last_day: '2026-11-23', seen: later.seen }))).toBe('422 VALIDATION_FAILED');
        await clear(later.id);
      });

      it('is asked by the person, and confirmed by whoever decides', async () => {
        const { id, seen } = await running();
        expect(said(await verb('max', id, 'back-early/ask', { last_day: '2026-11-18', seen }))).toBe('403 LEAVE_NOT_DECIDER');
        const asked = await verb('ann', id, 'back-early/ask', { last_day: '2026-11-18', seen });
        const now = { status: 'approved', updated_at: card(asked).updated_at };
        expect(said(await verb('ann', id, 'back-early/confirm', { last_day: '2026-11-18', seen: now }))).toBe('403 LEAVE_NOT_DECIDER');
        expect(said(await verb('bob', id, 'back-early/confirm', { last_day: '2026-11-18', seen: now }))).toBe('404 NOT_FOUND');
        expect(said(await verb('hana', id, 'back-early/confirm', { last_day: '2026-11-18', seen: now }))).toBe('422 VALIDATION_FAILED');
        expect(said(await verb('max', id, 'back-early/confirm', { last_day: '2026-11-19', seen: now }))).toBe('409 LEAVE_MOVED');
        expect(said(await verb('hana', id, 'back-early/confirm', { last_day: '2026-11-18', note: 'Max is away', seen: now }))).toBe('ok');
        await clear(id);
      });
    });
  });
}
