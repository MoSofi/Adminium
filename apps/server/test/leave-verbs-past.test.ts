// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A PAST ABSENCE RECORDED, on SQLite, Postgres and MySQL, by the person's
 * manager or HR: never refused for being short, which goes on an overdraft lot
 * for HR to see, and the person is told.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a past absence [${dialect}]`, () => {
    let w: LeaveWorld;
    const record = (who: string, body: Record<string, unknown> = {}) =>
      w.send(who, 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/record-past`, { employee_id: PERSON.ann, type: TYPE.annual, first_day: '2026-11-02', last_day: '2026-11-03', reason: 'Forgot to book it', ...body });
    const card = (reply: { body: string }) => (JSON.parse(reply.body) as { data: { id: string; status: string; units: number } }).data;
    const lots = () => w.rows(`SELECT post_key, amount, used FROM ${w.real('leave_lots')} ORDER BY id`);
    const count = async (ref: string) => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)}`))[0]!['n']);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      for (const ref of ['leave_day_lots', 'leave_entries', 'notices', 'request_events', 'leave_days', 'leave_lots', 'leave_balances', 'leave_requests']) await w.rows(`DELETE FROM ${w.real(ref)}`);
    });

    it('goes in as recorded, charges the days, and tells the person', async () => {
      const reply = await record('max');
      expect(reply.statusCode, reply.body).toBe(201);
      expect(card(reply)).toMatchObject({ status: 'recorded', units: 2000 });
      expect(Number((await lots())[0]!['used'])).toBe(2000);
      const told = await w.rows(`SELECT person_user_id, kind, reason FROM ${w.real('notices')}`);
      expect(told).toEqual([{ person_user_id: w.ids['ann'], kind: 'recorded', reason: 'yours' }]);
      const [event] = await w.rows(`SELECT kind, as_role, by_user_id, data FROM ${w.real('request_events')}`);
      expect(event).toMatchObject({ kind: 'recorded', as_role: 'manager', by_user_id: w.ids['max'] });
      expect(JSON.stringify(event!['data'])).toContain('Forgot to book it');
    });

    it('is never refused for being short: the rest sits on an overdraft of exactly that size', async () => {
      // Mon 5 Jan to Fri 13 Feb 2026: 30 working days, against 25.
      const reply = await record('hana', { first_day: '2026-01-05', last_day: '2026-02-13' });
      expect(reply.statusCode, reply.body).toBe(201);
      const overdraft = (await lots()).find((lot) => String(lot['post_key']).startsWith('overdraft:'))!;
      expect([Number(overdraft['amount']), Number(overdraft['used'])]).toEqual([5000, 5000]);
    });

    it('then does not stop the person booking next year', async () => {
      expect((await record('hana', { first_day: '2026-01-05', last_day: '2026-02-13' })).statusCode).toBe(201);
      const next = await w.ask('ann', asking({ first_day: '2027-02-01', last_day: '2027-02-01' }));
      expect(next.statusCode, next.body).toBe(201);
    });

    it('is recorded by the manager or HR, never by the person or a colleague', async () => {
      expect(said(await record('ann'))).toBe('403 LEAVE_NOT_DECIDER');
      expect(said(await record('bob'))).toBe('404 NOT_FOUND');
      expect(await count('leave_requests')).toBe(0);
      expect((await record('hana')).statusCode).toBe(201);
    });

    it('takes only days that have passed, and needs a reason', async () => {
      expect(said(await record('max', { first_day: '2026-11-17', last_day: '2026-11-18' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await record('max', { reason: '   ' }))).toBe('422 VALIDATION_FAILED');
      expect(await count('leave_requests')).toBe(0);
    });

    it('refuses a half day already taken, and days nobody works', async () => {
      expect((await record('max')).statusCode).toBe(201);
      expect(said(await record('max'))).toBe('409 LEAVE_OVERLAP');
      expect(said(await record('max', { first_day: '2026-11-07', last_day: '2026-11-08' }))).toBe('422 LEAVE_NOTHING_TO_BOOK');
    });

    it('records a type with no balance, with no lot', async () => {
      const reply = await record('max', { type: TYPE.unpaid });
      expect(reply.statusCode, reply.body).toBe(201);
      expect(await count('leave_lots')).toBe(0);
    });

    it('can be withdrawn by whoever decides, and the days return', async () => {
      const made = card(await record('max'));
      const [row] = await w.rows(`SELECT updated_at FROM ${w.real('leave_requests')}`);
      const at = row!['updated_at'] instanceof Date ? (row!['updated_at'] as Date).toISOString() : String(row!['updated_at']);
      const reply = await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${made.id}/withdraw`, { reason: 'Wrong person', seen: { status: 'recorded', updated_at: at } });
      expect(said(reply), reply.body).toBe('ok');
      expect(Number((await lots())[0]!['used'])).toBe(0);
    });
  });
}
