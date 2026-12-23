// SPDX-License-Identifier: MIT
/**
 * WHAT A PERSON TYPED WHILE THEY REHEARSED, told from what the rehearsal made.
 *
 * A rehearsal (`payments/rehearsal.ts`) enters rows in the app's list of
 * sample rows, and "Remove sample data" takes the list. A record typed on a
 * staff screen in those hours may as well be a real one: an order rung up for
 * a customer at the counter, or, in lists kept by an earlier version, a
 * location, a price, the app's own settings. Such a row is the owner's, and
 * the removal treats it as one they changed: named, and kept unless they say
 * otherwise. It is the rehearsal's only when that can be seen: a test payment
 * was taken on it, or it names a row the rehearsal made that goes. What
 * Adminium made out of such a row (a fee for a booking they typed) stays with
 * it, and goes with it.
 *
 * A person is not a payment. Somebody who tried the checkout is a row the
 * rehearsal made, and the owner goes on to use it: their own entry in the
 * team names it, a decision, a note. Such a row is theirs and stays, with the
 * person it names. The other way round, what a real account wrote on the
 * customer side in those hours (a post, a message) is that account's, unless
 * it is part of what was tried: something that can be paid, a membership, a
 * place booked, or a row one of these names or is named by.
 */
import { auditEntityKeyOf, membershipsRepo, payableProfilesRepo, paymentAttemptsRepo, type MetaDb } from '@adminium/meta';

import type { EffectiveModel } from '../connections/effective-schema.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rehearsalRowsAmong } from '../payments/rehearsal-state.js';
import { peopleTablesOf } from '../people/tables-of.js';

/** A row on a sample list, as it stands now. */
export interface ListedRow {
  seq: number;
  table: ResolvedTable;
  pk: Row;
  row: Row;
}

/** What a rehearsal left on a list, by place in the list. */
export interface RehearsedRows {
  /** The owner's, or a real account's: nothing shows them to be the rehearsal's. */
  typed: ReadonlySet<number>;
  /** The rehearsal's own. */
  tried: ReadonlySet<number>;
}

/** Which of a list's rows a rehearsal left there, and which of those are somebody's own work. */
export async function typedWhileRehearsing(meta: MetaDb, connectionId: string, model: EffectiveModel, rows: readonly ListedRow[]): Promise<RehearsedRows> {
  const noted = await rehearsalRowsAmong(meta, connectionId, rows.map(({ table, pk }) => ({ table: table.id, pk })));
  if (noted.size === 0) return { typed: new Set(), tried: new Set() };
  const people = new Set((await peopleTablesOf(meta).all(connectionId, model)).map((one) => one.table));
  const payables = new Set((await payableProfilesRepo(meta).list(connectionId)).map((profile) => profile.tableName));
  /** Tried whoever made it: it can be paid, is held, or takes a place. */
  const isTrial = ({ table }: ListedRow): boolean => payables.has(table.id) || table.table.membership !== undefined || table.table.book !== undefined;
  const typed = new Map<number, ListedRow>();
  /** The rehearsal's rows, as `<table id>\u0000<key>`: those that go, once the typed ones are taken out. */
  const rehearsed = new Map<string, ListedRow>();
  const nameOf = ({ table, pk }: ListedRow): string => `${table.id}\u0000${String(pk[table.primaryKey[0]!])}`;
  const linksOf = ({ table, row }: ListedRow) =>
    table.table.columns.flatMap(({ name, references }) => (references === null || row[name] == null ? [] : [{ person: people.has(references.tableId), to: `${references.tableId}\u0000${String(row[name])}` }]));
  const madeOf = new Map<number, readonly string[]>();
  for (const [index, { made, from }] of noted) {
    const one = rows[index]!;
    madeOf.set(one.seq, from.map(([table, key]) => `${table}\u0000${key}`));
    if ((made === 'staff' || (made === null && !(await madeByADoor(meta, connectionId, one)))) && !(await paidInTest(meta, connectionId, one))) typed.set(one.seq, one);
    else rehearsed.set(nameOf(one), one);
  }
  // Written by an account the rehearsal did not make.
  const accounts = new Set<number>();
  for (const one of rehearsed.values()) {
    if (isTrial(one) || !linksOf(one).some(({ person, to }) => person && !rehearsed.has(to))) continue;
    // Only what somebody sent in: a message to them, or a fee, is Adminium's, and goes with what it is about.
    if (!(await loggedCreates(meta, connectionId, one)).some(({ action }) => action === 'public.record.create')) continue;
    accounts.add(one.seq);
    typed.set(one.seq, one);
  }
  for (const seq of accounts) rehearsed.delete(nameOf(typed.get(seq)!));
  // A line on an order that goes, goes with it; and what names that line, in turn. So does the address a customer gave for it:
  // named by the thing tried itself. A message queued about a real account's post, or an answer to it, names it and takes nothing along.
  for (let found = true; found; ) {
    found = false;
    const named = new Set([...rehearsed.values()].filter(isTrial).flatMap((one) => linksOf(one).map(({ to }) => to)));
    for (const [seq, one] of typed) {
      const names = linksOf(one).some(({ person, to }) => !person && rehearsed.has(to));
      const part = names || (madeOf.get(seq) ?? []).some((parent) => rehearsed.has(parent)) || (accounts.has(seq) && named.has(nameOf(one)));
      if (!part) continue;
      typed.delete(seq);
      rehearsed.set(nameOf(one), one);
      found = true;
    }
  }
  return { typed: new Set(typed.keys()), tried: new Set([...rehearsed.values()].map(({ seq }) => seq)) };
}

/**
 * How a row noted by an earlier version is told, which kept no word on who
 * wrote it: the activity log names a person for a row typed on a staff screen,
 * and the door for one a customer screen made. A test membership's own row is
 * not logged; Adminium's record of it says so. Where nothing tells, it is
 * taken for the owner's, and stays.
 */
async function madeByADoor(meta: MetaDb, connectionId: string, { table, pk }: ListedRow): Promise<boolean> {
  const logged = await loggedCreates(meta, connectionId, { table, pk });
  if (logged.length > 0) return logged.every((entry) => entry.actorKind !== 'user');
  const { entityId } = auditEntityKeyOf({ table: table.id, pk });
  const repo = membershipsRepo(meta);
  for (const { appKey, membersTable } of (await repo.settingsOfConnection(connectionId)).filter((one) => one.membersTable === table.id)) {
    const held = (await repo.forMembers({ connectionId, appKey, membersTable }, [entityId])).get(entityId) ?? [];
    if (held.length > 0) return held.every((membership) => membership.mode === 'test');
  }
  return false;
}

/** What the activity log has of a row being made: by a person on a staff screen, or at a customer screen's door. */
async function loggedCreates(meta: MetaDb, connectionId: string, { table, pk }: Pick<ListedRow, 'table' | 'pk'>): Promise<{ action: string; actorKind: string }[]> {
  const { entityTable, entityId } = auditEntityKeyOf({ table: table.id, pk });
  return await meta.db
    .selectFrom('adminium_audit_log')
    .select(['action', 'actorKind'])
    .where('entityTable', '=', entityTable)
    .where('entityId', '=', entityId)
    .where('connectionId', '=', connectionId)
    .where('action', 'in', ['record.create', 'public.record.create'])
    .execute();
}

/** Whether test money was taken for this row, and no real money ever was. */
async function paidInTest(meta: MetaDb, connectionId: string, { table, pk }: ListedRow): Promise<boolean> {
  if (table.primaryKey.length !== 1) return false;
  const attempts = await paymentAttemptsRepo(meta).forPayable({ kind: 'profile', connectionId, tableName: table.id, rowKey: String(pk[table.primaryKey[0]!]) }, 200);
  const taken = attempts.filter((attempt) => attempt.takenAmount !== null);
  return taken.length > 0 && taken.every((attempt) => attempt.mode === 'test');
}
