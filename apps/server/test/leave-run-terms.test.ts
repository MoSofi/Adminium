// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A CHANGE OF TERMS through the routes, on SQLite, Postgres and MySQL: an
 * open year takes the difference itself, a closed year never reopens and the
 * difference lands in the current year, days taken away need a reason, and
 * undo is refused with the figure once the days are spent.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears } from '../src/leave/apply.js';
import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, LEAVE_NOW, leaveAppManifest, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

interface Line {
  id: string;
  name: string;
  outcome: string;
  error: string | null;
  figures: Record<string, unknown>;
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a change of terms [${dialect}]`, () => {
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
    const terms = (reason?: string) => preview({ kind: 'terms', year: 2026, scope: { employee_id: String(PERSON.bob) }, ...(reason === undefined ? {} : { input: { reason } }) });
    const bob = (run: { lines: Line[] }): Line => run.lines.find((line) => line.name === 'Bob')!;
    const apply = async (id: string) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/apply`), {});
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { applied: string[]; failed: { code: string }[] } }).data;
    };
    const undo = async (id: string, lines: string[]) => {
      const reply = await w.send('hana', 'POST', runs(`/${id}/undo`), { lines });
      expect(reply.statusCode, reply.body).toBe(200);
      return (JSON.parse(reply.body) as { data: { undone: string[]; refused: { code: string; message: string; details?: unknown }[] } }).data;
    };
    const openBob = async () => {
      await inPersonTransaction(w, dialect, PERSON.bob, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
    };
    const share = (value: number) => w.rows(`UPDATE ${w.real('employment_terms')} SET share = ${String(value)} WHERE employee_id = ${String(PERSON.bob)}`);
    const lotsOf = async () => (await w.rows(`SELECT tier, source_year, usable_from, state, amount, moved, ${left} AS remaining, post_key FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`)).map((row) => ({ key: String(row['post_key']).split(':')[0], tier: row['tier'] === null ? null : String(row['tier']), year: Number(row['source_year']), from: String(row['usable_from']).slice(0, 10), state: String(row['state']), amount: Number(row['amount']), moved: Number(row['moved']), left: Number(row['remaining']) }));
    const entries = async () => (await w.rows(`SELECT kind, in_units, out_units FROM ${w.real('leave_entries')} WHERE employee_id = '${String(PERSON.bob)}' ORDER BY id`)).map((row) => `${String(row['kind'])}:${String(row['in_units'])}:${String(row['out_units'])}`);
    const years = async () => (JSON.parse((await w.get('bob', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`)).body) as { data: { types: { code: string; years: { year: number; granted: number; left: number; lapsed: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;

    beforeAll(async () => {
      w = await leaveWorld(dialect, leaveAppManifest(), undefined, undefined, [], () => now);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      now = LEAVE_NOW;
      await clearLeave(w);
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'england-wales'`);
      await w.rows(`DELETE FROM ${w.real('employment_terms')} WHERE id > 100`);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 1000, valid_to = NULL`);
    });

    it('touches only the person a run is scoped to', async () => {
      await openBob();
      await inPersonTransaction(w, dialect, PERSON.ann, async (ctx) => {
        await openYears(ctx, [2026]);
        await applyReplay(ctx, { mode: 'absorb' });
      }, TYPE.annual, LEAVE_NOW);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 800`);
      const anns = async () => (await w.rows(`SELECT amount FROM ${w.real('leave_lots')} WHERE employee_id = '${String(PERSON.ann)}'`)).map((row) => Number(row['amount']));
      const before = await anns();
      const run = await terms('Fewer days');
      expect(run.lines.map((line) => line.name)).toEqual(['Bob']);
      expect((await apply(run.id)).applied).toHaveLength(1);
      expect(await anns()).toEqual(before);
      expect(await w.rows(`SELECT id FROM ${w.real('leave_entries')} WHERE employee_id = '${String(PERSON.ann)}' AND kind = 'terms'`)).toEqual([]);
    });

    it('never gives more days for a lower share: the public holidays on its days come out of the new allowance (worked case)', async () => {
      // England's 2026 bank holidays, every one on a weekday Bob works. Christmas Day is the world's own.
      const extra = ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-04', '2026-05-25', '2026-08-31', '2026-12-28'];
      for (const [i, day] of extra.entries()) await w.rows(`INSERT INTO ${w.real(refOf('days'))} (id, location_id, day, name, kind) VALUES (${String(300 + i)}, '1', '${day}', 'Bank holiday', 'holiday')`);
      try {
        await openBob();
        const full = (await years()).find((one) => one.year === 2026)!;
        // Full time: 25 days, with the 8 bank holidays on top.
        expect(full).toMatchObject({ granted: 25_000, left: 25_000 });
        await share(800);
        const run = await terms();
        // Part time: (25 + 8) × 4/5 = 26.4 days, with the 8 bank holidays taken from it.
        expect(bob(run).figures).toMatchObject({ tiers: [{ tier: null, now: 26_400, was: 25_000, delta: 1400 }] });
        expect((await apply(run.id)).applied).toHaveLength(1);
        const holidays = await w.rows(`SELECT day, units FROM ${w.real('leave_days')} WHERE employee_id = '${String(PERSON.bob)}' AND kind = 'holiday' AND live IS NOT NULL`);
        expect(holidays.reduce((sum, row) => sum + Number(row['units']), 0)).toBe(8000);
        const part = (await years()).find((one) => one.year === 2026)!;
        expect(part.left).toBe(26_400 - 8000);
        expect(part.left).toBeLessThan(full.left);
      } finally {
        await w.rows(`DELETE FROM ${w.real(refOf('days'))} WHERE id >= 300`);
      }
    });

    it('gives an open year the days a higher share brings, lot by lot, and tells the person', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await share(800);
      await openBob();
      await share(1000);
      const run = await terms();
      expect(bob(run).figures).toMatchObject({ year: 2026, closed: false, into: 2026, from: '2026-01-01', shortBy: 0, tiers: [{ tier: 'statutory', now: 20_000, was: 16_000, delta: 4000 }, { tier: 'extra', now: 8000, was: 6400, delta: 1600 }] });
      expect((await apply(run.id)).applied).toHaveLength(1);
      const made = (await lotsOf()).filter((lot) => lot.key === 'terms');
      expect(made).toEqual([expect.objectContaining({ tier: 'statutory', year: 2026, amount: 4000, state: 'open' }), expect.objectContaining({ tier: 'extra', year: 2026, amount: 1600 })]);
      expect((await years()).find((one) => one.year === 2026)).toMatchObject({ granted: 28_000 });
      expect(await w.rows(`SELECT kind FROM ${w.real('notices')} WHERE employee_id = '${String(PERSON.bob)}' AND kind = 'adjusted'`)).toHaveLength(1);
      // Once posted, nothing is left to do.
      expect((await terms()).lines).toEqual([]);
    });

    it('takes days away only with a reason, from the date the new terms start, and undo gives them back', async () => {
      await openBob();
      await w.rows(`UPDATE ${w.real('employment_terms')} SET valid_to = '2026-06-30' WHERE employee_id = ${String(PERSON.bob)}`);
      await w.rows(`INSERT INTO ${w.real('employment_terms')} (id, employee_id, valid_from, pattern_id, share) VALUES (101, ${String(PERSON.bob)}, '2026-07-01', 1, 500)`);
      const blank = await terms();
      expect(bob(blank)).toMatchObject({ outcome: 'error' });
      expect(bob(blank).error).toContain('Say why');
      const run = await terms('Moved to half time from July');
      const line = bob(run);
      const [tier] = line.figures['tiers'] as { delta: number; now: number; was: number }[];
      expect(tier!.was).toBe(25_000);
      expect(tier!.delta).toBeLessThan(0);
      await apply(run.id);
      expect(await entries()).toEqual(['grant:25000:0', `terms:0:${String(-tier!.delta)}`]);
      // Half time from July takes Christmas Day from the allowance too.
      expect((await lotsOf())[0]).toMatchObject({ amount: 25_000, moved: -tier!.delta, left: 25_000 + tier!.delta - 1000 });
      expect((await years()).find((one) => one.year === 2026)!.left).toBe(25_000 + tier!.delta - 1000);
      expect((await terms('Again')).lines).toEqual([]);
      expect((await undo(run.id, [line.id])).undone).toEqual([line.id]);
      expect(await entries()).toEqual(['grant:25000:0']);
      // The holiday row stays: it follows the terms, which are still half time from July.
      expect((await lotsOf())[0]).toMatchObject({ moved: 0, left: 24_000 });
    });

    it('never reopens a closed year: the difference lands in the current one', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await share(800);
      await openBob();
      now = Date.UTC(2027, 0, 5, 9, 0);
      const close = await preview({ kind: 'close', year: 2026 });
      await apply(close.id);
      const sealed = (await lotsOf()).filter((lot) => lot.year === 2026);
      now = Date.UTC(2027, 1, 1, 9, 0);
      await share(1000);
      const run = await terms();
      expect(bob(run).figures).toMatchObject({ closed: true, into: 2027, from: '2027-02-01', until: '2027-12-31' });
      await apply(run.id);
      const lots = await lotsOf();
      expect(lots.filter((lot) => lot.year === 2026)).toEqual(sealed);
      expect(lots.filter((lot) => lot.key === 'terms')).toEqual([expect.objectContaining({ year: 2027, from: '2027-02-01', amount: 4000 }), expect.objectContaining({ year: 2027, amount: 1600 })]);
      // The current year was opened as itself first, so its own grant stands beside the difference.
      expect(lots.filter((lot) => lot.key === 'grant' && lot.year === 2027).length).toBeGreaterThan(0);
      expect((await terms()).lines).toEqual([]);
    });

    it('takes a closed year\'s days away from the current year\'s lots', async () => {
      await openBob();
      now = Date.UTC(2027, 0, 5, 9, 0);
      await apply((await preview({ kind: 'close', year: 2026 })).id);
      now = Date.UTC(2027, 1, 1, 9, 0);
      await share(600);
      const run = await terms('Was part time all along');
      const [tier] = bob(run).figures['tiers'] as { delta: number }[];
      expect(bob(run).figures).toMatchObject({ closed: true, into: 2027 });
      await apply(run.id);
      const lots = await lotsOf();
      expect(lots.find((lot) => lot.key === 'grant' && lot.year === 2026)).toMatchObject({ amount: 25_000 });
      expect(lots.find((lot) => lot.key === 'grant' && lot.year === 2027)).toMatchObject({ moved: -tier!.delta });
      // The current year's own figure is its own: a recount of 2027's terms finds nothing to change.
      expect((await preview({ kind: 'terms', year: 2027, scope: { employee_id: String(PERSON.bob) } })).lines).toEqual([]);
      expect((await terms('Again')).lines).toEqual([]);
    });

    it('refuses undo with the figure once the added days are spent', async () => {
      await w.rows(`UPDATE ${w.real('policy_groups')} SET preset = 'germany'`);
      await share(800);
      await openBob();
      await share(1000);
      const run = await terms();
      await apply(run.id);
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-11-18', last_day: '2026-12-18' }));
      expect(asked.statusCode, asked.body).toBe(201);
      const out = await undo(run.id, [bob(run).id]);
      expect(out.undone).toEqual([]);
      expect(out.refused).toEqual([expect.objectContaining({ code: 'LEAVE_RUN_SPENT', message: expect.stringContaining('already taken') })]);
    });

    it('is HR\'s, and wants a year', async () => {
      expect(said(await w.send('bob', 'POST', runs(), { kind: 'terms', year: 2026 }))).toBe('404 NOT_FOUND');
      expect(said(await w.send('hana', 'POST', runs(), { kind: 'terms' }))).toBe('422 VALIDATION_FAILED');
    });
  });
}
