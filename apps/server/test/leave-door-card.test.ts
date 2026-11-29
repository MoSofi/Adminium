// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The card's fixed shapes, field by field, as each role, on SQLite, Postgres
 * and MySQL. A field somebody may not have is absent, and a cover or the next
 * person up never gets a type, a balance or an event.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const ALWAYS = ['as', 'askedAt', 'first_day', 'first_part', 'fits', 'id', 'last_day', 'last_part', 'may', 'name', 'status', 'step', 'units', 'updated_at'];
const keysOf = (...more: string[]) => [...ALWAYS, ...more].sort();
const NAMES_A_TYPE = /annual|sick|parental|unpaid|toil|leave_type|balance|lot|event/i;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the card [${dialect}]`, () => {
    let w: LeaveWorld;
    const make = async (over: Record<string, unknown> = {}, who = 'ann') => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      return String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    };
    const read = (who: string, id: string) => w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/card`);
    const card = async (who: string, id: string) => {
      const reply = await read(who, id);
      expect(reply.statusCode, `${who}: ${reply.body}`).toBe(200);
      return { raw: reply.body, data: (JSON.parse(reply.body) as { data: Record<string, unknown> }).data };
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
    });

    it('gives the person their type, balance and events, and no colleagues', async () => {
      const id = await make();
      const { data } = await card('ann', id);
      expect(Object.keys(data).sort()).toEqual(keysOf('balance', 'events', 'type'));
      expect(data).toMatchObject({ as: 'person', name: 'Ann', status: 'pending', first_day: '2026-12-07', last_day: '2026-12-09', units: 3000, fits: true, may: ['cancel'], type: { code: 'annual' } });
      expect(data['balance']).toEqual([{ year: 2026, before: expect.any(Number) as number, after: expect.any(Number) as number }]);
      const [line] = data['balance'] as { before: number; after: number }[];
      expect(line!.before - line!.after).toBe(3000);
    });

    it('gives the manager the type and balance, who else is away, and no events', async () => {
      const id = await make();
      const { data } = await card('max', id);
      expect(Object.keys(data).sort()).toEqual(keysOf('alsoAway', 'balance', 'type', 'why'));
      expect(data).toMatchObject({ as: 'manager', why: 'decider', may: ['approve', 'decline'], type: { code: 'annual' } });
      expect(data['askedAt']).toMatch(/^2026-11-17T09:4/);
    });

    it('gives HR everything, and a step-in needs a reason', async () => {
      const id = await make();
      const { data } = await card('hana', id);
      expect(Object.keys(data).sort()).toEqual(keysOf('alsoAway', 'balance', 'events', 'noteNeeded', 'type'));
      expect(data).toMatchObject({ as: 'hr', may: ['approve', 'decline'], noteNeeded: true });
    });

    it('gives a cover the days and fits: no type, balance or event', async () => {
      const id = await make();
      expect((await coverFor('max', 'nia')).statusCode).toBe(201);
      await awayToday(w, PERSON.max, 'max');
      const { data, raw } = await card('nia', id);
      expect(Object.keys(data).sort()).toEqual(keysOf('alsoAway', 'label', 'why'));
      expect(data).toMatchObject({ as: 'cover', why: 'cover', label: 'Time off', fits: true, may: ['approve', 'decline'], units: 3000 });
      expect(raw).not.toMatch(NAMES_A_TYPE);
    });

    it('gives the next person up the same as a cover', async () => {
      const id = await make();
      await awayToday(w, PERSON.max, 'max');
      const { data, raw } = await card('cora', id);
      expect(Object.keys(data).sort()).toEqual(keysOf('alsoAway', 'label', 'why'));
      expect(data).toMatchObject({ as: 'next-up', why: 'next-up', label: 'Time off', fits: true, may: ['approve', 'decline'] });
      expect(raw).not.toMatch(NAMES_A_TYPE);
    });

    it('says the same shape to a cover whatever the type, and false when it does not fit', async () => {
      const annual = await make();
      const unpaid = await make({ leave_type_id: TYPE.unpaid, first_day: '2026-12-14', last_day: '2026-12-15' });
      expect((await coverFor('max', 'nia')).statusCode).toBe(201);
      await awayToday(w, PERSON.max, 'max');
      const [one, two] = [(await card('nia', annual)).data, (await card('nia', unpaid)).data];
      expect(Object.keys(one).sort()).toEqual(Object.keys(two).sort());
      expect(two['fits']).toBe(true);
      // A correction takes what the annual request was counted against.
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 1000`);
      expect((await card('nia', annual)).data['fits']).toBe(false);
    });

    it('is not there for a colleague, nor for a cover whose dates ended', async () => {
      const id = await make();
      expect((await read('bob', id)).statusCode).toBe(404);
      expect((await read('ned', id)).statusCode).toBe(404);
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-01', '2026-11-16')`);
      await awayToday(w, PERSON.max, 'max');
      expect((await read('nia', id)).statusCode).toBe(404);
    });

    it('shows a discreet type to a manager only for days since they became the manager', async () => {
      const id = await make({ leave_type_id: TYPE.parental });
      expect((await card('max', id)).data).toMatchObject({ type: { code: 'parental' } });
      await w.rows(`UPDATE ${w.real('employees')} SET manager_since = '2026-12-08' WHERE id = ${String(PERSON.ann)}`);
      try {
        const { data, raw } = await card('max', id);
        expect(Object.keys(data).sort()).toEqual(keysOf('alsoAway', 'label', 'why'));
        expect(raw).not.toMatch(NAMES_A_TYPE);
      } finally {
        await w.rows(`UPDATE ${w.real('employees')} SET manager_since = '2020-01-01' WHERE id = ${String(PERSON.ann)}`);
      }
    });

    it('never sends a discreet request to a cover or the next person up', async () => {
      const id = await make({ leave_type_id: TYPE.parental });
      expect((await coverFor('max', 'nia')).statusCode).toBe(201);
      await awayToday(w, PERSON.max, 'max');
      expect((await read('nia', id)).statusCode).toBe(404);
      expect((await read('cora', id)).statusCode).toBe(404);
    });

    it('marks who else is away as the asker\'s own report, and nobody else', async () => {
      const id = await make();
      const away = (person: number, who: string) => w.rows(`INSERT INTO ${w.real('leave_days')} (request_id, employee_id, person_user_id, leave_type_id, day, part, units, live, state, kind) VALUES ('${String(9000 + person)}', '${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', '2026-12-08', 'am', 500, 1, 'approved', 'leave')`);
      await away(PERSON.bob, 'bob');
      await away(7, 'ned');
      expect((await card('max', id)).data['alsoAway']).toEqual([{ name: 'Bob', days: ['2026-12-08'], mine: true }, { name: 'Ned', days: ['2026-12-08'] }]);
      // HR manages nobody here: neither is theirs.
      expect((await card('hana', id)).data['alsoAway']).toEqual([{ name: 'Bob', days: ['2026-12-08'] }, { name: 'Ned', days: ['2026-12-08'] }]);
    });

    it('says when a second step follows the asker\'s approval, and not on the second step', async () => {
      const id = await make({ first_day: '2026-12-14', last_day: '2026-12-21' });
      const max = (await card('max', id)).data;
      expect(max).toMatchObject({ why: 'decider', secondStep: true });
      const first = await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${id}/decide`, { to: 'approved', seen: { status: 'pending', updated_at: max['updated_at'] } });
      expect(first.statusCode, first.body).toBe(200);
      const hana = (await card('hana', id)).data;
      expect(hana).toMatchObject({ step: 2, why: 'hr' });
      expect(hana['secondStep']).toBeUndefined();
      expect((await card('max', await make())).data['secondStep']).toBeUndefined();
    });

    it('carries the note to whoever may see the type, and never to the next person up', async () => {
      const id = await make();
      await w.rows(`INSERT INTO ${w.real('request_notes')} (request_id, body) VALUES ('${id}', 'Back for the 10th')`);
      await awayToday(w, PERSON.max, 'max');
      for (const who of ['ann', 'hana', 'max']) expect((await card(who, id)).data['note']).toBe('Back for the 10th');
      expect(Object.keys((await card('cora', id)).data)).not.toContain('note');
    });
  });
}
