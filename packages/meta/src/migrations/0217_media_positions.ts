// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0217 — where a signed-in person stopped in a film.
 *
 * ─── `adminium_media_positions` ────────────────────────────────────────────
 * One row per key, person, entry, row and column: the second the person
 * reached, the film's length as the player said it, and when. Written by a
 * page in batches (`PUT /public/media/positions`, `routes/public/media.ts`),
 * a few at once every half minute or so, and read when the lesson opens
 * again. The person is a hash of the session's claim (the row it names),
 * never an address; a person's rows go when their key does.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('media_positions');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('key_id', c.str(64), (col) => col.notNull())
    .addColumn('person', c.str(64), (col) => col.notNull())
    .addColumn('ref', c.str(64), (col) => col.notNull())
    .addColumn('row_id', c.str(200), (col) => col.notNull())
    .addColumn('column_ref', c.str(128), (col) => col.notNull())
    .addColumn('seconds', c.int, (col) => col.notNull())
    .addColumn('duration_seconds', c.int)
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_media_positions_place', table, ['key_id', 'person', 'ref', 'row_id', 'column_ref'], { unique: true });
}
