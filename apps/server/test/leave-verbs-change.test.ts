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
        expect(said(await verb('ann', id, 'change/ask', { ...body, first_day: '2026-12-11', last_day: '2026-12-11', seen: { status: 'approved', updated_at: card(first).updated_at } }))).toBe('409 LEAVE_MOVED');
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
  });
}
