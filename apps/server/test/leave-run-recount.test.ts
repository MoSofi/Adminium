// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE RECOUNT through its routes, on SQLite, Postgres and MySQL: a calendar
 * or pattern changed after days were booked, previewed per person, applied as
 * the difference, told to the person, and taken back newest first.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  id: string;
  name: string;
  outcome: string;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`recounting [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = async (body: Record<string, unknown> = { kind: 'recount', year: 2026, input: { reason: 'Extra bank holiday' } }): Promise<{ id: string; lines: Line[] }> => {
      const reply = await w.send('hana', 'POST', runs(), body);
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
      return { id: data.run.id, lines: data.lines };
    };
    const lineOf = (run: { lines: Line[] }, name: string): Line | undefined => run.lines.find((line) => line.name === name);
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: unknown[]; skipped: string[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string; message: string }[] } }).data;
    };
    let dayId = 100;
    // The world wrote its own ids, so Postgres's sequence never moved: these take theirs too.
    const holiday = (day: string, name = 'Extra day') => w.rows(`INSERT INTO ${w.real('days')} (id, location_id, day, name, kind) VALUES (${String((dayId += 1))}, '1', '${day}', '${name}', 'holiday')`);
    const ask = async (first: string, last: string, person: number = PERSON.ann, who = 'ann'): Promise<string> => {
      const reply: Reply = await w.ask(who, asking({ employee_id: person, first_day: first, last_day: last }));
      expect(reply.statusCode, reply.body).toBe(201);
      return String((JSON.parse(reply.body) as { data: { id: unknown } }).data.id);
    };
    const daysOf = async (person: number) => (await w.rows(`SELECT day, part, units, live, state, kind FROM ${w.real('leave_days')} WHERE employee_id = '${String(person)}' ORDER BY day, part, id`)).map((row) => `${String(row['day']).slice(0, 10)}:${String(row['part'])}:${String(row['units'])}:${row['live'] === null ? '-' : 'live'}:${String(row['state'])}:${String(row['kind'])}`);
    const request = async (id: string) => (await w.rows(`SELECT units FROM ${w.real('leave_requests')} WHERE id = ${id}`))[0]!;
    const usedOf = async (person: number, year: number) => Number((await w.rows(`SELECT SUM(used) AS used FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' AND source_year = ${String(year)}`))[0]!['used'] ?? 0);
    /** A pattern of these weekdays, given to one person from the start. */
    const pattern = async (person: number, id: number, days: string[]) => {
      await w.rows(`INSERT INTO ${w.real('work_patterns')} (id, weeks) VALUES (${String(id)}, 1)`);
      for (const [i, day] of days.entries()) await w.rows(`INSERT INTO ${w.real('pattern_days')} (id, pattern_id, week, weekday, hours) VALUES (${String(id * 10 + i)}, ${String(id)}, 1, '${day}', 8)`);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET pattern_id = ${String(id)} WHERE employee_id = ${String(person)}`);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clearLeave(w);
      await w.rows(`DELETE FROM ${w.real('days')} WHERE day <> '2026-12-25'`);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET pattern_id = 1, share = 1000`);
      await w.rows(`DELETE FROM ${w.real('pattern_days')} WHERE pattern_id <> 1`);
      await w.rows(`DELETE FROM ${w.real('work_patterns')} WHERE id <> 1`);
    });

    it('hands back a booked day a new public holiday falls on, and tells the person', async () => {
      const id = await ask('2026-12-07', '2026-12-09');
      await holiday('2026-12-08');
      const run = await preview();
      expect(run.lines.map((line) => line.name)).toEqual(['Ann']);
      expect(lineOf(run, 'Ann')!.figures).toMatchObject({ year: 2026, reason: 'Extra bank holiday', before: 1000, after: 0, unbooked: [], changes: [{ day: '2026-12-08', part: 'am', from: 500, to: 0 }, { day: '2026-12-08', part: 'pm', from: 500, to: 0 }] });
      expect((await apply(run.id)).applied).toHaveLength(1);
      expect((await daysOf(PERSON.ann)).filter((one) => one.startsWith('2026-12-08'))).toEqual(['2026-12-08:am:500:-:released:leave', '2026-12-08:pm:500:-:released:leave']);
      expect(Number((await request(id))['units'])).toBe(2000);
      expect(await usedOf(PERSON.ann, 2026)).toBe(2000);
      const [event] = await w.rows(`SELECT kind, by_user_id, as_role FROM ${w.real('request_events')} WHERE request_id = '${id}' AND kind = 'recounted'`);
      expect(event).toMatchObject({ kind: 'recounted', by_user_id: w.ids['hana'], as_role: 'hr' });
      expect(await w.rows(`SELECT kind, reason FROM ${w.real('notices')} WHERE employee_id = '${String(PERSON.ann)}' AND kind = 'adjusted'`)).toEqual([{ kind: 'adjusted', reason: 'yours' }]);
      // Applied again, or previewed again, nothing more moves.
      expect((await apply(run.id)).skipped).toHaveLength(1);
      expect((await preview()).lines).toEqual([]);
    });

    it('touches only the person a run is scoped to', async () => {
      await ask('2026-12-07', '2026-12-09');
      await ask('2026-12-07', '2026-12-09', PERSON.bob, 'bob');
      await holiday('2026-12-08');
      const run = await preview({ kind: 'recount', year: 2026, scope: { employee_id: String(PERSON.bob) }, input: { reason: 'Extra bank holiday' } });
      expect(run.lines.map((line) => line.name)).toEqual(['Bob']);
      expect((await apply(run.id)).applied).toHaveLength(1);
      expect((await daysOf(PERSON.ann)).filter((one) => one.startsWith('2026-12-08'))).toEqual(['2026-12-08:am:500:live:pending:leave', '2026-12-08:pm:500:live:pending:leave']);
      expect((await daysOf(PERSON.bob)).filter((one) => one.startsWith('2026-12-08'))).toEqual(['2026-12-08:am:500:-:released:leave', '2026-12-08:pm:500:-:released:leave']);
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'recount', year: 2026, scope: { employee_id: '999' } }))).toBe('404 NOT_FOUND');
    });

    it('counts a changed pattern, and lists a day now worked in the leave for HR without booking it', async () => {
      const id = await ask('2026-12-11', '2026-12-14');
      await pattern(PERSON.ann, 2, ['tue', 'wed', 'thu', 'fri', 'sat']);
      const run = await preview();
      const line = lineOf(run, 'Ann')!;
      expect(line.figures).toMatchObject({ before: 1000, after: 0, unbooked: ['2026-12-12'], changes: [{ day: '2026-12-14', to: 0 }, { day: '2026-12-14', to: 0 }] });
      await apply(run.id);
      expect(Number((await request(id))['units'])).toBe(1000);
      expect((await daysOf(PERSON.ann)).filter((one) => one.includes(':live:'))).toEqual(['2026-12-11:am:500:live:pending:leave', '2026-12-11:pm:500:live:pending:leave']);
    });

    it('lists, and never posts, a person whose only news is a day now worked', async () => {
      await ask('2026-12-11', '2026-12-14');
      await pattern(PERSON.ann, 2, ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
      const run = await preview();
      expect(lineOf(run, 'Ann')).toMatchObject({ outcome: 'nothing', figures: { changes: [], unbooked: ['2026-12-12'] } });
      expect((await apply(run.id)).applied).toEqual([]);
    });

    it('makes a part-timer\'s new holiday rows, which come out of their allowance, and undo takes them away', async () => {
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 800 WHERE employee_id = ${String(PERSON.bob)}`);
      await inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      const used = await usedOf(PERSON.bob, 2026);
      await holiday('2026-11-30');
      const run = await preview();
      const line = lineOf(run, 'Bob')!;
      expect(line.figures).toMatchObject({ changes: [], holidays: { add: [{ day: '2026-11-30', part: 'am' }, { day: '2026-11-30', part: 'pm' }], remove: [] } });
      await apply(run.id);
      expect((await daysOf(PERSON.bob)).filter((one) => one.startsWith('2026-11-30'))).toEqual(['2026-11-30:am:500:live:approved:holiday', '2026-11-30:pm:500:live:approved:holiday']);
      expect(await usedOf(PERSON.bob, 2026)).toBe(used + 1000);
      expect((await undo(run.id, [line.id])).undone).toEqual([line.id]);
      expect((await daysOf(PERSON.bob)).filter((one) => one.startsWith('2026-11-30') && one.includes(':live:'))).toEqual([]);
      expect(await usedOf(PERSON.bob, 2026)).toBe(used);
    });

    it('writes no holiday rows into a year nobody has opened: opening it writes them', async () => {
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 800 WHERE employee_id = ${String(PERSON.bob)}`);
      await holiday('2026-11-30');
      const run = await preview();
      expect(lineOf(run, 'Bob')).toBeUndefined();
      await apply(run.id);
      expect(await daysOf(PERSON.bob)).toEqual([]);
      expect(await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}'`)).toEqual([]);
      // The year's first save opens it, with the holidays the calendar has then.
      await ask('2026-12-07', '2026-12-07', PERSON.bob, 'bob');
      expect((await daysOf(PERSON.bob)).filter((one) => one.endsWith(':holiday'))).toEqual(['2026-11-30:am:500:live:approved:holiday', '2026-11-30:pm:500:live:approved:holiday', '2026-12-25:am:500:live:approved:holiday', '2026-12-25:pm:500:live:approved:holiday']);
    });

    it('undo puts the days and the total back, and is refused once the slot has been booked again', async () => {
      const id = await ask('2026-12-11', '2026-12-14');
      await pattern(PERSON.ann, 2, ['tue', 'wed', 'thu', 'fri', 'sat']);
      const run = await preview();
      const line = lineOf(run, 'Ann')!;
      await apply(run.id);
      expect((await undo(run.id, [line.id])).undone).toEqual([line.id]);
      expect(Number((await request(id))['units'])).toBe(2000);
      expect((await daysOf(PERSON.ann)).filter((one) => one.includes(':live:'))).toHaveLength(4);

      const again = await preview();
      await apply(again.id);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET pattern_id = 1 WHERE employee_id = ${String(PERSON.ann)}`);
      await ask('2026-12-14', '2026-12-14');
      const refused = await undo(again.id, [lineOf(again, 'Ann')!.id]);
      expect(refused.refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_MOVED_SINCE' })]);
    });

    it('in a closed year, hands the day back as restored days in the current year, and the closed year stands', async () => {
      await ask('2026-12-21', '2026-12-21');
      await w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, sent_at, seen_at, post_key) VALUES ('${String(PERSON.ann)}', '${w.ids['ann']!}', '${String(TYPE.annual)}', 2026, 'yearly', 1, 25000, 5000, '2027-03-31', 'You have days left.', '2026-09-01 08:30:00', '2026-09-02 09:00:00', 'recount-closed-year')`);
      now = Date.UTC(2027, 0, 5, 9, 0);
      const close = await preview({ kind: 'close', year: 2026 });
      expect(lineOf(close, 'Ann')!.figures).toMatchObject({ carry: 5000, lapse: 19_000, held: 0 });
      await apply(close.id);
      now = Date.UTC(2027, 1, 1, 9, 0);
      await holiday('2026-12-21');
      const run = await preview();
      await apply(run.id);
      const lots = (await w.rows(`SELECT post_key, source_year, state, amount, ${left} AS remaining FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}' ORDER BY id`)).map((row) => ({ key: String(row['post_key']).split(':')[0], year: Number(row['source_year']), state: String(row['state']), amount: Number(row['amount']) }));
      expect(lots.find((lot) => lot.key === 'grant' && lot.year === 2026)).toMatchObject({ state: 'sealed', amount: 25_000 });
      expect(lots.find((lot) => lot.key === 'restore')).toMatchObject({ year: 2027, amount: 1000 });
      const standing = (JSON.parse((await w.get('ann', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`)).body) as { data: { types: { code: string; years: { year: number; lapsed: number; restored: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;
      expect(standing.find((one) => one.year === 2026)).toMatchObject({ lapsed: 19_000 });
      expect(standing.find((one) => one.year === 2027)).toMatchObject({ restored: 1000 });
    });

    it('is HR\'s, and wants a year', async () => {
      expect(said(await w.send('ann', 'POST', runs(), { kind: 'recount', year: 2026 }))).toBe('404 NOT_FOUND');
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'recount' }))).toBe('422 VALIDATION_FAILED');
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'recount', year: 2026, input: { reason: 'x'.repeat(201) } }))).toBe('422 VALIDATION_FAILED');
    });
  });
}
