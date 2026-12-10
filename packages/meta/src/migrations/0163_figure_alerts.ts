// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0163 — a figure crosses a line (plan 89 R1): what a figure rule last
 * read, beside the rule.
 *
 *  - `figure_side`: `above` or `below` its line, `''` before its first read
 *    (NOT NULL: the flip is `UPDATE … WHERE id = ? AND figure_side = ?`, and a
 *    NULL compares as nothing). Only a figure rule ever writes it;
 *  - `figure_state`: the figure, when and how long it was read, the failures
 *    in a row, the day's runs, why it was paused (`AutomationFigureState`);
 *    NULL for every other rule.
 *
 * Each step asks first, so a run stopped part way on MySQL is finished by the
 * next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

/** `above` or `below`, with room. */
export const FIGURE_SIDE_WIDTH = 8;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const automations = metaTable('automations');
  if (!(await columnExists(db, c.dialect, automations, 'figure_side'))) {
    await db.schema
      .alterTable(automations)
      .addColumn('figure_side', c.str(FIGURE_SIDE_WIDTH), (col) => col.notNull().defaultTo(''))
      .execute();
  }
  if (!(await columnExists(db, c.dialect, automations, 'figure_state'))) {
    await db.schema.alterTable(automations).addColumn('figure_state', c.json).execute();
  }
}
