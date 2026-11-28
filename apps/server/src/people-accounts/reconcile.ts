// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ROLES THAT FOLLOW THE DATA.
 *
 * A Manager is whoever a staff column of the app's own table names. Roles live
 * here and that column in the app's database, so no transaction covers both.
 * Two rules keep a missed run harmless: such a role only opens screens, and
 * what it reaches is judged from the data, so a stale one reaches nobody. This
 * brings the role back in line, and is safe to run any number of times.
 *
 * Nobody holds such a role by hand: whoever the column does not name loses it.
 *
 * It also moves a Starter to Employee once their first day has come where they
 * are. That change keeps a live sign-in link, or Noa's slip would die on her
 * first morning. Gaining Manager does not: whoever holds that slip could
 * otherwise decide their own leave.
 */
import { appTablesRepo, auditRepo, manifestsRepo, passwordResetsRepo, rolesRepo, usersRepo, type InstalledManifest, type MetaDb, type Role } from '@adminium/meta';
import type { FollowsFrom } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { PeopleWrite } from '../crud/write-context.js';
import { assertInvitable, peopleDoorOf, type PeopleDoor } from './guard.js';
import { dayIn, personTableOf, startAndZone, type PersonTable } from './service.js';

export interface ReconcileDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  log: { warn(fields: object, message: string): void };
}

export interface ReconcileTally {
  added: number;
  removed: number;
  moved: number;
}

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** A stored value against a value a `while` names, however this engine keeps a yes or a no. */
function listed(value: unknown, wanted: unknown): boolean {
  if (typeof wanted === 'boolean') {
    if (typeof value === 'boolean') return value === wanted;
    const text = String(value).toLowerCase();
    return wanted ? text === '1' || text === 'true' || text === 't' : text === '0' || text === 'false' || text === 'f';
  }
  return String(value) === String(wanted);
}

function whileHolds(rule: FollowsFrom, row: Record<string, unknown>): boolean {
  const guard = rule.while;
  if (guard === undefined) return true;
  const value = row['during'];
  if ('in' in guard) return !empty(value) && guard.in.some((one) => listed(value, one));
  return guard.isNull ? value === null || value === undefined : value !== null && value !== undefined;
}

/** Who the rule's column names now, as this database holds it. */
async function namedBy(deps: ReconcileDeps, door: PeopleDoor, rule: FollowsFrom, db: Kysely<SourceDatabase>, view: SnapshotView, userIds: ReadonlySet<string> | undefined): Promise<Set<string> | null> {
  const connectionId = door.install.row.connectionId!;
  const real = (await appTablesRepo(deps.meta).realNames(connectionId, door.install.row.manifestKey))[rule.table];
  if (real === undefined) return null;
  const table = view.table(real);
  const source = db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  let query = source.selectFrom(table.id).select(sql.ref(rule.column).as('who'));
  if (rule.while !== undefined) query = query.select(sql.ref(rule.while.column).as('during'));
  query = query.where(sql.ref(rule.column), 'is not', null);
  if (userIds !== undefined) {
    if (userIds.size === 0) return new Set();
    query = query.where(sql.ref(rule.column), 'in', [...userIds]);
  }
  const out = new Set<string>();
  for (const row of await query.execute()) if (!empty(row['who']) && whileHolds(rule, row)) out.add(String(row['who']));
  return out;
}

function audit(meta: MetaDb, action: string, after: Record<string, unknown>, at: number): Promise<unknown> {
  return auditRepo(meta).append({ category: 'rbac', action, changes: { after }, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null }, at);
}

async function reconcileFollowers(deps: ReconcileDeps, door: PeopleDoor, db: Kysely<SourceDatabase>, view: SnapshotView, userIds: ReadonlySet<string> | undefined, at: number, tally: ReconcileTally): Promise<void> {
  const roles = rolesRepo(deps.meta);
  const users = usersRepo(deps.meta);
  for (const { slug, rule } of door.followRules) {
    const role = await roles.findBySlug(slug);
    if (role === null || role.manifestId !== door.install.row.id) continue;
    const named = await namedBy(deps, door, rule, db, view, userIds);
    // A table that cannot be read says nothing about who holds the role: nobody loses it for that.
    if (named === null) continue;
    const holding = new Set((await roles.usersInRole(role.id)).filter((id) => userIds === undefined || userIds.has(id)));
    for (const id of named) {
      if (holding.has(id)) continue;
      const user = await users.findById(id);
      if (user === null || (user.status !== 'active' && user.status !== 'invited')) continue;
      await roles.assignToUser(id, role.id, null, at);
      // A link somebody else may hold must not become a manager's.
      const resets = passwordResetsRepo(deps.meta);
      await resets.retireFor([id], at, 'invite');
      await resets.retireFor([id], at, 'issued');
      await audit(deps.meta, 'user.role.follow', { userId: id, roleId: role.id, roleSlug: role.slug, change: 'added' }, at);
      tally.added += 1;
    }
    for (const id of holding) {
      if (named.has(id)) continue;
      await roles.removeFromUser(id, role.id);
      await audit(deps.meta, 'user.role.follow', { userId: id, roleId: role.id, roleSlug: role.slug, change: 'removed' }, at);
      tally.removed += 1;
    }
  }
}

/** Whoever holds Starter and whose first day has come takes Employee, with who invited them unchanged. */
async function moveStarters(deps: ReconcileDeps, door: PeopleDoor, person: PersonTable, userIds: ReadonlySet<string> | undefined, at: number, tally: ReconcileTally): Promise<void> {
  if (door.beforeStart === null) return;
  const roles = rolesRepo(deps.meta);
  const starter = await roles.findBySlug(door.beforeStart);
  const employee = await roles.findBySlug(door.fromStart);
  if (starter === null || employee === null || starter.manifestId !== door.install.row.id) return;
  const source = person.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  let invitable: boolean | null = null;
  for (const id of await roles.usersInRole(starter.id)) {
    if (userIds !== undefined && !userIds.has(id)) continue;
    const row = await source.selectFrom(person.table.id).selectAll().where(sql.ref(door.block.identity), '=', id).executeTakeFirst();
    if (row === undefined) continue;
    const { start, zone } = await startAndZone(deps, { door, person }, row as Row);
    if (start !== null && start > dayIn(at, zone)) continue;
    invitable ??= await canGive(deps.meta, employee, door);
    if (!invitable) {
      deps.log.warn({ roleId: employee.id }, 'a starter was not moved on: the role now holds more than the app\'s own screens');
      return;
    }
    const held = await deps.meta.db.selectFrom('adminium_user_roles').select('grantedBy').where('userId', '=', id).where('roleId', '=', starter.id).executeTakeFirst();
    await roles.assignToUser(id, employee.id, held?.grantedBy ?? null, at);
    await roles.removeFromUser(id, starter.id);
    await audit(deps.meta, 'user.role.follow', { userId: id, roleId: employee.id, roleSlug: employee.slug, change: 'started', from: starter.slug }, at);
    tally.moved += 1;
  }
}

async function canGive(meta: MetaDb, role: Role, door: PeopleDoor): Promise<boolean> {
  try {
    await assertInvitable(meta, role, door);
    return true;
  } catch {
    return false;
  }
}

/**
 * Brings this install's data-following roles and starters in line, for these
 * accounts or for everybody. `db`: the connection to read through, when the
 * caller is inside a write whose change is not committed yet.
 */
export async function reconcileAccountRoles(deps: ReconcileDeps, install: InstalledManifest, userIds?: readonly string[], opts: { db?: Kysely<SourceDatabase>; at?: number } = {}): Promise<ReconcileTally> {
  const tally: ReconcileTally = { added: 0, removed: 0, moved: 0 };
  const door = peopleDoorOf(install);
  if (door === null) return tally;
  const person = await personTableOf(deps, door);
  if (person === null) return tally;
  const at = opts.at ?? Date.now();
  const only = userIds === undefined ? undefined : new Set(userIds.filter((id) => id !== ''));
  const db = opts.db ?? person.db;
  await reconcileFollowers(deps, door, db, person.view, only, at, tally);
  await moveStarters(deps, door, { ...person, db }, only, at, tally);
  return tally;
}

/**
 * The same, one account at a time, so one that fails stops none of the others:
 * the daily job's. An account holding one of the install's roles that `known`
 * does not name (no person here has it) is looked at too, so a role nobody's
 * row names any more is taken back.
 */
export async function reconcileEach(deps: ReconcileDeps, install: InstalledManifest, userIds: readonly string[], opts: { known: readonly string[]; at: number }): Promise<ReconcileTally & { failed: number }> {
  const tally = { added: 0, removed: 0, moved: 0, failed: 0 };
  const door = peopleDoorOf(install);
  if (door === null) return tally;
  const roles = rolesRepo(deps.meta);
  const known = new Set(opts.known);
  const stale = new Set<string>();
  for (const slug of [...door.followRules.map((one) => one.slug), ...(door.beforeStart === null ? [] : [door.beforeStart])]) {
    const role = await roles.findBySlug(slug);
    if (role === null || role.manifestId !== install.row.id) continue;
    for (const id of await roles.usersInRole(role.id)) if (!known.has(id)) stale.add(id);
  }
  for (const id of new Set([...userIds, ...stale])) {
    try {
      const one = await reconcileAccountRoles(deps, install, [id], { at: opts.at });
      tally.added += one.added;
      tally.removed += one.removed;
      tally.moved += one.moved;
    } catch (error) {
      tally.failed += 1;
      deps.log.warn({ err: error, userId: id }, 'a role that follows the data was not brought in line for this account; the next run tries again');
    }
  }
  return tally;
}

/** What a write to one table can change about who holds a role. */
interface Watched {
  install: InstalledManifest;
  /** Columns holding an account: their old and new values are the people to look at again. */
  accounts: string[];
  /** Columns that decide whether those count (`while`). */
  conditions: string[];
}

const WATCH_FRESH_MS = 1_000;

/** The seam on the write path: which tables matter, and what to do once one was written. Never fails a save. */
export function createAccountRoleWatch(deps: ReconcileDeps) {
  const fresh = new Map<string, { at: number; tables: Map<string, Watched[]> }>();

  async function tablesOf(connectionId: string): Promise<Map<string, Watched[]>> {
    const now = Date.now();
    const held = fresh.get(connectionId);
    if (held !== undefined && now - held.at < WATCH_FRESH_MS) return held.tables;
    const tables = new Map<string, Watched[]>();
    const installed = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
    const here = installed.filter((one) => one.row.connectionId === connectionId && (one.document as { staffAccounts?: unknown } | null)?.staffAccounts !== undefined);
    if (here.length > 0) {
      const view = await deps.viewFor(connectionId);
      for (const install of here) {
        const door = peopleDoorOf(install);
        if (door === null || view === null) continue;
        const names = await appTablesRepo(deps.meta).realNames(connectionId, install.row.manifestKey);
        const add = (ref: string, account: string, condition?: string): void => {
          const real = names[ref];
          if (real === undefined) return;
          const id = view.table(real).id;
          const list = tables.get(id) ?? [];
          let entry = list.find((one) => one.install.row.id === install.row.id);
          if (entry === undefined) {
            entry = { install, accounts: [], conditions: [] };
            list.push(entry);
            tables.set(id, list);
          }
          if (!entry.accounts.includes(account)) entry.accounts.push(account);
          if (condition !== undefined && !entry.conditions.includes(condition)) entry.conditions.push(condition);
        };
        add(door.block.table, door.block.identity);
        for (const { rule } of door.followRules) add(rule.table, rule.column, rule.while?.column);
      }
    }
    fresh.set(connectionId, { at: now, tables });
    return tables;
  }

  return {
    /** Whether a write to this table needs the row as it stood. */
    async watches(connectionId: string, tableId: string): Promise<boolean> {
      try {
        return (await tablesOf(connectionId)).has(tableId);
      } catch (error) {
        deps.log.warn({ err: error, connectionId }, 'could not read which tables hold accounts');
        return false;
      }
    },

    /** Runs after the row was written, so a throw here would fail a save that already happened: nothing escapes. */
    async written(write: PeopleWrite): Promise<void> {
      try {
        const watching = (await tablesOf(write.target.connectionId)).get(write.target.table.id);
        if (watching === undefined) return;
        for (const entry of watching) {
          const moved = [...entry.accounts, ...entry.conditions].some((column) => String(write.before?.[column] ?? '') !== String(write.record[column] ?? ''));
          if (!moved) continue;
          const people = new Set<string>();
          for (const column of entry.accounts) {
            for (const value of [write.before?.[column], write.record[column]]) if (!empty(value)) people.add(String(value));
          }
          if (people.size > 0) await reconcileAccountRoles(deps, entry.install, [...people], { db: write.target.db });
        }
      } catch (error) {
        deps.log.warn({ err: error, table: write.target.table.id }, 'a role that follows the data was not brought in line; the next run does it');
      }
    },
  };
}
