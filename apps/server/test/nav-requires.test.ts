// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A staff side's sidebar row that asks for one of the app's rights
 * (`surface.json` nav `requires`): the right is read on the install's own
 * database, and a row naming what no install can grant is offered to nobody.
 */
import { rolesRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { permissionSetAllows, resolveForRoles, type PermissionSet } from '../src/rbac/resolver.js';
import { hiddenNavRows, NAV_REQUIRES_RE, navPermissionOf, navRequirementOf } from '../src/routes/bootstrap/nav-requires.js';
import { LEGS, installInvoicing, invoicingManifest, type InvoicingHarness } from './invoicing-install.helpers.js';

describe('what a row may ask for', () => {
  it('is one of the app’s own table rights, or its staff screens', () => {
    for (const ok of ['table:@settings:update', 'table:@orders:read', 'app:@:staff']) expect(NAV_REQUIRES_RE.test(ok), ok).toBe(true);
    for (const bad of ['', 'table:@settings:export', 'table:settings:update', 'system:apps:manage', 'table:@*:update', 'legal:@:edit', ' app:@:staff']) expect(NAV_REQUIRES_RE.test(bad), bad).toBe(false);
  });

  it('from 0.3.91, one of the app’s roles or a write of one column', () => {
    for (const ok of ['role:@manager', 'role:@box-office', 'column:@settings.theme:update', 'column:@orders.status:create', 'column:@orders.orderDate:update']) expect(NAV_REQUIRES_RE.test(ok), ok).toBe(true);
    for (const bad of ['role:manager', 'role:@', 'role:@Manager', 'role:@box_office', 'role:@manager:staff', 'column:@settings:update', 'column:@settings.theme', 'column:@settings.theme:read', 'column:@settings.theme:delete', 'column:@settings.a.b:update', 'column:settings.theme:update']) {
      expect(NAV_REQUIRES_RE.test(bad), bad).toBe(false);
    }
  });
});

/** The app, with roles that tell a manager from a desk that may change only an invoice's status. */
function manifestWithRoles(): Record<string, unknown> {
  return {
    ...invoicingManifest(),
    roles: [
      { key: 'manager', name: 'Manager', permissions: ['app:@:staff', 'table:@invoices:read', 'table:@invoices:create', 'table:@invoices:update', 'table:@settings:update'] },
      {
        key: 'desk',
        name: 'Desk',
        permissions: ['app:@:staff', 'table:@invoices:read', 'table:@invoices:create', 'table:@invoices:update', 'table:@settings:update'],
        limits: { invoices: { writable: ['status'], creatable: ['client_id'] }, settings: { writable: ['invoice_prefix'] } },
      },
      { key: 'viewer', name: 'Viewer', permissions: ['app:@:staff', 'table:@invoices:read'] },
    ],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a row's right on one install, on ${dialect}`, () => {
    let h: InvoicingHarness;

    beforeAll(async () => {
      h = await installInvoicing(dialect, invoicingManifest(), undefined, {}, { database: 'nav_requires' });
    }, 180_000);

    afterAll(async () => {
      await h?.close();
    });

    it("names the install's own table on its own database", async () => {
      const install = { address: 'studio', appKey: 'studio', connectionId: h.connectionId };
      const right = await navPermissionOf(h.meta, 'table:@invoices:update', install);
      expect(right).toMatch(new RegExp(`^table:${h.connectionId}:[^:]+${h.real('invoices')}:update$`));
      expect(await navPermissionOf(h.meta, 'app:@:staff', install)).toBe('app:studio:staff');
      // A table the app does not have, another app's, or no database: no right, so nobody.
      expect(await navPermissionOf(h.meta, 'table:@nothing:update', install)).toBeNull();
      expect(await navPermissionOf(h.meta, 'table:@invoices:update', { ...install, appKey: 'other' })).toBeNull();
      expect(await navPermissionOf(h.meta, 'table:@invoices:update', { ...install, connectionId: null })).toBeNull();
    });

    it('hides only the rows whose right the reader does not hold', async () => {
      const install = { address: 'studio', appKey: 'studio', connectionId: h.connectionId };
      const items = [{ id: 'home' }, { id: 'look', requires: 'table:@invoices:update' }, { id: 'odd', requires: 'legal:@:edit' }];
      const right = (await navPermissionOf(h.meta, 'table:@invoices:update', install))!;
      const manager = await hiddenNavRows(h.meta, [{ install, items }], async (permission) => permission === right);
      expect([...(manager.get('studio') ?? [])]).toEqual(['odd']);
      const desk = await hiddenNavRows(h.meta, [{ install, items }], async () => false);
      expect([...(desk.get('studio') ?? [])]).toEqual(['look', 'odd']);
    });
  });

  describe.skipIf(!reachable)(`a row asking for a role or a column write (0.3.91), on ${dialect}`, () => {
    let h: InvoicingHarness;
    const install = () => ({ address: 'studio', appKey: 'studio', connectionId: h.connectionId });
    const items = [
      { id: 'home' },
      { id: 'skin', requires: 'role:@manager' },
      { id: 'prefix', requires: 'column:@settings.invoice_prefix:update' },
      { id: 'tax', requires: 'column:@settings.tax_rate:update' },
      { id: 'status', requires: 'column:@invoices.status:update' },
      { id: 'new-for', requires: 'column:@invoices.client_id:create' },
      { id: 'new-terms', requires: 'column:@invoices.terms:create' },
      { id: 'ghost-role', requires: 'role:@nobody' },
      { id: 'ghost-column', requires: 'column:@settings.nothing:update' },
    ];
    async function setOf(roleKey: string): Promise<PermissionSet> {
      return resolveForRoles(h.meta, [(await rolesRepo(h.meta).findBySlug(`studio-${roleKey}`))!]);
    }
    async function hiddenFor(set: PermissionSet | null, can: (permission: string) => Promise<boolean>): Promise<string[]> {
      return [...((await hiddenNavRows(h.meta, [{ install: install(), items }], can, set)).get('studio') ?? [])].sort();
    }

    beforeAll(async () => {
      h = await installInvoicing(dialect, manifestWithRoles(), undefined, {}, { database: 'nav_requires_roles' });
    }, 180_000);

    afterAll(async () => {
      await h?.close();
    });

    it('names the install’s own role and its table right, and nothing the install does not have', async () => {
      const role = await navRequirementOf(h.meta, 'role:@manager', install());
      expect(role).toEqual({ kind: 'role', roleId: (await rolesRepo(h.meta).findBySlug('studio-manager'))!.id, staff: 'app:studio:staff' });
      const column = await navRequirementOf(h.meta, 'column:@invoices.status:update', install());
      expect(column).toMatchObject({ kind: 'column', column: 'status', action: 'update', connectionId: h.connectionId });
      expect(column?.kind === 'column' ? column.permission : '').toBe(await navPermissionOf(h.meta, 'table:@invoices:update', install()));
      // A role names no single grant.
      expect(await navPermissionOf(h.meta, 'role:@manager', install())).toBeNull();
      // A role or a column the install does not have, a later install's role read on the bare one, another app's: nobody.
      expect(await navRequirementOf(h.meta, 'role:@nobody', install())).toBeNull();
      expect(await navRequirementOf(h.meta, 'role:@manager', { ...install(), address: 'studio~kiln' })).toBeNull();
      expect(await navRequirementOf(h.meta, 'role:@manager', { ...install(), appKey: 'other' })).toBeNull();
      expect(await navRequirementOf(h.meta, 'column:@settings.nothing:update', install())).toBeNull();
      expect(await navRequirementOf(h.meta, 'column:@nothing.status:update', install())).toBeNull();
      expect(await navRequirementOf(h.meta, 'column:@invoices.status:update', { ...install(), connectionId: null })).toBeNull();
    });

    it('offers a role’s row to that role, and a column’s to whoever may write it', async () => {
      const manager = await setOf('manager');
      const desk = await setOf('desk');
      const viewer = await setOf('viewer');
      const can = (set: PermissionSet) => async (permission: string) => permissionSetAllows(set, permission);
      // The manager holds every table right unlimited, and the role.
      expect(await hiddenFor(manager, can(manager))).toEqual(['ghost-column', 'ghost-role']);
      // The desk holds the same table rights, limited: only the columns its limits name.
      expect(await hiddenFor(desk, can(desk))).toEqual(['ghost-column', 'ghost-role', 'new-terms', 'skin', 'tax']);
      // The viewer holds no write at all.
      expect(await hiddenFor(viewer, can(viewer))).toEqual(['ghost-column', 'ghost-role', 'new-for', 'new-terms', 'prefix', 'skin', 'status', 'tax']);
      // Super Admin holds every role and every column.
      const owner: PermissionSet = { superAdmin: true, grants: new Set(), roleIds: [], screensOnly: null };
      expect(await hiddenFor(owner, can(owner))).toEqual(['ghost-column', 'ghost-role']);
    });

    it('without a resolved set, judges a role by the staff right and a column by its table right', async () => {
      expect(await hiddenFor(null, async () => true)).toEqual(['ghost-column', 'ghost-role']);
      expect(await hiddenFor(null, async (permission) => permission === 'app:studio:staff')).toEqual(['ghost-column', 'ghost-role', 'new-for', 'new-terms', 'prefix', 'status', 'tax']);
    });
  });
}
