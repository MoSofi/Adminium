// SPDX-License-Identifier: MIT
/**
 * THE NOTES OF WHO ELSE IS ON A ROW GO WITH THE ROW.
 *
 * Which other sources are on an add-on's row that holds people is kept beside
 * the database (`adminium_shared_rows`), by the row's key. A key can come back
 * (SQLite hands out the highest again, a table made anew starts at one), and
 * the next row of it is somebody else's: so whoever deletes such a row, or
 * drops its table, lets go of the notes as well.
 *
 * Never throws: a note too many only keeps a copy longer, and nothing that
 * deletes waits for it.
 */
import { sharedRowsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';

/** A table's keys read at a time. */
const PAGE = 2000;

type Warn = (fields: Record<string, unknown>, message: string) => void;

/** Whether rows of this table can have a note: an add-on's, made by a posting. */
const mayBeShared = (table: ResolvedTable): boolean => table.columns.has('receipt_id') && table.primaryKey.length === 1;

/** Rows that are gone. */
export async function forgetNotesOf(meta: MetaDb, connectionId: string, rows: readonly { table: ResolvedTable; row: Row }[], warn: Warn): Promise<void> {
  const byTable = new Map<ResolvedTable, string[]>();
  for (const { table, row } of rows) if (mayBeShared(table)) byTable.set(table, [...(byTable.get(table) ?? []), pkLabel(table, row)]);
  for (const [table, keys] of byTable) {
    try {
      await sharedRowsRepo(meta).forget(connectionId, table.id, keys);
    } catch (error) {
      warn({ err: error, connectionId, table: table.id }, 'the notes of who else was on deleted rows could not be let go of');
    }
  }
}

/** The keys of a table's rows, a page at a time. */
export async function* keysOf(db: Kysely<SourceDatabase>, table: ResolvedTable): AsyncGenerator<unknown[]> {
  const pk = sql.ref(table.primaryKey[0]!);
  for (let after: unknown; ; ) {
    let query = db.selectFrom(table.id as never).select(pk.as('key')).where(sql<boolean>`${sql.ref('receipt_id')} is not null`);
    if (after !== undefined) query = query.where(sql<boolean>`${pk} > ${after as never}`);
    const page = ((await query.orderBy(pk).limit(PAGE).execute()) as { key: unknown }[]).map((one) => one.key);
    if (page.length > 0) yield page;
    if (page.length < PAGE) return;
    after = page.at(-1);
  }
}

/** Tables about to be dropped, by their real names: read while their rows are there. */
export async function forgetNotesOnTables(
  deps: { meta: MetaDb; manager: { data(connectionId: string): Promise<{ db: Kysely<SourceDatabase> }> }; viewFor: (connectionId: string) => Promise<SnapshotView | null>; warn: Warn },
  connectionId: string,
  names: readonly string[],
): Promise<void> {
  try {
    const notes = sharedRowsRepo(deps.meta);
    if (!(await notes.any())) return;
    const view = await deps.viewFor(connectionId);
    if (view === null) return;
    const { db } = await deps.manager.data(connectionId);
    for (const { id } of view.model.tables.filter((one) => names.includes(one.name) || names.includes(one.id))) {
      const table = view.table(id);
      if (!mayBeShared(table)) continue;
      for await (const keys of keysOf(db, table)) await notes.forget(connectionId, id, keys.map(String));
    }
  } catch (error) {
    deps.warn({ err: error, connectionId, tables: names }, 'the notes of who else is on the rows of dropped tables could not be let go of');
  }
}
