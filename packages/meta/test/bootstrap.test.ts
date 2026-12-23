// SPDX-License-Identifier: MIT
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  BUILTIN_ROLES,
  FirstUserExistsError,
  GRANTABLE_SYSTEM_ACTION_KEYS,
  SYSTEM_ACTION_KEYS,
  createFirstSuperAdmin,
  firstRun,
  isBootstrapRequired,
  permissionsRepo,
  rolesRepo,
  settingsRepo,
  usersRepo,
} from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`bootstrap [${dialect.name}]`, () => {
    let t: TestDb;

    beforeEach(async () => {
      t = await dialect.make();
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('firstRun migrates, seeds exactly the six built-in roles, and seeds system settings', async () => {
      const result = await firstRun(t.meta);
      expect(result.appliedMigrations.length).toBeGreaterThan(0);
      expect(result.createdRoles).toEqual(['super-admin', 'admin', 'editor', 'viewer', 'record-keeper', 'books-desk']);

      const roles = rolesRepo(t.meta);
      const all = await roles.list();
      expect(all.map((r) => r.slug).sort()).toEqual(['admin', 'books-desk', 'editor', 'record-keeper', 'super-admin', 'viewer']);
      expect(all.every((r) => r.isBuiltin)).toBe(true);

      const settings = settingsRepo(t.meta);
      expect(await settings.get('system.instanceId')).toBeTypeOf('string');
      expect(await settings.get('system.bootstrappedAt')).toBeTypeOf('number');
      expect(await settings.get('system.configVersion')).toBe(1);
      // Behavioral settings stay unset — registry defaults only. The fourth
      // key is the role-seed ledger: what the seed has already given, so a
      // later revocation is not undone at the next boot. The one behavioral
      // exception is what is counted: written once, so a fresh
      // install counts the full Counts while an updated one keeps its own.
      const overrides = await settings.overrides();
      expect(Object.keys(overrides).sort()).toEqual([
        'analytics.tracking',
        'system.bootstrappedAt',
        'system.configVersion',
        'system.instanceId',
        'system.seededRoleGrants',
      ]);
    });

    it('seeds the permission baselines per role', async () => {
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);

      const superAdmin = await roles.findBySlug('super-admin');
      const admin = await roles.findBySlug('admin');
      const editor = await roles.findBySlug('editor');

      const superGrants = await permissions.listForRole(superAdmin!.id);
      expect(superGrants.map((g) => g.resourceRef).sort()).toEqual([...SYSTEM_ACTION_KEYS].sort());
      expect(superGrants.every((g) => g.resourceKind === 'system')).toBe(true);

      const adminGrants = await permissions.listForRole(admin!.id);
      expect(
        adminGrants
          .filter((g) => g.resourceKind === 'system')
          .map((g) => g.resourceRef)
          .sort(),
      ).toEqual(
        [
          'users.manage',
          'audit.read',
          'connections.manage',
          'schema.remap',
          'llm.run',
          'project.read',
          'assistant.use',
          'translations.manage',
          'translations.ai',
          'reviews.delete',
          'ai.make',
          'books.read',
          'books.manage',
        ].sort(),
      );
      // Admin invites people and reads the trail; GRANTING roles stays
      // super-admin-only (an inviter that picks roles can escalate itself).
      expect(await permissions.isAllowed(admin!.id, 'system', 'users.manage')).toBe(true);
      expect(await permissions.isAllowed(admin!.id, 'system', 'roles.manage')).toBe(false);

      // Data access: one wildcard page row and one wildcard table row each.
      const viewer = await roles.findBySlug('viewer');
      const data = async (roleId: string) =>
        Object.fromEntries(
          (await permissions.listForRole(roleId))
            .filter((g) => g.resourceKind !== 'system')
            .map((g) => [`${g.resourceKind}:${g.resourceRef}`, g.actions]),
        );
      expect(await data(admin!.id)).toEqual({
        'page:*': { view: true, edit: true },
        'table:*/*': { read: true, create: true, update: true, delete: true, export: true, import: true },
        // Every installed app's staff screens, as before the grant existed.
        'app:*': { staff: true },
      });
      expect(await data(editor!.id)).toEqual({
        'page:*': { view: true, edit: false },
        'table:*/*': { read: true, create: true, update: true, delete: false, export: false, import: false },
        'app:*': { staff: true },
      });
      expect(await data(viewer!.id)).toEqual({
        'page:*': { view: true, edit: false },
        'table:*/*': { read: true, create: false, update: false, delete: false, export: false, import: false },
        'app:*': { staff: true },
      });
      // Editor and viewer still hold no system key.
      expect((await permissions.listForRole(editor!.id)).filter((g) => g.resourceKind === 'system')).toHaveLength(0);
      // Super admin needs none: it bypasses every check.
      expect(superGrants.some((g) => g.resourceKind !== 'system')).toBe(false);
    });

    it('seeds the data wildcards ONCE: a narrowed or revoked one survives a restart', async () => {
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);
      const viewer = await roles.findBySlug('viewer');
      const editor = await roles.findBySlug('editor');
      await permissions.revoke(viewer!.id, 'table', '*/*');
      await permissions.grant(editor!.id, 'page', '*', { view: false, edit: false });

      await firstRun(t.meta, Date.now() + 10_000);

      expect(await permissions.find(viewer!.id, 'table', '*/*')).toBeNull();
      expect((await permissions.find(editor!.id, 'page', '*'))?.actions).toEqual({ view: false, edit: false });
    });

    it('re-running firstRun is a no-op that preserves user edits', async () => {
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const settings = settingsRepo(t.meta);
      const admin = await roles.findBySlug('admin');
      await roles.rename(admin!.id, 'Renamed Admin');
      const instanceId = await settings.get('system.instanceId');

      const again = await firstRun(t.meta);
      expect(again.appliedMigrations).toEqual([]);
      expect(again.createdRoles).toEqual([]);
      expect((await roles.list()).map((r) => r.slug).sort()).toEqual(['admin', 'books-desk', 'editor', 'record-keeper', 'super-admin', 'viewer']);
      expect((await roles.findBySlug('admin'))?.name).toBe('Renamed Admin');
      expect(await settings.get('system.instanceId')).toBe(instanceId); // stable identity
    });

    it('seed definitions match the frozen built-in set', () => {
      expect(BUILTIN_ROLES.map((r) => r.slug)).toEqual(['super-admin', 'admin', 'editor', 'viewer', 'record-keeper', 'books-desk']);
      // Reserved (unenforced) keys may seed onto super-admin only; on any
      // other role they would surface on read-only grant displays as scope
      // chips for features that do not exist.
      for (const role of BUILTIN_ROLES.filter((r) => r.slug !== 'super-admin')) {
        for (const key of role.systemActions) {
          expect(GRANTABLE_SYSTEM_ACTION_KEYS, `${role.slug} seeds reserved key ${key}`).toContain(key);
        }
      }
    });

    it('createFirstSuperAdmin works once, then is guarded', async () => {
      await firstRun(t.meta);
      expect(await isBootstrapRequired(t.meta)).toBe(true);

      const user = await createFirstSuperAdmin(t.meta, { email: 'Owner@Example.com', passwordHash: 'argon2id$x' });
      expect(user.email).toBe('owner@example.com');
      expect(user.name).toBe('Owner');

      const roles = rolesRepo(t.meta);
      expect((await roles.rolesForUser(user.id)).map((r) => r.slug)).toEqual(['super-admin']);
      expect(await isBootstrapRequired(t.meta)).toBe(false);

      await expect(
        createFirstSuperAdmin(t.meta, { email: 'second@example.com', passwordHash: 'h' }),
      ).rejects.toThrow(FirstUserExistsError);

      // Guard also holds when any non-admin user exists.
      const users = usersRepo(t.meta);
      await t.meta.db.deleteFrom('adminium_users').where('id', '=', user.id).execute();
      await users.create({ email: 'plain@example.com', name: 'Plain' });
      await expect(
        createFirstSuperAdmin(t.meta, { email: 'owner2@example.com', passwordHash: 'h' }),
      ).rejects.toThrow(FirstUserExistsError);
    });

    /**
     * The once-only property under real concurrency. This lives here, in the
     * dialect-parameterized suite, on purpose: on SQLite the driver holds a
     * single mutex-guarded connection, so `Promise.all` cannot actually
     * interleave two bootstraps and the SQLite leg of this test would pass even
     * against a naive check-then-act implementation. The PostgreSQL and MySQL
     * legs DO race, and they are where this test earns its keep — they fail
     * without the `system.superAdminCreatedAt` PRIMARY KEY claim.
     */
    it('createFirstSuperAdmin admits exactly one winner under a concurrent storm', async () => {
      await firstRun(t.meta);

      const attempts = await Promise.allSettled(
        Array.from({ length: 8 }, (_, i) =>
          createFirstSuperAdmin(t.meta, { email: `racer${String(i)}@example.com`, passwordHash: 'h' }),
        ),
      );

      const winners = attempts.filter((a) => a.status === 'fulfilled');
      const losers = attempts.filter((a) => a.status === 'rejected');
      expect(winners).toHaveLength(1);
      expect(losers).toHaveLength(7);
      // Every loser fails for the RIGHT reason — not a 500-shaped surprise.
      for (const loser of losers) {
        expect((loser as PromiseRejectedResult).reason).toBeInstanceOf(FirstUserExistsError);
      }

      // Exactly one user exists, they are the super admin, and the losers' whole
      // transactions rolled back (no orphan user rows).
      expect(await usersRepo(t.meta).count()).toBe(1);
      const winner = (winners[0] as PromiseFulfilledResult<{ id: string }>).value;
      expect((await rolesRepo(t.meta).rolesForUser(winner.id)).map((r) => r.slug)).toEqual(['super-admin']);
      expect(await isBootstrapRequired(t.meta)).toBe(false);
    });

    it('the bootstrap claim is permanent — deleting every user does not re-open setup', async () => {
      await firstRun(t.meta);
      await createFirstSuperAdmin(t.meta, { email: 'owner@example.com', passwordHash: 'h' });

      // A data-only foothold (or an operator cleaning up) empties the table. A
      // user-count-only gate would hand the next caller a fresh super admin.
      await t.meta.db.deleteFrom('adminium_users').execute();
      expect(await usersRepo(t.meta).count()).toBe(0);

      expect(await isBootstrapRequired(t.meta)).toBe(false);
      await expect(
        createFirstSuperAdmin(t.meta, { email: 'mallory@evil.test', passwordHash: 'h' }),
      ).rejects.toThrow(FirstUserExistsError);
      expect(await usersRepo(t.meta).count()).toBe(0);
    });

    it('a revoked built-in grant stays revoked across restarts', async () => {
      // The whole point of a revocable key: an operator takes the page
      // assistant away from Admin, and the next boot does not hand it back.
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);
      const admin = await roles.findBySlug('admin');
      expect(await permissions.isAllowed(admin!.id, 'system', 'assistant.use')).toBe(true);

      // Team -> Roles revokes by deleting the matrix row.
      expect(await permissions.revoke(admin!.id, 'system', 'assistant.use')).toBe(true);

      await firstRun(t.meta);
      await firstRun(t.meta);
      expect(await permissions.isAllowed(admin!.id, 'system', 'assistant.use')).toBe(false);
      // Everything else Admin holds is untouched by the revocation.
      expect(await permissions.isAllowed(admin!.id, 'system', 'llm.run')).toBe(true);
    });

    it('a key a later version adds still reaches an existing install', async () => {
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);
      const admin = await roles.findBySlug('admin');
      const settings = settingsRepo(t.meta);

      // Stand in for "this install upgraded from a version that did not have
      // the key": the ledger carries no pair for it, and no row exists.
      const ledger = (await settings.get('system.seededRoleGrants')).filter(
        (pair) => pair !== 'admin:assistant.use',
      );
      await settings.set('system.seededRoleGrants', ledger);
      await permissions.revoke(admin!.id, 'system', 'assistant.use');

      await firstRun(t.meta);
      expect(await permissions.isAllowed(admin!.id, 'system', 'assistant.use')).toBe(true);
      expect(await settings.get('system.seededRoleGrants')).toContain('admin:assistant.use');
    });

    it('records every seeded pair once, and stops writing the ledger when nothing is new', async () => {
      await firstRun(t.meta);
      const settings = settingsRepo(t.meta);
      const ledger = await settings.get('system.seededRoleGrants');
      // One entry per (built-in role, key) the defs list, plus the two data
      // wildcards for every role but super admin — super admin holds
      // the whole closed set, admin its own list, editor and viewer none.
      const expected = BUILTIN_ROLES.flatMap((role) => [
        ...role.systemActions.map((action) => `${role.slug}:${action}`),
        ...(role.dataGrants === undefined ? [] : [`${role.slug}:page:*`, `${role.slug}:table:*/*`]),
        ...(role.dataGrants?.apps === undefined ? [] : [`${role.slug}:app:*`]),
      ]).sort();
      expect(ledger).toEqual(expected);
      expect(new Set(ledger).size).toBe(ledger.length);

      const rows = await t.meta.db
        .selectFrom('adminium_settings')
        .select(['updatedAt'])
        .where('key', '=', 'system.seededRoleGrants')
        .execute();
      const writtenAt = rows[0]?.updatedAt;
      await firstRun(t.meta, Date.now() + 10_000);
      const after = await t.meta.db
        .selectFrom('adminium_settings')
        .select(['updatedAt'])
        .where('key', '=', 'system.seededRoleGrants')
        .execute();
      expect(after[0]?.updatedAt).toBe(writtenAt);
    });

    it('a built-in role deleted and re-seeded gets its baseline back', async () => {
      // The ledger answers "have I given this to a role called admin?", so a
      // role row that no longer exists must not leave its replacement empty.
      await firstRun(t.meta);
      const roles = rolesRepo(t.meta);
      const permissions = permissionsRepo(t.meta);
      const admin = await roles.findBySlug('admin');
      await t.meta.db.deleteFrom('adminium_role_permissions').where('roleId', '=', admin!.id).execute();
      await t.meta.db.deleteFrom('adminium_roles').where('id', '=', admin!.id).execute();

      const again = await firstRun(t.meta);
      expect(again.createdRoles).toEqual(['admin']);
      const fresh = await roles.findBySlug('admin');
      expect(await permissions.isAllowed(fresh!.id, 'system', 'assistant.use')).toBe(true);
      expect(await permissions.isAllowed(fresh!.id, 'system', 'llm.run')).toBe(true);
    });

    it('createFirstSuperAdmin requires roles to be seeded first', async () => {
      const { applyMigrations } = await import('../src/index.js');
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect });
      await expect(
        createFirstSuperAdmin(t.meta, { email: 'a@b.co', passwordHash: 'h' }),
      ).rejects.toThrow(/run firstRun/);
    });
  });
}
