// SPDX-License-Identifier: MIT
/**
 * Wave 0288 — the rows of an add-on that more than one row of an app is on.
 *
 * An add-on may put a second order into a stop it already has. The stop keeps
 * the receipt of the order that made it, and `adminium_shared_rows` keeps the
 * others: what the stop holds of people goes when the last of them is gone
 * (`retention/left-behind.ts` in the server). `id` is one row and one source
 * by its digest, `row_id` the row alone.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const shared = metaTable('shared_rows');
  await db.schema
    .createTable(shared)
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    .addColumn('row_id', c.str(64), (col) => col.notNull())
    .addColumn('source_table', c.str(255), (col) => col.notNull())
    .addColumn('source_key', c.str(255), (col) => col.notNull())
    .addColumn('handed_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_shared_rows_row', shared, ['row_id']);
}
