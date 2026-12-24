// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S UPDATE THAT CLOSES A TABLE TO ROLES THAT READ IT UNTIL NOW.
 *
 * `access: 'named'` keeps a table from every role that does not name it. A
 * version that puts the word on a table the add-on already has takes the
 * table from whoever reached it by a grant on every table: Viewer, Editor and
 * Admin, and any role of the owner's own like them. Nobody loses that without
 * the owner being told: the check lists each such table with the roles and
 * what they lose (`tablesClosed`), and the update is refused before anything
 * moves unless the call says it was seen (`"tablesClosed": true`).
 *
 * Only roles somebody holds are listed (a person, or an API key that is still
 * good): a role nobody holds loses nothing. A Super Admin reads on, as on
 * every named table.
 */
import { parseDatabaseModel } from '@adminium/engine';
import type { AddOnManifest, Manifest } from '@adminium/manifest';
import { apiKeysRepo, appTablesRepo, overridesRepo, realTableOf, rolesRepo, snapshotsRepo, type MetaDb } from '@adminium/meta';

import { ValidationFailedError } from '../errors.js';
import { tableOfReal } from '../installs/table-id.js';
import { TABLE_ACTIONS, isGranted } from '../rbac/permissions.js';
import { resolveForRoles } from '../rbac/resolver.js';

/** One table an update would close, and who would lose what of it. */
export interface TableClosed {
  addOn: string;
  addOnName: string;
  /** The table's short name in the add-on. */
  table: string;
  /** Its name in the database. */
  name: string;
  roles: { id: string; name: string; actions: string[]; people: number; keys: number }[];
}

type Table = NonNullable<AddOnManifest['requiredSchema']>['tables'][number];
const tablesOf = (manifest: Manifest | null): readonly Table[] => ((manifest as AddOnManifest | null)?.requiredSchema?.tables ?? []) as readonly Table[];

/** The tables `after` closes that the running version left open, with the roles that would lose them. */
export async function tablesClosedBy(meta: MetaDb, input: { before: Manifest | null; after: AddOnManifest; connectionId: string | null }): Promise<TableClosed[]> {
  const { before, after, connectionId } = input;
  if (connectionId === null) return [];
  const ran = new Map(tablesOf(before).map((table) => [table.ref, table]));
  // A running version whose document no longer reads says nothing of its tables: each is asked about.
  const closing = tablesOf(after).filter((table) => table.access === 'named' && (before === null || (ran.has(table.ref) && ran.get(table.ref)?.access === undefined)));
  if (closing.length === 0) return [];

  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  if (snapshot === null) return [];
  const model = parseDatabaseModel(snapshot.schema);
  const records = (await appTablesRepo(meta).forInstall(connectionId, after.key)).filter((record) => record.role === 'app');
  // Closed already, by the owner or by an update that stopped after it wrote the rule: nobody loses anything now.
  const closed = new Set((await overridesRepo(meta).listForConnection(connectionId, { status: 'active' })).filter((rule) => rule.op === 'table.access').map((rule) => rule.tableName));

  const at = Date.now();
  const keys = (await apiKeysRepo(meta).list()).filter((key) => key.revokedAt === null && (key.expiresAt === null || key.expiresAt > at));
  const held: { id: string; name: string; grants: ReadonlySet<string>; people: number; keys: number }[] = [];
  for (const role of await rolesRepo(meta).list()) {
    const people = (await rolesRepo(meta).usersInRole(role.id)).length;
    const itsKeys = keys.filter((key) => key.roleId === role.id).length;
    if (people + itsKeys === 0) continue;
    const set = await resolveForRoles(meta, [role]);
    if (!set.superAdmin) held.push({ id: role.id, name: role.name, grants: set.grants, people, keys: itsKeys });
  }

  const out: TableClosed[] = [];
  for (const table of closing) {
    const record = records.find((one) => one.ref === table.ref);
    const real = record === undefined ? undefined : tableOfReal(model, realTableOf(record));
    if (real === undefined || closed.has(real.id)) continue;
    // Both spellings a grant may use, as `isNamedPermission` takes them.
    const named = new Set([`${connectionId}:${real.id}`, `${connectionId}:${real.name}`]);
    const roles = held.flatMap(({ grants, ...role }) => {
      const may = (action: string, names?: ReadonlySet<string>) => [real.id, real.name].some((id) => isGranted(grants, `table:${connectionId}:${id}:${action}`, names));
      const actions = TABLE_ACTIONS.filter((action) => may(action) && !may(action, named));
      return actions.length === 0 ? [] : [{ ...role, actions: [...actions] }];
    });
    if (roles.length > 0) out.push({ addOn: after.key, addOnName: after.name, table: table.ref, name: real.name, roles });
  }
  return out;
}

/** Refused before anything moves: an update that takes a table from roles in use, unless the owner was shown it and goes on. */
export function refuseTablesClosed(what: string, closed: readonly TableClosed[], allowed: boolean | undefined): void {
  if (closed.length === 0 || allowed === true) return;
  const said = closed.map((entry) => `"${entry.name}" (${entry.roles.map((role) => role.name).join(', ')})`).join('; ');
  throw new ValidationFailedError(
    `${what} keeps tables from every role that does not name them, and roles in use reach them today: ${said}. ` +
      'Check the update and go on with it ("tablesClosed": true), or keep the running version.',
    { reason: 'TABLES_CLOSED', tablesClosed: closed.map((entry) => ({ ...entry })) },
  );
}
