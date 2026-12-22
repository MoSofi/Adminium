// SPDX-License-Identifier: MIT
/**
 * A TURN TAKEN IN A REHEARSAL. Somebody rehearsing the app's checkout books
 * with a test membership at the door, and what they book is a sample row. On
 * the waiting list it is the same: their row is a sample row noted as their
 * rehearsal's, so when a place frees, hours after the rehearsal is over, the
 * list books them with the test membership they were told it would, and that
 * booking is a sample row of theirs too. Nobody else's test membership pays.
 */
import type { MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import { listRuleMadeRow, sampleListsNaming, unlistRow, type SampleList } from '../apps/sample-ledger.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { forgetRehearsalRow, noteRehearsalRow, rehearsalRowMaker } from '../payments/rehearsal-state.js';
import type { BookAt } from './at.js';

type Db = Kysely<SourceDatabase>;
type Where = Pick<BookAt, 'connectionId' | 'dialect'>;

/** Whose rehearsal a row was made in, and the sample lists it is in. */
export interface Rehearsed {
  by: string;
  lists: readonly SampleList[];
}

export const keyOf = (table: ResolvedTable, row: Row): Row => Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));

/** Null: the row is a real one. */
export async function rehearsedRow(meta: MetaDb, at: Where, db: Db, table: ResolvedTable, row: Row): Promise<Rehearsed | null> {
  const by = await rehearsalRowMaker(meta, at.connectionId, table.id, keyOf(table, row));
  if (by === null) return null;
  const lists = await sampleListsNaming(meta, db, at.connectionId, table, keyOf(table, row));
  return lists.length === 0 ? null : { by, lists };
}

/** What the list booked for such a turn, entered beside it before anybody is told: the mail goes to whoever rehearsed. */
export async function enterRehearsed(meta: MetaDb, at: Where, db: Db, of: Rehearsed, rows: readonly { table: ResolvedTable; row: Row }[]): Promise<void> {
  const now = Date.now();
  for (const { table, row } of rows) {
    await listRuleMadeRow(meta, { connectionId: at.connectionId, db, dialect: at.dialect, table }, keyOf(table, row), of.lists, now);
    await noteRehearsalRow(meta, at.connectionId, table.id, keyOf(table, row), of.by, now);
  }
}

/** The turn is taken again for real: it is nobody's rehearsal any more, and no sample row "Remove sample data" would take. */
export async function forgetRehearsed(meta: MetaDb, at: Where, db: Db, table: ResolvedTable, row: Row): Promise<void> {
  if ((await rehearsalRowMaker(meta, at.connectionId, table.id, keyOf(table, row))) === null) return;
  await unlistRow(meta, { connectionId: at.connectionId, db, table }, keyOf(table, row));
  await forgetRehearsalRow(meta, at.connectionId, table.id, keyOf(table, row));
}
