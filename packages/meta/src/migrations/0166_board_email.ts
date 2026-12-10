// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0166 — the board email (plan 89 R3, Q10 B): a scheduled report that
 * mails a board's figures to staff.
 *
 *  - `kind`: `table` (a report as before: a data snapshot of the page's
 *    table) or `board` (the board's figures, mailed to each recipient as they
 *    may read them). NOT NULL, `'table'` for every report made before;
 *  - `board_options`: what a board email carries (`reportBoardOptionsSchema`);
 *    NULL on a table report.
 *
 * Each step asks first, so a run stopped part way on MySQL is finished by the
 * next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

/** `table` or `board`, with room. */
export const REPORT_KIND_WIDTH = 16;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const reports = metaTable('scheduled_reports');
  if (!(await columnExists(db, c.dialect, reports, 'kind'))) {
    await db.schema
      .alterTable(reports)
      .addColumn('kind', c.str(REPORT_KIND_WIDTH), (col) => col.notNull().defaultTo('table'))
      .execute();
  }
  if (!(await columnExists(db, c.dialect, reports, 'board_options'))) {
    await db.schema.alterTable(reports).addColumn('board_options', c.json).execute();
  }
}
