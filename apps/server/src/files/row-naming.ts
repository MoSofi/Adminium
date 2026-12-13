// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONE ROW THAT NAMES A FILE in a column that holds files, read from the
 * owner's own database: what a recovery pass asks of a file a write held and
 * then stopped before it could make the file its row's (a guest's upload,
 * `public-uploads/columns.ts`; a received mail's, `email/inbound/
 * attachments`). Null when the table or its file column is gone, or when no
 * row, or more than one, names it: then nothing is the file's. A read that
 * fails throws, and is asked again on the next pass.
 */
import type { RecordRef } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import { fileIdsIn } from './column-values.js';

export interface RowNamingDeps {
  /** The owner's database. */
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase>; dialect: string }>;
  /** The schema view of a connection. */
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
}

/** Where a file was held for: the connection, the table by id, the column. */
export interface RowNamingAt {
  connectionId: string;
  table: string;
  column: string;
}

/** A file's record: its table, its key, and the label the files store keeps. */
export function recordOf(connectionId: string, table: ResolvedTable, record: Row): RecordRef {
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, record[column]]));
  return { connectionId, table: table.id, pk, label: pkLabel(table, pk) };
}

/** The record of the one row whose `at.column` names `fileId`, or null. */
export function rowNamingFile(deps: RowNamingDeps): (at: RowNamingAt, fileId: string) => Promise<RecordRef | null> {
  return async (at, fileId) => {
    const view = await deps.viewFor(at.connectionId);
    let table: ResolvedTable | null = null;
    try {
      table = view?.table(at.table) ?? null;
    } catch {
      table = null;
    }
    const rule = table?.columns.get(at.column)?.file;
    if (table === null || rule === undefined) return null;
    // By the file id in the column: the value itself for one file, inside the list for many.
    const { db, dialect } = await deps.data(at.connectionId);
    const ref = db.dynamic.ref(at.column);
    const asText = dialect === 'mysql' ? sql`cast(${ref} as char)` : sql`cast(${ref} as text)`;
    const rows = (await db
      .selectFrom(table.id)
      .selectAll()
      .where(rule.maxCount === undefined ? sql<boolean>`${ref} = ${fileId}` : sql<boolean>`${asText} like ${`%"${fileId}"%`}`)
      .limit(2)
      .execute()) as Row[];
    const mine = rows.filter((record) => fileIdsIn(record[at.column]).includes(fileId));
    return mine.length === 1 ? recordOf(at.connectionId, table, mine[0]!) : null;
  };
}
