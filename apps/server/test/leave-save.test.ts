// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SAVE OF A LEAVE REQUEST, on SQLite, Postgres and MySQL: what is decided
 * under the person's lock, whatever a client sent for it, and every refusal.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const data = (reply: { body: string }) => (JSON.parse(reply.body) as { data: Record<string, unknown> }).data;
const details = (reply: { body: string }) => (JSON.parse(reply.body) as { error: { details: Record<string, unknown> } }).error.details;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave request is saved [${dialect}]`, () => {
    let w: LeaveWorld;
    const requests = async () => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('leave_requests')}`))[0]!['n']);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('counts the days and starts it waiting, whatever the client sent', async () => {
      const reply = await w.ask('ann', asking({ status: 'approved', step: 2, units: 1, units_frozen: 1, person_user_id: w.ids['bob'], asked_at: '2020-01-01T00:00:00Z', proposal_first_day: '2026-01-01' }));
      expect(said(reply), reply.body).toBe('ok');
      const row = data(reply);
      expect(row).toMatchObject({ status: 'pending', units: 3000, person_user_id: w.ids['ann'] });
      expect(Number(row['step'])).toBe(1);
      expect(row['units_frozen'] ?? null).toBeNull();
      expect(row['proposal_first_day'] ?? null).toBeNull();
      expect(String(row['asked_at'])).toMatch(/^2026-11-17/);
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
