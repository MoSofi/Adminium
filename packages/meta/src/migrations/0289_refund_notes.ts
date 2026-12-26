// SPDX-License-Identifier: MIT
/**
 * Wave 0289 — a move that gives money back, until its refund is under way.
 *
 * `adminium_refund_notes` holds one row for each record of an app such a move
 * was written for, and has none left once the refund was asked for or marked
 * for a person (`payments/refund-notes.ts` in the server). `id` is the record
 * by its digest, `token` the one move that wrote the row, `amount` what the
 * app worked out goes back, where it says so, `waits_for` the payments still
 * to be seen to where the others were already.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const notes = metaTable('refund_notes');
  await db.schema
    .createTable(notes)
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    .addColumn('token', c.str(64), (col) => col.notNull())
    .addColumn('connection_id', c.str(64), (col) => col.notNull())
    .addColumn('table_name', c.str(255), (col) => col.notNull())
    .addColumn('row_key', c.str(255), (col) => col.notNull())
    .addColumn('from_state', c.str(255), (col) => col.notNull())
    .addColumn('to_state', c.str(255), (col) => col.notNull())
    .addColumn('verdict', c.str(16), (col) => col.notNull())
    .addColumn('amount', c.str(64))
    .addColumn('waits_for', c.json)
    .addColumn('moved_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_refund_notes_moved', notes, ['moved_at']);
}
