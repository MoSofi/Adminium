// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PEOPLE DOOR'S WORK, apart from its routes: reads a person's row as the
 * caller may read it, and says where their account stands.
 */
import { isErasedAddress } from '../privacy/erase-values.js';
import { appTablesRepo, auditRepo, calendarFeedsRepo, connectionTenantConfig, isDuplicateKeyError, isNoMailbox, isSignInName, LEAVE_FEED_TABLE, passwordResetsRepo, personLinksRepo, rolesRepo, sessionsRepo, signInKey, signInNameOf, usersRepo, type MetaDb, type PersonLink, type Role, type User } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { createWriteService } from '../crud/write-service.js';
import { fetchByPk } from '../crud/records.js';
import { fetchVisible, type RowLimitContext } from '../crud/row-limit.js';
import { instantOfWall } from '../chat/hours.js';
import { hashToken, mintToken } from '../auth/sessions.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../errors.js';
import { calendarDay, pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { INVITE_TOKEN_TTL_MS, mintInvite, mintIssued, type MintedInvite } from '../routes/users/invite.js';
import { stopAccount, type StopAuditEntry } from '../rbac/stop-account.js';
import { sampleListsNaming } from '../apps/sample-data.js';
import { ASK_ROLES_MANAGER, assertDoorTarget, assertInvitable, holdsOtherRoles, ROLE_NOT_INVITABLE, type PeopleDoor } from './guard.js';

export interface PeopleDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
}

/** The app's table of people, as this database has it. */
export interface PersonTable {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
}

export async function personTableOf(deps: PeopleDeps, door: PeopleDoor): Promise<PersonTable | null> {
  const connectionId = door.install.row.connectionId;
  if (connectionId === null) return null;
  const view = await deps.viewFor(connectionId);
  if (view === null) return null;
  const real = (await appTablesRepo(deps.meta).realNames(connectionId, door.install.row.manifestKey))[door.block.table];
  if (real === undefined) return null;
  let table: ResolvedTable;
  try {
    table = view.table(real);
  } catch {
    return null;
  }
  const { db, dialect } = await deps.manager.data(connectionId);
  return { connectionId, view, table, db, dialect };
}

/** One person's row, when this caller reads it; a row they do not reach is a row that is not there. */
export async function readPerson(person: PersonTable, rows: RowLimitContext | null, rowKey: string): Promise<Row | null> {
  const pk = pkOfRowKey(person.table, rowKey);
  if (pk === null) return null;
  const found = rows === null ? await fetchByPk(person.db, person.table, pk) : await fetchVisible(rows, person.db, person.table, pk, 'read');
  return found ?? null;
}

/** `ended`: the leaving run ended their access and the row no longer names them, so People offers Bring back. */
export type AccessState = 'none' | 'invited' | 'active' | 'suspended' | 'sample' | 'ended';
export const ACCESS_ENDED = 'ACCESS_ENDED';

/** A person of the app's sample data: never invited, given a link or stopped, and never said to have no account. */
export const SAMPLE_PERSON = 'SAMPLE_PERSON';

/**
 * Whether a row is one of the app's sample people: their account is a sample
 * one, or, with no account, the row is one the sample data wrote.
 */
async function isSamplePerson(deps: PeopleDeps, person: PersonTable, row: Row, user: User | null): Promise<boolean> {
  if (user !== null) return user.status === 'sample';
  const pk = pkOfRowKey(person.table, rowKeyOf(person.table, row));
  return pk !== null && (await sampleListsNaming(deps.meta, person.db, person.connectionId, person.table, pk)).length > 0;
}

const samplePerson = (): ConflictError => new ConflictError('This is a sample person. Sample people never get an account.', 'CONFLICT', { reason: SAMPLE_PERSON });

export interface PersonAccess {
  row: string;
  state: AccessState;
  /** The name a person with no mailbox signs in with (for `ended`, the one their last account had); null for one with an address. */
  signInName: string | null;
  /** Whether a link somebody was given still works. */
  linkLive: boolean;
  linkExpiresAt: number | null;
  /** Whether this caller may issue them a sign-in link now. */
  mayIssue: boolean;
  why?: string;
}

const accountOfRow = (door: PeopleDoor, row: Row, link: PersonLink | undefined): string | null => {
  if (link?.liveUserId != null && link.confirmHash === null) return link.liveUserId;
  const held = row[door.block.identity];
  return typeof held === 'string' && held !== '' ? held : null;
};

function stateOf(user: User | null, sample: boolean): AccessState {
  if (sample) return 'sample';
  if (user === null || user.status === 'sample') return 'none';
  return user.status;
}

/**
 * The account a row last had, once the leaving run ended its link: the link
 * keeps who it was. Only while that account is still stopped; one brought back
 * on another row is not this row's to bring back.
 */
async function endedAccountOf(deps: PeopleDeps, link: PersonLink | undefined): Promise<User | null> {
  if (link === undefined || link.liveUserId !== null || link.endedAt === null) return null;
  const user = await usersRepo(deps.meta).findById(link.userId);
  return user?.status === 'suspended' ? user : null;
}

/** Where each row's account stands. Rows the caller does not read are left out, so a key they guessed says nothing. */
export async function accessStates(deps: PeopleDeps, door: PeopleDoor, person: PersonTable, rows: RowLimitContext | null, actorId: string, rowKeys: readonly string[], at: number = Date.now()): Promise<PersonAccess[]> {
  const found: { key: string; row: Row }[] = [];
  for (const rowKey of new Set(rowKeys)) {
    const row = await readPerson(person, rows, rowKey);
    if (row !== null) found.push({ key: rowKeyOf(person.table, row), row });
  }
  const links = new Map((await personLinksRepo(deps.meta).listForRows(door.install.row.id, person.table.id, found.map((one) => one.key))).map((link) => [link.rowKey, link]));
  const accounts = new Map(found.map((one) => [one.key, accountOfRow(door, one.row, links.get(one.key))]));
  const ids = [...new Set([...accounts.values()].filter((id): id is string => id !== null))];
  const held = await passwordResetsRepo(deps.meta).heldFor(ids, at);
  const users = usersRepo(deps.meta);
  const roles = rolesRepo(deps.meta);
  const out: PersonAccess[] = [];
  for (const { key, row } of found) {
    const userId = accounts.get(key) ?? null;
    const user = userId === null ? null : await users.findById(userId);
    let state = stateOf(user, await isSamplePerson(deps, person, row, user));
    const last = state === 'none' && user === null ? await endedAccountOf(deps, links.get(key)) : null;
    if (last !== null) state = 'ended';
    const named = user ?? last;
    const live = user === null ? [] : held.filter((one) => one.userId === user.id);
    const entry: PersonAccess = {
      row: key,
      state,
      signInName: named !== null && isNoMailbox(named.email) ? signInNameOf(named.email) : null,
      linkLive: live.length > 0,
      linkExpiresAt: live.length === 0 ? null : Math.max(...live.map((one) => one.expiresAt)),
      mayIssue: false,
    };
    if (state === 'sample') entry.why = SAMPLE_PERSON;
    else if (state === 'ended') entry.why = ACCESS_ENDED;
    else if (user === null || state === 'none') entry.why = links.get(key)?.confirmHash != null ? 'CONFIRM_PENDING' : 'NO_ACCOUNT';
    else if (state === 'suspended') entry.why = 'SUSPENDED';
    else {
      try {
        assertDoorTarget(actorId, user, await roles.rolesForUser(user.id), door, 'link');
        entry.mayIssue = true;
      } catch (error) {
        if (!(error instanceof ForbiddenError)) throw error;
        entry.why = ASK_ROLES_MANAGER;
      }
    }
    out.push(entry);
  }
  return out;
}

// --- when ----------------------------------------------------------------------

const DAY_MS = 86_400_000;
export const PERSON_LINK_TTL_MS = 7 * DAY_MS;
const PERSON_LINK_TOKEN_PREFIX = 'admp_';
const SLIP_MAX_MS = 14 * DAY_MS;
/** A printed slip works until the end of this many working days after the person starts. */
const SLIP_WORKING_DAYS = 3;

function usableZone(zone: unknown): string {
  if (typeof zone !== 'string' || zone === '') return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}

/** `yyyy-mm-dd` in `zone` at an instant. */
export function dayIn(at: number, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

const shifted = (day: string, by: number): Date => {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date + by));
};
const textOf = (at: Date): string => at.toISOString().slice(0, 10);

/**
 * The working day `count` after `day`. Monday to Friday until the leave core
 * knows a person's own pattern. A slip is free to reprint, so being a day out
 * for someone on an unusual week costs one reprint.
 */
export function workingDayAfter(day: string, count: number): string {
  let at = day;
  for (let left = count; left > 0; ) {
    const next = shifted(at, 1);
    at = textOf(next);
    if (next.getUTCDay() !== 0 && next.getUTCDay() !== 6) left -= 1;
  }
  return at;
}

/** The instant a local day ends in `zone`. */
export function endOfDayIn(day: string, zone: string): number {
  const next = shifted(day, 1);
  return instantOfWall({ year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(), hour: 0, minute: 0 }, zone);
}

/** How long a slip lives: to the end of the third working day after the start, and never over 14 days. */
export function slipExpiry(now: number, startDay: string | null, zone: string): number {
  const today = dayIn(now, zone);
  const from = startDay !== null && startDay > today ? startDay : today;
  return Math.min(now + SLIP_MAX_MS, endOfDayIn(workingDayAfter(from, SLIP_WORKING_DAYS), zone));
}

// --- invite --------------------------------------------------------------------

export interface InviteLine {
  row: string;
  signInName?: string | undefined;
  deliver?: 'mail' | 'slip' | undefined;
  rehireOf?: string | undefined;
}

export interface InviteResult {
  row: string;
  outcome: 'invited' | 'confirm-sent' | 'refused';
  reason?: string;
  suggestion?: string;
  userId?: string;
  emailSent?: boolean;
  slip?: { token: string; short: string | null; expiresAt: number };
}

export interface InviteContext {
  door: PeopleDoor;
  person: PersonTable;
  rows: RowLimitContext | null;
  actorId: string;
  /** Queues the invitation mail; whether it was queued. */
  mail(user: User, invite: MintedInvite): Promise<boolean>;
  /** Queues "is this you?" to an account that already exists; whether it was queued. */
  mailConfirm(user: User, token: string, expiresAt: number): Promise<boolean>;
  /** Whether mail can go out at all; asked once, before any line. */
  mailReady(): Promise<boolean>;
  audit(entry: { category: 'rbac'; action: string; changes: { after: Record<string, unknown> } }): Promise<void>;
  /** The write path, for a rehire that moves the leaver's address to their new row. */
  writes?: Pick<ReturnType<typeof createWriteService>, 'update'> | undefined;
}

/** The person's first day and time zone, read as the system: the server picks the role from them, and neither is shown. */
export async function startAndZone(deps: Pick<PeopleDeps, 'meta'>, ctx: Pick<InviteContext, 'door' | 'person'>, row: Row): Promise<{ start: string | null; zone: string }> {
  const { door, person } = ctx;
  const names = await appTablesRepo(deps.meta).realNames(person.connectionId, door.install.row.manifestKey);
  const db = person.db;
  const pkValue = row[person.table.primaryKey[0]!];
  let start: string | null = null;
  const startRule = door.block.start;
  const startTable = startRule === undefined ? undefined : names[startRule.table];
  if (startRule !== undefined && startTable !== undefined) {
    const table = person.view.table(startTable);
    const found = await db.selectFrom(table.id).select(sql.ref(startRule.column).as('day')).where(db.dynamic.ref(startRule.via), '=', pkValue as never).executeTakeFirst();
    start = calendarDay(found?.['day']);
  }
  let zone: unknown = (await connectionTenantConfig(deps.meta, person.connectionId))?.timezone;
  const zoneRule = door.block.zone;
  const zoneTable = zoneRule === undefined ? undefined : names[zoneRule.table];
  const via = zoneRule === undefined ? null : row[zoneRule.via];
  if (zoneRule !== undefined && zoneTable !== undefined && via !== null && via !== undefined) {
    const table = person.view.table(zoneTable);
    const key = table.primaryKey[0];
    if (key !== undefined) {
      const found = await db.selectFrom(table.id).select(sql.ref(zoneRule.column).as('zone')).where(db.dynamic.ref(key), '=', via as never).executeTakeFirst();
      if (typeof found?.['zone'] === 'string' && found['zone'] !== '') zone = found['zone'];
    }
  }
  return { start, zone: usableZone(zone) };
}

const NAME_COLUMNS = ['full_name', 'display_name', 'name'];

/** What the account is called: the row's own name, else the part of the address before the `@`. */
function displayNameOf(row: Row, key: string): string {
  for (const column of NAME_COLUMNS) {
    const value = row[column];
    if (typeof value === 'string' && value.trim() !== '') return value.trim().slice(0, 200);
  }
  return key.slice(0, key.indexOf('@'));
}

/** A sign-in name nobody holds, built on the one that was taken. */
async function freeName(deps: PeopleDeps, taken: string): Promise<string | undefined> {
  const users = usersRepo(deps.meta);
  for (let n = 2; n < 50; n += 1) {
    const candidate = `${taken.slice(0, 60)}${String(n)}`;
    if ((await users.findByEmail(signInKey(candidate))) === null) return candidate;
  }
  return undefined;
}

/** Which account key this line asks for, or why it cannot have one. */
function accountKeyOf(ctx: InviteContext, row: Row, line: InviteLine): { key: string; mailbox: boolean } | { refused: string } {
  if (line.signInName !== undefined) {
    const name = line.signInName.trim().toLowerCase();
    if (!isSignInName(name)) return { refused: 'SIGN_IN_NAME_INVALID' };
    return { key: signInKey(name), mailbox: false };
  }
  const column = ctx.door.block.address;
  const address = column === undefined ? null : row[column];
  if (typeof address !== 'string' || address.trim() === '') return { refused: 'NO_ADDRESS' };
  const key = address.trim().toLowerCase();
  if (!key.includes('@') || key.length > 320 || isNoMailbox(key) || isErasedAddress(key)) return { refused: 'ADDRESS_NOT_USABLE' };
  return { key, mailbox: true };
}

/** The role the server picks: never one the caller named. */
async function roleForStart(deps: PeopleDeps, door: PeopleDoor, start: string | null, zone: string, at: number): Promise<Role> {
  const roles = rolesRepo(deps.meta);
  const before = door.beforeStart !== null && start !== null && start > dayIn(at, zone);
  const slug = before ? door.beforeStart! : door.fromStart;
  const role = await roles.findBySlug(slug);
  if (role === null) throw new ConflictError('This app\'s role is not there.', 'CONFLICT', { reason: ROLE_NOT_INVITABLE, slug });
  await assertInvitable(deps.meta, role, door);
  return role;
}

/** One request's context, with whether mail can go, asked once for every line. */
type LineContext = InviteContext & { mailOn: boolean };

async function inviteFree(deps: PeopleDeps, ctx: LineContext, row: Row, rowKey: string, line: InviteLine, account: { key: string; mailbox: boolean }, at: number): Promise<InviteResult> {
  const { door, person, actorId } = ctx;
  const { start, zone } = await startAndZone(deps, ctx, row);
  const role = await roleForStart(deps, door, start, zone, at);
  const users = usersRepo(deps.meta);
  let user: User;
  try {
    user = await users.create({ email: account.key, name: displayNameOf(row, account.key), passwordHash: null, status: 'invited' }, at);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    return { row: rowKey, outcome: 'refused', reason: account.mailbox ? 'ADDRESS_ON_ANOTHER_ACCOUNT' : 'SIGN_IN_NAME_TAKEN' };
  }
  const bySlip = line.deliver === 'slip' || !account.mailbox;
  let invite: MintedInvite;
  try {
    // `grantedBy` is the actor, so stopping them retires the links they issued.
    await rolesRepo(deps.meta).assignToUser(user.id, role.id, actorId, at);
    invite = await mintInvite(deps.meta, user.id, at, bySlip ? { expiresAt: slipExpiry(at, start, zone), short: true } : {});
    const linked = await personLinksRepo(deps.meta).open({ installId: door.install.row.id, tableRef: person.table.id, rowKey, userId: user.id, resetId: invite.resetId, createdBy: actorId }, at);
    if (!linked.ok) {
      await deps.meta.db.deleteFrom('adminium_users').where('id', '=', user.id).execute();
      return { row: rowKey, outcome: 'refused', reason: linked.reason };
    }
  } catch (error) {
    // Nothing is left half made: the account takes its role, token and link with it.
    await deps.meta.db.deleteFrom('adminium_users').where('id', '=', user.id).execute();
    throw error;
  }
  const emailSent = bySlip ? false : await ctx.mail(user, invite);
  // HR holds the token only now, and only now does a later "seen" stop proving it was them.
  // While mail is on, a link that could not be mailed stays unheld: it is not HR's to pass on.
  const handed = bySlip || (!emailSent && !ctx.mailOn);
  if (handed) await users.stampCredentialIssued(user.id, actorId, at);
  await ctx.audit({ category: 'rbac', action: 'user.invite', changes: { after: { userId: user.id, via: 'people-door', table: person.table.id, row: rowKey, roleIds: [role.id], inviteExpiresAt: invite.expiresAt, handed } } });
  return { row: rowKey, outcome: 'invited', userId: user.id, emailSent, ...(handed ? { slip: { token: invite.token, short: invite.short, expiresAt: invite.expiresAt } } : {}) };
}

/**
 * The address or name already has an account. An active one is asked, and only
 * its own holder can say yes: no password is touched. A stopped one is taken up
 * again only by a rehire naming the row it last held. Anything else is somebody
 * else's account, and not this door's to touch.
 */
async function inviteHeld(deps: PeopleDeps, ctx: LineContext, row: Row, rowKey: string, line: InviteLine, account: { key: string; mailbox: boolean }, holder: User, at: number, left: Row | null = null): Promise<InviteResult> {
  if (holder.status === 'suspended' && line.rehireOf !== undefined) {
    const rehired = await rehire(deps, ctx, row, rowKey, line, account, holder, at, left);
    if (rehired !== null) return rehired;
  }
  if (holder.status === 'active' && account.mailbox) return askToConfirm(deps, ctx, row, rowKey, holder, at);
  if (account.mailbox) return { row: rowKey, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' };
  const suggestion = await freeName(deps, signInNameOf(account.key) ?? '');
  return { row: rowKey, outcome: 'refused', reason: 'SIGN_IN_NAME_TAKEN', ...(suggestion === undefined ? {} : { suggestion }) };
}

/** Asks an account that already exists whether this row is theirs. The token opens nothing for anybody else. */
async function askToConfirm(deps: PeopleDeps, ctx: InviteContext, row: Row, rowKey: string, holder: User, at: number): Promise<InviteResult> {
  const { door, person, actorId } = ctx;
  // Never to whoever runs the server, or to somebody another app gave a role: no mail goes, and nothing is asked.
  if (holdsOtherRoles(await rolesRepo(deps.meta).rolesForUser(holder.id), door)) return { row: rowKey, outcome: 'refused', reason: 'ADDRESS_ON_ANOTHER_ACCOUNT' };
  // The role is judged now, so a request that could never finish is refused before anyone is mailed.
  const { start, zone } = await startAndZone(deps, ctx, row);
  await roleForStart(deps, door, start, zone, at);
  const token = mintToken(PERSON_LINK_TOKEN_PREFIX);
  const expiresAt = at + PERSON_LINK_TTL_MS;
  const opened = await personLinksRepo(deps.meta).open({ installId: door.install.row.id, tableRef: person.table.id, rowKey, userId: holder.id, confirmHash: hashToken(token), confirmExpiresAt: expiresAt, createdBy: actorId }, at);
  if (!opened.ok) return { row: rowKey, outcome: 'refused', reason: opened.reason };
  const emailSent = await ctx.mailConfirm(holder, token, expiresAt);
  await ctx.audit({ category: 'rbac', action: 'user.person_link.ask', changes: { after: { userId: holder.id, via: 'people-door', table: person.table.id, row: rowKey, expiresAt, emailSent } } });
  // Shown only when no mail went: it is of no use to anyone but the signed-in holder.
  return { row: rowKey, outcome: 'confirm-sent', emailSent, ...(emailSent ? {} : { slip: { token, short: null, expiresAt } }) };
}

/**
 * A leaver comes back on the account they had: nothing of how they signed in
 * survives, and they start from a new invitation. Null when `rehireOf` is not
 * the row this account last held, or it holds a role this install did not give.
 *
 * On a new row, the address moves with them: the row they left gives it up
 * and the new one takes it, in the same transaction as the account's reset,
 * so HR never has to empty the old row first (an app may hold each address
 * once).
 */
async function rehire(deps: PeopleDeps, ctx: LineContext, row: Row, rowKey: string, line: InviteLine, account: { key: string; mailbox: boolean }, holder: User, at: number, left: Row | null): Promise<InviteResult | null> {
  const { door, person, actorId } = ctx;
  const ended = await personLinksRepo(deps.meta).findForRow({ installId: door.install.row.id, tableRef: person.table.id, rowKey: line.rehireOf! });
  if (ended === null || ended.userId !== holder.id || ended.liveUserId !== null || ended.endedAt === null) return null;
  const held = await rolesRepo(deps.meta).rolesForUser(holder.id);
  if (held.some((role) => role.manifestId !== door.install.row.id)) return null;
  const { start, zone } = await startAndZone(deps, ctx, row);
  const role = await roleForStart(deps, door, start, zone, at);
  const resetAccount = () =>
    deps.meta.db.transaction().execute(async (trx) => {
      const inTransaction = { ...deps.meta, db: trx };
      if (!(await usersRepo(inTransaction).resetForRehire(holder.id, at))) return false;
      const roles = rolesRepo(inTransaction);
      for (const old of held) await roles.removeFromUser(holder.id, old.id);
      await roles.assignToUser(holder.id, role.id, actorId, at);
      await sessionsRepo(inTransaction).revokeAllForUser(holder.id, at);
      await passwordResetsRepo(inTransaction).retireFor([holder.id], at);
      // The leave feed they had: a link handed out before they left never opens again.
      await calendarFeedsRepo(inTransaction).deleteFor({ tableName: LEAVE_FEED_TABLE, rowKey: holder.id });
      return true;
    });
  const column = door.block.address;
  const addressOf = (one: Row): string => (column === undefined ? '' : String(one[column] ?? '').trim().toLowerCase());
  const moves = account.mailbox && column !== undefined && ctx.writes !== undefined && left !== null && addressOf(left) === account.key;
  let reset: boolean;
  if (!moves) reset = await resetAccount();
  else {
    // The source and the meta store are two databases: the address moves in a transaction that the account's reset closes, or undoes.
    const writes = ctx.writes!;
    const notReset = new Error('rehire: the account was not reset');
    try {
      reset = await person.db.transaction().execute(async (src) => {
        const target = { connectionId: person.connectionId, view: person.view, table: person.table, db: src as unknown as typeof person.db, dialect: person.dialect };
        const write = (key: Row, value: string | null) =>
          writes.update({ target, pk: key, values: { [column]: value }, context: { origin: 'action', hops: 0, actor: { kind: 'system', id: null, label: 'Adminium' }, request: null }, skipIfNone: true, announce: async () => {} });
        await write(pkOf(person, left), null);
        if (addressOf(row) !== account.key) await write(pkOf(person, row), String(left[column]));
        if (!(await resetAccount())) throw notReset;
        return true;
      });
    } catch (error) {
      if (error !== notReset) throw error;
      reset = false;
    }
  }
  if (!reset) return null;
  const bySlip = line.deliver === 'slip' || !account.mailbox;
  let invite: MintedInvite;
  try {
    invite = await mintInvite(deps.meta, holder.id, at, bySlip ? { expiresAt: slipExpiry(at, start, zone), short: true } : {});
    const linked = await personLinksRepo(deps.meta).open({ installId: door.install.row.id, tableRef: person.table.id, rowKey, userId: holder.id, resetId: invite.resetId, createdBy: actorId }, at);
    if (!linked.ok) throw new ConflictError('This row was linked to somebody else.', 'CONFLICT', { reason: linked.reason });
  } catch (error) {
    // Back to stopped, with nothing to sign in with, so the rehire can simply be asked for again.
    await usersRepo(deps.meta).updateStatus(holder.id, 'suspended', at);
    await passwordResetsRepo(deps.meta).retireFor([holder.id], at);
    throw error;
  }
  const user = (await usersRepo(deps.meta).findById(holder.id)) ?? holder;
  const emailSent = bySlip ? false : await ctx.mail(user, invite);
  const handed = bySlip || (!emailSent && !ctx.mailOn);
  if (handed) await usersRepo(deps.meta).stampCredentialIssued(holder.id, actorId, at);
  await ctx.audit({ category: 'rbac', action: 'user.rehire', changes: { after: { userId: holder.id, via: 'people-door', table: person.table.id, row: rowKey, rehireOf: line.rehireOf, roleIds: [role.id], inviteExpiresAt: invite.expiresAt, handed, ...(moves ? { addressMoved: true } : {}) } } });
  return { row: rowKey, outcome: 'invited', userId: holder.id, emailSent, ...(handed ? { slip: { token: invite.token, short: invite.short, expiresAt: invite.expiresAt } } : {}) };
}

/** A stored row's key, as the write path takes it. */
function pkOf(person: PersonTable, row: Row): Row {
  return Object.fromEntries(person.table.primaryKey.map((name) => [name, row[name]]));
}

/** The role this person should hold now, for a link confirmed after the invitation was made. */
export async function roleForRow(deps: PeopleDeps, door: PeopleDoor, person: PersonTable, row: Row, at: number): Promise<Role> {
  const { start, zone } = await startAndZone(deps, { door, person }, row);
  return roleForStart(deps, door, start, zone, at);
}

/**
 * What a line would invite: its row, and the account key it gives, or why the
 * line is refused before any account is looked for.
 */
async function lineTarget(
  deps: PeopleDeps,
  ctx: InviteContext,
  line: InviteLine,
): Promise<{ refused: InviteResult } | { row: Row; rowKey: string; account: { key: string; mailbox: boolean }; left: Row | null }> {
  const { door, person } = ctx;
  const row = await readPerson(person, ctx.rows, line.row);
  if (row === null) return { refused: { row: line.row, outcome: 'refused', reason: 'ROW_NOT_FOUND' } };
  const rowKey = rowKeyOf(person.table, row);
  const link = await personLinksRepo(deps.meta).findForRow({ installId: door.install.row.id, tableRef: person.table.id, rowKey });
  const held = accountOfRow(door, row, link ?? undefined);
  if (await isSamplePerson(deps, person, row, held === null ? null : await usersRepo(deps.meta).findById(held))) return { refused: { row: rowKey, outcome: 'refused', reason: SAMPLE_PERSON } };
  if (held !== null) return { refused: { row: rowKey, outcome: 'refused', reason: 'HAS_ACCOUNT' } };
  let account = accountKeyOf(ctx, row, line);
  // A rehire onto a new row with no address yet comes back on the address of the row they left.
  const left = line.rehireOf === undefined || line.rehireOf === rowKey || line.signInName !== undefined ? null : await readPerson(person, ctx.rows, line.rehireOf);
  if ('refused' in account && account.refused === 'NO_ADDRESS' && left !== null) account = accountKeyOf(ctx, left, line);
  if ('refused' in account) return { refused: { row: rowKey, outcome: 'refused', reason: account.refused } };
  return { row, rowKey, account, left };
}

async function inviteLine(deps: PeopleDeps, ctx: LineContext, line: InviteLine, at: number): Promise<InviteResult> {
  const target = await lineTarget(deps, ctx, line);
  if ('refused' in target) return target.refused;
  const { row, rowKey, account, left } = target;
  const holder = await usersRepo(deps.meta).findByEmail(account.key);
  if (holder !== null) return inviteHeld(deps, ctx, row, rowKey, line, account, holder, at, left);
  return inviteFree(deps, ctx, row, rowKey, line, account, at);
}

/** A slip asked for somebody with a mailbox: the link goes to them by mail, never from HR's hand. */
function hasMailbox(): ConflictError {
  return new ConflictError('This person has a mailbox, so the link goes to them by mail. A printed slip is only for somebody with no mailbox.', 'CONFLICT', { reason: 'HAS_MAILBOX' });
}

/**
 * One outcome per line. A refused line never stops the others; only a slip
 * asked for somebody with a mailbox while mail is on refuses the whole request.
 */
export async function invitePeople(deps: PeopleDeps, ctx: InviteContext, lines: readonly InviteLine[], at: number = Date.now()): Promise<InviteResult[]> {
  const mailOn = await ctx.mailReady();
  // An invitation to an address goes by mail, as a sign-in link does: a slip only while this install has no mail.
  // Asked of every line before any is made, so a refused request changes nothing.
  if (mailOn) {
    for (const line of lines) {
      if (line.deliver !== 'slip') continue;
      const target = await lineTarget(deps, ctx, line);
      if (!('refused' in target) && target.account.mailbox) throw hasMailbox();
    }
  }
  const out: InviteResult[] = [];
  const lineCtx: LineContext = { ...ctx, mailOn };
  for (const line of lines) {
    try {
      out.push(await inviteLine(deps, lineCtx, line, at));
    } catch (error) {
      const reason = (error as { details?: { reason?: unknown } }).details?.reason;
      if (error instanceof ConflictError && typeof reason === 'string') out.push({ row: line.row, outcome: 'refused', reason });
      else throw error;
    }
  }
  return out;
}

// --- suspend and a new sign-in link --------------------------------------------

export interface DoorActContext {
  door: PeopleDoor;
  person: PersonTable;
  rows: RowLimitContext | null;
  actorId: string;
  closeConnections(userId: string): void;
  /** Asked before anything changes; what comes back ends the calendar connections their rows held. */
  connectionsLeavingWith?: ((person: { id: string; email: string }) => Promise<() => Promise<void>>) | undefined;
  /** What is handed back once they are stopped (`rbac/stop-account.ts`). */
  afterStop?: ((userId: string, at: number) => Promise<void>) | undefined;
  audit(entry: StopAuditEntry, on?: MetaDb): Promise<void>;
}

/** The account on a row the caller reads; a row they do not reach is a 404, before anything is said of whose it is. */
async function targetOf(deps: PeopleDeps, ctx: Pick<DoorActContext, 'door' | 'person' | 'rows'>, rowKey: string): Promise<{ rowKey: string; user: User; held: Role[]; row: Row }> {
  const row = await readPerson(ctx.person, ctx.rows, rowKey);
  if (row === null) throw new NotFoundError('That person is not here.');
  const key = rowKeyOf(ctx.person.table, row);
  const link = await personLinksRepo(deps.meta).findForRow({ installId: ctx.door.install.row.id, tableRef: ctx.person.table.id, rowKey: key });
  const userId = accountOfRow(ctx.door, row, link ?? undefined);
  const user = userId === null ? null : await usersRepo(deps.meta).findById(userId);
  // A sample person is said to be one, before anything about an account.
  if (await isSamplePerson(deps, ctx.person, row, user)) throw samplePerson();
  if (user === null) throw new ConflictError('This person has no account yet.', 'CONFLICT', { reason: 'NO_ACCOUNT' });
  return { rowKey: key, user, held: await rolesRepo(deps.meta).rolesForUser(user.id), row };
}

export async function suspendPerson(deps: PeopleDeps, ctx: DoorActContext, rowKey: string, at: number = Date.now()): Promise<{ state: AccessState }> {
  const target = await targetOf(deps, ctx, rowKey);
  assertDoorTarget(ctx.actorId, target.user, target.held, ctx.door, 'suspend');
  if (target.user.status === 'suspended') return { state: 'suspended' };
  // Asked now: once they are stopped, nothing says which connections were theirs.
  const endConnections = await ctx.connectionsLeavingWith?.(target.user).catch(() => undefined);
  await stopAccount({ meta: deps.meta, closeConnections: ctx.closeConnections, audit: (entry, on) => ctx.audit(entry, on), afterStop: ctx.afterStop }, target.user, 'suspend', at);
  await endConnections?.().catch(() => undefined);
  await ctx.audit({ category: 'rbac', action: 'user.suspend', changes: { before: { userId: target.user.id, status: target.user.status }, after: { status: 'suspended', via: 'people-door', table: ctx.person.table.id, row: target.rowKey } } });
  return { state: 'suspended' };
}

export interface IssuedLink {
  emailSent: boolean;
  slip?: { token: string; short: string | null; expiresAt: number };
}

/**
 * A new way in for somebody who lost theirs. Only for an account whose every
 * role is one the door gives. For an active person it ends what is open and
 * says so on the account, because from now on someone else may have held it.
 *
 * A printed slip is only for somebody with no mailbox. Anyone with one gets the
 * link in their own mailbox, never from HR's hand: `slip` is refused for
 * them, and so is a link while no mail can go.
 */
export async function issueSignInLink(
  deps: PeopleDeps,
  ctx: DoorActContext & {
    mailInvite(user: User, invite: MintedInvite): Promise<boolean>;
    mailIssued(user: User, link: MintedInvite): Promise<boolean>;
    /** Whether mail can go out at all; asked before anything changes. */
    mailReady?: (() => Promise<boolean>) | undefined;
  },
  rowKey: string,
  deliver: 'mail' | 'slip',
  at: number = Date.now(),
): Promise<IssuedLink> {
  const target = await targetOf(deps, ctx, rowKey);
  const { user } = target;
  assertDoorTarget(ctx.actorId, user, target.held, ctx.door, 'link');
  if (user.status !== 'invited' && user.status !== 'active') throw new ConflictError('This account is stopped. Ask whoever manages users.', 'CONFLICT', { reason: 'ACCOUNT_STOPPED' });
  for (const role of target.held) await assertInvitable(deps.meta, role, ctx.door);
  const bySlip = isNoMailbox(user.email);
  if (deliver === 'slip' && !bySlip) throw hasMailbox();
  if (!bySlip && ctx.mailReady !== undefined && !(await ctx.mailReady())) throw new ConflictError('Mail isn’t set up here, so a link can’t reach them. Ask whoever runs the server to set up mail.', 'CONFLICT', { reason: 'MAIL_OFF' });
  const { start, zone } = await startAndZone(deps, ctx, target.row);
  const expiresAt = bySlip ? slipExpiry(at, start, zone) : at + INVITE_TOKEN_TTL_MS;
  const users = usersRepo(deps.meta);
  let link: MintedInvite;
  let emailSent = false;
  if (user.status === 'invited') {
    link = await mintInvite(deps.meta, user.id, at, { expiresAt, short: bySlip });
    await personLinksRepo(deps.meta).open({ installId: ctx.door.install.row.id, tableRef: ctx.person.table.id, rowKey: target.rowKey, userId: user.id, resetId: link.resetId, createdBy: ctx.actorId }, at);
    if (!bySlip) emailSent = await ctx.mailInvite(user, link);
    if (bySlip) await users.stampCredentialIssued(user.id, ctx.actorId, at);
  } else {
    link = await mintIssued(deps.meta, user.id, at, expiresAt, { short: bySlip });
    // Whoever is signed in as them now is signed out: the next person in is whoever holds this link.
    await sessionsRepo(deps.meta).revokeAllForUser(user.id, at);
    ctx.closeConnections(user.id);
    await users.stampCredentialIssued(user.id, ctx.actorId, at);
    if (!bySlip) emailSent = await ctx.mailIssued(user, link);
  }
  // Only a slip is ever in the reply: a link that could not be mailed stays unheld, and is not HR's to pass on.
  const handed = bySlip;
  await ctx.audit({ category: 'rbac', action: 'user.signin_link.issue', changes: { after: { userId: user.id, via: 'people-door', table: ctx.person.table.id, row: target.rowKey, expiresAt, handed } } });
  return { emailSent, ...(handed ? { slip: { token: link.token, short: link.short, expiresAt } } : {}) };
}

// --- when access ends ----------------------------------------------------------

export interface AccessEndInput {
  door: PeopleDoor;
  person: PersonTable;
  /** Who is setting it; their own account is never theirs to end. Null for a run of the app's own. */
  actorId: string | null;
  rowKey: string;
  /** The person's last day, `yyyy-mm-dd`, where they are. Null takes the date away. */
  lastDay: string | null;
}

/**
 * The moment this person's access ends: the end of their last day in their own
 * time zone, a UTC instant. Asked again when the day or their location changes.
 *
 * Never for an account holding a console role or another install's role: a
 * date must not be a way for an app to lock out whoever runs the server. Those
 * stay with `users.manage`.
 */
export async function setAccessEnd(deps: PeopleDeps, input: AccessEndInput, at: number = Date.now()): Promise<{ userId: string | null; accessEndsAt: number | null }> {
  const { door, person, actorId, rowKey, lastDay } = input;
  const row = await readPerson(person, null, rowKey);
  if (row === null) throw new NotFoundError('That person is not here.');
  const key = rowKeyOf(person.table, row);
  const link = await personLinksRepo(deps.meta).findForRow({ installId: door.install.row.id, tableRef: person.table.id, rowKey: key });
  const userId = accountOfRow(door, row, link ?? undefined);
  if (userId === null) return { userId: null, accessEndsAt: null };
  const refuse = (reason: string): ConflictError => new ConflictError('Ask whoever manages users to end this account.', 'CONFLICT', { reason });
  if (userId === actorId) throw refuse('OWN_ACCOUNT');
  const held = await rolesRepo(deps.meta).rolesForUser(userId);
  if (held.some((role) => role.manifestId !== door.install.row.id)) throw refuse('NOT_THIS_APPS_ACCOUNT');
  let accessEndsAt: number | null = null;
  if (lastDay !== null) {
    const day = calendarDay(lastDay);
    if (day === null) throw new ConflictError('That is not a date.', 'CONFLICT', { reason: 'NOT_A_DAY' });
    const { zone } = await startAndZone(deps, { door, person }, row);
    accessEndsAt = endOfDayIn(day, zone);
  }
  await usersRepo(deps.meta).setAccessEnd(userId, accessEndsAt, at);
  await auditRepo(deps.meta).append(
    { category: 'rbac', action: 'user.access_end.set', changes: { after: { userId, accessEndsAt, by: actorId, table: person.table.id, row: key } }, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null },
    at,
  );
  return { userId, accessEndsAt };
}
