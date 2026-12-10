// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0171 — a signed-in customer's activity (plan 89 S6, WD-1).
 *
 * `adminium_customer_activity`: one row per counted look of a customer signed
 * in on an app's customer side (a public session) at a row of an entry marked
 * `counted`: the install, the entry, the row looked at (`thing`), when, and
 * the customer's own row (`claimed_table`, `claimed_row`: the row their
 * session was claimed on, its key as text). Written only where the customer
 * said yes to it (the `link` group; never below a yes, O1 B); at most 500 per
 * customer row (FP-20); swept after the `customer` measure's months; deleted
 * with the person (C6). Every key column `NOT NULL`.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { VIEW_INSTALL_WIDTH, VIEW_THING_WIDTH } from './0096_view_days.js';
import { createIndexUnlessMade } from './probe.js';

/** An entry's ref. */
export const ACTIVITY_ENTRY_WIDTH = 64;
/** The customer's row's table (its id in the view, `t_…`). */
export const ACTIVITY_TABLE_WIDTH = 128;
/** The customer's row's key, as text. */
export const ACTIVITY_ROW_WIDTH = 128;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('customer_activity');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.str(VIEW_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('entry', c.str(ACTIVITY_ENTRY_WIDTH), (col) => col.notNull())
    .addColumn('claimed_table', c.str(ACTIVITY_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('claimed_row', c.str(ACTIVITY_ROW_WIDTH), (col) => col.notNull())
    .addColumn('thing', c.str(VIEW_THING_WIDTH), (col) => col.notNull())
    .addColumn('at', c.bigint, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_customer_activity_claimed', table, ['install_id', 'claimed_table', 'claimed_row']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_customer_activity_at', table, ['at']);
}
