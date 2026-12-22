// SPDX-License-Identifier: MIT
/**
 * Wave 0240 (`timetable_runs`) and its repo, on every available dialect: each
 * ask leaves a new mark; a run is done with the mark it started with, so an
 * ask made meanwhile is still work; two first asks at once leave one row.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, timetableRunsRepo } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const CONNECTION = 'conn_01JZTIMETABLE0000000000000';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0240_timetable_runs [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('keeps an ask made while a run was going as work to do', async () => {
      const runs = timetableRunsRepo(t.meta);
      expect(await runs.read(CONNECTION)).toBeNull();
      const first = await runs.ask(CONNECTION, 1_000);
      expect(await runs.read(CONNECTION)).toEqual({ connectionId: CONNECTION, wanted: first, done: null, day: null, changedAt: 1_000 });
      const second = await runs.ask(CONNECTION, 2_000);
      expect(second).not.toBe(first);
      await runs.finish(CONNECTION, first, '2026-12-21');
      expect(await runs.read(CONNECTION)).toEqual({ connectionId: CONNECTION, wanted: second, done: first, day: '2026-12-21', changedAt: 2_000 });
      await runs.finish(CONNECTION, second, '2026-12-22');
      expect(await runs.read(CONNECTION)).toMatchObject({ wanted: second, done: second, day: '2026-12-22' });
    });

    it('leaves one row when two servers ask first at the same time', async () => {
      const marks = await Promise.all([timetableRunsRepo(t.meta).ask(CONNECTION), timetableRunsRepo(t.meta).ask(CONNECTION)]);
      expect(marks).toContain((await timetableRunsRepo(t.meta).read(CONNECTION))!.wanted);
      expect(await t.meta.db.selectFrom('adminium_timetable_runs').select('connectionId').execute()).toHaveLength(1);
    });
  });
}
