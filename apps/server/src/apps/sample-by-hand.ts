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
 */
import { auditEntityKeyOf, membershipsRepo, paymentAttemptsRepo, type MetaDb } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rehearsalRowsAmong } from '../payments/rehearsal-state.js';

/** A row on a sample list, as it stands now. */
export interface ListedRow {
  seq: number;
  table: ResolvedTable;
  pk: Row;
  row: Row;
}

/** The rows, by their place in the list, that a person typed and nothing shows to be a rehearsal's. */
export async function typedWhileRehearsing(meta: MetaDb, connectionId: string, rows: readonly ListedRow[]): Promise<Set<number>> {
  const noted = await rehearsalRowsAmong(meta, connectionId, rows.map(({ table, pk }) => ({ table: table.id, pk })));
  const typed = new Map<number, ListedRow>();
  /** The rehearsal's rows, as `<table id>\u0000<key>`: those that go, once the typed ones are taken out. */
  const rehearsed = new Set<string>();
  const nameOf = ({ table, pk }: ListedRow): string => `${table.id}\u0000${String(pk[table.primaryKey[0]!])}`;
  const madeOf = new Map<number, readonly string[]>();
  for (const [index, { made, from }] of noted) {
    const one = rows[index]!;
    madeOf.set(one.seq, from.map(([table, key]) => `${table}\u0000${key}`));
    if ((made === 'staff' || (made === null && !(await madeByADoor(meta, connectionId, one)))) && !(await paidInTest(meta, connectionId, one))) typed.set(one.seq, one);
    else rehearsed.add(nameOf(one));
  }
  // A line on an order that goes, goes with it; and what names that line, in turn.
  for (let found = true; found; ) {
    found = false;
    for (const [seq, one] of typed) {
      const names = one.table.table.columns.some((column) => column.references !== null && one.row[column.name] != null && rehearsed.has(`${column.references.tableId}\u0000${String(one.row[column.name])}`));
      if (!names && !(madeOf.get(seq) ?? []).some((parent) => rehearsed.has(parent))) continue;
      typed.delete(seq);
      rehearsed.add(nameOf(one));
      found = true;
    }
  }
  return new Set(typed.keys());
}

/**
 * How a row noted by an earlier version is told, which kept no word on who
 * wrote it: the activity log names a person for a row typed on a staff screen,
 * and the door for one a customer screen made. A test membership's own row is
 * not logged; Adminium's record of it says so. Where nothing tells, it is
 * taken for the owner's, and stays.
 */
async function madeByADoor(meta: MetaDb, connectionId: string, { table, pk }: ListedRow): Promise<boolean> {
  const { entityTable, entityId } = auditEntityKeyOf({ table: table.id, pk });
  const logged = await meta.db
    .selectFrom('adminium_audit_log')
    .select('actorKind')
    .where('entityTable', '=', entityTable)
    .where('entityId', '=', entityId)
    .where('connectionId', '=', connectionId)
    .where('action', 'in', ['record.create', 'public.record.create'])
    .execute();
  if (logged.length > 0) return logged.every((entry) => entry.actorKind !== 'user');
  const repo = membershipsRepo(meta);
  for (const { appKey, membersTable } of (await repo.settingsOfConnection(connectionId)).filter((one) => one.membersTable === table.id)) {
    const held = (await repo.forMembers({ connectionId, appKey, membersTable }, [entityId])).get(entityId) ?? [];
    if (held.length > 0) return held.every((membership) => membership.mode === 'test');
  }
  return false;
}

/** Whether test money was taken for this row, and no real money ever was. */
async function paidInTest(meta: MetaDb, connectionId: string, { table, pk }: ListedRow): Promise<boolean> {
  if (table.primaryKey.length !== 1) return false;
  const attempts = await paymentAttemptsRepo(meta).forPayable({ kind: 'profile', connectionId, tableName: table.id, rowKey: String(pk[table.primaryKey[0]!]) }, 200);
  const taken = attempts.filter((attempt) => attempt.takenAmount !== null);
  return taken.length > 0 && taken.every((attempt) => attempt.mode === 'test');
}
