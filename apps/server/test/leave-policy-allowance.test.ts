// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A POLICY'S DAYS A YEAR ARE THE ALLOWANCE, NEVER BELOW THE COUNTRY'S FLOOR,
 * on SQLite, Postgres and MySQL. England and Wales and Germany read the
 * policy group's `days_per_year` as the contractual allowance of a full-time
 * five-day year (England's counts the bank holidays: full timers have the 8
 * on top of the rest); a figure below 28 (England and Wales, 5.6 weeks) or 20
 * (Germany, BUrlG's 24 on six days) is refused, the column named, the reason
 * said; an empty one is the preset's default, marked for HR to confirm.
 * France's floor is 25 on five days (the law's 30 counted Monday to Saturday),
 * Denmark's 25, Czechia's 20 (four weeks).
 *
 * The door's company: Ann works full time in England (group 1); what her
 * 2026 annual leave grants is read off the person's state.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { leaveWorld, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

interface Refusal {
  error: { code: string; message: string; details?: { fields?: Record<string, { code: string; n?: number }> } };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a policy's days a year [${dialect}]`, () => {
    let w: LeaveWorld;
    const groupUrl = (id: number) => `/api/v1/data/${w.connectionId}/${w.t(refOf('groups'))}/${String(id)}`;
    const setGroup = (id: number, values: Record<string, unknown>) => w.send('owner', 'PATCH', groupUrl(id), { values });
    const stored = async (id: number) => (await w.rows(`SELECT preset, days_per_year FROM ${w.real(refOf('groups'))} WHERE id = ${String(id)}`))[0]!;
    /** What Ann's 2026 annual leave grants, in thousandths of a day. */
    const annGranted = async (): Promise<number> => {
      const reply = await w.get('ann', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/state`);
      expect(reply.statusCode, reply.body).toBe(200);
      const years = (JSON.parse(reply.body) as { data: { types: { code: string; years: { year: number; granted: number }[] }[] } }).data.types.find((one) => one.code === 'annual')!.years;
      return years.find((one) => one.year === 2026)!.granted;
    };
    const refused = (reply: { statusCode: number; body: string }, floor: number, words: RegExp) => {
      expect(reply.statusCode, reply.body).toBe(422);
      const error = (JSON.parse(reply.body) as Refusal).error;
      expect(error.code).toBe('VALIDATION_FAILED');
      expect(error.details?.fields).toEqual({ days_per_year: { code: 'too-small', n: floor } });
      expect(error.message).toMatch(words);
    };

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      await w.rows(`INSERT INTO ${w.real(refOf('groups'))} (id, preset) VALUES (2, 'germany')`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it("England and Wales: no figure is 25 plus bank holidays; the policy's own figure moves the allowance", async () => {
      expect(await stored(1)).toMatchObject({ preset: 'england-wales', days_per_year: null });
      expect(await annGranted()).toBe(25000);
      // 35 a year, bank holidays counted: 27 plus the 8 on top.
      expect((await setGroup(1, { days_per_year: 35 })).statusCode).toBe(200);
      expect(await annGranted()).toBe(27000);
      // The floor, 28: 20 plus the bank holidays.
      expect((await setGroup(1, { days_per_year: 28 })).statusCode).toBe(200);
      expect(await annGranted()).toBe(20000);
    });

    it('England and Wales: refuses fewer than 28 with the reason, and keeps what was there', async () => {
      refused(await setGroup(1, { days_per_year: 25 }), 28, /England and Wales give at least 5\.6 weeks a year: 28 days on five days a week, bank holidays included/);
      expect(Number((await stored(1))['days_per_year'])).toBe(28);
      // A new group made below the floor is refused too.
      const made = await w.send('owner', 'POST', `/api/v1/data/${w.connectionId}/${w.t(refOf('groups'))}`, { values: { id: 3, preset: 'england-wales', days_per_year: 20 } });
      refused(made, 28, /bank holidays included/);
    });

    it('Germany: 20 on five days (24 on six) is the floor; a preset changed alone is held to the figure already there', async () => {
      refused(await setGroup(2, { days_per_year: 18 }), 20, /24 working days a year on a six-day week \(BUrlG\), which is 20 on five/);
      expect((await setGroup(2, { days_per_year: 24 })).statusCode).toBe(200);
      // 24 is enough in Germany and too few in England: the move of the preset alone is refused.
      refused(await setGroup(2, { preset: 'england-wales' }), 28, /England and Wales/);
      expect(await stored(2)).toMatchObject({ preset: 'germany' });
      // Both at once, to a figure England takes.
      expect((await setGroup(2, { preset: 'england-wales', days_per_year: 30 })).statusCode).toBe(200);
      // An empty figure is the default again, for HR to confirm.
      expect((await setGroup(2, { days_per_year: null })).statusCode).toBe(200);
    });

    it("Get started marks every country's default for HR to confirm", async () => {
      const reply = await w.get('hana', `/api/v1/leave/${w.connectionId}/setup`);
      expect(reply.statusCode, reply.body).toBe(200);
      const groups = (JSON.parse(reply.body) as { data: { policyGroups: { id: string; defaultUnconfirmed: boolean }[] } }).data.policyGroups;
      expect(groups.map((one) => [one.id, one.defaultUnconfirmed])).toEqual([['1', false], ['2', true]]);
    });

    it('France: 25 on five days is the floor (30 counted Monday to Saturday); a reference year from June still grants the year its figure', async () => {
      refused(await setGroup(1, { preset: 'france', days_per_year: 24 }), 25, /France gives 30 working days a year counted Monday to Saturday/);
      expect((await setGroup(1, { preset: 'france', days_per_year: 26 })).statusCode).toBe(200);
      // 2026 holds January to May of the year begun June 2025 and June to December of this one's: 26 − 15.167 and 15.167.
      expect(await annGranted()).toBe(26000);
      expect((await setGroup(1, { days_per_year: null })).statusCode).toBe(200);
      expect(await annGranted()).toBe(25000);
    });

    it('Denmark: 25 is the floor; a holiday year from September still grants the year its figure', async () => {
      refused(await setGroup(1, { preset: 'denmark', days_per_year: 20 }), 25, /Denmark gives 25 days of holiday a year/);
      expect((await setGroup(1, { preset: 'denmark', days_per_year: 30 })).statusCode).toBe(200);
      // 2026 holds January to August of the year begun September 2025 (20) and September to December of this one's (10).
      expect(await annGranted()).toBe(30000);
    });

    it('Czechia: 20, four weeks on five days, is the floor; a whole year is the whole figure', async () => {
      refused(await setGroup(1, { preset: 'czechia', days_per_year: 19 }), 20, /Czechia gives at least 4 weeks of leave a year/);
      expect((await setGroup(1, { preset: 'czechia', days_per_year: 20 })).statusCode).toBe(200);
      expect(await annGranted()).toBe(20000);
      expect((await setGroup(1, { days_per_year: null })).statusCode).toBe(200);
      expect(await annGranted()).toBe(25000);
    });
  });
}
