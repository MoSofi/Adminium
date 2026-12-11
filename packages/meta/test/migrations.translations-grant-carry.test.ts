// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0174: every role that could change the settings when it runs keeps
 * changing the words, now that doing so is a grant of its own; Super Admin,
 * an app's roles, a role whose settings grant is off, and a role made later
 * are left as they are.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, permissionsRepo, rolesRepo } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const BEFORE = ALL_MIGRATIONS.filter((m) => m.name < '0174_translations_grant_carry');

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0174_translations_grant_carry [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('gives translations.manage to each role that holds settings.manage, once', async () => {
      expect(BEFORE.at(-1)?.name).toBe('0173_translation_packages');
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: BEFORE });
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);
      const office = await roles.create({ slug: 'office', name: 'Office' });
      const clerk = await roles.create({ slug: 'clerk', name: 'Clerk' });
      const off = await roles.create({ slug: 'off', name: 'Off' });
      const cashier = await roles.create({ slug: 'pos-cashier', name: 'POS cashier', appKey: 'pos' });
      const superAdmin = await roles.create({ slug: 'super-admin', name: 'Super Admin', isBuiltin: true });
      for (const role of [office, cashier, superAdmin]) await permissions.grant(role.id, 'system', 'settings.manage', { allowed: true });
      await permissions.grant(off.id, 'system', 'settings.manage', { allowed: false });
      await permissions.grant(clerk.id, 'system', 'users.manage', { allowed: true });

      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      expect(await permissions.find(office.id, 'system', 'translations.manage')).toMatchObject({ actions: { allowed: true } });
      for (const role of [clerk, off, cashier, superAdmin]) expect(await permissions.find(role.id, 'system', 'translations.manage')).toBeNull();

      // Once: taken away afterwards, it stays away.
      await permissions.revoke(office.id, 'system', 'translations.manage');
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
      expect(await permissions.find(office.id, 'system', 'translations.manage')).toBeNull();
    });
  });
}
