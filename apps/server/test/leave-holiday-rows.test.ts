// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Public holidays inside a part-timer's allowance, kept true by one level-based
 * step, on SQLite, Postgres and MySQL. Bob works 60%, so in England his
 * holidays come out of (25 + 8) x 0.6. Ann is full time, so hers are on top.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { applyReplay, openYears, syncHolidayRows } from '../src/leave/apply.js';
import { LEGS, said } from './whole-server.helpers.js';
import { asking, clearLeave, inPersonTransaction, leaveWorld, PERSON, TYPE, type LeaveWorld } from './leave-world.helpers.js';

const CHRISTMAS = '2026-12-25';

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`public-holiday rows [${dialect}]`, () => {
    let w: LeaveWorld;
    const rowsOf = async (person: number) => (await w.rows(`SELECT day, part, units, live, state, kind, returned_at FROM ${w.real('leave_days')} WHERE employee_id = '${String(person)}' ORDER BY day, part, id`)).map((row) => ({ day: String(row['day']).slice(0, 10), part: row['part'], units: Number(row['units']), live: row['live'] !== null, state: row['state'], kind: row['kind'], returned: row['returned_at'] !== null }));
    const dayOfRow = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : String(value).slice(0, 10));
    const holidayRows = async (person: number) => (await rowsOf(person)).filter((row) => row.kind === 'holiday' && row.live);
    const charged = async (person: number) => {
      const ids = new Set((await w.rows(`SELECT id FROM ${w.real('leave_days')} WHERE employee_id = '${String(person)}'`)).map((row) => String(row['id'])));
      return (await w.rows(`SELECT day_id, units FROM ${w.real('leave_day_lots')}`)).filter((row) => ids.has(String(row['day_id']))).reduce((sum, row) => sum + Number(row['units']), 0);
    };
    const sync = (person: number, year = 2026) => inPersonTransaction(w, dialect, person, (ctx) => syncHolidayRows(ctx, year));
    const open = (person: number, year = 2026) =>
      inPersonTransaction(w, dialect, person, async (ctx) => {
        await openYears(ctx, [year]);
        await applyReplay(ctx, { mode: 'absorb' });
      });
    const addHoliday = (id: number, day: string, kind = 'holiday') => w.rows(`INSERT INTO ${w.real('days')} (id, location_id, day, name, kind) VALUES (${String(id)}, '1', '${day}', 'Added', '${kind}')`);
    const dropHoliday = (id: number) => w.rows(`DELETE FROM ${w.real('days')} WHERE id = ${String(id)}`);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      await w.rows(`UPDATE ${w.real('employment_terms')} SET share = 600 WHERE employee_id = ${String(PERSON.bob)}`);
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });
    beforeEach(async () => {
      await clearLeave(w);
    });

    it('writes them when a year opens, and they charge the allowance', async () => {
      await open(PERSON.bob);
      const rows = await holidayRows(PERSON.bob);
      expect(rows.map((row) => `${dayOfRow(row.day)}:${String(row.part)}:${String(row.units)}`)).toEqual([`${CHRISTMAS}:am:500`, `${CHRISTMAS}:pm:500`]);
      expect(await charged(PERSON.bob)).toBe(1000);
    });

    it('writes none for somebody whose holidays are on top', async () => {
      await open(PERSON.ann);
      expect(await holidayRows(PERSON.ann)).toEqual([]);
      expect(await charged(PERSON.ann)).toBe(0);
    });

    it('changes nothing the second time', async () => {
      await open(PERSON.bob);
      const before = await rowsOf(PERSON.bob);
      expect(await sync(PERSON.bob)).toBe(false);
      expect(await rowsOf(PERSON.bob)).toEqual(before);
    });

    it('adds a new holiday and retires a removed one', async () => {
      await open(PERSON.bob);
      await addHoliday(801, '2026-12-28');
      try {
        expect(await sync(PERSON.bob)).toBe(true);
        expect(await charged(PERSON.bob)).toBe(2000);
      } finally {
        await dropHoliday(801);
      }
      expect(await sync(PERSON.bob)).toBe(true);
      expect((await holidayRows(PERSON.bob)).map((row) => dayOfRow(row.day))).toEqual([CHRISTMAS, CHRISTMAS]);
      expect(await charged(PERSON.bob)).toBe(1000);
    });

    it('ignores a company day, which is nobody\'s leave', async () => {
      await open(PERSON.bob);
      await addHoliday(802, '2026-12-29', 'company');
      try {
        expect(await sync(PERSON.bob)).toBe(false);
      } finally {
        await dropHoliday(802);
      }
    });

    it('takes the slot of booked leave, and hands that day back', async () => {
      const asked = await w.ask('bob', asking({ employee_id: PERSON.bob, first_day: '2026-12-07', last_day: '2026-12-09' }));
      expect(said(asked), asked.body).toBe('ok');
      expect(await charged(PERSON.bob)).toBe(4000);
      await addHoliday(803, '2026-12-08');
      try {
        expect(await sync(PERSON.bob)).toBe(true);
        const day = (await rowsOf(PERSON.bob)).filter((row) => dayOfRow(row.day) === '2026-12-08');
        expect(day.filter((row) => row.kind === 'holiday' && row.live)).toHaveLength(2);
        expect(day.filter((row) => row.kind === 'leave').every((row) => !row.live && row.state === 'displaced' && row.returned)).toBe(true);
        // Two days of leave and two holidays: the displaced day no longer charges.
        expect(await charged(PERSON.bob)).toBe(4000);
      } finally {
        await dropHoliday(803);
      }
    });

    it('never lands on a sick day', async () => {
      const sick = await w.send('bob', 'POST', `/api/v1/leave/${w.connectionId}/${w.t('leave_requests')}/sick`, { first_day: '2026-11-17', client_key: 'leave-holiday-sick-key-01' });
      expect(sick.statusCode, sick.body).toBe(201);
      await open(PERSON.bob);
      await addHoliday(804, '2026-11-17');
      try {
        await sync(PERSON.bob);
        const day = (await rowsOf(PERSON.bob)).filter((row) => dayOfRow(row.day) === '2026-11-17');
        expect(day.every((row) => row.kind === 'leave' && row.live)).toBe(true);
      } finally {
        await dropHoliday(804);
      }
    });

    it('stops at a last day', async () => {
      await open(PERSON.bob);
      await inPersonTransaction(w, dialect, PERSON.bob, (ctx) => syncHolidayRows(ctx, 2026, '2026-12-24'));
      expect(await holidayRows(PERSON.bob)).toEqual([]);
      expect(await charged(PERSON.bob)).toBe(0);
    });

    it('leaves a year nobody has confirmed alone', async () => {
      expect(await sync(PERSON.bob, 2029)).toBe(false);
    });
  });
}
