// SPDX-License-Identifier: AGPL-3.0-only
/**
 * UNDOING A CLOSE, through the routes, on SQLite, Postgres and MySQL: per
 * line and newest first, refused with the figure when the carried days are
 * already taken, and refused when a day recorded since has moved the lots.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const JAN = Date.UTC(2027, 0, 5, 9, 0);

interface Line {
  id: string;
  name: string;
  outcome: string;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`undoing a close [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = JAN;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const open = async (person: number, ...amounts: number[]) => {
      await inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      const lots = await w.rows(`SELECT id FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`);
      for (const [i, lot] of lots.entries()) await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amounts[i] ?? 0)}, ${left} = ${String(amounts[i] ?? 0)} WHERE id = ${String(lot['id'])}`);
    };
    const notice = (person: number, who: string, over: { at_risk?: number; carry_units?: number; kind?: string; generation?: number; sent_at?: string } = {}) => {
      const row = { at_risk: 2000, carry_units: 5000, kind: 'yearly', generation: 1, sent_at: '2026-09-01 08:30:00', ...over };
      return w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, language, sent_at, seen_at, post_key) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', 2026, '${row.kind}', ${String(row.generation)}, ${String(row.at_risk)}, ${String(row.carry_units)}, '2027-03-31', 'You have days left.', 'en-US', '${row.sent_at}', '${row.sent_at}', 'expiry:${String(person)}:${row.kind}:${String(row.generation)}')`);
    };
    const preview = async (): Promise<{ id: string; lines: Line[] }> => {
      const reply = await w.send('hana', 'POST', runs(), { kind: 'close', year: 2026 });
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
      return { id: data.run.id, lines: data.lines };
    };
    const lineOf = (run: { lines: Line[] }, name: string): Line => run.lines.find((line) => line.name === name)!;
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[] } }).data;
    };
    const undo = (id: string, lines: string[], who = 'hana'): Promise<Reply> => w.send(who, 'POST', runs(`/${id}/undo`), { lines });
    const undone = async (id: string, lines: string[]) => {
      const reply = await undo(id, lines);
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { run: { state: string }; undone: string[]; refused: { id: string; code: string; message: string; details?: { shortBy?: number } }[] } }).data;
    };
    const lotsOf = async (person: number) => (await w.rows(`SELECT state, amount, used, moved, ${left} AS remaining, source_year, post_key FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`)).map((row) => ({ key: String(row['post_key']).split(':')[0], year: Number(row['source_year']), state: String(row['state']), amount: Number(row['amount']), used: Number(row['used']), moved: Number(row['moved']), left: Number(row['remaining']) }));
    const entries = async (person: number) => (await w.rows(`SELECT kind, in_units, out_units FROM ${w.real('leave_entries')} WHERE employee_id = '${String(person)}' ORDER BY id`)).map((row) => `${String(row['kind'])}:${String(row['in_units'])}:${String(row['out_units'])}`);
    const standing2026 = async (who: string) => (JSON.parse((await w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`)).body) as { data: { types: { code: string; years: { year: number; carried: number; lapsed: number; left: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = JAN;
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
    });

    it('takes a carry and a lapse back, and the year can be closed again', async () => {
      await open(PERSON.bob, 7000);
      await notice(PERSON.bob, 'bob');
      const run = await preview();
      await apply(run.id);
      const line = lineOf(run, 'Bob');
      const out = await undone(run.id, [line.id]);
      expect(out).toMatchObject({ undone: [line.id], refused: [], run: { state: 'undone' } });
      expect(await lotsOf(PERSON.bob)).toEqual([{ key: 'grant', year: 2026, state: 'open', amount: 7000, used: 0, moved: 0, left: 7000 }]);
      expect(await entries(PERSON.bob)).toEqual(['grant:25000:0']);
      expect((await standing2026('bob')).find((one) => one.year === 2026)).toMatchObject({ lapsed: 0, left: 7000 });
      const again = await preview();
      expect(lineOf(again, 'Bob').figures).toMatchObject({ carry: 5000, lapse: 2000 });
      expect((await apply(again.id)).applied).toHaveLength(1);
      expect(await entries(PERSON.bob)).toEqual(['grant:25000:0', 'carry-out:0:5000', 'carry:5000:0', 'lapse:0:2000']);
    });

    it('is refused with the figure once the carried days are taken and nothing else could hold them', async () => {
      await open(PERSON.ann, 3000);
      const run = await preview();
      await apply(run.id);
      const asked = await w.ask('ann', asking({ first_day: '2027-02-08', last_day: '2027-02-09' }));
      expect(asked.statusCode, asked.body).toBe(201);
      // Next year's own days are nearly gone, so only the carried ones hold February.
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = 1000 WHERE employee_id = '${String(PERSON.ann)}' AND source_year = 2027`);
      const before = [await lotsOf(PERSON.ann), await entries(PERSON.ann)];
      const out = await undone(run.id, [lineOf(run, 'Ann').id]);
      expect(out.undone).toEqual([]);
      expect(out.refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_SPENT', message: '1 of these days is already taken. Post a correction instead.', details: { shortBy: 1000 } })]);
      expect([await lotsOf(PERSON.ann), await entries(PERSON.ann)]).toEqual(before);
    });

    it('moves the days a carried lot held back onto what can hold them', async () => {
      await open(PERSON.ann, 3000);
      const run = await preview();
      await apply(run.id);
      const asked = await w.ask('ann', asking({ first_day: '2027-02-08', last_day: '2027-02-09' }));
      expect(asked.statusCode, asked.body).toBe(201);
      expect((await undone(run.id, [lineOf(run, 'Ann').id])).undone).toHaveLength(1);
      const lots = await lotsOf(PERSON.ann);
      expect(lots.find((lot) => lot.key === 'carry')).toBeUndefined();
      expect(lots.find((lot) => lot.year === 2027)).toMatchObject({ used: 2000 });
      expect(lots.find((lot) => lot.year === 2026)).toMatchObject({ state: 'open', left: 3000 });
    });

    it('goes newest first: a later close that used this one is undone before it', async () => {
      await open(PERSON.bob, 5000);
      await notice(PERSON.bob, 'bob');
      const first = await preview();
      await apply(first.id);
      now = Date.UTC(2027, 3, 2, 9, 0);
      const second = await preview();
      expect(lineOf(second, 'Bob').figures).toMatchObject({ stage: 'carry', lapse: 5000 });
      await apply(second.id);
      const refused = await undone(first.id, [lineOf(first, 'Bob').id]);
      expect(refused.refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_NOT_NEWEST' })]);
      expect((await undone(second.id, [lineOf(second, 'Bob').id])).undone).toHaveLength(1);
      expect((await lotsOf(PERSON.bob)).find((lot) => lot.key === 'carry')).toMatchObject({ state: 'open', left: 5000, moved: 0 });
      expect((await undone(first.id, [lineOf(first, 'Bob').id])).undone).toHaveLength(1);
      expect(await lotsOf(PERSON.bob)).toEqual([expect.objectContaining({ key: 'grant', state: 'open', left: 5000 })]);
    });

    it('puts a held lot back to held when its lapse is undone', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await open(PERSON.bob, 3000, 1000);
      await apply((await preview()).id);
      await notice(PERSON.bob, 'bob', { kind: 'fresh', generation: 2, at_risk: 4000, carry_units: 0, sent_at: '2027-01-06 09:00:00' });
      now = Date.UTC(2027, 4, 3, 9, 0);
      const lapse = await preview();
      expect(lineOf(lapse, 'Bob').figures).toMatchObject({ stage: 'held', lapse: 4000 });
      await apply(lapse.id);
      expect((await lotsOf(PERSON.bob)).map((lot) => lot.state)).toEqual(['sealed', 'sealed']);
      expect((await undone(lapse.id, [lineOf(lapse, 'Bob').id])).undone).toHaveLength(1);
      expect((await lotsOf(PERSON.bob)).map((lot) => [lot.state, lot.left])).toEqual([['held', 3000], ['held', 1000]]);
      expect((await entries(PERSON.bob)).some((one) => one.startsWith('lapse:'))).toBe(false);
    });

    it('is refused once a day recorded since took back part of a lapse', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await open(PERSON.bob, 3000, 1000);
      await notice(PERSON.bob, 'bob', { at_risk: 4000, carry_units: 0 });
      const run = await preview();
      expect(lineOf(run, 'Bob').figures).toMatchObject({ lapse: 4000 });
      await apply(run.id);
      const past = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/record-past`, { employee_id: PERSON.bob, type: TYPE.annual, first_day: '2026-12-21', last_day: '2026-12-21', reason: 'Forgot to book it' });
      expect(past.statusCode, past.body).toBe(201);
      expect(await entries(PERSON.bob)).toContain('lapse-fix:0:-1000');
      const out = await undone(run.id, [lineOf(run, 'Bob').id]);
      expect(out.refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_MOVED_SINCE' })]);
    });

    it('takes back only applied lines, once, and is HR\'s', async () => {
      await open(PERSON.bob, 7000);
      const run = await preview();
      const line = lineOf(run, 'Bob').id;
      expect((await undone(run.id, [line])).refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_NOT_APPLIED' })]);
      await apply(run.id);
      expect(said(await undo(run.id, [line], 'max'))).toBe('404 NOT_FOUND');
      expect(said(await undo(run.id, [line], 'bob'))).toBe('404 NOT_FOUND');
      expect((await undone(run.id, [line])).undone).toEqual([line]);
      expect((await undone(run.id, [line])).refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_NOT_APPLIED' })]);
      expect(said(await undo(run.id, ['999999']))).toBe('422 VALIDATION_FAILED');
    });
  });
}
