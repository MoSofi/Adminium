// SPDX-License-Identifier: AGPL-3.0-only
/**
 * LEAVE YEARS THAT DON'T FOLLOW THE CALENDAR, through the routes on SQLite,
 * Postgres and MySQL. France's leave year runs 1 June to 31 May and Denmark's
 * 1 September to 31 August, each posted as two lots a calendar year: the end
 * of the leave year begun last year (expiring with this one) and the start of
 * this year's (expiring with the next). A close, a change of terms, a leaving
 * and a recount each post against the lot's own leave year, never early
 * because the calendar year ended. Worked cases for Bob, full time since 2020.
 */
import { leaveCore } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { LEGS } from './whole-server.helpers.js';
import { clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  id: string;
  name: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

interface Lot {
  id: string;
  key: string;
  year: number;
  from: string;
  until: string | null;
  state: string;
  amount: number;
  used: number;
  moved: number;
  left: number;
}

const JAN = Date.UTC(2027, 0, 5, 9, 0);
const FEB = Date.UTC(2027, 1, 1, 9, 0);
const MAR = Date.UTC(2027, 2, 1, 9, 0);
const FULL = [{ from: '2020-01-01', to: null, share: 1000 }] as const;

/** Each country: its preset, the first day of its leave year, and a full-timer's two lots of a calendar year. */
const COUNTRIES = [
  { key: 'france', preset: leaveCore.franceWith(null), starts: '06-01', spring: 10_416, autumn: 14_584 },
  { key: 'denmark', preset: leaveCore.denmarkWith(null), starts: '09-01', spring: 16_666, autumn: 8334 },
] as const;

const day = (value: unknown): string | null => (value === null || value === undefined ? null : value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));

/** The first `count` weekdays from a day on. */
function weekdays(from: string, count: number): string[] {
  const out: string[] = [];
  for (let at = from; out.length < count; at = leaveCore.addDays(at, 1)) if (![0, 6].includes(new Date(`${at}T00:00:00Z`).getUTCDay())) out.push(at);
  return out;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`leave years that don't follow the calendar [${dialect}]`, () => {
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
    const bob = (run: { lines: Line[] }): Line => run.lines.find((line) => line.name === 'Bob')!;
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      const data = (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string; message: string }[] } }).data;
      expect(data.failed).toEqual([]);
      return data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: unknown[] } }).data;
    };
    const open = (years: number[], at = LEAVE_NOW) =>
      inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, years);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, at);
    const lotsOf = async (): Promise<Lot[]> =>
      (await w.rows(`SELECT id, post_key, source_year, usable_from, expires_on, state, amount, used, moved, ${left} AS remaining FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`)).map((row) => ({ id: String(row['id']), key: String(row['post_key']).split(':')[0]!, year: Number(row['source_year']), from: day(row['usable_from'])!, until: day(row['expires_on']), state: String(row['state']), amount: Number(row['amount']), used: Number(row['used']), moved: Number(row['moved']), left: Number(row['remaining']) }));
    const grant = (lots: readonly Lot[], year: number, from: string): Lot => lots.find((lot) => lot.key === 'grant' && lot.year === year && lot.from === from)!;
    const share = (value: number) => w.rows(`UPDATE ${w.real('employment_terms')} SET share = ${String(value)} WHERE employee_id = ${String(PERSON.bob)}`);
    /** Bob's terms change on a day: until the day before, the old share; from it, the new. */
    const changeOn = async (from: string, to: number) => {
      await w.rows(`UPDATE ${w.real('employment_terms')} SET valid_to = '${leaveCore.addDays(from, -1)}' WHERE employee_id = ${String(PERSON.bob)}`);
      await w.rows(`INSERT INTO ${w.real('employment_terms')} (id, employee_id, valid_from, pattern_id, share) VALUES (101, ${String(PERSON.bob)}, '${from}', 1, ${String(to)})`);
    };
    const recordPast = async (first: string, last: string) => {
      const reply = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/record-past`, { employee_id: PERSON.bob, type: TYPE.annual, first_day: first, last_day: last, reason: 'From the old records' });
      expect(reply.statusCode, reply.body).toBe(201);
    };
    let holidayId = 400;
    const holiday = (on: string) => w.rows(`INSERT INTO ${w.real('days')} (id, location_id, day, name, kind) VALUES (${String((holidayId += 1))}, '1', '${on}', 'Extra day', 'holiday')`);

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    for (const country of COUNTRIES) {
      describe(country.key, () => {
        const later = (year: number) => `${String(year + 1)}-12-31`;
        const autumnFrom = (year: number) => `${String(year)}-${country.starts}`;
        /** What the preset gives Bob for a calendar year, the lot that ends a leave year and the one that starts one. */
        const lotsFor = (terms: readonly { from: string; to: string | null; share: number }[], year: number, lastDay: string | null = null) => {
          const lots = country.preset.lotsFor({ started: '2020-01-01', lastDay, terms }, year);
          return { spring: lots.find((lot) => lot.expiresOn === `${String(year)}-12-31`)?.amount ?? 0, autumn: lots.find((lot) => lot.expiresOn === later(year))?.amount ?? 0 };
        };

        beforeEach(async () => {
          now = LEAVE_NOW;
          await clearLeave(w);
          await w.rows(`DELETE FROM ${w.real('days')} WHERE day <> '2026-12-25'`);
          await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
          await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = '${country.key}', days_per_year = NULL`);
          await w.rows(`DELETE FROM ${w.real('employment_terms')} WHERE id > 100`);
          await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 1000, valid_to = NULL`);
        });

        it('closes the leave year that ends with the calendar year, and leaves the one begun in it open (worked case)', async () => {
          await open([2025, 2026]);
          const opened = await lotsOf();
          expect(lotsFor(FULL, 2026)).toEqual({ spring: country.spring, autumn: country.autumn });
          // The leave year that ends in 2026 is the 2025 autumn lot and the 2026 spring one: 25 days, both expiring on 31 December 2026.
          const ending = [grant(opened, 2025, autumnFrom(2025)), grant(opened, 2026, '2026-01-01')];
          expect(ending.map((lot) => [lot.amount, lot.until])).toEqual([[country.autumn, '2026-12-31'], [country.spring, '2026-12-31']]);
          const autumn = grant(opened, 2026, autumnFrom(2026));
          expect(autumn).toMatchObject({ amount: country.autumn, until: '2027-12-31', state: 'open' });
          now = JAN;
          const run = await preview({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.bob) } });
          const figures = bob(run).figures as { left: number; carry: number; until: string | null; lapse: number; held: number; sources: { id: string }[] };
          expect(figures.left).toBe(25_000);
          expect(figures.sources.map((one) => one.id).sort()).toEqual(ending.map((lot) => lot.id).sort());
          // France keeps what is left to 31 May; Denmark carries nothing by itself, and with no notice the gate holds it.
          if (country.key === 'france') expect(figures).toMatchObject({ carry: 25_000, until: '2027-05-31', lapse: 0, held: 0 });
          else expect(figures).toMatchObject({ carry: 0, lapse: 0, held: 25_000 });
          await apply(run.id);
          const lots = await lotsOf();
          // The autumn lot of 2026 is the leave year to 2027: still open, its days its own.
          expect(grant(lots, 2026, autumnFrom(2026))).toEqual(autumn);
          for (const lot of ending) expect(grant(lots, lot.year, lot.from).state).toBe(country.key === 'france' ? 'sealed' : 'held');
          // The 2025 spring lot is 2025's close, not this one.
          expect(grant(lots, 2025, '2025-01-01').state).toBe('open');
          if (country.key === 'denmark') {
            // A fresh notice for held days is the close of 2026's, whichever calendar year its lot was posted in: it covers both, and the next close reads it.
            const reply = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/expiry/${ending[0]!.id}/fresh`);
            expect(reply.statusCode, reply.body).toBe(201);
            expect((JSON.parse(reply.body) as { data: Record<string, unknown> }).data).toMatchObject({ year: 2026, kind: 'fresh', at_risk: 25_000 });
            const again = await preview({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.bob) } });
            expect(bob(again).figures).toMatchObject({ stage: 'held', noticeId: expect.any(String) as unknown });
          }
          // One carried lot for each of the two, both kept to 31 May 2027.
          if (country.key === 'france') expect(lots.filter((lot) => lot.key === 'carry').map((lot) => [lot.year, lot.from, lot.until, lot.amount])).toEqual([[2026, '2025-06-01', '2027-05-31', country.autumn], [2026, '2026-01-01', '2027-05-31', country.spring]]);
        });

        it('puts the days a higher share brings from October on the autumn lot, kept to the day it expires (worked case)', async () => {
          await share(500);
          await open([2026]);
          const before = await lotsOf();
          const half = lotsFor([{ from: '2020-01-01', to: null, share: 500 }], 2026);
          await changeOn('2026-10-01', 1000);
          const next = lotsFor([{ from: '2020-01-01', to: '2026-09-30', share: 500 }, { from: '2026-10-01', to: null, share: 1000 }], 2026);
          // The leave year that ends in May or August is untouched; the one begun in June or September gains three months at full time.
          expect(next.spring).toBe(half.spring);
          expect(next.autumn - half.autumn).toBe(3125);
          const run = await preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) } });
          expect(bob(run).figures).toMatchObject({ year: 2026, closed: false, tiers: [{ tier: null, now: next.autumn, was: half.autumn, delta: 3125, expires: '2027-12-31' }], later: [{ expires: '2027-12-31', closed: false, into: 2026, from: '2026-10-01', until: '2027-12-31' }], shortBy: 0 });
          await apply(run.id);
          const lots = await lotsOf();
          expect(lots.filter((lot) => lot.key === 'terms')).toEqual([expect.objectContaining({ year: 2026, from: '2026-10-01', until: '2027-12-31', amount: 3125, state: 'open' })]);
          expect(grant(lots, 2026, '2026-01-01')).toEqual(grant(before, 2026, '2026-01-01'));
          expect((await preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) } })).lines).toEqual([]);
        });

        it('takes the days a lower share from March on off each leave year\'s own lot, and undo gives them back (worked case)', async () => {
          await open([2026]);
          await changeOn('2026-03-01', 500);
          const next = lotsFor([{ from: '2020-01-01', to: '2026-02-28', share: 1000 }, { from: '2026-03-01', to: null, share: 500 }], 2026);
          const spring = next.spring - country.spring;
          const autumn = next.autumn - country.autumn;
          // France: the leave year to May 2026 is 9 months full and 3 half, 21.875 rounded up to 22 days; Denmark's to August, 6 and 6, 18.75.
          expect([spring, autumn]).toEqual(country.key === 'france' ? [-3000, -7292] : [-6250, -4167]);
          const run = await preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) }, input: { reason: 'Half time from March' } });
          expect(bob(run).figures['tiers']).toEqual([{ tier: null, now: next.spring, was: country.spring, delta: spring }, { tier: null, now: next.autumn, was: country.autumn, delta: autumn, expires: '2027-12-31' }]);
          await apply(run.id);
          const lots = await lotsOf();
          expect(grant(lots, 2026, '2026-01-01')).toMatchObject({ amount: country.spring, moved: -spring });
          expect(grant(lots, 2026, autumnFrom(2026))).toMatchObject({ amount: country.autumn, moved: -autumn });
          expect((await undo(run.id, [bob(run).id])).undone).toEqual([bob(run).id]);
          expect((await lotsOf()).map((lot) => lot.moved)).toEqual([0, 0]);
        });

        it('keeps a change to the autumn lot in its own leave year once the calendar year has closed', async () => {
          await share(500);
          await open([2026]);
          now = JAN;
          await apply((await preview({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.bob) } })).id);
          now = FEB;
          await changeOn('2026-10-01', 1000);
          const run = await preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) } });
          // The leave year that ended with 2026 is closed; the one to 2027 is not, so its days are its own, not 2027's.
          expect(bob(run).figures).toMatchObject({ closed: true, tiers: [{ delta: 3125, expires: '2027-12-31' }], later: [{ closed: false, into: 2026, from: '2026-10-01', until: '2027-12-31' }] });
          await apply(run.id);
          const lots = await lotsOf();
          expect(lots.filter((lot) => lot.key === 'terms')).toEqual([expect.objectContaining({ year: 2026, from: '2026-10-01', until: '2027-12-31', amount: 3125 })]);
          expect(lots.filter((lot) => lot.key === 'grant' && lot.year === 2027)).toEqual([]);
        });

        it('works a leaver\'s statement in March over the leave year they are in (worked case)', async () => {
          await open([2026]);
          now = JAN;
          await apply((await preview({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.bob) } })).id);
          now = MAR;
          await open([2027], MAR);
          const last = '2027-03-31';
          const cut = lotsFor(FULL, 2027, last);
          // The leave year begun in 2026 to the end of March: France 10 months, 20.83 rounded up to 21 days; Denmark 7 months, 14.584.
          const earned = country.autumn + cut.spring;
          expect(earned).toBe(country.key === 'france' ? 21_000 : 14_584);
          const run = await preview({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: last, quiet: true } });
          const figures = bob(run).figures as { cuts: { year: number; tiers: { delta: number; expires?: string }[] }[]; statement: Record<string, unknown>[] };
          // 2027 is open: its spring lot is cut to the last day, and its autumn lot, the leave year Bob won't reach, to nothing.
          const whole = lotsFor(FULL, 2027);
          expect(figures.cuts).toEqual([{ typeId: String(TYPE.annual), year: 2027, tiers: [{ tier: null, now: cut.spring, was: whole.spring, delta: cut.spring - whole.spring }, { tier: null, now: 0, was: whole.autumn, delta: -whole.autumn, expires: '2028-12-31' }] }]);
          // France carried what was left of the leave year to May 2026 to 31 May; Denmark's held days are still Bob's.
          const carried = country.spring;
          expect(figures.statement).toEqual([{ typeId: String(TYPE.annual), code: 'annual', year: 2027, since: `2026-${country.starts}`, earned, carried, taken: 0, pending: 0, difference: earned + carried }]);
          await apply(run.id);
          const lots = await lotsOf();
          expect(grant(lots, 2027, '2027-01-01')).toMatchObject({ moved: whole.spring - cut.spring });
          expect(grant(lots, 2027, autumnFrom(2027))).toMatchObject({ moved: whole.autumn, left: 0 });
          expect(grant(lots, 2026, autumnFrom(2026))).toMatchObject({ amount: country.autumn, moved: 0, state: 'open' });
        });

        it('works a leaver\'s statement in October over the leave year they are in, with the one before still to take', async () => {
          await open([2025, 2026]);
          await recordPast('2026-10-05', '2026-10-06');
          const last = '2026-10-31';
          const cut = lotsFor(FULL, 2026, last);
          // The leave year begun in June or September, to the end of October.
          expect(cut.autumn).toBe(country.key === 'france' ? 11_000 : 4167);
          expect(cut.spring).toBe(country.spring);
          const run = await preview({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: last, quiet: true } });
          const figures = bob(run).figures as { cuts: unknown[]; statement: Record<string, unknown>[] };
          expect(figures.cuts).toEqual([{ typeId: String(TYPE.annual), year: 2026, tiers: [{ tier: null, now: cut.autumn, was: country.autumn, delta: cut.autumn - country.autumn, expires: '2027-12-31' }] }]);
          // The leave year to 2026 is still Bob's to take, all 25 days of it as it stood when this one began; the two days in October came from it.
          expect(figures.statement).toEqual([{ typeId: String(TYPE.annual), code: 'annual', year: 2026, since: `2026-${country.starts}`, earned: cut.autumn, carried: 25_000, taken: 2000, pending: 0, difference: cut.autumn + 25_000 - 2000 }]);
          await apply(run.id);
          const lots = await lotsOf();
          expect(grant(lots, 2026, autumnFrom(2026))).toMatchObject({ moved: country.autumn - cut.autumn });
          expect(grant(lots, 2026, '2026-01-01').moved).toBe(0);
          expect(await w.rows(`SELECT post_key FROM ${w.real('leave_entries')} WHERE employee_id = '${String(PERSON.bob)}' AND kind = 'terms'`)).toEqual([{ post_key: expect.stringMatching(/^terms-out:2026@2027-12-31:leaving-/) as unknown }]);
        });

        it('recounts a closed calendar year: the open leave year\'s lot gets its days back, and only what the closed one can no longer give is restored', async () => {
          await open([2026]);
          // A day more than the leave year to 2026 has left, so the last of them come off the autumn lot.
          const days = weekdays('2026-10-01', Math.ceil(country.spring / 1000) + 1);
          await recordPast(days[0]!, days.at(-1)!);
          const taken = await lotsOf();
          expect(grant(taken, 2026, '2026-01-01').used).toBe(country.spring);
          expect(grant(taken, 2026, autumnFrom(2026)).used).toBe(days.length * 1000 - country.spring);
          now = JAN;
          await apply((await preview({ kind: 'close', year: 2026, scope: { employee_id: String(PERSON.bob) } })).id);
          now = FEB;
          await holiday(days[0]!);
          await holiday(days.at(-1)!);
          const run = await preview({ kind: 'recount', year: 2026, scope: { employee_id: String(PERSON.bob) }, input: { reason: 'Two more public holidays' } });
          expect(bob(run).figures).toMatchObject({ year: 2026, before: 2000, after: 0 });
          await apply(run.id);
          const lots = await lotsOf();
          // The days left take the closed leave year's lot first, as they always did; the autumn lot is whole again.
          expect(grant(lots, 2026, autumnFrom(2026))).toMatchObject({ used: 0, left: country.autumn, state: 'open', until: '2027-12-31' });
          expect(grant(lots, 2026, '2026-01-01')).toMatchObject({ used: (days.length - 2) * 1000, state: 'sealed' });
          expect(lots.filter((lot) => lot.key === 'restore')).toEqual([expect.objectContaining({ year: 2027, amount: country.spring - (days.length - 2) * 1000 })]);
        });
      });
    }

    describe('a calendar leave year', () => {
      for (const key of ['england-wales', 'germany', 'us', 'czechia']) {
        it(`posts as it always did: no later leave year in ${key}'s lines`, async () => {
          now = LEAVE_NOW;
          await clearLeave(w);
          await w.rows(`UPDATE ${w.real('employees')} SET left_on = NULL`);
          await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = '${key}', days_per_year = NULL`);
          await w.rows(`DELETE FROM ${w.real('employment_terms')} WHERE id > 100`);
          await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 1000, valid_to = NULL`);
          await open([2026]);
          await changeOn('2026-10-01', 500);
          const terms = bob(await preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) }, input: { reason: 'Half time' } })).figures as { later?: unknown; from: string; until: string; tiers: Record<string, unknown>[] };
          expect(terms.later).toBeUndefined();
          expect(terms).toMatchObject({ from: '2026-10-01', until: '2026-12-31' });
          for (const tier of terms.tiers) expect(Object.keys(tier).sort()).toEqual(['delta', 'now', 'tier', 'was']);
          const leaving = bob(await preview({ kind: 'leaver', scope: { employee_id: String(PERSON.bob) }, input: { last_day: '2026-10-31', quiet: true } })).figures as { cuts: { tiers: Record<string, unknown>[] }[]; statement: Record<string, unknown>[] };
          for (const tier of leaving.cuts.flatMap((cut) => cut.tiers)) expect(tier).not.toHaveProperty('expires');
          expect(Object.keys(leaving.statement[0]!).sort()).toEqual(['carried', 'code', 'difference', 'earned', 'pending', 'taken', 'typeId', 'year']);
        });
      }
    });
  });
}
