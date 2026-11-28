// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LEAVER'S STATEMENT COUNTS EVERY LOT they can still spend on their last
 * day, whatever its year, through the routes on SQLite, Postgres and MySQL.
 * Worked cases for Bob, full time since 2020, leaving on Friday 26 February
 * 2027 with a day taken on Monday 8 February: in Germany with 2026's days held
 * past 31 December for want of a notice; in England with five days carried to
 * 31 March and the rest held; in the US with a lot that never expires; and in
 * England short of days from 2026, on its overdraft.
 */
import { leaveCore } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  id: string;
  name: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

interface Statement {
  code: string;
  year: number;
  earned: number;
  carried: number;
  taken: number;
  pending: number;
  difference: number;
}

const JAN = Date.UTC(2027, 0, 5, 9, 0);
const FEB = Date.UTC(2027, 1, 1, 9, 0);
const LAST = '2027-02-26';
const TAKEN = '2027-02-08';
const FULL = [{ from: '2020-01-01', to: null, share: 1000 }];

/** What a preset gives Bob in 2027 up to his last day. */
const earned = (preset: leaveCore.LeavePreset): number => preset.lotsFor({ started: '2020-01-01', lastDay: LAST, terms: FULL }, 2027).reduce((sum, lot) => sum + lot.amount, 0);

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leaver's statement counts every lot still theirs [${dialect}]`, () => {
    let w: LeaveWorld;
    let now = LEAVE_NOW;
    const left = dialect === 'mysql' ? '`left`' : '"left"';
    const runs = (rest = '') => `/api/v1/leave/${w.connectionId}/runs${rest}`;
    const preview = async (body: Record<string, unknown>): Promise<{ id: string; lines: Line[] }> => {
      const reply = await w.send('hana', 'POST', runs(), body);
      expect(reply.statusCode, reply.body).toBe(201);
      const data = (JSON.parse(reply.body) as { data: { run: { id: string }; lines: Line[] } }).data;
      return { id: data.run.id, lines: data.lines };
    };
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      const data = (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string; message: string }[] } }).data;
      expect(data.failed).toEqual([]);
      return data;
    };
    /** Bob's 2026 opened, each lot cut to what is left of it. */
    const open2026 = async (amounts: Record<string, number>) => {
      await inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      for (const [tier, amount] of Object.entries(amounts)) {
        const which = tier === '' ? 'tier IS NULL' : `tier = '${tier}'`;
        await w.rows(`UPDATE ${w.real('leave_lots')} SET amount = ${String(amount)}, ${left} = ${String(amount)} WHERE employee_id = '${String(PERSON.bob)}' AND source_year = 2026 AND ${which}`);
      }
    };
    /** The close of 2026, applied in January with no notice sent. */
    const close2026 = async () => {
      const run = await preview({ kind: 'close', year: 2026 });
      now = JAN;
      expect((await apply(run.id)).applied).toHaveLength(1);
    };
    /** A day of Bob's in February 2027, approved by Max. */
    const takeADay = async () => {
      now = FEB;
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: TAKEN, last_day: TAKEN }));
      expect(asked.statusCode, asked.body).toBe(201);
      const row = (JSON.parse(asked.body) as { data: { id: unknown; updated_at: string } }).data;
      const decided = await w.send('max', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/${String(row.id)}/decide`, { to: 'approved', seen: { status: 'pending', updated_at: row.updated_at } });
      expect(said(decided), decided.body).toBe('ok');
    };
    const leaving = async (announced = false): Promise<{ id: string; statement: Statement[] }> => {
      now = FEB;
      const run = await preview({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: LAST, ...(announced ? { announced: true } : {}) } });
      expect(run.lines).toHaveLength(1);
      expect(run.lines[0]).toMatchObject({ outcome: 'previewed', error: null });
      return { id: run.id, statement: (run.lines[0]!.figures as { statement: Statement[] }).statement };
    };
    const lotStates = async () => (await w.rows(`SELECT post_key, state, ${left} AS remaining FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' AND source_year = 2026 ORDER BY id`)).map((row) => `${String(row['post_key']).split(':')[0]!}:${String(row['state'])}:${String(row['remaining'])}`);

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales', days_per_year = NULL`);
    });

    it('Germany: counts 2026 days held past 31 December for want of a notice (worked case)', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await open2026({ statutory: 5000, extra: 2000 });
      await close2026();
      // No notice went, so nothing lapses: both lots are held, spendable past their date.
      expect(await lotStates()).toEqual(['grant:held:5000', 'grant:held:2000']);
      await takeADay();
      // The day comes off the held days first.
      expect(await lotStates()).toEqual(['grant:held:4000', 'grant:held:2000']);
      const german = earned(leaveCore.germanyWith(null));
      // BUrlG section 5: one full month of 2027; 20/12 statutory days is a half or more past 1, so 2; 8/12 extra days.
      expect(german).toBe(2000 + 667);
      const { id, statement } = await leaving(true);
      expect(statement).toEqual([expect.objectContaining({ code: 'annual', year: 2027, earned: german, carried: 7000, taken: 1000, pending: 0, difference: german + 6000 })]);
      // Applied, the line keeps the same figures.
      expect((await apply(id)).applied).toHaveLength(1);
      const stored = await w.rows(`SELECT figures FROM ${w.real('period_run_lines')} WHERE run_id = '${id}'`);
      const figures = (typeof stored[0]!['figures'] === 'string' ? JSON.parse(stored[0]!['figures']) : stored[0]!['figures']) as { statement: Statement[] };
      expect(figures.statement).toEqual(statement);
    });

    it('England: counts the five days carried to 31 March and the two held with them (worked case)', async () => {
      await open2026({ '': 7000 });
      await close2026();
      // Five carry; the other two have had no notice, so they are held.
      expect(await lotStates()).toEqual(['grant:held:2000', 'carry:open:5000']);
      await takeADay();
      const english = earned(leaveCore.englandWales);
      // 25 days plus public holidays, over 57 days of 365.
      expect(english).toBe(3905);
      const { statement } = await leaving();
      expect(statement).toEqual([expect.objectContaining({ code: 'annual', year: 2027, earned: english, carried: 7000, taken: 1000, pending: 0, difference: english + 6000 })]);
    });

    it('the US: counts a 2026 lot that never expires', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'us', days_per_year = 15`);
      await open2026({ '': 6000 });
      await takeADay();
      const american = earned(leaveCore.unitedStates(15));
      const { statement } = await leaving();
      expect(statement).toEqual([expect.objectContaining({ code: 'annual', year: 2027, earned: american, carried: 6000, taken: 1000, pending: 0, difference: american + 5000 })]);
    });

    it('England: takes off what 2026 left them short of, on its overdraft', async () => {
      await open2026({ '': 1000 });
      const past = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/record-past`, { employee_id: PERSON.bob, type: TYPE.annual, first_day: '2026-11-02', last_day: '2026-11-04', reason: 'From the old records' });
      expect(past.statusCode, past.body).toBe(201);
      const english = earned(leaveCore.englandWales);
      const { statement } = await leaving();
      expect(statement).toEqual([expect.objectContaining({ code: 'annual', year: 2027, earned: english, carried: -2000, taken: 0, pending: 0, difference: english - 2000 })]);
    });
  });
}
