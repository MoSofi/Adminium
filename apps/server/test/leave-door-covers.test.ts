// SPDX-License-Identifier: AGPL-3.0-only
/** Who covers for whom (DC-5), on SQLite, Postgres and MySQL: judged when it is set, under both people's locks. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { leaveWorld, type LeaveWorld } from './leave-world.helpers.js';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a cover [${dialect}]`, () => {
    let w: LeaveWorld;
    const url = () => `/api/v1/leave/${w.connectionId}/covers`;
    const body = (over: Record<string, unknown> = {}) => ({ for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], from_day: '2026-11-16', to_day: '2026-11-20', ...over });
    const set = (who: string, over: Record<string, unknown> = {}) => w.send(who, 'POST', url(), body(over));
    const count = async () => (await w.rows(`SELECT id FROM ${w.real('covers')}`)).length;
    const fieldCode = (reply: { body: string }, field: string) => (JSON.parse(reply.body) as { error: { details: { fields: Record<string, { code: string }> } } }).error.details.fields[field]?.code;

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await w.rows(`DELETE FROM ${w.real('covers')}`);
    });

    it('is set by the person themselves, or by HR', async () => {
      const mine = await set('max');
      expect(mine.statusCode, mine.body).toBe(201);
      expect((JSON.parse(mine.body) as { data: Record<string, unknown> }).data).toMatchObject({ for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], from_day: '2026-11-16', to_day: '2026-11-20' });
      await w.rows(`DELETE FROM ${w.real('covers')}`);
      expect((await set('hana', { cover_user_id: w.ids['max'], for_user_id: w.ids['hana'] })).statusCode).toBe(201);
    });

    it('is not for anybody else to set', async () => {
      expect(said(await set('ann'))).toBe('403 LEAVE_NOT_DECIDER');
      expect(await count()).toBe(0);
    });

    it('needs both days, in order', async () => {
      expect(said(await set('max', { to_day: '2026-11-15' }))).toBe('422 VALIDATION_FAILED');
      expect((await w.send('max', 'POST', url(), { for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], from_day: '2026-11-16' })).statusCode).toBe(422);
    });

    it('is never the person, nor their report, nor somebody who cannot decide', async () => {
      const self = await set('max', { cover_user_id: w.ids['max'] });
      expect(fieldCode(self, 'cover_user_id')).toBe('self');
      const report = await set('max', { cover_user_id: w.ids['ann'] });
      expect(fieldCode(report, 'cover_user_id')).toBe('own-report');
      const nobody = await set('hana', { for_user_id: w.ids['hana'], cover_user_id: w.ids['bob'] });
      expect(fieldCode(nobody, 'cover_user_id')).toBe('cannot-decide');
      const stranger = await set('max', { cover_user_id: 'no-such-user' });
      expect(fieldCode(stranger, 'cover_user_id')).toBe('unknown');
      expect(await count()).toBe(0);
    });

    it('is refused for somebody who cannot sign in', async () => {
      await w.meta.db.updateTable('adminium_users').set({ status: 'suspended' } as never).where('id', '=', w.ids['hana']!).execute();
      try {
        expect(fieldCode(await set('max'), 'cover_user_id')).toBe('no-account');
      } finally {
        await w.meta.db.updateTable('adminium_users').set({ status: 'active' } as never).where('id', '=', w.ids['hana']!).execute();
      }
    });

    it('does not overlap another cover of the same person', async () => {
      expect((await set('max')).statusCode).toBe(201);
      expect(said(await set('max', { from_day: '2026-11-20', to_day: '2026-11-24' }))).toBe('409 LEAVE_OVERLAP');
      expect((await set('max', { from_day: '2026-11-21', to_day: '2026-11-24' })).statusCode).toBe(201);
    });

    it('sets one of two sent together', async () => {
      const replies = await Promise.all([set('max'), set('max')]);
      expect(replies.map((reply) => reply.statusCode).sort()).toEqual([201, 409]);
      expect(await count()).toBe(1);
    });

    describe('named by their row of the company', () => {
      const byRow = (who: string, employee: unknown, over: Record<string, unknown> = {}) => w.send(who, 'POST', url(), { for_user_id: w.ids['max'], cover: { employee }, from_day: '2026-11-16', to_day: '2026-11-20', ...over });

      it('reads the account from the row, so the person never needs it', async () => {
        const reply = await byRow('max', 4);
        expect(reply.statusCode, reply.body).toBe(201);
        expect((JSON.parse(reply.body) as { data: Record<string, unknown> }).data).toMatchObject({ for_user_id: w.ids['max'], cover_user_id: w.ids['hana'], cover_employee_id: '4' });
        expect((await w.rows(`SELECT cover_user_id FROM ${w.real('covers')}`)).map((row) => String(row['cover_user_id']))).toEqual([w.ids['hana']]);
        await w.rows(`DELETE FROM ${w.real('covers')}`);
        expect((await byRow('hana', '1', { for_user_id: w.ids['hana'] })).statusCode).toBe(201);
      });

      it('refuses somebody with no account yet, in plain words', async () => {
        await w.rows(`UPDATE ${w.real('employees')} SET user_id = NULL WHERE id = 4`);
        try {
          const reply = await byRow('max', 4);
          expect(said(reply)).toBe('422 VALIDATION_FAILED');
          expect(fieldCode(reply, 'cover')).toBe('not-linked');
          expect((JSON.parse(reply.body) as { error: { message: string } }).error.message).toBe('Hana has no account here yet, so they cannot cover. Invite them first.');
        } finally {
          await w.rows(`UPDATE ${w.real('employees')} SET user_id = '${w.ids['hana']!}' WHERE id = 4`);
        }
        expect(await count()).toBe(0);
      });

      it('judges the row as it judges an account, naming the field it came by', async () => {
        expect(fieldCode(await byRow('max', 999), 'cover')).toBe('unknown');
        expect(fieldCode(await byRow('max', 1), 'cover')).toBe('self');
        expect(fieldCode(await byRow('max', 2), 'cover')).toBe('own-report');
        expect(fieldCode(await byRow('hana', 3, { for_user_id: w.ids['hana'] }), 'cover')).toBe('cannot-decide');
        expect(said(await byRow('ann', 4))).toBe('403 LEAVE_NOT_DECIDER');
        expect(await count()).toBe(0);
      });

      it('takes one of the two ways of naming a cover, not both or neither', async () => {
        expect(said(await byRow('max', 4, { cover_user_id: w.ids['hana'] }))).toBe('422 VALIDATION_FAILED');
        expect(said(await w.send('max', 'POST', url(), { for_user_id: w.ids['max'], from_day: '2026-11-16', to_day: '2026-11-20' }))).toBe('422 VALIDATION_FAILED');
        expect(await count()).toBe(0);
      });
    });

    describe('the list', () => {
      const list = async (who: string) => {
        const reply = await w.get(who, url());
        expect(reply.statusCode, reply.body).toBe(200);
        return (JSON.parse(reply.body) as { data: Record<string, unknown>[] }).data;
      };

      it('answers each cover by name: HR every one with the accounts, anybody else their own and those naming them, without', async () => {
        const set1 = await set('max');
        expect((JSON.parse(set1.body) as { data: { cover_name: string } }).data.cover_name).toBe('Hana');
        await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['hana']!}', '${w.ids['max']!}', '2026-12-01', '2026-12-04')`);
        // One that has ended is not listed.
        await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['hana']!}', '2026-10-01', '2026-10-02')`);
        const hr = await list('hana');
        expect(hr.map((one) => [one['for_name'], one['cover_name'], one['from_day'], one['to_day']])).toEqual([['Max', 'Hana', '2026-11-16', '2026-11-20'], ['Hana', 'Max', '2026-12-01', '2026-12-04']]);
        expect(hr[0]).toMatchObject({ for_employee_id: '1', cover_employee_id: '4', for_user_id: w.ids['max'], cover_user_id: w.ids['hana'] });
        const max = await list('max');
        expect(max).toHaveLength(2);
        expect(Object.keys(max[0]!)).not.toContain('cover_user_id');
        expect(JSON.stringify(max)).not.toContain(String(w.ids['hana']));
        expect(await list('ann')).toEqual([]);
      });
    });

    it('is ended by the person or HR; the cover is told no, and anybody else that it is not there', async () => {
      const id = (JSON.parse((await set('max')).body) as { data: { id: string } }).data.id;
      expect(said(await w.send('ann', 'DELETE', `${url()}/${id}`))).toBe('404 NOT_FOUND');
      await w.rows(`DELETE FROM ${w.real('covers')}`);
      const again = (JSON.parse((await set('hana', { for_user_id: w.ids['hana'], cover_user_id: w.ids['max'] })).body) as { data: { id: string } }).data.id;
      expect(said(await w.send('max', 'DELETE', `${url()}/${again}`))).toBe('403 LEAVE_NOT_DECIDER');
      expect(said(await w.send('hana', 'DELETE', `${url()}/${again}`))).toBe('ok');
      expect(await count()).toBe(0);
      expect(said(await w.send('hana', 'DELETE', `${url()}/${again}`))).toBe('404 NOT_FOUND');
    });
  });
}
