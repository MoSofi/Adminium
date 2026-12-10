// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0169 — a day's different visitors, as a sketch (plan 89 V4, N13).
 *
 *  - `adminium_view_visitors`: per install, kind, door and day, a
 *    HyperLogLog of the day's different visitors (`view-sketch.ts`: 1,024
 *    registers, base64, 1,368 characters). Per door and day, as the
 *    breakdowns are (N6), not per thing: every figure shows the union over
 *    a door's things, and a sketch per thing would cost 1.4 KB a thing a day.
 *    Sketches merge by the larger of each register, so processes, a restart
 *    and a page and the next add up to the union of their visitors, never a
 *    sum. No visitor, address or hash is kept.
 *  - `adminium_view_salts`: one random salt per install and day (`YYYY-MM-DD`
 *    in the business's zone), so every process hashes a visitor alike that
 *    day. A day's row is deleted as soon as the day has ended in that zone:
 *    afterwards nobody can make the same hashes again.
 *
 * Each table is made only when it is not there, so a run stopped part way is
 * finished by the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { VIEW_DAY_WIDTH, VIEW_INSTALL_WIDTH, VIEW_KIND_WIDTH } from './0096_view_days.js';
import { FACET_DOOR_WIDTH } from './0165_view_facets.js';
import { createIndexUnlessMade } from './probe.js';

/** A salt: 32 random bytes, base64url. */
export const VIEW_SALT_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('view_visitors'))
    .ifNotExists()
    .addColumn('install_id', c.str(VIEW_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('kind', c.str(VIEW_KIND_WIDTH), (col) => col.notNull())
    .addColumn('door', c.str(FACET_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('day', c.str(VIEW_DAY_WIDTH), (col) => col.notNull())
    .addColumn('sketch', c.text, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_visitors', ['install_id', 'kind', 'door', 'day'])
    .execute();
  // The sweep: every day before the keeping cutoff.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_view_visitors_day', metaTable('view_visitors'), ['day']);
  await db.schema
    .createTable(metaTable('view_salts'))
    .ifNotExists()
    .addColumn('install_id', c.str(VIEW_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('day', c.str(VIEW_DAY_WIDTH), (col) => col.notNull())
    .addColumn('salt', c.str(VIEW_SALT_WIDTH), (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_salts', ['install_id', 'day'])
    .execute();
}
