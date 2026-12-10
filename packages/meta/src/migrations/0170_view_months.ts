// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0170 — monthly totals kept forever (plan 89 V6, Q6 B).
 *
 *  - `adminium_view_months`: per install, kind, thing, place, door, month
 *    (`YYYY-MM`), dimension and value, the views and the visitor-days. Three
 *    shapes of row, every key column `NOT NULL` with `''` for none:
 *      · a thing's views: `thing` (and `place`) set, `dim = ''`;
 *      · a door's visitor-days: `thing = ''`, `dim = ''`, `visitor_days` the
 *        sum of each day's "about" (a day's salt hashes a person apart on two
 *        days, so it is never a count of people);
 *      · where visitors came from: `thing = ''`, `dim` one of `source`,
 *        `utm_source`, `utm_medium`, `utm_campaign`, a value seen fewer than
 *        five times in the month folded into `(other)` once the month closes.
 *    The key is at most 582 characters (2,328 bytes under utf8mb4).
 *  - `adminium_view_rollup`: the one mark, `rolled_through`, the last day
 *    rolled into the months; written in the same transaction as that day's
 *    rows, and moved only from the day before it, so two processes never
 *    roll a day twice.
 *
 * Each table is made only when it is not there.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { VIEW_DAY_WIDTH, VIEW_INSTALL_WIDTH, VIEW_KIND_WIDTH, VIEW_PLACE_WIDTH, VIEW_THING_WIDTH } from './0096_view_days.js';
import { FACET_DIM_WIDTH, FACET_DOOR_WIDTH, FACET_VALUE_WIDTH } from './0165_view_facets.js';
import { createIndexUnlessMade } from './probe.js';

/** `YYYY-MM`. */
export const VIEW_MONTH_WIDTH = 7;
/** The mark's name: one per roll-up. */
export const VIEW_ROLLUP_NAME_WIDTH = 32;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const months = metaTable('view_months');
  await db.schema
    .createTable(months)
    .ifNotExists()
    .addColumn('install_id', c.str(VIEW_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('kind', c.str(VIEW_KIND_WIDTH), (col) => col.notNull())
    .addColumn('thing', c.str(VIEW_THING_WIDTH), (col) => col.notNull())
    .addColumn('place', c.str(VIEW_PLACE_WIDTH), (col) => col.notNull())
    .addColumn('door', c.str(FACET_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('month', c.str(VIEW_MONTH_WIDTH), (col) => col.notNull())
    .addColumn('dim', c.str(FACET_DIM_WIDTH), (col) => col.notNull())
    .addColumn('value', c.str(FACET_VALUE_WIDTH), (col) => col.notNull())
    .addColumn('views', c.bigint, (col) => col.notNull())
    .addColumn('visitor_days', c.bigint, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_months', ['install_id', 'kind', 'thing', 'place', 'door', 'month', 'dim', 'value'])
    .execute();
  // "Delete this door's history" and the read by month.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_view_months_door', months, ['door']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_view_months_month', months, ['month']);
  await db.schema
    .createTable(metaTable('view_rollup'))
    .ifNotExists()
    .addColumn('name', c.str(VIEW_ROLLUP_NAME_WIDTH), (col) => col.notNull().primaryKey())
    .addColumn('rolled_through', c.str(VIEW_DAY_WIDTH), (col) => col.notNull())
    .execute();
}
