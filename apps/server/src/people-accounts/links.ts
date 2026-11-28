// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHICH ACCOUNT IS WHICH PERSON'S ROW.
 *
 * The account is in the meta store and the row in the app's own database, so
 * no transaction holds both. `adminium_person_links` carries the intent: the
 * row's identity column is written through the write path as the system, so
 * whatever copies it follows, and `linked_at` is set only once it has landed.
 * A write that failed leaves it empty, and the person's next sign-in tries
 * again. Nothing here ever fails a sign-in.
 */
import { auditRepo, isNoMailbox, manifestsRepo, personLinksRepo, rolesRepo, usersRepo, type PersonLink, type User } from '@adminium/meta';

import { sql, type Kysely } from 'kysely';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { hashToken } from '../auth/sessions.js';
import { fetchByPk } from '../crud/records.js';
import type { createWriteService } from '../crud/write-service.js';
import { AppError, ConflictError } from '../errors.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { holdsOtherRoles, peopleDoorOf, type PeopleDoor } from './guard.js';
import { personTableOf, roleForRow, type PeopleDeps, type PersonTable } from './service.js';

export interface LinkDeps extends PeopleDeps {
  writes: Pick<ReturnType<typeof createWriteService>, 'update'>;
  log: { warn(fields: object, message: string): void };
  /**
   * S15h: rows the app keeps for this person that were written before they had
   * an account. The leave core owns those tables and this call (`leave/rows.ts`).
   * It takes a named lock, so it is never called inside a transaction. A throw
   * leaves the link open, so the next sign-in repeats it.
   */
  relinkPersonRows?: ((connectionId: string, employeeId: unknown, userId: string, peopleTable: string) => Promise<void>) | undefined;
}

const SYSTEM = { kind: 'system' as const, id: null, label: 'Adminium' };

/** The door and table a link stands on; null once its app or table has gone. */
async function placeOf(deps: LinkDeps, link: PersonLink): Promise<{ door: PeopleDoor; person: PersonTable; pk: Row } | null> {
  const install = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).findById(link.installId);
  if (install === null) return null;
  const door = peopleDoorOf(install);
  if (door === null) return null;
  const person = await personTableOf(deps, door);
  if (person === null || person.table.id !== link.tableRef) return null;
  const pk = pkOfRowKey(person.table, link.rowKey);
  return pk === null ? null : { door, person, pk };
}

const writeIdentity = (deps: LinkDeps, place: { door: PeopleDoor; person: PersonTable; pk: Row }, value: string | null) =>
  deps.writes.update({
    target: { connectionId: place.person.connectionId, view: place.person.view, table: place.person.table, db: place.person.db, dialect: place.person.dialect },
    pk: place.pk,
    values: { [place.door.block.identity]: value },
    context: { origin: 'action', hops: 0, actor: SYSTEM, request: null },
    skipIfNone: true,
    // The link's own audit entry says it; nothing about a person's account is told to a rule or a mail.
    announce: async () => {},
  });

/** Puts the account on its row. False, with the link left open, when it could not. */
async function settleOne(deps: LinkDeps, link: PersonLink, userId: string, at: number): Promise<boolean> {
  const place = await placeOf(deps, link);
  if (place === null) return false;
  const row = await fetchByPk(place.person.db, place.person.table, place.pk);
  if (row === undefined) return false;
  const held = row[place.door.block.identity];
  if (held !== null && held !== undefined && held !== '' && String(held) !== userId) {
    deps.log.warn({ linkId: link.id }, 'a person link was not settled: its row holds another account');
    return false;
  }
  if (String(held ?? '') !== userId) await writeIdentity(deps, place, userId);
  await deps.relinkPersonRows?.(place.person.connectionId, place.pk[place.person.table.primaryKey[0]!], userId, place.person.table.id);
  const marked = await personLinksRepo(deps.meta).markLinked(link.id, at);
  if (marked) {
    await auditRepo(deps.meta).append(
      { category: 'rbac', action: 'user.person_link', changes: { after: { userId, installId: link.installId, table: link.tableRef, row: link.rowKey } }, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null },
      at,
    );
  }
  return marked;
}

/** Settles every open link of this account. Never throws: a sign-in does not depend on it. */
export async function settlePersonLinks(deps: LinkDeps, userId: string, at: number = Date.now()): Promise<number> {
  let settled = 0;
  try {
    const open = await personLinksRepo(deps.meta).unsettledForUser(userId);
    if (open.length === 0) return 0;
    const user = await usersRepo(deps.meta).findById(userId);
    if (user?.status !== 'active') return 0;
    for (const link of open) {
      try {
        if (await settleOne(deps, link, userId, at)) settled += 1;
      } catch (error) {
        deps.log.warn({ err: error, linkId: link.id }, 'a person link could not be settled; the next sign-in tries again');
      }
    }
  } catch (error) {
    deps.log.warn({ err: error, userId }, 'person links could not be read at sign-in');
  }
  return settled;
}

/**
 * The signed-in holder says this row is theirs. Another account's token answers
 * exactly as a dead one does and is not spent. The role is given here, because
 * nothing was given when they were only asked.
 */
export async function confirmPersonLink(deps: LinkDeps, user: User, token: string, at: number = Date.now()): Promise<{ row: string }> {
  const dead = () => new AppError(410, 'CONFLICT', 'This link is no longer valid.');
  const tokenHash = hashToken(token);
  const links = personLinksRepo(deps.meta);
  const link = await links.findByConfirmHash(tokenHash, at);
  if (link === null || link.userId !== user.id) throw dead();
  const place = await placeOf(deps, link);
  if (place === null) throw dead();
  const row = await fetchByPk(place.person.db, place.person.table, place.pk);
  if (row === undefined) throw dead();
  const held = row[place.door.block.identity];
  if (held !== null && held !== undefined && held !== '' && String(held) !== user.id) throw dead();
  const roles = rolesRepo(deps.meta);
  // Asked before the account held a console role or another app's: it is not this door's to link now either.
  if (holdsOtherRoles(await roles.rolesForUser(user.id), place.door)) throw dead();
  const role = await roleForRow(deps, place.door, place.person, row, at);
  if (!(await links.spendConfirm(link.id, tokenHash))) throw dead();
  if (!(await roles.rolesForUser(user.id)).some((one) => one.id === role.id)) await roles.assignToUser(user.id, role.id, link.createdBy, at);
  await settlePersonLinks(deps, user.id, at);
  return { row: link.rowKey };
}

/** The leaving run's step: the row no longer names them, and the link is over. Throws so the next run tries again. */
export async function endPersonLinks(deps: LinkDeps, user: User, at: number): Promise<void> {
  const links = personLinksRepo(deps.meta);
  for (const link of await links.liveForUser(user.id)) {
    const place = await placeOf(deps, link);
    if (place !== null) {
      const row = await fetchByPk(place.person.db, place.person.table, place.pk);
      if (row !== undefined && String(row[place.door.block.identity] ?? '') === user.id) await writeIdentity(deps, place, null);
    }
    await links.end(link.id, at);
  }
  // A row can name them with no link behind it (one put there before links existed): the door counts it as theirs, so this does too.
  const installs = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
  for (const install of installs) {
    const door = peopleDoorOf(install);
    if (door === null) continue;
    const person = await personTableOf(deps, door);
    if (person === null) continue;
    const source = person.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
    const named = await source.selectFrom(person.table.id).selectAll().where(sql.ref(door.block.identity), '=', user.id).execute();
    for (const row of named) {
      const rowKey = rowKeyOf(person.table, row as Row);
      const pk = pkOfRowKey(person.table, rowKey);
      if (pk === null) continue;
      // The row keeps who it was as an ended link, so the door says their access ended and Bring back can name them.
      const opened = await links.open({ installId: install.row.id, tableRef: person.table.id, rowKey, userId: user.id }, at);
      await writeIdentity(deps, { door, person, pk }, null);
      if (opened.ok) await links.end(opened.link.id, at);
    }
  }
}

/** What claiming a row also needs: making one. */
export interface ClaimDeps extends LinkDeps {
  writes: Pick<ReturnType<typeof createWriteService>, 'update' | 'create'>;
  /** The row made, told to its table's create rules once written, as a row made at the desk is. */
  rules?: ((made: { connectionId: string; table: ResolvedTable; row: Row }) => Promise<void>) | undefined;
}

const NAME_COLUMNS = ['full_name', 'display_name', 'name'];

/**
 * THE OWNER'S OWN ROW. Whoever set the app up is a person in it too, and nobody
 * invited them. Only a signed-in Super Admin (the route asks) with no row yet.
 *
 * It never takes a row key, or HR could claim an unlinked colleague. It makes a
 * new row, or takes the one row whose address is the claimant's own and that
 * nobody holds.
 */
export async function claimOwnRow(deps: ClaimDeps, door: PeopleDoor, person: PersonTable, user: User, name: string | undefined, at: number = Date.now()): Promise<{ row: string }> {
  const { identity, address } = door.block;
  const source = person.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const links = personLinksRepo(deps.meta);
  const already = (): ConflictError => new ConflictError('You already have a row here.', 'CONFLICT', { reason: 'ALREADY_LINKED' });
  if ((await source.selectFrom(person.table.id).select(sql.ref(identity).as('who')).where(sql.ref(identity), '=', user.id).limit(1).executeTakeFirst()) !== undefined) throw already();
  if ((await links.liveForUser(user.id)).some((link) => link.installId === door.install.row.id && link.tableRef === person.table.id)) throw already();

  let rowKey: string | null = null;
  if (address !== undefined && !isNoMailbox(user.email)) {
    const mine = await source
      .selectFrom(person.table.id)
      .selectAll()
      .where(sql`lower(${sql.ref(address)})`, '=', user.email)
      .where(sql.ref(identity), 'is', null)
      .limit(2)
      .execute();
    if (mine.length > 1) throw new ConflictError('More than one row has your address. Ask whoever keeps the records to remove the extra one.', 'CONFLICT', { reason: 'ROW_AMBIGUOUS' });
    if (mine[0] !== undefined) rowKey = rowKeyOf(person.table, mine[0] as Row);
  }
  if (rowKey === null) {
    const nameColumn = NAME_COLUMNS.find((column) => person.table.columns.has(column));
    const made = await deps.writes.create({
      target: { connectionId: person.connectionId, view: person.view, table: person.table, db: person.db, dialect: person.dialect },
      values: {
        [identity]: user.id,
        ...(address === undefined || isNoMailbox(user.email) ? {} : { [address]: user.email }),
        ...(nameColumn === undefined ? {} : { [nameColumn]: (name ?? user.name).trim().slice(0, 200) }),
      },
      context: { origin: 'action', hops: 0, actor: SYSTEM, request: null },
      announce: async (row) => {
        await deps.rules?.({ connectionId: person.connectionId, table: person.table, row });
      },
    });
    rowKey = rowKeyOf(person.table, made as Row);
  }
  const opened = await links.open({ installId: door.install.row.id, tableRef: person.table.id, rowKey, userId: user.id, createdBy: user.id }, at);
  if (!opened.ok) throw new ConflictError('That row has just been linked to somebody else.', 'CONFLICT', { reason: opened.reason });
  await settlePersonLinks(deps, user.id, at);
  return { row: rowKey };
}
