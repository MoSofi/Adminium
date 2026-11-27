// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ERASING A PERSON WHO HAS A STAFF ACCOUNT, by the account: "Erase" on the
 * Record keeping page, under `privacy.manage` alone.
 *
 * A person with no mailbox has no address to be found by, so they are found
 * by what they ARE: every row of an installed app whose `identity` column
 * names their account (`belongs: [{ column, identity: true }]`). A person
 * with a real address is found by it too, so the do-not-email entry, their
 * campaign mail and their consent rows go as anybody's would (`erase.ts`).
 *
 * Their rows are emptied in place as a customer's are: every column the app
 * marks personal, the address the app's staff accounts read, and the name.
 * The column saying which account a row is stays, and so does every number:
 * a balance reads the same after as before. A row is theirs when the table's
 * first `identity` column names them; a row naming them in another one (they
 * cover somebody else's leave) is that other person's, and is left. A table
 * the law keeps (`keep: {law}`, or a record class with `law`) stays whole
 * until its period ends, and is listed under what stays.
 *
 * Who they were stays readable as one stable pseudonym, `Person 3F2A-91C4`,
 * keyed by the server's secret from the account's id, so the same person
 * reads the same everywhere and on every run, and nobody without the secret
 * can work back from it:
 *
 *  - every audit entry they wrote is labelled with it, and loses the network
 *    address and the browser it came from;
 *  - every audit entry naming their account (a role given, a suspension) has
 *    their name in it written as the pseudonym, and their address as the
 *    account's new one;
 *  - every row of the read log they wrote is labelled with it.
 *
 * The account is kept, so every entry still points at someone: suspended for
 * good, its address `erased-<id>@erased.invalid` and its name the pseudonym,
 * with every way back in gone (password, two-step secret and recovery codes,
 * sessions, links, the people door's links, preferences, notifications, roles
 * and teams, its picture, the private calendar feeds of its rows). Nobody can
 * make it active again (`routes/users`), and the address can never be typed.
 *
 * Refused, writing nothing, while they could still sign in, while a hold names
 * them or a row of theirs, while a request of theirs is still open (waiting
 * for a decision, a sickness not yet closed, leave still to come), for a
 * Super Admin, and for the one asking.
 */
import { createHmac } from 'node:crypto';

import { appTablesRepo, filesRepo, holdsRepo, isRowHeld, manifestsRepo, packJson, readJson, readLogRepo, rolesRepo, usersRepo, writeBool, type MetaDb, type User } from '@adminium/meta';
import { KEPT_BY_LAW_REASONS, type KeptByLawReason, type RecordClass } from '@adminium/manifest';
import { sql } from 'kysely';

import { deriveKey } from '../config/secrets.js';
import { tableRulesFor } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors.js';
import { rowKeyOf } from '../payments/payables.js';
import { recordKept } from '../retention/holds.js';
import { linkColumnsOf } from './copy-rows.js';
import { eraseStaffTarget, previewStaffTarget, type EraseDeps, type ErasePreview, type EraseResult, type StaffTarget } from './erase.js';
import { blankRow, pkOf, type ErasedSource, type PersonRows } from './erase-rows.js';
import { ERASED_DOMAIN, isErasedAddress, type ErasedRole } from './erase-values.js';
import { holdsAny } from './meta-sources.js';
import { erasedNameOf, keptTablesOf, NO_SECRETS, PRESENT, tableOf, type AppOnDatabase } from './sources.js';
import type { StaysItem } from './what-stays.js';

/** What a download asked for by account carries in place of an address, and what the erasure's hash is kept under. */
export const STAFF_SUBJECT = 'staff:';

/** The columns a person's name is kept in, when the app says nothing else. */
const NAME_COLUMNS = new Set(['name', 'full_name', 'display_name', 'preferred_name', 'first_name', 'last_name']);

/** The states of a leave request that still wait on something: a decision, the days, the end of a sickness. */
const OPEN_REQUEST_STATES = ['pending', 'reported'];

/** Who they were, as everything that keeps a name now reads: the same for the same account, on every run. */
export function staffPseudonym(secret: string, userId: string): string {
  const key = deriveKey(secret, 'adminium:staff-pseudonym:v1', 'pseudonym');
  const hex = createHmac('sha256', key).update(userId).digest('hex').slice(0, 8).toUpperCase();
  return `Person ${hex.slice(0, 4)}-${hex.slice(4)}`;
}

/** The address an erased account is left with: on the reserved domain, and its own. */
export function erasedAccountAddress(userId: string): string {
  return `erased-${userId.toLowerCase().replace(/[^a-z0-9-]/g, '-')}@${ERASED_DOMAIN}`;
}

/** An account an erasure has left: nothing makes it active again. */
export const isErasedAccount = (user: Pick<User, 'email'>): boolean => isErasedAddress(user.email);

/** The address a staff person is also found by: a real one, never a sign-in name's or an erased one. */
function realAddressOf(user: User): string {
  const email = user.email.trim().toLowerCase();
  return email.endsWith('.invalid') ? '' : email;
}

/** The account, or 404. */
export async function staffAccountOf(meta: MetaDb, userId: string): Promise<User> {
  const user = await usersRepo(meta).findById(userId);
  if (user === null) throw new NotFoundError('There is no such account.');
  return user;
}

interface IdentityTable {
  connectionId: string;
  appKey: string;
  ref: string;
  table: ResolvedTable;
  /** The column saying whose the row is: the table's first `identity`. */
  identity: string;
  view: SnapshotView;
}

/** Every table of an installed app that says which account a row is, on every database. */
async function identityTables(meta: MetaDb): Promise<{ tables: IdentityTable[]; kept: Map<string, { reason: KeptByLawReason; app: string }>; staffAddress: Map<string, string> }> {
  const installed = (await manifestsRepo(meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status));
  const tables: IdentityTable[] = [];
  const kept = new Map<string, { reason: KeptByLawReason; app: string }>();
  /** Per table id: the column the app's staff accounts read an address from. */
  const staffAddress = new Map<string, string>();
  for (const connectionId of [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort()) {
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    } catch {
      continue;
    }
    const here = installed.filter((entry) => entry.row.connectionId === connectionId);
    const apps: AppOnDatabase[] = here.map((entry) => ({ appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }));
    for (const [id, why] of await keptTablesOf(meta, connectionId, apps, view)) kept.set(`${connectionId}\u0000${id}`, why);
    for (const entry of here) {
      const names = await appTablesRepo(meta).realNames(connectionId, entry.row.manifestKey);
      const document = entry.document as { recordClasses?: RecordClass[]; staffAccounts?: { table?: string; address?: string } } | null;
      // A record class the law keeps holds its tables whole, as a `keep: {law}` table is.
      for (const one of document?.recordClasses ?? []) {
        if (one.law === undefined || !(KEPT_BY_LAW_REASONS as readonly string[]).includes(one.law)) continue;
        for (const ref of one.tables) {
          const real = names[ref];
          const table = real === undefined ? null : tableOf(view, real);
          if (table !== null && !kept.has(`${connectionId}\u0000${table.id}`)) kept.set(`${connectionId}\u0000${table.id}`, { reason: one.law, app: entry.row.manifestKey });
        }
      }
      const accounts = document?.staffAccounts;
      const accountsReal = accounts?.table === undefined ? undefined : names[accounts.table];
      if (accounts?.address !== undefined && accountsReal !== undefined) {
        const table = tableOf(view, accountsReal);
        if (table !== null) staffAddress.set(`${connectionId}\u0000${table.id}`, accounts.address);
      }
      for (const [ref, real] of Object.entries(names)) {
        const table = tableOf(view, real);
        const identity = (table?.table.belongs ?? []).find((way) => 'column' in way && way.identity === true);
        if (table === null || identity === undefined || !('column' in identity) || !table.columns.has(identity.column) || table.primaryKey.length === 0) continue;
        tables.push({ connectionId, appKey: entry.row.manifestKey, ref, table, identity: identity.column, view });
      }
    }
  }
  return { tables, kept, staffAddress };
}

/** Their own fields on a row: what the app marks personal, the address its staff accounts read, and the name. Never a key, a link or an account. */
function theirColumns(one: IdentityTable, address: string | undefined): Map<string, ErasedRole> {
  const out = new Map<string, ErasedRole>();
  const links = linkColumnsOf(one.view, one.table.id);
  const accounts = new Set((one.table.table.belongs ?? []).flatMap((way) => ('column' in way ? [way.column] : [])));
  for (const column of one.table.columns.values()) {
    const effective = one.table.table.columns.find((candidate) => candidate.name === column.name);
    if (column.isPrimaryKey || column.secret || links.has(column.name) || accounts.has(column.name) || effective?.staff === true) continue;
    if (column.name === address) out.set(column.name, 'email');
    else if (column.masked) out.set(column.name, NAME_COLUMNS.has(column.name) ? 'name' : 'other');
  }
  return out;
}

/**
 * Everything of a staff person in the apps' own databases, found by their
 * account: their rows, with what each gets, and the rows the law keeps of
 * theirs (nothing is written).
 */
export async function findPersonRowsByUser(meta: MetaDb, manager: EraseDeps['manager'], userId: string): Promise<{ rows: PersonRows; kept: StaysItem[] }> {
  const erasedName = await erasedNameOf(meta);
  const { tables, kept, staffAddress } = await identityTables(meta);
  const rows: PersonRows = { address: '', databases: [], left: [] };
  const stays: StaysItem[] = [];
  for (const one of tables) {
    const { db, dialect } = await manager.data(one.connectionId);
    const found = (await db
      .selectFrom(one.table.id as never)
      .selectAll()
      .where(sql<boolean>`${sql.ref(one.identity)} = ${userId}`)
      .execute()) as Row[];
    if (found.length === 0) continue;
    const law = kept.get(`${one.connectionId}\u0000${one.table.id}`);
    const label = one.table.table.label ?? one.table.name;
    if (law !== undefined) {
      stays.push({ kind: 'app-rows', reason: law.reason, count: found.length, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table.id, app: one.appKey, label });
      continue;
    }
    const columns = theirColumns(one, staffAddress.get(`${one.connectionId}\u0000${one.table.id}`));
    const left = new Map<string, number>();
    const source: ErasedSource = { id: `staff-${one.appKey}-${one.ref}`, kind: 'people', connectionId: one.connectionId, table: one.table, app: one.appKey, ref: one.ref, label, rows: [] };
    for (const row of found) source.rows.push({ key: rowKeyOf(one.table, row), pk: pkOf(one.table, row), before: row, ...blankRow(one.table, row, columns, dialect, erasedName, left) });
    for (const [column, count] of left) rows.left.push({ connectionId: one.connectionId, table: one.table.id, column, rows: count });
    let database = rows.databases.find((held) => held.connectionId === one.connectionId);
    if (database === undefined) rows.databases.push((database = { connectionId: one.connectionId, db, dialect, view: one.view, sources: [] }));
    database.sources.push(source);
  }
  return { rows, kept: stays };
}

/** Their leave requests still waiting on something, on every app's request table. */
async function openRequests(meta: MetaDb, manager: EraseDeps['manager'], userId: string, today: string): Promise<number> {
  const { tables } = await identityTables(meta);
  let open = 0;
  for (const one of tables) {
    const rules = tableRulesFor({ view: one.view, table: one.table });
    if (rules?.leave === undefined || !one.table.columns.has('status') || !one.table.columns.has('person_user_id')) continue;
    const { db } = await manager.data(one.connectionId);
    const hasLast = one.table.columns.has('last_day');
    const found = await db
      .selectFrom(one.table.id as never)
      .select(sql<number>`count(*)`.as('n'))
      .where(sql<boolean>`${sql.ref('person_user_id')} = ${userId}`)
      .where(
        hasLast
          ? sql<boolean>`(${sql.ref('status')} in (${sql.join(OPEN_REQUEST_STATES)}) or (${sql.ref('status')} = 'approved' and ${sql.ref('last_day')} >= ${today}))`
          : sql<boolean>`${sql.ref('status')} in (${sql.join([...OPEN_REQUEST_STATES, 'approved'])})`,
      )
      .executeTakeFirst();
    open += Number((found as { n?: unknown } | undefined)?.n ?? 0);
  }
  return open;
}

/** Refuses an erasure that may not happen yet, before anything is written (see the header). */
export async function assertErasable(deps: EraseDeps, user: User, by: string, rows: PersonRows): Promise<void> {
  const at = (deps.now ?? Date.now)();
  if (user.id === by) throw new ForbiddenError('You cannot erase your own account.', 'FORBIDDEN', { reason: 'SELF' });
  const roles = await rolesRepo(deps.meta).rolesForUser(user.id);
  if (roles.some((role) => role.slug === 'super-admin')) throw new ConflictError('A Super Admin is never erased. Take the role away first.', 'CONFLICT', { reason: 'SUPER_ADMIN' });
  const ended = user.status === 'suspended' || (user.accessEndsAt !== null && user.accessEndsAt !== undefined && Number(user.accessEndsAt) <= at);
  if (!ended) throw new ConflictError('This person can still sign in. End their access first.', 'CONFLICT', { reason: 'STILL_ACTIVE' });
  const held = await holdsRepo(deps.meta).heldKeys();
  if (held.users.has(user.id)) throw recordKept();
  for (const database of rows.databases) for (const source of database.sources) for (const row of source.rows) if (isRowHeld(held, source.connectionId, source.table.id, row.key)) throw recordKept();
  const today = new Date(at).toISOString().slice(0, 10);
  if ((await openRequests(deps.meta, deps.manager, user.id, today)) > 0) {
    throw new ConflictError('A request of theirs is still open. Close it before erasing them.', 'CONFLICT', { reason: 'OPEN_WORK' });
  }
}

/** Their way in for `erase.ts`: their account's rows, the subject their downloads are kept under, and what the law keeps. */
async function staffTarget(deps: EraseDeps, user: User): Promise<StaffTarget> {
  const { rows, kept } = await findPersonRowsByUser(deps.meta, deps.manager, user.id);
  return { rows, subject: `${STAFF_SUBJECT}${user.id}`, kept };
}

export interface StaffPreview extends ErasePreview {
  /** Who they will read as. */
  pseudonym: string;
}

/** What erasing this staff person would do, and what it would leave (nothing is written). Refused as the erasure would be. */
export async function previewStaffErasure(deps: EraseDeps, userId: string, by: string): Promise<StaffPreview> {
  const user = await staffAccountOf(deps.meta, userId);
  const target = await staffTarget(deps, user);
  await assertErasable(deps, user, by, target.rows);
  const preview = await previewStaffTarget(deps, realAddressOf(user), target);
  return { ...preview, address: '', pseudonym: staffPseudonym(deps.secret, user.id) };
}

export interface StaffEraseResult extends EraseResult {
  pseudonym: string;
}

/** Erases a staff person (see the header). Run again, it changes nothing. */
export async function eraseStaffPerson(deps: EraseDeps, userId: string, by: string): Promise<StaffEraseResult> {
  const user = await staffAccountOf(deps.meta, userId);
  const target = await staffTarget(deps, user);
  await assertErasable(deps, user, by, target.rows);
  const pseudonym = staffPseudonym(deps.secret, user.id);
  // Who they were, first: an erasure cut short leaves them named by the pseudonym already, and the next run finds the same one.
  const named = await pseudonymise(deps.meta, user, pseudonym);
  const result = await eraseStaffTarget(deps, realAddressOf(user), target);
  const account = await eraseAccount(deps, user, pseudonym, target.rows);
  return { ...result, counts: { ...result.counts, ...named, ...account }, pseudonym };
}

/** Replaces, anywhere in a value, their name with the pseudonym and their address with the account's new one. */
function renamed(value: unknown, name: string, email: string, pseudonym: string, address: string): { value: unknown; changed: boolean } {
  if (typeof value === 'string') {
    if (name !== '' && value === name) return { value: pseudonym, changed: true };
    if (email !== '' && value.trim().toLowerCase() === email) return { value: address, changed: true };
    return { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const one = renamed(item, name, email, pseudonym, address);
      changed ||= one.changed;
      return one.value;
    });
    return { value: out, changed };
  }
  if (value === null || typeof value !== 'object') return { value, changed: false };
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    const one = renamed(item, name, email, pseudonym, address);
    changed ||= one.changed;
    out[key] = one.value;
  }
  return { value: out, changed };
}

/** The audit log and the read log, naming them by the pseudonym (see the header). Answers the entries changed. */
async function pseudonymise(meta: MetaDb, user: User, pseudonym: string): Promise<Record<string, number>> {
  const { db } = meta;
  const label = (await db.updateTable('adminium_audit_log').set({ actorLabel: pseudonym, ip: null, userAgent: null }).where('actorId', '=', user.id).executeTakeFirst()).numUpdatedRows;
  const email = user.email.trim().toLowerCase();
  const address = erasedAccountAddress(user.id);
  let naming = 0;
  let after: string | null = null;
  for (;;) {
    let query = db.selectFrom('adminium_audit_log').select(['id', 'changes']).where(holdsAny(meta, 'changes', [user.id]));
    if (after !== null) query = query.where('id', '>', after);
    const page = await query.orderBy('id', 'asc').limit(500).execute();
    for (const row of page) {
      const changes = renamed(readJson<unknown>(row.changes), user.name, email, pseudonym, address);
      if (!changes.changed) continue;
      await db.updateTable('adminium_audit_log').set({ changes: packJson(changes.value) }).where('id', '=', row.id).execute();
      naming += 1;
    }
    if (page.length < 500) break;
    after = page.at(-1)!.id;
  }
  const read = await readLogRepo(meta).relabelActor(user.id, pseudonym);
  return { 'audit-actor': Number(label), 'audit-naming': naming, 'read-log': read };
}

/**
 * The account: kept, so every entry still points at someone, with every way
 * back in gone (see the header). One transaction. Answers what it removed.
 */
async function eraseAccount(deps: EraseDeps, user: User, pseudonym: string, rows: PersonRows): Promise<Record<string, number>> {
  const { meta } = deps;
  const at = (deps.now ?? Date.now)();
  const avatar = user.avatarFileId ?? null;
  const out: Record<string, number> = {};
  await meta.db.transaction().execute(async (trx) => {
    await trx
      .updateTable('adminium_users')
      .set({
        email: erasedAccountAddress(user.id),
        name: pseudonym,
        status: 'suspended',
        passwordHash: null,
        totpSecretEncrypted: null,
        totpEnabled: writeBool(meta, false),
        recoveryCodes: null,
        figmaTokenEncrypted: null,
        figmaHandle: null,
        figmaUserId: null,
        figmaPausedUntil: null,
        avatarFileId: null,
        accessEndsAt: null,
        credentialIssuedBy: null,
        credentialIssuedAt: null,
        lastLoginAt: null,
        updatedAt: at,
      })
      .where('id', '=', user.id)
      .execute();
    // Who handed another person a sign-in link: an identifier of theirs on somebody else's account.
    await trx.updateTable('adminium_users').set({ credentialIssuedBy: null, credentialIssuedAt: null }).where('credentialIssuedBy', '=', user.id).execute();
    const n = (result: { numDeletedRows: bigint }): number => Number(result.numDeletedRows);
    const id = user.id;
    out['sessions'] = n(await trx.deleteFrom('adminium_sessions').where('userId', '=', id).executeTakeFirst());
    out['sign-in-links'] =
      n(await trx.deleteFrom('adminium_password_resets').where('userId', '=', id).executeTakeFirst()) +
      n(await trx.deleteFrom('adminium_email_changes').where('userId', '=', id).executeTakeFirst()) +
      n(await trx.deleteFrom('adminium_person_links').where('userId', '=', id).executeTakeFirst());
    out['preferences'] =
      n(await trx.deleteFrom('adminium_user_prefs').where('userId', '=', id).executeTakeFirst()) +
      n(await trx.deleteFrom('adminium_notification_prefs').where('userId', '=', id).executeTakeFirst()) +
      n(await trx.deleteFrom('adminium_changelog_seen').where('userId', '=', id).executeTakeFirst()) +
      n(await trx.deleteFrom('adminium_views').where('userId', '=', id).executeTakeFirst());
    out['notifications'] = n(await trx.deleteFrom('adminium_notifications').where('userId', '=', id).executeTakeFirst());
    out['roles'] = n(await trx.deleteFrom('adminium_user_roles').where('userId', '=', id).executeTakeFirst()) + n(await trx.deleteFrom('adminium_team_members').where('userId', '=', id).executeTakeFirst());
    // The private calendar feeds of their rows: a link that still opens would read them.
    let feeds = 0;
    for (const database of rows.databases) {
      for (const source of database.sources) {
        for (let from = 0; from < source.rows.length; from += 200) {
          const keys = source.rows.slice(from, from + 200).map((row) => row.key);
          feeds += Number((await trx.deleteFrom('adminium_calendar_feeds').where('connectionId', '=', source.connectionId).where('tableName', 'in', [source.table.id, source.table.name]).where('rowKey', 'in', keys).executeTakeFirst()).numDeletedRows);
        }
      }
    }
    out['calendar-feeds'] = feeds;
  });
  if (avatar !== null) {
    const file = await filesRepo(meta).findById(avatar);
    if (file !== null) {
      await deps.storage.remove(file).catch(() => undefined);
      await filesRepo(meta).purge(file.id);
    }
  }
  return out;
}
