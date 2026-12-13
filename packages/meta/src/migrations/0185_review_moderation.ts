// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0185 — what Adminium keeps of a review beside the add-on's own row.
 *
 * A review is kept by an add-on, in the source database, and named there by
 * its app and the row it reviews (`app`, `subject_table`, `subject_key`, its
 * unique set). Two tables here, each keyed the same way on a connection:
 *
 * - `review_holds`: why the filter held a review, or flagged it for staff,
 *   as codes only (`abuse`, `web-address`, `phone`, `copied`, `shouting`,
 *   `name-abuse`), never the words that matched; and whether it was taken
 *   private (`site-off`: the site showed no reviews when it came;
 *   `not-allowed`: its person did not say it may be shown). A review taken
 *   private is never published. One row per review, written when it is
 *   taken.
 * - `review_deletions`: a review deleted, with the reason from the hide
 *   list, its stars, who and when, never its words or name. The row it
 *   reviewed can never be reviewed again, even with its stamp cleared.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** The widths of a review's name on a connection: as the add-on's unique set bounds them. */
export const REVIEW_APP_WIDTH = 64;
export const REVIEW_SUBJECT_TABLE_WIDTH = 64;
export const REVIEW_SUBJECT_KEY_WIDTH = 200;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const holds = metaTable('review_holds');
  await db.schema
    .createTable(holds)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app', c.str(REVIEW_APP_WIDTH), (col) => col.notNull())
    .addColumn('subject_table', c.str(REVIEW_SUBJECT_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('subject_key', c.str(REVIEW_SUBJECT_KEY_WIDTH), (col) => col.notNull())
    // A comma list of codes, in a fixed order; empty: nothing found.
    .addColumn('reasons', c.str(200), (col) => col.notNull())
    // `site-off` or `not-allowed`; null: it may be published.
    .addColumn('private', c.str(16))
    // `check`, `hold` or `open`: how reviews went out when it came.
    .addColumn('mode', c.str(8), (col) => col.notNull())
    .addColumn('held', c.bool, (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_review_holds_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_review_holds_review', holds, ['connection_id', 'app', 'subject_table', 'subject_key'], { unique: true });

  const deletions = metaTable('review_deletions');
  await db.schema
    .createTable(deletions)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app', c.str(REVIEW_APP_WIDTH), (col) => col.notNull())
    .addColumn('subject_table', c.str(REVIEW_SUBJECT_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('subject_key', c.str(REVIEW_SUBJECT_KEY_WIDTH), (col) => col.notNull())
    .addColumn('reason', c.str(32), (col) => col.notNull())
    .addColumn('stars', c.int, (col) => col.notNull())
    .addColumn('deleted_by', c.id)
    .addColumn('deleted_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_review_deletions_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_review_deletions_user', ['deleted_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_review_deletions_review', deletions, ['connection_id', 'app', 'subject_table', 'subject_key'], { unique: true });
}
