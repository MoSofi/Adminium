// SPDX-License-Identifier: MIT
/** A row another one links, read by its key: on its own, so that a document can read its customer without the outbox's other parts. */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';

/** One row by its single-column key. */
export async function rowOf(db: Kysely<SourceDatabase>, view: SnapshotView, tableId: string | undefined, id: unknown): Promise<Row | null> {
  if (tableId === undefined || id === null || id === undefined) return null;
  const key = view.table(tableId).primaryKey[0];
  if (key === undefined) return null;
  return ((await db.selectFrom(tableId as never).selectAll().where(key as never, '=', id as never).executeTakeFirst()) as Row | undefined) ?? null;
}
