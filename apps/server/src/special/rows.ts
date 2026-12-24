// SPDX-License-Identifier: MIT
/**
 * ROWS OF A SPECIAL TABLE, MADE AND TAKEN AWAY by Adminium's own doors.
 *
 * Neither passes the write service: no before/after image reaches the audit
 * log, no event is raised (so no rule, mail, hook, live frame or bin hears of
 * the row), and nothing can be undone. A removal takes the row's files FIRST
 * — their bytes, then their entries — and the row after them: a file that
 * cannot be removed now keeps its row, so the next run finds both.
 *
 * What a database says when it refuses one of these statements may quote the
 * row, so it is never passed on: {@link onSpecialRows} answers with an error that
 * names the table alone.
 */
import { randomUUID } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';
import { sql, SqliteAdapter, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { bindWriteValue } from '../crud/write-values.js';
import { isWriteConflict } from '../crud/db-errors.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import { AppError, ConflictError } from '../errors.js';
import { fileIdsIn } from '../files/column-values.js';
import type { FileStore } from '../files/store.js';
import { again } from '../privacy/again.js';

type Db = Kysely<SourceDatabase>;

/** Runs a statement on a special table; what the database says of a refusal stays here. */
export async function onSpecialRows<T>(table: Pick<ResolvedTable, 'name'>, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AppError) throw error;
    // Two at once: the database let one through.
    if (isUniqueViolation(error) || isWriteConflict(error)) throw new ConflictError('It changed while you were changing it; look again.', 'WRITE_CONFLICT', { retry: true });
    throw new AppError(500, 'INTERNAL', `A row of ${table.name} could not be written or read.`, {});
  }
}

/**
 * SQLITE KEEPS WHAT IT DELETES in the free pages of its file, and the page as
 * it was in the journal beside it, until something else is written there. So
 * a removal from a special table is told to write zeros over it, and the
 * journal is folded into the file once the removal stands. Best effort: a
 * reader at work puts the second off to the next removal. PostgreSQL and
 * MySQL tidy up in their own time, which the docs say.
 */
export async function wipedForGood<T>(db: Db, run: () => Promise<T>): Promise<T> {
  const sqlite = db.getExecutor().adapter instanceof SqliteAdapter;
  if (sqlite) await sql`pragma secure_delete = on`.execute(db);
  const out = await run();
  if (sqlite) await sql`pragma wal_checkpoint(truncate)`.execute(db).catch(() => undefined);
  return out;
}

const MINTED: ReadonlySet<string> = new Set(['uuid', 'text', 'varchar']);

/** One new row, its key made here where the database does not count it. Answers nothing: the caller finds it by what it wrote. */
export async function insertSpecial(db: Db, dialect: Dialect, table: ResolvedTable, values: Row): Promise<void> {
  const key = table.primaryKey[0];
  const minted = key !== undefined && values[key] === undefined && MINTED.has(table.columns.get(key)?.logicalType ?? '') ? { [key]: randomUUID() } : {};
  const row: Row = {};
  for (const [name, value] of Object.entries({ ...minted, ...values })) {
    const column = table.columns.get(name);
    if (column === undefined) continue;
    const bound = typeof value === 'object' && value !== null && !(value instanceof Date) ? JSON.stringify(value) : value;
    row[name] = bound === undefined ? null : bindWriteValue(column, bound, dialect);
  }
  await onSpecialRows(table, () => db.insertInto(table.id as never).values(row as never).execute());
}

export interface SpecialFilesDeps {
  meta: MetaDb;
  storage: Pick<FileStore, 'remove'>;
  log?: { warn: (fields: Record<string, unknown>, message: string) => void } | undefined;
}

/** The files a row holds: in its file columns, and any attached to it beside them. */
async function filesOfRow(deps: SpecialFilesDeps, connectionId: string, table: ResolvedTable, row: Row): Promise<StoredFile[]> {
  const files = filesRepo(deps.meta);
  const label = pkLabel(table, Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])));
  const out = new Map<string, StoredFile>();
  for (const file of await files.listByEntity({ connectionId, table: table.id, recordId: label }, null)) out.set(file.id, file);
  for (const column of table.columns.values()) {
    if (column.file === undefined) continue;
    for (const id of fileIdsIn(row[column.name])) {
      const file = await files.findById(id);
      if (file !== null) out.set(file.id, file);
    }
  }
  return [...out.values()];
}

/**
 * Removes rows for good, each with its files. Answers how many went; a row
 * whose file would not go stays, is logged by its table and never by what it
 * holds, and is taken by the next run.
 */
export async function removeSpecialRows(deps: SpecialFilesDeps, at: { connectionId: string; table: ResolvedTable; db: Db }, rows: readonly Row[]): Promise<number> {
  const files = filesRepo(deps.meta);
  let gone = 0;
  for (const row of rows) {
    try {
      for (const file of await filesOfRow(deps, at.connectionId, at.table, row)) {
        await deps.storage.remove(file);
        await files.purge(file.id);
      }
    } catch (error) {
      deps.log?.warn({ err: { message: error instanceof Error ? error.name : 'error' }, table: at.table.id }, 'special: a file could not be removed; its row stays until it can');
      continue;
    }
    let query = at.db.deleteFrom(at.table.id as never);
    for (const column of at.table.primaryKey) query = query.where(sql.ref(column), '=', row[column] as never);
    const result = await wipedForGood(at.db, () => onSpecialRows(at.table, () => again(() => query.executeTakeFirst(), at.db)));
    gone += Number(result.numDeletedRows) > 0 ? 1 : 0;
  }
  return gone;
}

/** The rows of a table where one column holds a value: as many as there are, in pages of the caller's asking. */
export async function specialRowsWhere(db: Db, table: ResolvedTable, column: string, value: unknown, limit = 500): Promise<Row[]> {
  return onSpecialRows(table, async () => (await db.selectFrom(table.id as never).selectAll().where(sql.ref(column), '=', value as never).limit(limit).execute()) as Row[]);
}
