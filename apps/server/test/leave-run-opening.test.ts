// SPDX-License-Identifier: AGPL-3.0-only
/**
 * OPENING BALANCES through the routes, on SQLite, Postgres and MySQL: what a
 * company brings over before go-live comes in as a year opened with what was
 * taken before it, and agreed leave as approved requests, asking and telling
 * nobody. Refused after go-live, and for anybody whose leave is already kept
 * here. Undo takes the person back to nothing kept.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

const GO_LIVE = '2026-12-01';

interface Line {
  id: string;
  name: string;
  employee_id: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`opening balances [${dialect}]`, () => {
    let w: LeaveWorld;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = async (input: Record<string, unknown>): Promise<{ id: string; lines: Line[] }> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'opening', input: { go_live: GO_LIVE, ...input } });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
      return { id: data.run.id, lines: data.lines };
    };
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string }[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string }[] } }).data;
    };
    const lineOf = (run: { lines: Line[] }, person: number): Line => run.lines.find((line) => line.employee_id === String(person))!;
    const yearsOf = async (who: string) => (JSON.parse((await w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`)).body) as { data: { types: { code: string; years: { year: number; left: number; taken: number; booked: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;
    const count = async (ref: string, person: number) => Number((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real(ref)} WHERE employee_id = '${String(person)}'`))[0]!['n']);
    const bob = { balances: [{ employee_id: String(PERSON.bob), left: 7000 }], agreed: [{ employee_id: String(PERSON.bob), first_day: '2026-12-14', last_day: '2026-12-14' }, { employee_id: String(PERSON.bob), first_day: '2027-01-05', last_day: '2027-01-05' }], file: 'foundry-balances.csv' };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('previews what was left on go-live, before and after, and keeps nothing', async () => {
      const run = await preview(bob);
      expect(run.lines).toHaveLength(1);
      expect(lineOf(run, PERSON.bob)).toMatchObject({ outcome: 'previewed', error: null });
      expect(lineOf(run, PERSON.bob).figures).toMatchObject({ goLive: GO_LIVE, file: 'foundry-balances.csv', balance: { year: 2026, gives: 25_000, left: 7000, taken: 18_000 }, before: 25_000, after: 6000 });
      expect(await count('leave_lots', PERSON.bob)).toBe(0);
    });

    it('brings the year in with what was taken before go-live, and agreed leave as approved, telling nobody', async () => {
      const run = await preview(bob);
      expect((await apply(run.id)).applied).toHaveLength(1);
      const years = await yearsOf('bob');
      expect(years.find((one) => one.year === 2026)).toMatchObject({ left: 6000, booked: 1000 });
      expect(years.find((one) => one.year === 2027)!.left).toBe(24_000);
      const requests = await w.rows(`SELECT status, first_day FROM ${w.real('leave_requests')} WHERE employee_id = ${String(PERSON.bob)} ORDER BY first_day`);
      expect(requests.map((row) => `${String(row['status'])}:${String(row['first_day']).slice(0, 10)}`)).toEqual(['approved:2026-12-14', 'approved:2027-01-05']);
      expect((await w.rows(`SELECT kind FROM ${w.real('request_events')}`)).map((row) => String(row['kind']))).toEqual(['brought-over', 'brought-over']);
      expect(await w.rows(`SELECT id FROM ${w.real('notices')}`)).toEqual([]);
      expect((await w.rows(`SELECT out_units FROM ${w.real('leave_entries')} WHERE kind = 'opening'`)).map((row) => Number(row['out_units']))).toEqual([18_000]);
      // Applied twice, nothing more.
      expect((await apply(run.id)).applied).toEqual([]);
      expect(await count('leave_requests', PERSON.bob)).toBe(2);
    });

    it('gives the rest as a lot of its own when more was left than the year gives', async () => {
      const run = await preview({ balances: [{ employee_id: String(PERSON.ann), left: 30_000 }] });
      expect(lineOf(run, PERSON.ann).figures).toMatchObject({ balance: { taken: -5000 }, after: 30_000 });
      await apply(run.id);
      expect((await yearsOf('ann')).find((one) => one.year === 2026)!.left).toBe(30_000);
    });

    it('is undone back to nothing kept, and refused once leave is kept since', async () => {
      const run = await preview(bob);
      await apply(run.id);
      const line = lineOf(run, PERSON.bob).id;
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-21', last_day: '2026-12-21' }));
      expect(asked.statusCode, asked.body).toBe(201);
      expect((await undo(run.id, [line])).refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_MOVED_SINCE' })]);
      const id = String((JSON.parse(asked.body) as { data: { id: unknown } }).data.id);
      const dayIds = (await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE request_id = '${id}'`)).map((row) => `'${String(row['id'])}'`);
      await w.rows(`DELETE FROM ${w.real('leave_day_lots')} WHERE day_id IN (${dayIds.join(', ')})`);
      await w.rows(`DELETE FROM ${w.real('leave_days')} WHERE request_id = '${id}'`);
      await w.rows(`DELETE FROM ${w.real('request_events')} WHERE request_id = '${id}'`);
      await w.rows(`DELETE FROM ${w.real('notices')} WHERE request_id = '${id}'`);
      await w.rows(`DELETE FROM ${w.real('leave_requests')} WHERE id = ${id}`);
      expect((await undo(run.id, [line])).undone).toEqual([line]);
      for (const ref of ['leave_requests', 'leave_lots', 'leave_days', 'leave_entries', 'leave_balances']) expect(await count(ref, PERSON.bob), ref).toBe(0);
    });

    it('refuses after go-live, and for somebody whose leave is already kept', async () => {
      const late = await w.send('hana', 'POST', runs(), { kind: 'opening', input: { go_live: '2026-11-01', balances: [{ employee_id: String(PERSON.bob), left: 1000 }] } });
      expect((JSON.parse(late.body) as { data: { lines: Line[] } }).data.lines[0]!.error).toContain('before go-live');
      const asked = await w.ask('ann', asking());
      expect(asked.statusCode, asked.body).toBe(201);
      const run = await preview({ balances: [{ employee_id: String(PERSON.ann), left: 1000 }] });
      expect(lineOf(run, PERSON.ann)).toMatchObject({ outcome: 'error' });
      expect(lineOf(run, PERSON.ann).error).toContain('already kept here');
    });

    it('writes the year of the go-live day on the run, and refuses a year that is not it', async () => {
      const input = { go_live: GO_LIVE, balances: [{ employee_id: String(PERSON.bob), left: 1000 }] };
      const reply = await w.send('hana', 'POST', runs(), { kind: 'opening', input });
      expect(reply.statusCode, reply.body).toBe(201);
      const run = (JSON.parse(reply.body) as { data: { run: { id: string; year: number | null } } }).data.run;
      const year = Number(GO_LIVE.slice(0, 4));
      expect(run.year).toBe(year);
      expect((await w.rows(`SELECT year FROM ${w.real('period_runs')} WHERE id = ${run.id}`)).map((row) => Number(row['year']))).toEqual([year]);
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'opening', year: year - 1, input }))).toBe('422 VALIDATION_FAILED');
    });

    it('refuses what is not an opening', async () => {
      const bad = async (input: Record<string, unknown>) => said(await w.send('hana', 'POST', runs(), { kind: 'opening', input }));
      expect(await bad({ balances: [{ employee_id: String(PERSON.bob), left: 1000 }] })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ go_live: GO_LIVE })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ go_live: GO_LIVE, balances: [{ employee_id: '999', left: 1000 }] })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ go_live: GO_LIVE, balances: [{ employee_id: String(PERSON.bob), left: -1 }] })).toBe('422 VALIDATION_FAILED');
      const before = await preview({ agreed: [{ employee_id: String(PERSON.bob), first_day: '2026-11-30', last_day: '2026-11-30' }] });
      expect(lineOf(before, PERSON.bob).error).toContain('previous records');
      const sick = await preview({ agreed: [{ employee_id: String(PERSON.bob), type: 'sick', first_day: '2026-12-14', last_day: '2026-12-14' }] });
      expect(lineOf(sick, PERSON.bob)).toMatchObject({ outcome: 'error' });
      expect(said(await w.send('bob', 'POST', runs(), { kind: 'opening', input: { go_live: GO_LIVE, balances: [{ employee_id: String(PERSON.bob), left: 1000 }] } }))).toBe('404 NOT_FOUND');
    });
  });
}
