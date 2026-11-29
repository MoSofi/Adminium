// SPDX-License-Identifier: AGPL-3.0-only
/** Who is away, the only colleague reader of leave days, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  person: string;
  name: string;
  label: string;
  days: { day: string; parts: string[] }[];
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`who is away [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const away = async (who: string, from = '2026-11-16', to = '2026-12-15') => {
      const reply = await w.get(who, door(`/away?from=${from}&to=${to}`));
      expect(reply.statusCode, reply.body).toBe(200);
      return { raw: reply.body, rows: (JSON.parse(reply.body) as { data: { rows: Line[] } }).data.rows };
    };
    const approved = async (over: Record<string, unknown> = {}, who = 'ann') => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = (JSON.parse(reply.body) as { data: { id: unknown; updated_at: string } }).data;
      const manager = who === 'ann' || who === 'bob' ? 'max' : 'hana';
      const decided = await w.send(manager, 'POST', door(`/${String(row.id)}/decide`), { to: 'approved', ...(manager === 'hana' ? { note: 'For the test' } : {}), seen: { status: 'pending', updated_at: row.updated_at } });
      expect(said(decided), decided.body).toBe('ok');
    };

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('answers a name, "Away" and the days, and nothing about why', async () => {
      await approved();
      const { rows, raw } = await away('bob');
      expect(rows).toEqual([{ person: String(PERSON.ann), name: 'Ann', label: 'Away', days: ['2026-12-07', '2026-12-08', '2026-12-09'].map((day) => ({ day, parts: ['am', 'pm'] })) }]);
      expect(raw).not.toMatch(/annual|leave_type|approved|state|status|balance/);
    });

    it('does not list somebody who only asked', async () => {
      const reply = await w.ask('ann', asking());
      expect(reply.statusCode).toBe(201);
      expect((await away('bob')).rows).toEqual([]);
    });

    it('does not show me to myself', async () => {
      await approved();
      expect((await away('ann')).rows).toEqual([]);
    });

    it('never shows discreet leave before it has begun', async () => {
      await approved({ leave_type_id: TYPE.parental });
      expect((await away('bob')).rows).toEqual([]);
    });

    it('shows a running absence only up to today, so its end stays private', async () => {
      await approved({ first_day: '2026-11-16', last_day: '2026-11-20' });
      const { rows } = await away('bob');
      expect(rows[0]!.days.map((one) => one.day)).toEqual(['2026-11-16', '2026-11-17']);
    });

    it('shows a sick day as away, with nothing to tell it from leave', async () => {
      const sick = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-away-sick-key-0001' });
      expect(sick.statusCode, sick.body).toBe(201);
      const { rows, raw } = await away('bob');
      expect(rows[0]).toMatchObject({ name: 'Ann', label: 'Away' });
      expect(raw).not.toMatch(/sick|reported/);
    });

    it('hides somebody not listed', async () => {
      await approved();
      await w.rows(`UPDATE ${w.real('employees')} SET listed = ${dialect === 'postgres' ? 'false' : '0'} WHERE id = ${String(PERSON.ann)}`);
      try {
        expect((await away('bob')).rows).toEqual([]);
      } finally {
        await w.rows(`UPDATE ${w.real('employees')} SET listed = ${dialect === 'postgres' ? 'true' : '1'} WHERE id = ${String(PERSON.ann)}`);
      }
    });

    it('refuses a window too far or too long, and somebody who is nobody here', async () => {
      expect((await w.get('bob', door('/away?from=2026-11-01&to=2026-11-17'))).statusCode).toBe(422);
      expect((await w.get('bob', door('/away?from=2026-11-17&to=2027-03-01'))).statusCode).toBe(422);
      expect((await w.get('bob', door('/away?from=2026-11-17&to=2026-12-31'))).statusCode).toBe(422);
      expect((await w.get('owner', door('/away?from=2026-11-17&to=2026-11-18'))).statusCode).toBe(404);
    });
  });
}
