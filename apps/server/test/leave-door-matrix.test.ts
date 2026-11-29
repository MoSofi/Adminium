// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DOOR'S INVARIANTS, each door as each role, on SQLite, Postgres and MySQL,
 * and who is told when the person deciding changes.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const [CORA, NIA] = [5, 6];
const NAMES_LEAVE = /annual|parental|sick|unpaid|toil|leave_type|balance|lots?\b|"events"|ledger|hadLastYear/i;

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the door's invariants [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const made = (reply: Reply) => (JSON.parse(reply.body) as { data: { id: unknown; status: string; updated_at: string } }).data;
    const ask = async (over: Record<string, unknown> = {}, who = 'ann') => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
      const row = made(reply);
      return { ...row, id: String(row.id) };
    };
    const decide = (who: string, row: { id: string; status: string; updated_at: string }, to = 'approved', note?: string) => w.send(who, 'POST', door(`/${row.id}/decide`), { to, ...(note === undefined ? {} : { note }), seen: { status: row.status, updated_at: row.updated_at } });
    const cover = (to = '2026-11-20') => w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '${to}')`);
    const told = async (id: string) => (await w.rows(`SELECT employee_id, reason, kind FROM ${w.real('notices')} WHERE request_id = '${id}' ORDER BY id`)).map((row) => `${String(row['kind'])}:${String(row['employee_id'])}:${String(row['reason'])}`);

    beforeAll(async () => {
      w = await leaveDoorWorld(dialect);
      await w.rows(`INSERT INTO ${w.real('absence_limits')} (id, department_id, first_day, last_day, places, requests_close_on) VALUES (1, NULL, '2026-12-07', '2026-12-18', 1, '2026-11-30')`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 1 WHERE id IN (2, 3)`);
      await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 5 WHERE id = 1`);
      await w.rows(`UPDATE ${w.real('employees')} SET manager_id = NULL WHERE id = 5`);
    });

    it.each(['cover', 'next-up'] as const)('no door gives a %s a type, a balance or an event', async (as) => {
      const row = await ask();
      await awayToday(w, PERSON.max, 'max');
      if (as === 'cover') await cover();
      const who = as === 'cover' ? 'nia' : 'cora';
      const replies: [string, Reply][] = [
        ['card', await w.get(who, door(`/${row.id}/card`))],
        ['queue', await w.get(who, door('/queue'))],
        ['team', await w.get(who, door('/team?from=2026-11-16&to=2026-12-20'))],
        ['away', await w.get(who, door('/away?from=2026-11-16&to=2026-12-15'))],
        ['contested', await w.send(who, 'POST', door('/contested/preview'), { limitId: '1', days: ['2026-12-07'] })],
        ['decide', await decide(who, row)],
      ];
      for (const [name, reply] of replies) {
        expect(reply.statusCode, `${name}: ${reply.body}`).toBe(200);
        expect(reply.body, name).not.toMatch(NAMES_LEAVE);
      }
      expect(JSON.parse(replies[0]![1].body)).toMatchObject({ data: { as, label: 'Time off', fits: true } });
      expect((JSON.parse(replies[2]![1].body) as { data: unknown[] }).data.filter((line) => (line as { name: string }).name === 'Ann')).toEqual([]);
    });

    it('takes a cover\'s reach away the day their dates end', async () => {
      const row = await ask();
      await awayToday(w, PERSON.max, 'max');
      await cover('2026-11-16');
      expect((await w.get('nia', door(`/${row.id}/card`))).statusCode).toBe(404);
      expect(JSON.parse((await w.get('nia', door('/queue'))).body)).toMatchObject({ data: [], badge: '0' });
      expect(said(await decide('nia', row))).toBe('404 NOT_FOUND');
      expect((await w.send('nia', 'POST', door('/contested/preview'), { limitId: '1', days: ['2026-12-07'] })).statusCode).toBe(404);
    });

    it('lets nobody decide their own, whatever else they are', async () => {
      const ann = await ask();
      expect(said(await decide('ann', ann))).toBe('403 LEAVE_NOT_DECIDER');
      const max = await ask({ employee_id: PERSON.max, first_day: '2026-12-14', last_day: '2026-12-14' }, 'max');
      expect(said(await decide('max', max))).toBe('403 LEAVE_NOT_DECIDER');
      const hana = await ask({ employee_id: PERSON.hana, first_day: '2026-12-15', last_day: '2026-12-15' }, 'hana');
      expect(said(await decide('hana', hana, 'approved', 'As HR'))).toBe('403 LEAVE_NOT_DECIDER');
    });

    it('never hands a discreet request to a cover or the next person up', async () => {
      const row = await ask({ leave_type_id: TYPE.parental });
      await awayToday(w, PERSON.max, 'max');
      await cover();
      for (const who of ['nia', 'cora']) {
        expect((await w.get(who, door(`/${row.id}/card`))).statusCode, who).toBe(404);
        expect((JSON.parse((await w.get(who, door('/queue'))).body) as { data: unknown[] }).data, who).toEqual([]);
        expect(said(await decide(who, row))).toBe('404 NOT_FOUND');
      }
      expect((JSON.parse((await w.get('hana', door('/queue'))).body) as { data: unknown[] }).data).toHaveLength(1);
    });

    it('climbs a loop of managers and still finds somebody', async () => {
      const row = await ask();
      await w.rows(`UPDATE ${w.real('employees')} SET manager_id = 1 WHERE id = 5`);
      await awayToday(w, PERSON.max, 'max');
      await awayToday(w, CORA, 'cora');
      const hana = JSON.parse((await w.get('hana', door('/queue'))).body) as { data: { id: string }[] };
      expect(hana.data.map((line) => line.id)).toEqual([row.id]);
      expect(said(await decide('hana', row))).toBe('ok');
    });

    describe('who is told', () => {
      it('tells a new manager of what waits, once', async () => {
        const row = await ask();
        expect(await told(row.id)).toEqual([`asked:${String(PERSON.max)}:manager`]);
        const moved = await w.change('owner', 'employees', PERSON.ann, { manager_id: CORA });
        expect(moved.statusCode, moved.body).toBe(200);
        expect(await told(row.id)).toEqual([`asked:${String(PERSON.max)}:manager`, `asked:${String(CORA)}:manager`]);
        const again = await w.change('owner', 'employees', PERSON.ann, { name: 'Ann B' });
        expect(again.statusCode, again.body).toBe(200);
        await w.rows(`UPDATE ${w.real('employees')} SET name = 'Ann' WHERE id = 2`);
        expect(await told(row.id)).toHaveLength(2);
      });

      it('tells a cover when they are named, and not twice', async () => {
        const row = await ask();
        await awayToday(w, PERSON.max, 'max');
        const body = { for_user_id: w.ids['max'], cover_user_id: w.ids['nia'], from_day: '2026-11-16', to_day: '2026-11-20' };
        const set = await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/covers`, body);
        expect(set.statusCode, set.body).toBe(201);
        const id = (JSON.parse(set.body) as { data: { id: string } }).data.id;
        expect(await told(row.id)).toContain(`asked:${String(NIA)}:cover`);
        expect(said(await w.send('max', 'DELETE', `/api/v1/leave/${w.connectionId}/covers/${id}`))).toBe('ok');
        expect(await told(row.id)).toContain(`asked:${String(CORA)}:next-up`);
        expect((await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/covers`, body)).statusCode).toBe(201);
        expect((await told(row.id)).filter((one) => one === `asked:${String(NIA)}:cover`)).toHaveLength(1);
      });

      it('never tells a cover of a discreet request', async () => {
        const row = await ask({ leave_type_id: TYPE.parental });
        await awayToday(w, PERSON.max, 'max');
        const set = await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/covers`, { for_user_id: w.ids['max'], cover_user_id: w.ids['nia'], from_day: '2026-11-16', to_day: '2026-11-20' });
        expect(set.statusCode, set.body).toBe(201);
        const heard = await told(row.id);
        expect(heard.some((one) => one.includes(`:${String(NIA)}:`))).toBe(false);
        expect(heard).toContain(`asked:${String(PERSON.hana)}:hr`);
      });

      it('holds no type in any notice', async () => {
        const row = await ask();
        await decide('max', row);
        const rows = await w.rows(`SELECT * FROM ${w.real('notices')}`);
        expect(JSON.stringify(rows)).not.toMatch(/annual|leave_type/);
      });
    });
  });
}
