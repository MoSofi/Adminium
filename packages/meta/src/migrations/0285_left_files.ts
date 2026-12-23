// SPDX-License-Identifier: MIT
/**
 * Wave 0285 — files nothing names any more, for a person to look at and delete.
 *
 * `adminium_left_looks`: one row for each look through the places that could
 * name a file: when, how it went, and what could not be read, so the page can
 * say why its list may be short. After a deletion, also who asked and how
 * many went.
 *
 * `adminium_left_files`: what the last look found. `taken_at` is set while a
 * deletion has the file in the bin and asks once more whether anything names
 * it: a deletion that stopped half way goes on with exactly those.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const looks = metaTable('left_looks');
  await db.schema
    .createTable(looks)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('started_at', c.ts, (col) => col.notNull())
    .addColumn('finished_at', c.ts)
    .addColumn('state', c.str(12), (col) => col.notNull())
    .addColumn('unread', c.json, (col) => col.notNull())
    .addColumn('asked_by', c.id)
    .addColumn('asked_label', c.str(200))
    .addColumn('gone_at', c.ts)
    .addColumn('gone_files', c.int, (col) => col.notNull())
    .addColumn('gone_bytes', c.bigint, (col) => col.notNull())
    .addColumn('kept_files', c.int, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_left_looks_started', looks, ['started_at', 'id']);
  await db.schema
    .createTable(metaTable('left_files'))
    .ifNotExists()
    .addColumn('file_id', c.id, (col) => col.primaryKey())
    .addColumn('look_id', c.id, (col) => col.notNull())
    .addColumn('taken_at', c.ts)
    .execute();
}
