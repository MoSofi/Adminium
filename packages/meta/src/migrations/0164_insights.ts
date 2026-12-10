// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0164 — the lines of a board's Insights card (plan 89 D4).
 *
 * One row per board and figure: which of the board's figures moved most, as
 * the nightly job read it (`line`, json: its score, its change and the two
 * figures it was read from), and when. The board's own row has figure `''`:
 * when the card was last shown (`viewed_at`, the job's "viewed in 14 days")
 * and when the job last read the board (`computed_at`, what it resumes by).
 *
 * Never part of a page's layout, and never shown as stored: the card reads
 * each line's figure again, as the person looking, when it is shown.
 *
 * Every key column is NOT NULL (`''` for none). Each step asks first, so a run
 * stopped part way on MySQL is finished by the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** A page id (`page_` and a nanoid), with room. */
export const INSIGHT_BOARD_WIDTH = 64;
/** A layout item's instance id (a nanoid), with room; `''` for the board's own row. */
export const INSIGHT_FIGURE_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const insights = metaTable('insights');
  await db.schema
    .createTable(insights)
    .ifNotExists()
    .addColumn('board_id', c.str(INSIGHT_BOARD_WIDTH), (col) => col.notNull())
    .addColumn('figure_id', c.str(INSIGHT_FIGURE_WIDTH), (col) => col.notNull())
    .addColumn('line', c.json)
    .addColumn('computed_at', c.bigint, (col) => col.notNull().defaultTo(0))
    .addColumn('viewed_at', c.bigint, (col) => col.notNull().defaultTo(0))
    .addPrimaryKeyConstraint('pk_adminium_insights', ['board_id', 'figure_id'])
    .execute();
  // The nightly job: boards shown since a day, the longest unread first.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_insights_viewed', insights, ['figure_id', 'viewed_at']);
}
