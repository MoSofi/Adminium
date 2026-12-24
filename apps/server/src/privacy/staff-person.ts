// SPDX-License-Identifier: MIT
/**
 * ERASING A PERSON WHO HAS A STAFF ACCOUNT, by the account: "Erase" on the
 * Record keeping page, under `privacy.manage` alone.
 *
 * A person with no mailbox has no address to be found by, so they are found
 * by what they ARE (`staff-rows.ts`). A person with a real address is found
 * by it too, so the do-not-email entry, their campaign mail and their consent
 * rows go as anybody's would (`erase.ts`). Their rows are emptied in place as
 * a customer's are; the column saying which account a row is stays, and so
 * does every number: a balance reads the same after as before. A table the
 * law keeps stays whole until its period ends, and is listed under what stays.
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
 *  - every row of the read log they wrote is labelled with it;
 *  - every notice somebody else was sent naming them as who did it ("Ann
 *    mentioned you") reads the pseudonym in place of their name.
 *
 * The account is kept, so every entry still points at someone: suspended for
 * good, its address `erased-<id>@erased.invalid` and its name the pseudonym,
 * with every way back in gone (password, two-step secret and recovery codes,
 * PINs at a shared tablet, sessions, links, the people door's links, preferences, notifications, roles
 * and teams, its picture, the private calendar feeds of its rows). Nobody can
 * make it active again (`routes/users`), and the address can never be typed.
 * A row naming the account and not theirs (a cover they gave or were given,
 * now ended) keeps it, and so reads as the pseudonym too.
 *
 * Refused, writing nothing, while they could still sign in, while a hold names
 * them or a row of theirs, while a request of theirs is still open (waiting
 * for a decision, a sickness not yet closed, leave still to come) or a cover
 * names them that has not ended, for a Super Admin, and for the one asking.
 */
import { createHmac } from 'node:crypto';

import { calendarFeedsRepo, filesRepo, holdsRepo, LEAVE_FEED_TABLE, isRowHeld, packJson, readJson, readLogRepo, rolesRepo, SYSTEM_ACTOR_LABEL, usersRepo, writeBool, type MetaDb, type User } from '@adminium/meta';
import { sql } from 'kysely';

import { deriveKey } from '../config/secrets.js';
import { tableRulesFor } from '../crud/column-rules.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors.js';
import { recordKept } from '../retention/holds.js';
import { eraseStaffTarget, previewStaffTarget, type EraseDeps, type ErasePreview, type EraseResult, type StaffTarget } from './erase.js';
import type { PersonRows } from './erase-rows.js';
import { ERASED_DOMAIN, isErasedAddress } from './erase-values.js';
import { holdsAny } from './meta-sources.js';
import { tableOf } from './sources.js';
import { findPersonRowsByUser, identityTables, STAFF_SUBJECT } from './staff-rows.js';
import { again } from './again.js';

export { STAFF_SUBJECT } from './staff-rows.js';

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

/**
 * What still names them, on every app's leave: their requests still waiting
 * on something, and every cover they give or are given that has not ended.
 */
async function openWork(meta: MetaDb, manager: EraseDeps['manager'], userId: string, today: string): Promise<number> {
  const { tables } = await identityTables(meta);
  let open = 0;
  const coversSeen = new Set<string>();
  for (const one of tables) {
    const rules = tableRulesFor({ view: one.view, table: one.table });
    if (rules?.leave === undefined || !one.table.columns.has('status') || !one.table.columns.has('person_user_id')) continue;
    const { db } = await manager.data(one.connectionId);
    // A cover today or still to come: somebody's decisions go to them, or theirs to somebody, on days not yet over.
    const covers = tableOf(one.view, rules.leave.tables.covers);
    if (covers !== null && !coversSeen.has(`${one.connectionId}\u0000${covers.id}`)) {
      coversSeen.add(`${one.connectionId}\u0000${covers.id}`);
      const named = await db
        .selectFrom(covers.id as never)
        .select(sql<number>`count(*)`.as('n'))
        .where(sql<boolean>`(${sql.ref('for_user_id')} = ${userId} or ${sql.ref('cover_user_id')} = ${userId})`)
        .where(sql<boolean>`${sql.ref('to_day')} >= ${today}`)
        .executeTakeFirst();
      open += Number((named as { n?: unknown } | undefined)?.n ?? 0);
    }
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
  if ((await openWork(deps.meta, deps.manager, user.id, today)) > 0) {
    throw new ConflictError('A request or a cover of theirs is still open. Close it before erasing them.', 'CONFLICT', { reason: 'OPEN_WORK' });
  }
}

/** Their way in for `erase.ts`: their account's rows, the subject their downloads are kept under, and what the law keeps. */
async function staffTarget(deps: EraseDeps, user: User): Promise<StaffTarget> {
  const { rows, kept } = await findPersonRowsByUser(deps.meta, deps.manager, user.id);
  return { userId: user.id, rows, subject: `${STAFF_SUBJECT}${user.id}`, kept };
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
  const label = (await again(() => db.updateTable('adminium_audit_log').set({ actorLabel: pseudonym, ip: null, userAgent: null }).where('actorId', '=', user.id).executeTakeFirst())).numUpdatedRows;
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
      await again(() => db.updateTable('adminium_audit_log').set({ changes: packJson(changes.value) }).where('id', '=', row.id).execute());
      naming += 1;
    }
    if (page.length < 500) break;
    after = page.at(-1)!.id;
  }
  const read = await again(() => readLogRepo(meta).relabelActor(user.id, pseudonym));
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
  // A notice written before notices kept the account is found by the name alone, and only while nobody else bears it.
  const namesake = user.name.trim() === '' || user.name === SYSTEM_ACTOR_LABEL || (await meta.db.selectFrom('adminium_users').select('id').where('name', '=', user.name).where('id', '!=', user.id).limit(1).executeTakeFirst()) !== undefined;
  await again(() => meta.db.transaction().execute(async (trx) => {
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
    out['notices-naming'] = await renameInNotices(trx, user, pseudonym, namesake);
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
    // Their own leave feed, on every app: the account is gone, so no link of it may open again.
    feeds += await calendarFeedsRepo({ ...meta, db: trx }).deleteFor({ tableName: LEAVE_FEED_TABLE, rowKey: id });
    out['calendar-feeds'] = feeds;
  }));
  if (avatar !== null) {
    const file = await filesRepo(meta).findById(avatar);
    if (file !== null) {
      await deps.storage.remove(file).catch(() => undefined);
      await filesRepo(meta).purge(file.id);
    }
  }
  return out;
}

/** Their name, standing on its own in a sentence ("Ann mentioned you"), never inside another word. */
function nameIn(name: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
}

/**
 * The notices other people were sent naming them as who did it: the label,
 * and their name in the words, become the pseudonym. Found by the account,
 * and, for a notice written before notices kept one, by the label being their
 * name exactly, unless a namesake makes that unsure. Answers how many changed.
 */
async function renameInNotices(db: MetaDb['db'], user: User, pseudonym: string, namesake: boolean): Promise<number> {
  const name = user.name;
  const pattern = name.trim() === '' ? null : nameIn(name);
  const swap = (text: string | null): string | null => (text === null || pattern === null ? text : text.replace(pattern, pseudonym));
  let changed = 0;
  let after: string | null = null;
  for (;;) {
    let query = db
      .selectFrom('adminium_notifications')
      .select(['id', 'title', 'body'])
      .where('userId', '!=', user.id)
      .where((eb) => (namesake ? eb('actorId', '=', user.id) : eb.or([eb('actorId', '=', user.id), eb.and([eb('actorId', 'is', null), eb('actorLabel', '=', name)])])));
    if (after !== null) query = query.where('id', '>', after);
    const page = await query.orderBy('id', 'asc').limit(500).execute();
    for (const row of page) {
      await db.updateTable('adminium_notifications').set({ actorLabel: pseudonym, actorId: user.id, title: swap(row.title) ?? row.title, body: swap(row.body) }).where('id', '=', row.id).execute();
      changed += 1;
    }
    if (page.length < 500) break;
    after = page.at(-1)!.id;
  }
  return changed;
}
