// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0233 (`studio_runs`) and its repo, on every available dialect: a run
 * is recorded once; one poll of two takes the claim to keep its results; a
 * claim that died is taken over; given back, it is taken again; its results
 * read back as kept; rows go a week after they were made.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, STUDIO_RUN_KEEP_MS, studioRunsRepo } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const MIN = 60_000;
const RUN = '0b5a3f2e-6c1d-4a8e-9f00-1234567890ab';
const USER = 'u'.repeat(36);

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0233_studio_runs [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('records a run once, and keeps its results through one claim', async () => {
      const runs = studioRunsRepo(t.meta);
      await runs.record({ id: RUN, userId: USER, preset: 'print-shop/print-file', appKey: 'print-shop', connectionId: null, state: 'running' }, T0);
      await runs.record({ id: RUN, userId: 'someone-else', preset: 'x', appKey: null, connectionId: null, state: 'done' }, T0 + 1);
      expect(await runs.find(RUN)).toMatchObject({ userId: USER, preset: 'print-shop/print-file', appKey: 'print-shop', state: 'running', results: null, fileIds: [], notes: [], createdAt: T0, finishedAt: null });

      // Of two polls at once, one keeps the results.
      expect(await runs.claim(RUN, T0 + MIN, T0)).toBe(true);
      expect(await runs.claim(RUN, T0 + MIN, T0)).toBe(false);
      // Given back, it is taken again; a claim that died is taken over.
      await runs.release(RUN);
      expect(await runs.claim(RUN, T0 + 2 * MIN, T0)).toBe(true);
      expect(await runs.claim(RUN, T0 + 3 * MIN, T0 + 2 * MIN)).toBe(false);
      expect(await runs.claim(RUN, T0 + 9 * MIN, T0 + 4 * MIN)).toBe(true);

      const results = [{ field: 'print', kind: 'file', fileId: 'f1', mime: 'application/pdf' }, { field: 'note', kind: 'text', value: 'Ünïcode ✓' }];
      await runs.finish(RUN, { state: 'done', results, fileIds: ['f1'], notes: ['print: upscaled'] }, T0 + 10 * MIN);
      expect(await runs.find(RUN)).toMatchObject({ state: 'done', results, fileIds: ['f1'], notes: ['print: upscaled'], claimedAt: null, finishedAt: T0 + 10 * MIN });
      // A done run is never claimed again.
      expect(await runs.claim(RUN, T0 + 60 * MIN, T0 + 59 * MIN)).toBe(false);
    });

    it('sweeps rows a week after they were made', async () => {
      const runs = studioRunsRepo(t.meta);
      await runs.record({ id: 'old', userId: USER, preset: 'p', appKey: null, connectionId: null, state: 'done', results: [] }, T0);
      await runs.record({ id: 'new', userId: USER, preset: 'p', appKey: null, connectionId: null, state: 'running' }, T0 + STUDIO_RUN_KEEP_MS);
      expect((await runs.find('old'))?.finishedAt).toBe(T0);
      expect(await runs.gc(T0 + STUDIO_RUN_KEEP_MS)).toBe(1);
      expect(await runs.find('old')).toBeNull();
      expect(await runs.find('new')).not.toBeNull();
    });
  });
}
