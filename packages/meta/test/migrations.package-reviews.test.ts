// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0155: package reviews, on every available dialect. A store from before
 * the wave upgrades with no rows; a row holds the longest key, version and
 * sha512 its columns allow (PostgreSQL and MySQL enforce the widths, SQLite
 * does not, so this runs on all three); a verdict is written once, a refusal
 * may take a pass back, and the day's uploads are counted.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  applyMigrations,
  PACKAGE_REVIEW_KEY_WIDTH,
  PACKAGE_REVIEW_REASON_MAX,
  PACKAGE_REVIEW_SHA_WIDTH,
  PACKAGE_REVIEW_VERSION_WIDTH,
  packageReviewsRepo,
} from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const PRE_0155 = ALL_MIGRATIONS.filter((m) => m.name < '0155_package_reviews');

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0155_package_reviews [${dialect.name}]`, () => {
    let t: TestDb;

    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('upgrades with no rows, then keeps a row at the full width of every column', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: PRE_0155 });
      expect((await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS })).applied).toContain('0155_package_reviews');
      const repo = packageReviewsRepo(t.meta);
      expect(await repo.list()).toEqual([]);

      const key = `local-${'k'.repeat(PACKAGE_REVIEW_KEY_WIDTH - 6)}`;
      const version = `1.0.0-${'r'.repeat(PACKAGE_REVIEW_VERSION_WIDTH - 6)}`;
      const sha512 = `sha512-${'A'.repeat(PACKAGE_REVIEW_SHA_WIDTH - 7)}`;
      const row = await repo.create({ kind: 'add-on', key, version, sha512, source: 'upload', uploadedBy: 'usr_01J8ME7Q2RZX4V9T6W3YB0KD5N' }, T0);
      expect(await repo.get(row.id)).toEqual({ ...row, state: 'pending', reason: null, decidedAt: null, createdAt: T0 });
      expect((await repo.ofVersion('add-on', key, version)).map((one) => one.sha512)).toEqual([sha512]);
      await expect(repo.create({ kind: 'add-on', key: `${key}x`, version, sha512, source: 'upload' })).rejects.toThrow(/longer/);
    });

    it('writes a verdict once, lets a refusal take a pass back, and counts the uploads of a day', async () => {
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      const repo = packageReviewsRepo(t.meta);
      const one = await repo.create({ kind: 'add-on', key: 'local-skin', version: '1.0.0', sha512: 'sha512-one', source: 'upload' }, T0);
      const two = await repo.create({ kind: 'app', key: 'local-shop', version: '1.0.0', sha512: 'sha512-two', source: 'installed' }, T0 + 10);
      await repo.create({ kind: 'add-on', key: 'local-skin', version: '1.0.1', sha512: 'sha512-three', source: 'upload' }, T0 + 20);

      expect(await repo.decide(one.id, { state: 'passed', reason: null }, T0 + 30)).toBe(true);
      expect(await repo.decide(one.id, { state: 'passed', reason: null }, T0 + 31)).toBe(false);
      const reason = `A sign-in form for a bank. ${'x'.repeat(PACKAGE_REVIEW_REASON_MAX - 40)}`;
      expect(await repo.decide(one.id, { state: 'refused', reason }, T0 + 40)).toBe(true);
      expect(await repo.get(one.id)).toMatchObject({ state: 'refused', reason, decidedAt: T0 + 40 });
      expect(await repo.decide(one.id, { state: 'passed', reason: null })).toBe(false);
      await expect(repo.decide(two.id, { state: 'refused', reason: 'x'.repeat(PACKAGE_REVIEW_REASON_MAX + 1) })).rejects.toThrow(/longer/);

      expect(await repo.uploadsSince(T0)).toEqual({ count: 2, oldest: T0 });
      expect(await repo.uploadsSince(T0 + 15)).toEqual({ count: 1, oldest: T0 + 20 });
      expect((await repo.list({ state: 'pending' })).map((row) => row.id)).not.toContain(one.id);
    });
  });
}
