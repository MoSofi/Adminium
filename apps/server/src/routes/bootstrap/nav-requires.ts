// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO SEES A STAFF SCREEN'S SIDEBAR ROW (`surface.json` nav `requires`).
 *
 * An app's staff side may say a screen is only for those who hold one of the
 * app's own rights: its Skin screen writes the settings row, so it names
 * `table:@settings:update`, and a desk role that may only read the settings
 * is offered no row for it (Adminium's sidebar, the palette, the app's
 * external entry). The app's own screen still says so to anyone who opens it
 * by its address: this only keeps the row from those it is not for.
 *
 * What a row may name, as a manifest role grants it:
 *   `table:@<ref>:<action>`  read | create | update | delete, on one of the
 *                            app's own tables, read on THIS install's
 *                            database (`table:<connection>:<table id>:<action>`).
 *   `app:@:staff`            the app's staff screens (what every row needs).
 * From Adminium 0.3.91 also:
 *   `role:@<role key>`       one of the roles the app's manifest declares, as
 *                            THIS install made it (`<key>-<role>`, a later
 *                            install's `<key>-<slug>-<role>`). Super Admin
 *                            holds every one; nobody else holds one by grants.
 *   `column:@<ref>.<column>:update` (or `:create`)
 *                            the table right, and a write of that column: a
 *                            role whose `limits.writable` (`creatable`) on the
 *                            table leaves the column out does not hold it, one
 *                            with the table right and no column limit does.
 * A row naming anything else, a table, column or role the install does not
 * have, is offered to nobody: a row is hidden rather than shown to the wrong
 * people. A server older than this field ignores it and offers the row to
 * everybody who may open the staff screens, as before. A 0.3.89 or 0.3.90
 * server reads a role or column form as one it cannot read and offers that
 * row to nobody, so an app naming one asks for 0.3.91
 * (`minAdminiumVersion`).
 */
import { appTablesRepo, realTableOf, rolesRepo, snapshotsRepo, type MetaDb } from '@adminium/meta';

import { NAV_REQUIRES_RE } from '../../cli/surfaces-root.js';
import { installRoleSlug } from '../../installs/resolve.js';
import { tableIdModelOf, tableOfReal } from '../../installs/table-id.js';
import type { PermissionSet } from '../../rbac/resolver.js';
import { createLimitOf, updateLimitOf } from '../../rbac/update-limits.js';
import { slugOfAddress } from '../../surfaces/customer-surfaces.js';

export { NAV_REQUIRES_RE };

/** The install a row is offered on: its address, its app and its database. */
export interface NavInstall {
  address: string;
  appKey: string;
  connectionId: string | null;
}

/** What a row's `requires` asks of the reader on one install. */
export type NavRequirement =
  /** One grant, as `can` answers it. */
  | { kind: 'grant'; permission: string }
  /** One of the install's app roles, by its id; `staff` is the install's staff right. */
  | { kind: 'role'; roleId: string; staff: string }
  /** The table right, and a write of one column the role's column limit may leave out. */
  | { kind: 'column'; permission: string; connectionId: string; tableId: string; column: string; action: 'create' | 'update' };

/** What of the reader's resolved rights a role or column form is judged by. */
export type NavReader = Pick<PermissionSet, 'superAdmin' | 'roleIds' | 'updateLimits' | 'createLimits' | 'named'>;

/** One of the app's tables on the install's database, as the model names it, with its columns when the model lists them. */
async function installTableOf(meta: MetaDb, ref: string, install: NavInstall): Promise<{ connectionId: string; id: string; columns: readonly string[] | null } | null> {
  if (install.connectionId === null) return null;
  const record = (await appTablesRepo(meta).forConnection(install.connectionId)).find(
    (one) => one.appKey === install.appKey && one.ref === ref && one.role === 'app' && one.state !== 'dropped',
  );
  if (record === undefined) return null;
  const schema = (await snapshotsRepo(meta).latest(install.connectionId))?.schema as Parameters<typeof tableIdModelOf>[0];
  const model = tableIdModelOf(schema);
  const table = tableOfReal(model, realTableOf(record));
  if (table === undefined) return null;
  const listed = (schema?.tables ?? []).find((one) => one.id === table.id) as { columns?: readonly { name?: unknown }[] } | undefined;
  const columns = Array.isArray(listed?.columns) ? listed.columns.flatMap((column) => (typeof column.name === 'string' ? [column.name] : [])) : null;
  return { connectionId: install.connectionId, id: table.id, columns };
}

/**
 * What a row's `requires` asks of the reader on one install, or null when it
 * names nothing this install can grant (the row is then offered to nobody).
 */
export async function navRequirementOf(meta: MetaDb, requires: string, install: NavInstall): Promise<NavRequirement | null> {
  const match = NAV_REQUIRES_RE.exec(requires);
  if (match === null) return null;
  if (requires === 'app:@:staff') return { kind: 'grant', permission: `app:${install.address}:staff` };
  const [, ref, action, roleKey, columnRef, column, columnAction] = match;
  if (roleKey !== undefined) {
    const role = await rolesRepo(meta).findBySlug(installRoleSlug(install.appKey, roleKey, slugOfAddress(install.address)));
    return role === null || role.appKey !== install.appKey ? null : { kind: 'role', roleId: role.id, staff: `app:${install.address}:staff` };
  }
  if (columnRef !== undefined && column !== undefined && columnAction !== undefined) {
    const table = await installTableOf(meta, columnRef, install);
    if (table === null || (table.columns !== null && !table.columns.includes(column))) return null;
    const write = columnAction === 'create' ? 'create' : 'update';
    return { kind: 'column', permission: `table:${table.connectionId}:${table.id}:${write}`, connectionId: table.connectionId, tableId: table.id, column, action: write };
  }
  if (ref === undefined || action === undefined) return null;
  const table = await installTableOf(meta, ref, install);
  return table === null ? null : { kind: 'grant', permission: `table:${table.connectionId}:${table.id}:${action}` };
}

/**
 * The concrete grant a row's `requires` names on one install, or null when it
 * names none this install can grant. A column form answers the table right it
 * narrows; a role form names no grant, and answers null here
 * ({@link navRequirementOf} says what it asks).
 */
export async function navPermissionOf(meta: MetaDb, requires: string, install: NavInstall): Promise<string | null> {
  const requirement = await navRequirementOf(meta, requires, install);
  return requirement === null || requirement.kind === 'role' ? null : requirement.permission;
}

/**
 * Whether the reader holds what a row asks. Without a resolved set (a server
 * without RBAC) a role or column form is judged by `can` alone, as every
 * other right there is: the install's staff right, the table right.
 */
async function holds(requirement: NavRequirement, can: (permission: string) => Promise<boolean>, reader: NavReader | null): Promise<boolean> {
  switch (requirement.kind) {
    case 'grant':
      return can(requirement.permission);
    case 'role':
      if (reader === null) return can(requirement.staff);
      return reader.superAdmin || reader.roleIds.includes(requirement.roleId);
    case 'column': {
      if (!(await can(requirement.permission))) return false;
      if (reader === null) return true;
      const limit = (requirement.action === 'create' ? createLimitOf : updateLimitOf)(reader, requirement.connectionId, requirement.tableId);
      return limit === null || limit.writable.includes(requirement.column);
    }
  }
}

/**
 * The rows of each install's staff side that this reader is not offered:
 * `address → ids`. Only rows that name a `requires` are looked at; the reader
 * holds a right when `can` says so, and a role or a column write by `reader`,
 * the reader's resolved rights (null: none resolved, see {@link holds}).
 */
export async function hiddenNavRows(
  meta: MetaDb,
  rows: readonly { install: NavInstall; items: readonly { id: string; requires?: string | undefined }[] }[],
  can: (permission: string) => Promise<boolean>,
  reader: NavReader | null = null,
): Promise<Map<string, Set<string>>> {
  const hidden = new Map<string, Set<string>>();
  for (const { install, items } of rows) {
    for (const item of items) {
      if (item.requires === undefined) continue;
      const requirement = await navRequirementOf(meta, item.requires, install);
      if (requirement !== null && (await holds(requirement, can, reader))) continue;
      const set = hidden.get(install.address) ?? new Set<string>();
      set.add(item.id);
      hidden.set(install.address, set);
    }
  }
  return hidden;
}
