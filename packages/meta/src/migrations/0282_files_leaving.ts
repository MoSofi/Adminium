// SPDX-License-Identifier: MIT
/**
 * Wave 0282 — a file that goes with its row.
 *
 * `adminium_files.leaving`: written by the nightly deletion just before a row
 * is deleted, and taken off as its files go to the bin. The row is in the
 * source database and the file is here, so no transaction holds both: stopped
 * in between, the mark is still there the next night, and the file goes then.
 *   - `row`: it goes once its row is gone;
 *   - `column:<name>`: it goes once the row's column no longer names it;
 *   - null: nothing is under way, which is every file on any other day.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const files = metaTable('files');
  if (!(await columnExists(db, c.dialect, files, 'leaving'))) await db.schema.alterTable(files).addColumn('leaving', c.str(80)).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_files_leaving', files, ['leaving', 'id']);
}
