// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `access: 'named'`: only a role that names the table reaches it. A wildcard
 * grant neither opens the table nor LIFTS a limit on it, so an Employee who
 * also holds Viewer still reads only their own rows and columns. On the whole
 * server, on every engine.
 */
import { overridesRepo, permissionsRepo, rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { grantApplies, isGranted, isNamedPermission } from '../src/rbac/permissions.js';
import { readLimitOf } from '../src/rbac/read-limits.js';
import { emptyPermissionSet, permissionSetAllows, type PermissionSet } from '../src/rbac/resolver.js';
import { holdsRows } from '../src/rbac/role-within.js';
import { rowReachesOf } from '../src/rbac/row-limits.js';
import { createLimitOf, updateLimitOf } from '../src/rbac/update-limits.js';
import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

const OWN = { reach: 'own' } as const;

describe('a named grant, as a rule', () => {
  const named = new Set(['c1:public.letters', 'c1:letters']);
  const read = 'table:c1:public.letters:read';

  it('takes only the very grant on a named table, in either spelling', () => {
    expect(isNamedPermission(named, read)).toBe(true);
    expect(isNamedPermission(named, 'table:c1:letters:read')).toBe(true);
    expect(isNamedPermission(named, 'table:c1:orders:read')).toBe(false);
    expect(isNamedPermission(named, 'system:audit:read')).toBe(false);
    expect(grantApplies(read, read, named)).toBe(true);
    for (const wide of ['table:*:*:read', 'table:c1:*:read', 'table:*:*:*', 'table:c1:public.letters:*']) expect(grantApplies(wide, read, named)).toBe(false);
  });

  it('leaves every other table as it was', () => {
    expect(grantApplies('table:*:*:read', 'table:c1:orders:read', named)).toBe(true);
    expect(grantApplies('table:*:*:read', read, undefined)).toBe(true);
    expect(grantApplies('table:*:*:read', read, new Set())).toBe(true);
    expect(isGranted(new Set(['table:*:*:read']), 'table:c1:orders:read', named)).toBe(true);
  });

  it('answers the door the same way', () => {
    expect(isGranted(new Set(['table:*:*:read']), read, named)).toBe(false);
    expect(isGranted(new Set([read]), read, named)).toBe(true);
    const viewer: PermissionSet = { ...emptyPermissionSet(), grants: new Set(['table:*:*:read']), named };
    expect(permissionSetAllows(viewer, read)).toBe(false);
    expect(permissionSetAllows({ ...viewer, superAdmin: true }, read)).toBe(true);
  });

  it('keeps a limit a second role would have lifted', () => {
    const reach = { reach: 'own' } as const;
    const rowLimits = { read: [{ limited: [{ grant: read, reach }], unlimited: new Set<string>() }, { limited: [], unlimited: new Set(['table:*:*:read']) }] };
    expect(rowReachesOf({ rowLimits, named }, 'c1', 'public.letters', 'read')).toEqual([reach]);
    expect(rowReachesOf({ rowLimits }, 'c1', 'public.letters', 'read')).toBeNull();
    const readLimits = { limited: [{ grant: read, limit: { readable: ['id'] } }], unlimited: new Set(['table:*:*:read']) };
    expect([...(readLimitOf({ readLimits, named }, 'c1', 'public.letters') ?? [])]).toEqual(['id']);
    expect(readLimitOf({ readLimits }, 'c1', 'public.letters')).toBeNull();
    const update = 'table:c1:public.letters:update';
    const updateLimits = { limited: [{ grant: update, limit: { writable: ['id'] } }], unlimited: new Set(['table:*:*:update']) };
    expect(updateLimitOf({ updateLimits, named }, 'c1', 'public.letters')?.writable).toEqual(['id']);
    expect(updateLimitOf({ updateLimits }, 'c1', 'public.letters')).toBeNull();
    const create = 'table:c1:public.letters:create';
    const createLimits = { limited: [{ grant: create, limit: { writable: ['id'] } }], unlimited: new Set(['table:*:*:create']) };
    expect(createLimitOf({ createLimits, named }, 'c1', 'public.letters')?.writable).toEqual(['id']);
    expect(createLimitOf({ createLimits }, 'c1', 'public.letters')).toBeNull();
  });

  it('lets nobody hand on a named grant they reach only by a wildcard', () => {
    const giver: PermissionSet = { ...emptyPermissionSet(), grants: new Set(['table:*:*:read']), named };
    const row = { resourceKind: 'table' as const, resourceRef: 'c1/public.letters', actions: { read: true, create: false, update: false, delete: false, export: false, import: false } };
    expect(holdsRows(giver, [row])).toBe(false);
    expect(holdsRows({ ...giver, named: undefined }, [row])).toBe(true);
    expect(holdsRows({ ...giver, grants: new Set([read]) }, [row])).toBe(true);
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`a named table [${dialect}]`, () => {
    let w: World;
    const listed = async (who: PersonName | 'owner'): Promise<{ status: number; ids: number[] }> => {
      const cookie = who === 'owner' ? w.owner.cookie : (await w.signIn(who)).cookie;
      const res = await w.app.inject({ method: 'GET', url: `/api/v1/data/${w.connectionId}/${encodeURIComponent(w.id('deals'))}?order=id.asc`, headers: { cookie } });
      return { status: res.statusCode, ids: res.statusCode === 200 ? (JSON.parse(res.body) as { data: { id: number }[] }).data.map((row) => Number(row.id)) : [] };
    };

    beforeAll(async () => {
      w = await world(dialect);
      await overridesRepo(w.meta).create({ connectionId: w.connectionId, op: 'table.access', tableName: w.id('deals'), value: { access: 'named' }, origin: 'user' });
      // The Employee of the app: their own deals, and two columns of them.
      await w.role('employee', { deals: { actions: ['read'], rows: { read: OWN } } });
      const employee = await rolesRepo(w.meta).findBySlug('employee');
      await permissionsRepo(w.meta).grant(employee!.id, 'table', `${w.connectionId}/${w.id('deals')}`, {
        read: true,
        create: false,
        update: false,
        delete: false,
        export: false,
        import: false,
        rowLimit: { read: OWN },
        readLimit: { readable: ['id', 'state'] },
      });
      const wide = await rolesRepo(w.meta).create({ slug: 'everything', name: 'Everything' });
      await permissionsRepo(w.meta).grant(wide.id, 'table', '*/*', { read: true, create: true, update: true, delete: true, export: true, import: true });
    }, 120_000);
    afterAll(async () => {
      await w?.close();
    });

    it('is refused to Viewer, Editor, Admin and a role on every table', async () => {
      const people: [PersonName, string][] = [['kim', 'viewer'], ['omar', 'editor'], ['sam', 'admin'], ['lena', 'everything']];
      for (const [person, slug] of people) {
        await w.give(person, slug);
        expect((await listed(person)).status, slug).toBe(403);
        await w.take(person, slug);
      }
    });

    it('reads as the role that names it, whatever second role is held', async () => {
      await w.give('dana', 'employee');
      const alone = await listed('dana');
      expect(alone.status).toBe(200);
      expect(alone.ids.length).toBeGreaterThan(0);
      expect(alone.ids.length).toBeLessThan(9);
      const columnsAlone = readLimitOf(await w.setOf('dana'), w.connectionId, w.id('deals'));
      expect([...(columnsAlone ?? [])].sort()).toEqual(['id', 'state']);

      for (const slug of ['viewer', 'editor', 'admin', 'everything']) {
        await w.give('dana', slug);
        expect((await listed('dana')).ids, `Employee + ${slug}: rows`).toEqual(alone.ids);
        const set = await w.setOf('dana');
        expect(rowReachesOf(set, w.connectionId, w.id('deals'), 'read'), `Employee + ${slug}: reach`).not.toBeNull();
        expect([...(readLimitOf(set, w.connectionId, w.id('deals')) ?? [])].sort(), `Employee + ${slug}: columns`).toEqual(['id', 'state']);
        await w.take('dana', slug);
      }
      await w.take('dana', 'employee');
    });

    it('leaves a table that is not named as a wildcard has always read it', async () => {
      await w.give('kim', 'viewer');
      const set = await w.setOf('kim');
      expect(permissionSetAllows(set, `table:${w.connectionId}:${w.id('quotes')}:read`)).toBe(true);
      expect(permissionSetAllows(set, `table:${w.connectionId}:${w.id('deals')}:read`)).toBe(false);
      await w.take('kim', 'viewer');
    });

    it('stays open to the Super Admin', async () => {
      expect((await listed('owner')).ids).toHaveLength(9);
    });
  });
}
