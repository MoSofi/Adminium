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
 * moves unless the call says that list was seen.
 *
 * A YES IS FOR THE LIST IT WAS GIVEN FOR. The check hands out a mark of its
 * list ({@link tablesClosedMark}) and the update takes that mark back. A newer
 * version that closes another table, or a role somebody was given since, makes
 * another list, and the update asks again with it.
 *
 * A VERSION THAT DROPS THE WORD opens the table again to every role on all
 * tables. That is listed the same way (`opens`), and waits for the same yes.
 *
 * `history: 'named'` IS ASKED ABOUT THE SAME WAY, as an entry of its own whose
 * roles have the one action `history`: with the word, whoever reads a row no
 * longer reads what happened to it unless their role says so; a version that
 * drops it tells every reader. So a yes for the one is no yes for the other.
 *
 * Only roles somebody holds are listed (a person, or an API key that is still
 * good): a role nobody holds loses nothing. A Super Admin reads on, as on
 * every named table.
 */
import { createHash } from 'node:crypto';

import { parseDatabaseModel } from '@adminium/engine';
import type { AddOnManifest, Manifest } from '@adminium/manifest';
import { apiKeysRepo, appTablesRepo, overridesRepo, realTableOf, rolesRepo, snapshotsRepo, type MetaDb } from '@adminium/meta';

import { ValidationFailedError } from '../errors.js';
import { tableOfReal } from '../installs/table-id.js';
import { TABLE_ACTIONS, isGranted } from '../rbac/permissions.js';
import { resolveForRoles } from '../rbac/resolver.js';

/** One table an update would close, and who would lose what of it; or one it would open (`opens`), and who would gain what. */
export interface TableClosed {
  addOn: string;
  addOnName: string;
  /** The table's short name in the add-on. */
  table: string;
  /** Its name in the database. */
  name: string;
  /** The version no longer keeps the table to the roles that name it: these roles reach it from then on. */
  opens?: true;
  roles: { id: string; name: string; actions: string[]; people: number; keys: number }[];
}

type Table = NonNullable<AddOnManifest['requiredSchema']>['tables'][number];
const tablesOf = (manifest: Manifest | null): readonly Table[] => ((manifest as AddOnManifest | null)?.requiredSchema?.tables ?? []) as readonly Table[];

/** The tables `after` closes that the running version left open, with the roles that would lose them; and those it opens again. */
export async function tablesClosedBy(meta: MetaDb, input: { before: Manifest | null; after: AddOnManifest; connectionId: string | null }): Promise<TableClosed[]> {
  const { before, after, connectionId } = input;
  if (connectionId === null) return [];
  const ran = new Map(tablesOf(before).map((table) => [table.ref, table]));
  // A running version whose document no longer reads says nothing of its tables: each is asked about.
  const closing = tablesOf(after).filter((table) => table.access === 'named' && (before === null || (ran.has(table.ref) && ran.get(table.ref)?.access === undefined)));
  const opening = tablesOf(after).filter((table) => table.access === undefined && ran.get(table.ref)?.access === 'named');
  const hiding = tablesOf(after).filter((table) => table.history === 'named' && (before === null || (ran.has(table.ref) && ran.get(table.ref)?.history === undefined)));
  const telling = tablesOf(after).filter((table) => table.history === undefined && ran.get(table.ref)?.history === 'named');
  if (closing.length + opening.length + hiding.length + telling.length === 0) return [];

  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  if (snapshot === null) return [];
  const model = parseDatabaseModel(snapshot.schema);
  const records = (await appTablesRepo(meta).forInstall(connectionId, after.key)).filter((record) => record.role === 'app');
  // Closed already, by the owner or by an update that stopped after it wrote the rule: nobody loses anything now.
  const active = await overridesRepo(meta).listForConnection(connectionId, { status: 'active' });
  const ruledBy = (op: 'table.access' | 'table.history') => {
    const rules = active.filter((rule) => rule.op === op);
    // …and what the owner closed stays closed, whatever a version says.
    return { closed: new Set(rules.map((rule) => rule.tableName)), byOwner: new Set(rules.filter((rule) => rule.origin !== 'app').map((rule) => rule.tableName)) };
  };
  const [access, history] = [ruledBy('table.access'), ruledBy('table.history')];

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
  const listed = [
    ...closing.map((table) => ({ table, opens: false, of: access })),
    ...opening.map((table) => ({ table, opens: true, of: access })),
    ...hiding.map((table) => ({ table, opens: false, of: history })),
    ...telling.map((table) => ({ table, opens: true, of: history })),
  ];
  for (const { table, opens, of } of listed) {
    const record = records.find((one) => one.ref === table.ref);
    const real = record === undefined ? undefined : tableOfReal(model, realTableOf(record));
    if (real === undefined || (opens ? !of.closed.has(real.id) || of.byOwner.has(real.id) : of.closed.has(real.id))) continue;
    // Both spellings a grant may use, as `isNamedPermission` takes them.
    const named = new Set([`${connectionId}:${real.id}`, `${connectionId}:${real.name}`]);
    const roles = held.flatMap(({ grants, ...role }) => {
      const may = (action: string, names?: ReadonlySet<string>) => [real.id, real.name].some((id) => isGranted(grants, `table:${connectionId}:${id}:${action}`, names));
      // The history: of whoever reads the table before and after, and holds no `history` on it.
      const readsOn = may('read', table.access === 'named' || access.closed.has(real.id) ? named : undefined);
      const actions = of === history ? (readsOn && !may('history') ? (['history'] as const) : []) : TABLE_ACTIONS.filter((action) => may(action) && !may(action, named));
      return actions.length === 0 ? [] : [{ ...role, actions: [...actions] }];
    });
    if (roles.length > 0) out.push({ addOn: after.key, addOnName: after.name, table: table.ref, name: real.name, ...(opens ? { opens: true as const } : {}), roles });
  }
  return out;
}

/** What an owner says yes to: this list, table by table, role by role, with who holds each. Another list has another mark. */
export function tablesClosedMark(closed: readonly TableClosed[]): string {
  const said = closed
    .map((entry) => JSON.stringify([entry.addOn, entry.table, entry.name, entry.opens === true, entry.roles.map((role) => JSON.stringify([role.id, [...role.actions].sort(), role.people, role.keys])).sort()]))
    .sort();
  return createHash('sha256').update(said.join('\n')).digest('hex').slice(0, 32);
}

/** Refused before anything moves: an update that takes a table from roles in use, or opens one to them, unless the owner was shown this very list and goes on. */
export function refuseTablesClosed(what: string, closed: readonly TableClosed[], seen: string | undefined): void {
  if (closed.length === 0) return;
  const mark = tablesClosedMark(closed);
  if (seen === mark) return;
  const isHistory = (entry: TableClosed): boolean => entry.roles.every((role) => role.actions.every((action) => action === 'history'));
  const said = (opens: boolean, history = false): string =>
    closed
      .filter((entry) => (entry.opens === true) === opens && isHistory(entry) === history)
      .map((entry) => `"${entry.name}" (${entry.roles.map((role) => role.name).join(', ')})`)
      .join('; ');
  const [closes, opens, hides, tells] = [said(false), said(true), said(false, true), said(true, true)];
  throw new ValidationFailedError(
    `${what} changes which roles reach its tables or read their history.` +
      (closes === '' ? '' : ` It keeps these from every role that does not name them, and roles in use reach them today: ${closes}.`) +
      (opens === '' ? '' : ` It opens these to every role on all tables: ${opens}.`) +
      (hides === '' ? '' : ` It keeps the history of these from every role that does not name it, and roles in use read it today: ${hides}.`) +
      (tells === '' ? '' : ` It tells the history of these to every role that reads them: ${tells}.`) +
      ' Check the update and go on with the list it shows, or keep the running version.',
    { reason: 'TABLES_CLOSED', tablesClosed: closed.map((entry) => ({ ...entry })), tablesClosedMark: mark },
  );
}
