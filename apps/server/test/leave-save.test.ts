// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SAVE OF A LEAVE REQUEST, on SQLite, Postgres and MySQL: what is decided
 * under the person's lock, whatever a client sent for it, and every refusal.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const data = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;
const details = (reply: { body: string }) => (JSON.parse(reply.body) as { error: { details: Record<string, unknown> } }).error.details;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave request is saved [${dialect}]`, () => {
    let w: LeaveWorld;
    const requests = async () => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('leave_requests')}`))[0]!['n']);
    const rows = (ref: string) => w.rows(`SELECT * FROM ${w.real(ref)} ORDER BY id`);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('counts the days and starts it waiting, whatever the client sent', async () => {
      const reply = await w.ask('ann', asking({ status: 'approved', step: 2, units: 1, units_frozen: 1, asked_at: '2020-01-01T00:00:00Z', proposal_first_day: '2026-01-01' }));
      expect(said(reply), reply.body).toBe('ok');
      const row = data(reply);
      expect(row).toMatchObject({ status: 'pending', units: 3000, person_user_id: w.ids['ann'] });
      expect(Number(row['step'])).toBe(1);
      expect(row['units_frozen'] ?? null).toBeNull();
      expect(row['proposal_first_day'] ?? null).toBeNull();
      expect(String(row['asked_at'])).toMatch(/^2026-11-17/);
    });

    it('refuses a client naming whose request it is', async () => {
      const before = await requests();
      const reply = await w.ask('ann', asking({ first_day: '2026-12-21', last_day: '2026-12-21', person_user_id: w.ids['bob'] }));
      expect(said(reply), reply.body).toBe('403 COLUMN_FORBIDDEN');
      expect(await requests()).toBe(before);
    });

    it('opens the year, writes a row per half day, charges them and records the event', async () => {
      const days = await rows('leave_days');
      expect(days).toHaveLength(6);
      expect(days.every((row) => row['state'] === 'pending' && Number(row['live']) === 1 && Number(row['units']) === 500 && row['kind'] === 'leave')).toBe(true);
      expect(days.every((row) => String(row['person_user_id']) === w.ids['ann'])).toBe(true);
      const lots = await rows('leave_lots');
      expect(lots).toHaveLength(1);
      expect(lots[0]).toMatchObject({ post_key: `grant:${String(PERSON.ann)}:${String(TYPE.annual)}:2026:2026-01-01:none`, state: 'open' });
      expect([lots[0]!['amount'], lots[0]!['used'], lots[0]!['moved'], lots[0]!['left']].map(Number)).toEqual([25000, 3000, 0, 22000]);
      const charges = await rows('leave_day_lots');
      expect(charges).toHaveLength(6);
      expect(charges.reduce((sum, row) => sum + Number(row['units']), 0)).toBe(3000);
      const [balance] = await rows('leave_balances');
      expect([balance!['year'], balance!['granted'], balance!['pending'], balance!['left']].map(Number)).toEqual([2026, 25000, 3000, 22000]);
      const events = await rows('request_events');
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ kind: 'asked', to_state: 'pending', as_role: 'person', by_user_id: w.ids['ann'] });
      const entries = await rows('leave_entries');
      expect(entries.map((row) => [row['kind'], Number(row['in_units']), Number(row['out_units'])])).toEqual([['grant', 25000, 0]]);
    });

    it('refuses a half day already taken, and writes nothing', async () => {
      const before = [await requests(), (await rows('leave_days')).length];
      const reply = await w.ask('ann', asking({ first_day: '2026-12-09', last_day: '2026-12-10' }));
      expect(said(reply), reply.body).toBe('409 LEAVE_OVERLAP');
      expect(details(reply)).toMatchObject({ day: '2026-12-09', part: 'am' });
      expect([await requests(), (await rows('leave_days')).length]).toEqual(before);
    });

    it('takes the free half of a day', async () => {
      const morning = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-10', last_day: '2026-12-10', first_part: 'am', last_part: 'am' }));
      expect(said(morning), morning.body).toBe('ok');
      expect(Number(data(morning)['units'])).toBe(500);
      const afternoon = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-10', last_day: '2026-12-10', first_part: 'pm', last_part: 'pm' }));
      expect(said(afternoon), afternoon.body).toBe('ok');
    });

    it('refuses more days than are left, with how many short', async () => {
      const before = await requests();
      // Mon 5 Jan to Fri 27 Mar 2026: 60 working days, with 25 granted and 3 taken.
      const reply = await w.ask('ann', asking({ first_day: '2026-01-05', last_day: '2026-03-27' }));
      expect(said(reply), reply.body).toBe('422 LEAVE_SHORT');
      expect(details(reply)['shortBy']).toBe(38000);
      expect(await requests()).toBe(before);
    });

    it('opens next year by itself, and one request can cross the two', async () => {
      const reply = await w.ask('ann', asking({ first_day: '2026-12-31', last_day: '2027-01-04' }));
      expect(said(reply), reply.body).toBe('ok');
      expect(Number(data(reply)['units'])).toBe(3000);
      const lots = await rows('leave_lots');
      expect(lots.filter((row) => String(row['employee_id']) === String(PERSON.ann)).map((row) => Number(row['source_year'])).sort()).toEqual([2026, 2027]);
      const next = lots.find((row) => Number(row['source_year']) === 2027 && String(row['employee_id']) === String(PERSON.ann))!;
      expect(Number(next['used'])).toBe(2000);
    });

    it('writes no lot or charge for a type with no balance', async () => {
      const before = (await rows('leave_day_lots')).length;
      const reply = await w.ask('ann', asking({ leave_type_id: TYPE.unpaid, first_day: '2026-12-14', last_day: '2026-12-14' }));
      expect(said(reply), reply.body).toBe('ok');
      expect((await rows('leave_day_lots')).length).toBe(before);
    });

    it('takes a person\'s own request only', async () => {
      const before = await requests();
      const reply = await w.ask('bob', asking({ first_day: '2026-12-14', last_day: '2026-12-14' }));
      expect(reply.statusCode, reply.body).toBe(403);
      const owner = await w.ask('owner', asking({ first_day: '2026-12-14', last_day: '2026-12-14' }));
      expect(owner.statusCode, owner.body).toBe(403);
      expect(await requests()).toBe(before);
    });

    it('says when there is nothing to book', async () => {
      const reply = await w.ask('ann', asking({ first_day: '2026-12-25', last_day: '2026-12-25' }));
      expect(said(reply), reply.body).toBe('422 LEAVE_NOTHING_TO_BOOK');
      expect(details(reply)['skipped']).toEqual([{ day: '2026-12-25', why: 'holiday', name: 'Christmas Day' }]);
    });

    it('refuses a calendar nobody has confirmed', async () => {
      const reply = await w.ask('ann', asking({ first_day: '2028-02-01', last_day: '2028-02-01' }));
      expect(said(reply), reply.body).toBe('422 LEAVE_CALENDAR_UNCONFIRMED');
      expect(details(reply)['year']).toBe(2028);
    });

    it('refuses dates the wrong way round', async () => {
      const reply = await w.ask('ann', asking({ first_day: '2026-12-10', last_day: '2026-12-09' }));
      expect(said(reply), reply.body).toBe('422 VALIDATION_FAILED');
    });

    it('starts a sick report as reported', async () => {
      const sick = await w.ask('ann', asking({ leave_type_id: TYPE.sick, first_day: '2026-11-17', last_day: '2026-11-17' }));
      expect(said(sick), sick.body).toBe('ok');
      expect(data(sick)['status']).toBe('reported');
    });

    it('closes the one-by-one door to a person\'s request', async () => {
      const before = await requests();
      const reply = await w.send('ann', 'POST', `/api/v1/data/${w.connectionId}/${w.t('leave_requests')}/one-by-one`, { creates: [asking({ first_day: '2027-03-01', last_day: '2027-03-01' })] });
      expect(reply.statusCode, reply.body).toBeLessThan(300);
      expect(JSON.stringify(reply.json())).toContain('LEAVE_DOOR_ONLY');
      expect(await requests()).toBe(before);
    });

  });
}
