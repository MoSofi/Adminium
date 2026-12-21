// SPDX-License-Identifier: MIT
/**
 * Wave 0250 — what a connection's timetables still have to do.
 *
 * A weekly slot saved, a closure lifted, a rule changed: each asks for the
 * dated rows to be brought into step, by one run per connection at a time.
 * `wanted` is a new mark at every ask, `done` the mark the last run that
 * finished had started with: while they differ there is work, whatever became
 * of the job (dropped for one that was just ending, or lost with its server).
 * `day` is the venue's day of that run, so a new day is work too.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('timetable_runs'))
    .ifNotExists()
    .addColumn('connection_id', c.id, (col) => col.primaryKey())
    .addColumn('wanted', c.str(40), (col) => col.notNull())
    .addColumn('done', c.str(40))
    .addColumn('day', c.str(10))
    .addColumn('changed_at', c.ts, (col) => col.notNull())
    .execute();
}
