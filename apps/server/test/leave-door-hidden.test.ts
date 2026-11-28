// SPDX-License-Identifier: AGPL-3.0-only
/**
 * NOTHING SAYS SICK to somebody the type is hidden from, on SQLite, Postgres
 * and MySQL. A manager on days from before they became the manager (or with no
 * such day kept), a cover and the next person up read a sick report exactly as
 * they read leave over the same days: the same card, queue, team, away and
 * notices, byte for byte but for the request's own id. The sick moves are
 * never offered to them, and the verbs refuse them as the card does.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const DAYS = { first_day: '2026-11-16', last_day: '2026-11-17' } as const;
const WINDOW = '?from=2026-11-16&to=2026-11-30';
let keys = 0;
const key = () => `leave-hidden-key-${String((keys += 1)).padStart(6, '0')}`;

type Reply = { statusCode: number; body: string };
type Views = Record<'card' | 'queue' | 'team' | 'away' | 'notices', string>;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a hidden type [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const idOf = (reply: Reply): string => {
      expect(reply.statusCode, reply.body).toBeLessThan(300);
      return String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    };
    const since = (day: string | null) => w.rows(`UPDATE ${w.real('employees')} SET manager_since = ${day === null ? 'NULL' : `'${day}'`} WHERE id = ${String(PERSON.ann)}`);
    /** Ann off sick from the 16th: a report runs to today. */
    const sick = async () => idOf(await w.send('ann', 'POST', door('/sick'), { first_day: DAYS.first_day, client_key: key() }));
    /** The same days of the other discreet type, recorded by HR: it tells Ann alone. */
    const recorded = async () => idOf(await w.send('hana', 'POST', door('/record-past'), { employee_id: PERSON.ann, type: TYPE.parental, ...DAYS, reason: 'Recorded late' }));
    /** Leave over the same days, approved as a decision leaves it. */
    const approved = async (type: number) => {
      const id = idOf(await w.ask('ann', asking({ leave_type_id: type, ...DAYS, first_part: 'full', last_part: 'full' })));
      await w.rows(`UPDATE ${w.real('leave_requests')} SET status = 'approved', step = NULL WHERE id = ${id}`);
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved' WHERE request_id = '${id}'`);
      return id;
    };
    /** Everything this person reads that could be about Ann's days, with the request's id taken out. */
    const views = async (who: string, id: string): Promise<Views> => {
      const card = await w.get(who, door(`/${id}/card`));
      // A refusal carries the call's own request id, which is nothing about Ann.
      const body = card.statusCode === 200 ? JSON.stringify({ data: { ...(JSON.parse(card.body) as { data: object }).data, id: 'ID' } }) : card.body.replace(/"requestId":"[^"]*"/, '"requestId":"-"');
      const read = async (path: string) => {
        const reply = await w.get(who, door(path));
        expect(reply.statusCode, reply.body).toBe(200);
        return reply.body;
      };
      const told = await w.rows(`SELECT kind, request_id, reason FROM ${w.real('notices')} WHERE person_user_id = '${w.ids[who]!}' ORDER BY id`);
      return {
        card: `${String(card.statusCode)} ${body}`,
        queue: await read('/queue'),
        team: await read(`/team${WINDOW}`),
        away: await read(`/away${WINDOW}`),
        notices: JSON.stringify(told.map((one) => ({ kind: one['kind'], reason: one['reason'], request: String(one['request_id']) === id ? 'ID' : one['request_id'] }))),
      };
    };
    /** The same person's views of two worlds: Ann off sick, then Ann on the other leave, set up the same way. */
    const twoWorlds = async (who: string, other: () => Promise<string>, setUp: () => Promise<unknown> = async () => undefined) => {
      const first = await sick();
      await setUp();
      const ill = await views(who, first);
      await clearLeave(w);
      const second = await other();
      await setUp();
      return { ill, well: await views(who, second), id: second };
    };
    const coverFor = (forWho: string, cover: string) => w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/covers`, { for_user_id: w.ids[forWho], cover_user_id: w.ids[cover], from_day: '2026-11-16', to_day: '2026-11-20' });

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
      await since('2020-01-01');
    });

    for (const [label, day] of [['before manager_since', '2026-11-18'], ['with no manager_since kept', null]] as const) {
      it(`gives a manager ${label} the same as recorded leave, and tells HR of the report instead`, async () => {
        await since(day);
        const { ill, well } = await twoWorlds('max', recorded);
        expect(ill).toEqual(well);
        expect(JSON.parse(ill.card.slice(4))).toMatchObject({ data: { as: 'manager', status: 'away', may: [], label: 'Time off', askedAt: null, updated_at: null, fits: true } });
        expect(ill.card).not.toMatch(/sick|reported|recorded|parental/);
        expect(ill.notices).toBe('[]');
      });

      it(`gives a manager ${label} the same as approved leave of a discreet type`, async () => {
        await since(day);
        const { ill, well } = await twoWorlds('max', () => approved(TYPE.parental));
        // Asking told Max, as it would anybody who decides it; what the two days read is the same.
        expect({ ...ill, notices: null }).toEqual({ ...well, notices: null });
        expect(JSON.parse(well.notices)).toEqual([{ kind: 'asked', reason: 'manager', request: 'ID' }]);
      });

      it(`offers a manager ${label} no sick move, and the verbs refuse them as the card does`, async () => {
        await since(day);
        const id = await sick();
        const seen = { status: 'away' };
        const refused = [
          await w.send('max', 'POST', door(`/${id}/sick/extend`), { day: '2026-11-18', seen }),
          await w.send('max', 'POST', door(`/${id}/sick/end`), { day: '2026-11-16', seen }),
          await w.send('max', 'POST', door(`/${id}/withdraw`), { reason: 'Mistake', seen }),
        ];
        expect(refused.map(said)).toEqual(['403 LEAVE_NOT_DECIDER', '403 LEAVE_NOT_DECIDER', '403 LEAVE_NOT_DECIDER']);
        // HR still reads it as it is, and may move on it.
        const hr = JSON.parse((await w.get('hana', door(`/${id}/card`))).body) as { data: { status: string; may: string[] } };
        expect(hr.data).toMatchObject({ status: 'reported', may: ['sick-extend', 'sick-end', 'withdraw', 'confirm-return'] });
        const told = await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE kind = 'sick-reported'`);
        expect(told).toEqual([{ person_user_id: w.ids['hana'], reason: 'hr' }]);
      });
    }

    it('reads an ended report as away too, the same as recorded leave', async () => {
      await since('2026-11-18');
      const { ill, well } = await twoWorlds('max', recorded, async () => {
        const [row] = await w.rows(`SELECT id, status, updated_at FROM ${w.real('leave_requests')}`);
        if (row?.['status'] !== 'reported') return;
        const card = JSON.parse((await w.get('ann', door(`/${String(row['id'])}/card`))).body) as { data: { updated_at: string } };
        const ended = await w.send('ann', 'POST', door(`/${String(row['id'])}/sick/end`), { day: '2026-11-17', seen: { status: 'reported', updated_at: card.data.updated_at } });
        expect(said(ended), ended.body).toBe('ok');
      });
      expect(JSON.parse(ill.card.slice(4))).toMatchObject({ data: { status: 'away' } });
      expect(ill).toEqual(well);
    });

    it('still shows a manager since the first day the report as it is, and tells them', async () => {
      const id = await sick();
      const card = JSON.parse((await w.get('max', door(`/${id}/card`))).body) as { data: Record<string, unknown> };
      expect(card.data).toMatchObject({ status: 'reported', may: ['sick-extend', 'sick-end', 'withdraw'], type: { code: 'sick' } });
      expect(await w.rows(`SELECT person_user_id, reason FROM ${w.real('notices')} WHERE kind = 'sick-reported'`)).toEqual([{ person_user_id: w.ids['max'], reason: 'manager' }]);
    });

    for (const [label, who, cover] of [['a cover', 'nia', true], ['the next person up', 'cora', false]] as const) {
      it(`gives ${label} the same for a sick report as for leave over the same days`, async () => {
        // The request is made first, while Max is here; then he is away, with or without a cover.
        const { ill, well } = await twoWorlds(who, () => approved(TYPE.annual), async () => {
          await awayToday(w, PERSON.max, 'max');
          if (cover) expect((await coverFor('max', 'nia')).statusCode).toBe(201);
        });
        expect(ill).toEqual(well);
        expect(ill.card).toMatch(/^404 /);
        expect(`${ill.queue}${ill.team}${ill.away}`).not.toMatch(/sick|reported|annual/);
      });
    }

    it('takes a move seen as away to the state it stands for', async () => {
      // Max approves Ann's parental leave as her manager, then she moves to Nia: he keeps the card, to withdraw it.
      const id = idOf(await w.ask('ann', asking({ leave_type_id: TYPE.parental })));
      const asked = JSON.parse((await w.get('max', door(`/${id}/card`))).body) as { data: { updated_at: string } };
      const decided = await w.send('max', 'POST', door(`/${id}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: asked.data.updated_at } });
      expect(said(decided), decided.body).toBe('ok');
      await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 6, manager_since = '2026-11-17' WHERE id = ${String(PERSON.ann)}`);
      try {
        const card = JSON.parse((await w.get('max', door(`/${id}/card`))).body) as { data: Record<string, unknown> };
        expect(card.data).toMatchObject({ as: 'next-up', status: 'away', may: ['withdraw'], label: 'Time off' });
        expect(card.data['updated_at']).toEqual(expect.any(String));
        const stale = await w.send('max', 'POST', door(`/${id}/withdraw`), { reason: 'Signed by mistake', seen: { status: 'away', updated_at: '2026-11-01T00:00:00.000Z' } });
        expect(stale.statusCode, stale.body).toBeGreaterThanOrEqual(400);
        const taken = await w.send('max', 'POST', door(`/${id}/withdraw`), { reason: 'Signed by mistake', seen: { status: 'away', updated_at: card.data['updated_at'] } });
        expect(said(taken), taken.body).toBe('ok');
        expect((JSON.parse(taken.body) as { data: { status: string } }).data.status).toBe('withdrawn');
      } finally {
        await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 1, manager_since = '2020-01-01' WHERE id = ${String(PERSON.ann)}`);
      }
    });
  });
}
