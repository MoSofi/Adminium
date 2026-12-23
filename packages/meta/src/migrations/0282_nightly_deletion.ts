// SPDX-License-Identifier: MIT
/**
 * Wave 0282 — what the nightly deletion writes down before it acts.
 *
 * `adminium_files.leaving`: a file that goes with its row, written just before
 * the row is deleted, and taken off as its files go to the bin. The row is in
 * the source database and the file is here, so no transaction holds both:
 * stopped in between, the mark is still there the next night, and the file
 * goes then.
 *   - `row`: it goes once its row is gone;
 *   - `column:<name>`: it goes once the row's column no longer names it;
 *   - null: nothing is under way, which is every file on any other day.
 *
 * `adminium_records_said`: the rows of a record class somebody was told of a
 * week before they go, one line each, so that what goes on the day is what was
 * said, and nothing that turned up since. A line says neither whose nor which
 * row it is: `id` is a digest of the class, the table, the row's key and its day.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const files = metaTable('files');
  if (!(await columnExists(db, c.dialect, files, 'leaving'))) await db.schema.alterTable(files).addColumn('leaving', c.str(80)).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_files_leaving', files, ['leaving', 'id']);

  const said = metaTable('records_said');
  await db.schema
    .createTable(said)
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    /** A digest of `<connection>/<app>/<class>`. */
    .addColumn('class_id', c.str(64), (col) => col.notNull())
    /** The first day it may go (`YYYY-MM-DD`). */
    .addColumn('goes_on', c.str(10), (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_records_said_class', said, ['class_id', 'id']);
}
