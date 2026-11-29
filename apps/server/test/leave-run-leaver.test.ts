// SPDX-License-Identifier: AGPL-3.0-only
/**
 * SOMEBODY LEAVING through the routes, on SQLite, Postgres and MySQL. The
 * preview says the days owed and what happens to each request; applying needs
 * the leaving announced (or quiet), cuts the year to the last day, closes or
 * ends the leave after it, sets `left_on` and when access ends; undo puts it
 * all back. A refusal from the people door takes everything back with it.
 */
import { leaveCore } from '@adminium/manifest';
import { usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, LEAVE_NOW, leavePeopleDoorManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';

const LAST = '2026-11-30';

interface Line {
  id: string;
  name: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

/** What a full-timer who started in 2020 earns in 2026 up to their last day. */
const earnedTo = (lastDay: string | null): number => leaveCore.englandWales.lotsFor({ started: '2020-01-01', lastDay, terms: [{ from: '2020-01-01', to: null, share: 1000 }] }, 2026).reduce((sum, lot) => sum + lot.amount, 0);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`somebody leaving [${dialect}]`, () => {
    let w: LeaveWorld;
    const door = (rest: string) => `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}${rest}`;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = async (input: Record<string, unknown>, person: number = PERSON.bob): Promise<{ id: string; lines: Line[]; sampleSkipped: number }> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'leaver', scope: { employee_id: String(person) }, input });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[]; sampleSkipped: number } }).data;
      return { id: data.run.id, lines: data.lines, sampleSkipped: data.sampleSkipped };
    };
    const apply = (id: string) => w.send('hana', 'POST', runs(`/${id}/apply`), {});
    const applied = async (id: string) => {
      const reply = await apply(id);
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string; message: string }[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string }[] } }).data;
    };
    /** Bob's leave, asked and, unless left waiting, approved by Max. */
    const leave = async (first: string, last: string, approve = true): Promise<string> => {
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: first, last_day: last }));
      expect(asked.statusCode, asked.body).toBe(201);
      const row = (JSON.parse(asked.body) as { data: { id: unknown; updated_at: string } }).data;
      if (approve) {
        const decided = await w.send('max', 'POST', door(`/${String(row.id)}/decide`), { to: 'approved', seen: { status: 'pending', updated_at: row.updated_at } });
        expect(said(decided), decided.body).toBe('ok');
      }
      return String(row.id);
    };
    const requests = async () => Object.fromEntries((await w.rows(`SELECT id, status, last_day, units FROM ${w.real('leave_requests')} WHERE employee_id = '${String(PERSON.bob)}'`)).map((row) => [String(row['id']), `${String(row['status'])}:${String(row['last_day']).slice(0, 10)}:${String(row['units'])}`]));
    const leftOn = async (person: number = PERSON.bob) => {
      const value = (await w.rows(`SELECT left_on FROM ${w.real('employees')} WHERE id = ${String(person)}`))[0]!['left_on'];
      return value === null ? null : (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10);
    };
    const accessEnd = async (who: string) => (await usersRepo(w.meta).findById(w.ids[who]!))!.accessEndsAt;
    const entries = async () => (await w.rows(`SELECT kind, out_units, post_key FROM ${w.real('leave_entries')} WHERE employee_id = '${String(PERSON.bob)}' AND kind = 'terms'`)).map((row) => `${String(row['post_key']).split(':').slice(0, 3).join(':').replace(/-\d+$/, '')}:${String(row['out_units'])}`);

    let made: { within: string; across: string; waiting: string; after: string };

    beforeAll(async () => {
      w = await leaveWorld(dialect, leavePeopleDoorManifest());
    }, 240_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
      for (const who of ['bob', 'hana']) await usersRepo(w.meta).setAccessEnd(w.ids[who]!, null, LEAVE_NOW);
      made = { within: await leave('2026-11-23', '2026-11-23'), across: await leave('2026-11-27', '2026-12-02'), waiting: await leave('2026-12-07', '2026-12-09', false), after: await leave('2026-12-14', '2026-12-14') };
    });

    it('previews the days owed and what happens to each request, and touches nothing', async () => {
      const before = await requests();
      const run = await preview({ last_day: LAST });
      expect(run.lines).toHaveLength(1);
      const [line] = run.lines;
      expect(line).toMatchObject({ name: 'Bob', outcome: 'previewed', error: null });
      const figures = line!.figures as { requests: { id: string; to: string }[]; releases: string[]; statement: { code: string; year: number; earned: number; carried: number; taken: number; difference: number }[]; cuts: { year: number; tiers: { delta: number }[] }[] };
      expect(Object.fromEntries(figures.requests.map((one) => [one.id, one.to]))).toEqual({ [made.across]: 'ends', [made.waiting]: 'closed', [made.after]: 'closed' });
      // Two days of the leave across the last day, three waiting, one after.
      expect(figures.releases).toHaveLength(12);
      const earned = earnedTo(LAST);
      expect(earned).toBeLessThan(earnedTo(null));
      expect(figures.cuts).toEqual([{ typeId: expect.any(String) as unknown, year: 2026, tiers: [expect.objectContaining({ delta: earned - earnedTo(null) })] }]);
      // Taken: the day within and the two days of the leave across it, up to the last day.
      expect(figures.statement).toEqual([expect.objectContaining({ code: 'annual', year: 2026, earned, carried: 0, taken: 3000, difference: earned - 3000 })]);
      expect(await requests()).toEqual(before);
      expect(await leftOn()).toBeNull();
    });

    it('is not applied until the leaving is announced', async () => {
      const run = await preview({ last_day: LAST });
      const reply = await apply(run.id);
      expect(said(reply), reply.body).toBe('409 LEAVE_NOT_ANNOUNCED');
      expect(await leftOn()).toBeNull();
      expect(await accessEnd('bob')).toBeNull();
    });

    it('applies once announced: the leave after the last day goes, the year is cut, the date is set, access ends, and the person is told', async () => {
      const run = await preview({ last_day: LAST, announced: true });
      const [line] = run.lines;
      expect((await applied(run.id)).applied).toEqual([line!.id]);
      expect(await requests()).toEqual({ [made.within]: 'approved:2026-11-23:1000', [made.across]: 'approved:2026-11-30:2000', [made.waiting]: 'closed:2026-12-09:3000', [made.after]: 'closed:2026-12-14:1000' });
      expect((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.bob)}' AND live IS NOT NULL AND day > '${LAST}'`))[0]!['n']).toEqual(dialect === 'postgres' ? '0' : 0);
      expect(await leftOn()).toBe(LAST);
      const ends = await accessEnd('bob');
      // The end of the last day in London, where Bob is.
      expect(ends).toBe(Date.UTC(2026, 11, 1));
      expect(await entries()).toEqual([`terms-out:2026:leaving:${String(earnedTo(null) - earnedTo(LAST))}`]);
      const kinds = (await w.rows(`SELECT kind FROM ${w.real('request_events')} WHERE kind LIKE 'leaving-%' ORDER BY id`)).map((row) => String(row['kind']));
      expect(kinds.sort()).toEqual(['leaving-closed', 'leaving-closed', 'leaving-ended']);
      expect(await w.rows(`SELECT person_user_id, kind FROM ${w.real('notices')} WHERE kind = 'adjusted'`)).toEqual([{ person_user_id: w.ids['bob'], kind: 'adjusted' }]);
      // Applied twice, nothing more.
      expect((await applied(run.id)).applied).toEqual([]);
      expect(await entries()).toHaveLength(1);
      // A second leaving for somebody who has left is refused on its line.
      const again = await preview({ last_day: '2026-12-31', announced: true });
      expect(again.lines[0]).toMatchObject({ outcome: 'error' });
      expect(again.lines[0]!.error).toContain('already left');
    });

    it('is undone whole: the leave, the year, the date and access as they were, and nobody told', async () => {
      const before = await requests();
      const run = await preview({ last_day: LAST, announced: true });
      expect((await applied(run.id)).applied).toHaveLength(1);
      const told = (await w.rows(`SELECT id FROM ${w.real('notices')}`)).length;
      const done = await undo(run.id, [run.lines[0]!.id]);
      expect(done.refused).toEqual([]);
      expect(await requests()).toEqual(before);
      expect(await leftOn()).toBeNull();
      expect(await accessEnd('bob')).toBeNull();
      expect(await entries()).toEqual([]);
      expect((await w.rows(`SELECT COUNT(*) AS n FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.bob)}' AND live IS NOT NULL`))[0]!['n']).toEqual(dialect === 'postgres' ? '18' : 18);
      expect((await w.rows(`SELECT id FROM ${w.real('notices')}`)).length).toBe(told);
      // The request across the last day decides again as it did, through the door.
      const card = await w.get('bob', door(`/${made.across}/card`));
      expect((JSON.parse(card.body) as { data: { last_day: string; status: string } }).data).toMatchObject({ status: 'approved', last_day: '2026-12-02' });
    });

    it('is applied quietly without an announcement, and nobody is told', async () => {
      const run = await preview({ last_day: LAST, quiet: true });
      expect((await applied(run.id)).applied).toHaveLength(1);
      expect(await leftOn()).toBe(LAST);
      expect(await w.rows(`SELECT id FROM ${w.real('notices')} WHERE kind = 'adjusted'`)).toEqual([]);
    });

    it('takes everything back when the people door refuses: HR can\'t end their own access', async () => {
      const run = await preview({ last_day: LAST, announced: true }, PERSON.hana);
      const result = await applied(run.id);
      expect(result.applied).toEqual([]);
      expect(result.failed).toEqual([expect.objectContaining({ code: 'CONFLICT' })]);
      expect(await leftOn(PERSON.hana)).toBeNull();
      expect(await accessEnd('hana')).toBeNull();
    });

    it('writes the year of the last day on the run, and refuses a year that is not it', async () => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2027-01-15' } });
      expect(reply.statusCode, reply.body).toBe(201);
      const run = (JSON.parse(reply.body) as { data: { run: { id: string; year: number | null } } }).data.run;
      expect(run.year).toBe(2027);
      expect((await w.rows(`SELECT year FROM ${w.real('period_runs')} WHERE id = ${run.id}`)).map((row) => Number(row['year']))).toEqual([2027]);
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'leaver', year: 2027, scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2027-01-15' } }))).toBe('ok');
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'leaver', year: 2026, scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2027-01-15' } }))).toBe('422 VALIDATION_FAILED');
    });

    it('refuses what is not a leaving', async () => {
      const bad = async (body: Record<string, unknown>) => said(await w.send('hana', 'POST', runs(), { kind: 'leaver', ...body }));
      expect(await bad({ scope: { employee_id: String(PERSON.bob) } })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ input: { last_day: LAST } })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ scope: { employee_id: String(PERSON.bob) }, input: { last_day: LAST, announced: 'yes' } })).toBe('422 VALIDATION_FAILED');
      expect(await bad({ scope: { employee_id: '999' }, input: { last_day: LAST } })).toBe('404 NOT_FOUND');
      expect(said(await w.send('bob', 'POST', runs(), { kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: LAST } }))).toBe('404 NOT_FOUND');
      const early = await preview({ last_day: '2019-12-31' });
      expect(early.lines[0]).toMatchObject({ outcome: 'error' });
    });

  });
}
