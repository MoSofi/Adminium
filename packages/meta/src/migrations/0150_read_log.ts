// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0150 — the read log: who opened whose record, through which door.
 *
 * It holds keys and never a value: the row's key, the key of the person it is
 * about (`subject_key`), the table, the door and the reader's name at the time.
 * A repeat in one bucket (the UTC day for a list, the UTC hour for anything
 * else) is one row, so a page of 48 or a PDF viewer's range requests do not
 * flood it.
 *
 * Also an index on the overrides' `(op, status)`: resolving a person's
 * permissions now asks for the named tables on every request.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const READ_LOG_LABEL_WIDTH = 255;
export const READ_LOG_KEY_WIDTH = 200;
export const READ_LOG_DOOR_WIDTH = 16;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('read_log');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('at', c.ts, (col) => col.notNull())
    .addColumn('bucket', c.ts, (col) => col.notNull())
    .addColumn('actor_id', c.id, (col) => col.notNull())
    .addColumn('actor_label', c.str(READ_LOG_LABEL_WIDTH), (col) => col.notNull())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('table_ref', c.str(READ_LOG_KEY_WIDTH), (col) => col.notNull())
    .addColumn('row_key', c.str(READ_LOG_KEY_WIDTH), (col) => col.notNull())
    .addColumn('subject_key', c.str(READ_LOG_KEY_WIDTH))
    .addColumn('door', c.str(READ_LOG_DOOR_WIDTH), (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ux_adminium_read_log_once', table, ['bucket', 'actor_id', 'connection_id', 'table_ref', 'row_key', 'door'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_read_log_at', table, ['at', 'id']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_read_log_subject', table, ['connection_id', 'subject_key', 'at']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_read_log_actor', table, ['actor_id', 'at']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_schema_overrides_op_status', metaTable('schema_overrides'), ['op', 'status']);
}
