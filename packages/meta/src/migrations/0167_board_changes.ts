// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0167 — what Milo changed on a board, so it can be undone (plan 89 M1).
 *
 * One row per change Milo made at someone's asking: which board, who asked,
 * which tool (`make_board`, `add_figure`, …), what it changed in words a
 * screen can put together (`summary`, json: the figures' ids and titles), the
 * board's page config as it was BEFORE (`config_before`, json; NULL for a board Milo
 * made, whose undo removes it), the page's revision the change wrote
 * (`revision_after`), and when it was undone with the revision that undo
 * wrote (`undone_at`, `undone_revision`, 0 while it stands).
 *
 * The pages store keeps no history, so this is the board's history (CD111):
 * the newest 10 rows per board are kept, and a change older than a day can no
 * longer be undone.
 *
 * Every key column is NOT NULL (`''` for none). Each step asks first, so a run
 * stopped part way on MySQL is finished by the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** An id (`bch_` and a ULID), with room. */
export const BOARD_CHANGE_ID_WIDTH = 64;
/** A page id, with room. */
export const BOARD_CHANGE_PAGE_WIDTH = 64;
/** A user id, with room. */
export const BOARD_CHANGE_USER_WIDTH = 64;
/** A tool name. */
export const BOARD_CHANGE_TOOL_WIDTH = 32;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const changes = metaTable('board_changes');
  await db.schema
    .createTable(changes)
    .ifNotExists()
    .addColumn('id', c.str(BOARD_CHANGE_ID_WIDTH), (col) => col.primaryKey())
    .addColumn('page_id', c.str(BOARD_CHANGE_PAGE_WIDTH), (col) => col.notNull())
    .addColumn('user_id', c.str(BOARD_CHANGE_USER_WIDTH), (col) => col.notNull())
    .addColumn('tool', c.str(BOARD_CHANGE_TOOL_WIDTH), (col) => col.notNull())
    .addColumn('summary', c.json)
    .addColumn('config_before', c.json)
    .addColumn('revision_after', c.int, (col) => col.notNull())
    .addColumn('created_at', c.bigint, (col) => col.notNull())
    .addColumn('undone_at', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('undone_revision', c.int, (col) => col.notNull().defaultTo(0))
    .execute();
  // A board's history, newest first.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_board_changes_page', changes, ['page_id', 'created_at']);
}
