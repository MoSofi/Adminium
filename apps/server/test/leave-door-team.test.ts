// SPDX-License-Identifier: AGPL-3.0-only
/** A manager's direct reports and HR's anyone, each day judged alone, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS } from './whole-server.helpers.js';
import { asking, awayToday, clearLeave, leaveDoorWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Day {
  day: string;
  parts: string[];
  state?: string;
  type?: { code: string };
  label?: string;
}
interface Line {
  person: string;
  name: string;
  days: Day[];
}

const WINDOW = '?from=2026-11-16&to=2026-12-20';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the team [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const team = async (who: string, query = WINDOW) => {
      const reply = await w.get(who, door(`/team${query}`));
      expect(reply.statusCode, reply.body).toBe(200);
      return { raw: reply.body, lines: (JSON.parse(reply.body) as { data: Line[] }).data };
    };
    const make = async (over: Record<string, unknown> = {}, who = 'ann') => {
      const reply = await w.ask(who, asking(over));
      expect(reply.statusCode, reply.body).toBe(201);
    };
    const since = (day: string) => w.rows(`UPDATE ${w.real('employees')} SET manager_since = '${day}' WHERE id = ${String(PERSON.ann)}`);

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

    it('shows a manager their direct reports, with the type', async () => {
      await make();
      await make({ employee_id: PERSON.bob, first_day: '2026-12-14', last_day: '2026-12-14' }, 'bob');
      await make({ employee_id: PERSON.hana, first_day: '2026-12-14', last_day: '2026-12-14' }, 'hana');
      const { lines } = await team('max');
      expect(lines.map((line) => line.name).sort()).toEqual(['Ann', 'Bob']);
      const ann = lines.find((line) => line.name === 'Ann')!;
      expect(ann.days.map((day) => day.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
      expect(ann.days[0]).toEqual({ day: '2026-12-07', parts: ['am', 'pm'], state: 'pending', type: expect.objectContaining({ code: 'annual' }) as unknown });
    });

    it('shows HR anyone, and every type on every day', async () => {
      await make({ leave_type_id: TYPE.parental });
      await since('2026-12-08');
      const { lines } = await team('hana');
      expect(lines.map((line) => line.name)).toEqual(['Ann']);
      expect(lines[0]!.days.every((day) => day.type?.code === 'parental')).toBe(true);
    });

    it('does not reach past a direct report, or give a cover anything', async () => {
      await make();
      expect((await team('cora')).lines).toEqual([]);
      await w.rows(`INSERT INTO ${w.real('covers')} (for_user_id, cover_user_id, from_day, to_day) VALUES ('${w.ids['max']!}', '${w.ids['nia']!}', '2026-11-16', '2026-11-20')`);
      await awayToday(w, PERSON.max, 'max');
      expect((await team('nia')).lines).toEqual([]);
      expect((await w.get('nia', door(`/team${WINDOW}&person=${String(PERSON.ann)}`))).statusCode).toBe(404);
      expect((await w.get('cora', door(`/team${WINDOW}&person=${String(PERSON.ann)}`))).statusCode).toBe(404);
      expect((await w.get('bob', door(`/team${WINDOW}&person=${String(PERSON.ann)}`))).statusCode).toBe(404);
    });

    it('answers one named report, even with nothing booked', async () => {
      const { lines } = await team('max', `${WINDOW}&person=${String(PERSON.bob)}`);
      expect(lines).toEqual([{ person: String(PERSON.bob), name: 'Bob', days: [] }]);
    });

    it('judges a discreet type day by day from manager_since', async () => {
      await make({ leave_type_id: TYPE.parental });
      await w.rows(`UPDATE ${w.real('leave_days')} SET state = 'approved'`);
      await since('2026-12-08');
      const { lines, raw } = await team('max');
      const [early, ...rest] = lines[0]!.days;
      expect(early).toEqual({ day: '2026-12-07', parts: ['am', 'pm'], label: 'Away' });
      expect(rest.map((day) => day.type?.code)).toEqual(['parental', 'parental']);
      expect(raw.match(/parental/g)).toHaveLength(2);
    });

    it('says nothing of a sick day from before they were the manager, not even its state', async () => {
      const sick = await w.send('ann', 'POST', door('/sick'), { first_day: '2026-11-17', client_key: 'leave-team-sick-key-0001' });
      expect(sick.statusCode, sick.body).toBe(201);
      await since('2026-11-18');
      const { lines, raw } = await team('max');
      expect(lines[0]!.days[0]).toEqual({ day: '2026-11-17', parts: ['am', 'pm'], label: 'Away' });
      expect(raw).not.toMatch(/sick|reported/);
    });

    it('leaves out a hidden day still waiting to be decided', async () => {
      await make({ leave_type_id: TYPE.parental });
      await since('2026-12-08');
      const { lines } = await team('max');
      expect(lines[0]!.days.map((day) => day.day)).toEqual(['2026-12-08', '2026-12-09']);
    });

    it('refuses a window backwards or too long', async () => {
      expect((await w.get('max', door('/team?from=2026-12-20&to=2026-11-16'))).statusCode).toBe(422);
      expect((await w.get('max', door('/team?from=2026-01-01&to=2026-12-31'))).statusCode).toBe(422);
      expect((await w.get('max', door('/team?from=2026-02-30&to=2026-03-01'))).statusCode).toBe(422);
    });
  });
}
