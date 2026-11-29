// SPDX-License-Identifier: AGPL-3.0-only
/** The year close through its routes, on SQLite, Postgres and MySQL. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS, said, type Reply } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const JAN = Date.UTC(2027, 0, 5, 9, 0);

interface Line {
  id: string;
  employee_id: string;
  name: string;
  outcome: string;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`closing a year [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = (who = 'hana', body: Record<string, unknown> = { kind: 'close', year: 2026 }) => w.send(who, 'POST', runs(), body);
    const linesOf = (reply: Reply) => (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
    const byName = (lines: readonly Line[]) => Object.fromEntries(lines.map((line) => [line.name, line]));
    const open = async (person: number, amount: number) => {
      await inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amount)}, ${dialect === 'mysql' ? '`left`' : '"left"'} = ${String(amount)} WHERE employee_id = '${String(person)}'`);
    };
    const notice = (person: number, over: { at_risk?: number; carry_units?: number; sent_at?: string | null; seen_at?: string | null; kind?: string; generation?: number } = {}) => {
      const row = { at_risk: 2000, carry_units: 5000, sent_at: '2026-09-01 08:30:00', seen_at: '2026-09-02 09:00:00', kind: 'yearly', generation: 1, ...over };
      const value = (one: string | null) => (one === null ? 'NULL' : `'${one}'`);
      const who = Object.entries(PERSON).find(([, id]) => id === person)![0];
      return w.rows(`INSERT INTO ${w.real('expiry_notices')} (employee_id, person_user_id, leave_type_id, source_year, kind, generation, at_risk, carry_units, carry_until, text, language, sent_at, seen_at, post_key) VALUES ('${String(person)}', '${w.ids[who]!}', '${String(TYPE.annual)}', 2026, '${row.kind}', ${String(row.generation)}, ${String(row.at_risk)}, ${String(row.carry_units)}, '2027-03-31', 'You have days left.', 'en', ${value(row.sent_at)}, ${value(row.seen_at)}, 'expiry:${String(person)}:${row.kind}:${String(row.generation)}')`);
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
    });

    describe('applying', () => {
      const apply = async (id: string, body: Record<string, unknown> = {}) => {
        now = JAN;
        const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), body);
        expect(reply.statusCode, reply.body).toBe(200);
        return (JSON.parse(reply.body) as { data: { run: { state: string }; applied: string[]; changed: string[]; failed: { id: string; code: string; message: string }[]; skipped: string[] } }).data;
      };
      const lotsOf = async (person: number) => (await w.rows(`SELECT id, state, amount, used, moved, ${dialect === 'mysql' ? '`left`' : '"left"'} AS remaining, source_year, usable_from, expires_on, post_key FROM ${w.real('leave_lots')} WHERE employee_id = '${String(person)}' ORDER BY id`)).map((row) => ({ state: String(row['state']), amount: Number(row['amount']), used: Number(row['used']), moved: Number(row['moved']), left: Number(row['remaining']), year: Number(row['source_year']), from: String(row['usable_from']), until: String(row['expires_on']), key: String(row['post_key']).split(':')[0] }));
      const entries = async (person: number) => (await w.rows(`SELECT kind, in_units, out_units FROM ${w.real('leave_entries')} WHERE employee_id = '${String(person)}' ORDER BY id`)).map((row) => `${String(row['kind'])}:${String(row['in_units'])}:${String(row['out_units'])}`);
      const standing = async (who: string) => (JSON.parse((await w.get(who, `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`)).body) as { data: { types: { code: string; years: { year: number; granted: number; carried: number; lapsed: number; left: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;

      it('carries, seals, and shows the days in the new year', async () => {
        await open(PERSON.ann, 3000);
        const { run } = linesOf(await preview());
        const out = await apply(run.id);
        expect(out.failed).toEqual([]);
        expect(out.applied).toHaveLength(1);
        const lots = await lotsOf(PERSON.ann);
        expect(lots[0]).toMatchObject({ state: 'sealed', amount: 3000, moved: 3000, left: 0, used: 0 });
        expect(lots[1]).toMatchObject({ key: 'carry', state: 'open', amount: 3000, left: 3000, year: 2026 });
        expect(lots[1]!.from).toContain('2026-01-01');
        expect(lots[1]!.until).toContain('2027-03-31');
        expect(await entries(PERSON.ann)).toEqual(['grant:25000:0', 'carry-out:0:3000', 'carry:3000:0']);
        const years = await standing('ann');
        expect(years.find((one) => one.year === 2026)).toMatchObject({ left: 0 });
        expect(years.find((one) => one.year === 2027)).toMatchObject({ carried: 3000, granted: 25_000, left: 28_000 });
      });

      it('lapses what the gate lets through, and no more', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob);
        const { run } = linesOf(await preview());
        expect((await apply(run.id)).applied).toHaveLength(1);
        expect((await lotsOf(PERSON.bob))[0]).toMatchObject({ state: 'sealed', amount: 7000, moved: 7000, left: 0 });
        expect(await entries(PERSON.bob)).toEqual(['grant:25000:0', 'carry-out:0:5000', 'carry:5000:0', 'lapse:0:2000']);
        expect((await standing('bob')).find((one) => one.year === 2026)).toMatchObject({ lapsed: 2000, left: 0 });
      });

      it('spends the carried days first next year', async () => {
        await open(PERSON.ann, 3000);
        const { run } = linesOf(await preview());
        await apply(run.id);
        const asked = await w.ask('ann', asking({ first_day: '2027-02-08', last_day: '2027-02-09' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const lots = await lotsOf(PERSON.ann);
        expect(lots.find((lot) => lot.key === 'carry')).toMatchObject({ used: 2000, left: 1000 });
        expect(lots.find((lot) => lot.key === 'grant' && lot.year === 2027)).toMatchObject({ used: 0 });
      });

      it('lets a day of the old year recorded late take the carried days', async () => {
        await open(PERSON.ann, 3000);
        const { run } = linesOf(await preview());
        await apply(run.id);
        const past = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/record-past`, { employee_id: PERSON.ann, type: TYPE.annual, first_day: '2026-12-21', last_day: '2026-12-21', reason: 'Forgot to book it' });
        expect(past.statusCode, past.body).toBe(201);
        expect((await lotsOf(PERSON.ann)).find((lot) => lot.key === 'carry')).toMatchObject({ used: 1000, left: 2000 });
      });

      it('changes nothing the second time', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob);
        const { run } = linesOf(await preview());
        await apply(run.id);
        const before = [await lotsOf(PERSON.bob), await entries(PERSON.bob)];
        const again = await apply(run.id);
        expect(again.applied).toEqual([]);
        expect(again.skipped).toHaveLength(1);
        expect([await lotsOf(PERSON.bob), await entries(PERSON.bob)]).toEqual(before);
      });

      it('applies a line whose person booked next March since the preview', async () => {
        await open(PERSON.ann, 7000);
        await notice(PERSON.ann);
        const { run } = linesOf(await preview());
        const asked = await w.ask('ann', asking({ first_day: '2027-03-08', last_day: '2027-03-09' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const out = await apply(run.id);
        expect(out.changed).toEqual([]);
        expect(out.applied).toHaveLength(1);
      });

      it('marks a line whose days moved, and goes on with the others', async () => {
        await open(PERSON.ann, 7000);
        await open(PERSON.bob, 3000);
        const { run, lines } = linesOf(await preview());
        const asked = await w.ask('ann', asking({ first_day: '2026-12-07', last_day: '2026-12-07' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const out = await apply(run.id);
        expect(out.changed).toEqual([byName(lines)['Ann']!.id]);
        expect(out.applied).toEqual([byName(lines)['Bob']!.id]);
        expect(out.run.state).toBe('partial');
        expect((await lotsOf(PERSON.ann))[0]).toMatchObject({ state: 'open' });
      });

      it('does not close the same days twice from a second run', async () => {
        await open(PERSON.ann, 3000);
        const [first, second] = [linesOf(await preview()), linesOf(await preview())];
        expect((await apply(first.run.id)).applied).toHaveLength(1);
        expect((await apply(second.run.id)).changed).toHaveLength(1);
        expect((await lotsOf(PERSON.ann)).filter((lot) => lot.key === 'carry')).toHaveLength(1);
      });

      it('lapses a carried lot once its date has passed, on the same notice', async () => {
        await open(PERSON.bob, 5000);
        await notice(PERSON.bob);
        await apply(linesOf(await preview()).run.id);
        now = Date.UTC(2027, 3, 2, 9, 0);
        const second = linesOf(await preview());
        expect(byName(second.lines)['Bob']!.figures).toMatchObject({ stage: 'carry', lapse: 5000, held: 0 });
        const reply = await w.send('hana', 'POST', runs(`/${second.run.id}/apply`), {});
        expect((JSON.parse(reply.body) as { data: { applied: string[] } }).data.applied).toHaveLength(1);
        expect((await lotsOf(PERSON.bob)).find((lot) => lot.key === 'carry')).toMatchObject({ state: 'sealed', moved: 5000, left: 0 });
      });
    });

    describe('the preview', () => {
      it('sorts people into the four groups, with totals on each line', async () => {
        await open(PERSON.ann, 3000);
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob);
        await open(PERSON.max, 7000);
        await open(PERSON.hana, 7000);
        await notice(PERSON.hana);
        const sick = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/sick`, { first_day: '2026-11-17', client_key: 'leave-close-sick-key-001' });
        expect(sick.statusCode, sick.body).toBe(201);
        const reply = await preview();
        expect(reply.statusCode, reply.body).toBe(201);
        const lines = byName(linesOf(reply).lines);
        expect(lines['Ann']!.figures).toMatchObject({ group: 'carries', carry: 3000, lapse: 0, held: 0, until: '2027-03-31' });
        expect(lines['Bob']!.figures).toMatchObject({ group: 'wouldLapse', carry: 5000, lapse: 2000, held: 0 });
        expect(lines['Max']!.figures).toMatchObject({ group: 'noNotice', carry: 5000, lapse: 0, held: 2000, why: 'no-notice', noticeDueBy: '2026-10-02' });
        expect(lines['Hana']!.figures).toMatchObject({ group: 'away', carry: 5000, lapse: 0, held: 2000 });
      });

      it('holds a notice nobody can prove reached them', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob, { seen_at: null });
        expect(byName(linesOf(await preview()).lines)['Bob']!.figures).toMatchObject({ group: 'noNotice', why: 'not-proved', held: 2000 });
      });

      it('holds a notice sent too late to count', async () => {
        await open(PERSON.bob, 7000);
        await notice(PERSON.bob, { sent_at: '2026-10-20 08:30:00', seen_at: '2026-10-21 09:00:00' });
        expect(byName(linesOf(await preview()).lines)['Bob']!.figures).toMatchObject({ group: 'noNotice', why: 'late' });
      });

      it('takes a recorded reason to carry everything', async () => {
        await open(PERSON.bob, 7000);
        const reply = await preview('hana', { kind: 'close', year: 2026, input: { carry: { [PERSON.bob]: { until: '2027-06-30' } } } });
        expect(byName(linesOf(reply).lines)['Bob']!.figures).toMatchObject({ group: 'carries', carry: 7000, until: '2027-06-30' });
      });

      it('refuses a reason that ends inside the year, and a close with no year', async () => {
        expect((await preview('hana', { kind: 'close', year: 2026, input: { carry: { [PERSON.bob]: { until: '2026-06-30' } } } })).statusCode).toBe(422);
        expect((await preview('hana', { kind: 'close' })).statusCode).toBe(422);
      });

      it('does not change its hash when somebody books next March', async () => {
        await open(PERSON.ann, 7000);
        await notice(PERSON.ann);
        const first = await preview();
        const hash = async (run: string) => String((await w.rows(`SELECT hash FROM ${w.real('period_run_lines')} WHERE run_id = '${run}' AND employee_id = '${String(PERSON.ann)}'`))[0]!['hash']);
        const asked = await w.ask('ann', asking({ first_day: '2027-03-08', last_day: '2027-03-09' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const second = await preview();
        expect(await hash(linesOf(second).run.id)).toBe(await hash(linesOf(first).run.id));
      });

      it('changes its hash when a day of that year is booked', async () => {
        await open(PERSON.ann, 7000);
        const first = await preview();
        const asked = await w.ask('ann', asking({ first_day: '2026-12-07', last_day: '2026-12-07' }));
        expect(asked.statusCode, asked.body).toBe(201);
        const second = await preview();
        const hash = async (run: string) => String((await w.rows(`SELECT hash FROM ${w.real('period_run_lines')} WHERE run_id = '${run}' AND employee_id = '${String(PERSON.ann)}'`))[0]!['hash']);
        expect(await hash(linesOf(second).run.id)).not.toBe(await hash(linesOf(first).run.id));
      });

      it('is HR\'s: to anyone else it is not there', async () => {
        expect(said(await preview('max'))).toBe('404 NOT_FOUND');
        expect(said(await preview('ann'))).toBe('404 NOT_FOUND');
      });

      it('will not apply before the year has ended everywhere', async () => {
        await open(PERSON.bob, 7000);
        const { run } = linesOf(await preview());
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).toBe('409 LEAVE_YEAR_NOT_OVER');
        now = Date.UTC(2026, 11, 31, 23, 30);
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).toBe('409 LEAVE_YEAR_NOT_OVER');
        now = JAN;
        expect(said(await w.send('hana', 'POST', runs(`/${run.id}/apply`), {}))).not.toBe('409 LEAVE_YEAR_NOT_OVER');
      });
    });
  });
}
