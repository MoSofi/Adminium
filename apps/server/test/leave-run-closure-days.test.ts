// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHICH DAYS A CLOSURE CHARGES, on SQLite, Postgres and MySQL: only those the
 * person would have worked, exactly as a request's own count. A public holiday
 * where their place has one is never charged, though the closure lists it too,
 * and nor is a day their pattern has off.
 *
 * England: Sheffield closes from Monday 28 to Thursday 31 December 2026, and
 * the 28th is the substitute day for Boxing Day. Ann works every weekday; Bob
 * works Monday to Wednesday.
 * Germany: Hamburg closes on Thursday 30 and Friday 31 October 2025, and the
 * 31st is Reformationstag there. Max works every weekday there; Hana, Monday
 * to Wednesday.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { refOf } from '../../../packages/manifest/test/leave-fixture.js';
import { leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { LEGS } from './whole-server.helpers.js';

interface Line {
  employee_id: string;
  outcome: string;
  figures: { days?: { day: string; part: string; units: number }[]; units?: number };
}

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`the days a closure charges [${dialect}]`, () => {
    let w: LeaveWorld;
    const at = "'2025-01-01 00:00:00'";
    const insert = (ref: string, columns: string, rows: string[]) => w.rows(`INSERT INTO ${w.real(ref)} (${columns}) VALUES ${rows.join(', ')}`);
    const preview = async (year: number): Promise<Line[]> => {
      const reply = await w.send('hana', 'POST', `/api/v1/leave/${w.connectionId}/runs`, { kind: 'closure', year });
      expect(reply.statusCode, reply.body).toBe(201);
      return (JSON.parse(reply.body) as { data: { lines: Line[] } }).data.lines;
    };
    const daysOf = (lines: readonly Line[], person: number): string[] | undefined => lines.find((line) => line.employee_id === String(person))?.figures.days?.map((one) => `${one.day}:${one.part}`);

    beforeAll(async () => {
      w = await leaveWorld(dialect);
      // Monday to Wednesday.
      await insert(refOf('patterns'), 'id, weeks', ['(2, 1)']);
      await insert(refOf('patternDays'), 'id, pattern_id, week, weekday, hours', ['mon', 'tue', 'wed'].map((day, i) => `(${String(20 + i)}, 2, 1, '${day}', 8)`));
      await w.rows(`UPDATE ${w.real(refOf('terms'))} SET pattern_id = 2 WHERE employee_id IN (${String(PERSON.bob)}, ${String(PERSON.hana)})`);
      // England.
      await insert(refOf('days'), 'id, location_id, day, name, kind', ["(50, '1', '2026-12-28', 'Boxing Day (substitute day)', 'holiday')", ...['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'].map((day, i) => `(${String(60 + i)}, '1', '${day}', 'Closed for the holidays', 'company')`)]);
      // Germany.
      await insert(refOf('groups'), 'id, preset', ["(2, 'germany')"]);
      await insert(refOf('locations'), 'id, time_zone, policy_group_id', ["(2, 'Europe/Berlin', '2')"]);
      await insert(refOf('policies'), 'id, policy_group_id, version, valid_from, threshold_days, min_notice_days, grace_days, wait_days', ["(2, '2', 1, '2020-01-01', 5, 90, 14, 2)"]);
      await insert(refOf('years'), 'id, location_id, year, confirmed_at', [`(10, '2', 2025, ${at})`, `(11, '2', 2026, ${at})`]);
      // The public holiday is in the calendar before the closure is added over it: it still wins.
      await insert(refOf('days'), 'id, location_id, day, name, kind', ["(70, '2', '2025-10-31', 'Reformationstag', 'holiday')", "(71, '2', '2025-10-30', 'Brückentag', 'company')", "(72, '2', '2025-10-31', 'Brückentag', 'company')"]);
      await w.rows(`UPDATE ${w.real('employees')} SET location_id = 2 WHERE id IN (${String(PERSON.max)}, ${String(PERSON.hana)})`);
    }, 180_000);
    afterAll(async () => {
      await w?.close();
    });

    it('England: never the substitute bank holiday, and only the days of each pattern', async () => {
      const lines = await preview(2026);
      expect(daysOf(lines, PERSON.ann)).toEqual(['2026-12-29:am', '2026-12-29:pm', '2026-12-30:am', '2026-12-30:pm', '2026-12-31:am', '2026-12-31:pm']);
      expect(daysOf(lines, PERSON.bob)).toEqual(['2026-12-29:am', '2026-12-29:pm', '2026-12-30:am', '2026-12-30:pm']);
      expect(lines.find((line) => line.employee_id === String(PERSON.ann))?.figures.units).toBe(3000);
      // Max and Hana are in Hamburg, which closes on none of these days.
      expect(daysOf(lines, PERSON.max)).toBeUndefined();
    });

    it('Germany: never Reformationstag where the place has it, nor a day off in the pattern', async () => {
      const lines = await preview(2025);
      expect(daysOf(lines, PERSON.max)).toEqual(['2025-10-30:am', '2025-10-30:pm']);
      expect(lines.find((line) => line.employee_id === String(PERSON.max))?.figures.units).toBe(1000);
      // Thursday is Hana's day off and Friday a public holiday: nothing to charge, so no line.
      expect(daysOf(lines, PERSON.hana)).toBeUndefined();
    });
  });
}
