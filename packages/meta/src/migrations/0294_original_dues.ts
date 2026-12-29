// SPDX-License-Identifier: MIT
/**
 * Wave 0294 — what an original that is still to be made is made from.
 *
 * A row is issued in one moment and its document is drawn in a later one: by
 * a job, or by whoever opens it first. `adminium_original_dues` keeps what the
 * document says as it stood in the moment of issue, from the save that issued
 * the row until its original is made, and no longer. `due_key` is the key the
 * original will have, UNIQUE: one row, one kind and one number are owed one
 * original. `state` is `writing` until the save is known to have been kept,
 * then `waiting`, `held` or `failed`.
 *
 * `original_row` on a document says which row an original belongs to, by what
 * a row that was made again under the same id does not share with it.
 *
 * `cleared_at` on a document says when its keeping time ended, and its files
 * and what it printed went with it.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const documents = metaTable('documents');
  if (!(await columnExists(db, c.dialect, documents, 'original_row'))) await db.schema.alterTable(documents).addColumn('original_row', c.str(255)).execute();

  if (!(await columnExists(db, c.dialect, documents, 'cleared_at'))) await db.schema.alterTable(documents).addColumn('cleared_at', c.ts).execute();

  const dues = metaTable('original_dues');
  await db.schema
    .createTable(dues)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('due_key', c.str(64), (col) => col.notNull())
    .addColumn('profile_id', c.id, (col) => col.notNull())
    .addColumn('kind', c.str(40), (col) => col.notNull())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('entity', c.json, (col) => col.notNull())
    .addColumn('entity_table', c.str(200), (col) => col.notNull())
    .addColumn('entity_id', c.str(200), (col) => col.notNull())
    .addColumn('entity_row', c.str(255))
    .addColumn('number', c.str(120), (col) => col.notNull())
    .addColumn('frozen', c.text)
    .addColumn('state', c.str(16), (col) => col.notNull())
    .addColumn('attempts', c.int, (col) => col.notNull())
    .addColumn('next_at', c.ts, (col) => col.notNull())
    .addColumn('error', c.text)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ux_adminium_original_dues_key', dues, ['due_key'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_original_dues_next', dues, ['next_at']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_original_dues_row', dues, ['connection_id', 'entity_table', 'entity_id']);
}
