// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0172 — where a board shows: `adminium_pages.place`.
 *
 *  - NULL: where its menu group files it (the rail's Pages), as every page
 *    made before;
 *  - `analytics`: a board kept in the Analytics place, out of the rail;
 *  - `overview`: the Overview of its connection, saved the first time someone
 *    edited it, also kept in the Analytics place.
 *
 * The page keeps its menu group either way, so moving it back to Pages puts it
 * where it was. Asks first, so a run stopped part way on MySQL is finished by
 * the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

/** `analytics` or `overview`, with room. */
export const PAGE_PLACE_WIDTH = 16;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const pages = metaTable('pages');
  if (!(await columnExists(db, c.dialect, pages, 'place'))) {
    await db.schema.alterTable(pages).addColumn('place', c.str(PAGE_PLACE_WIDTH)).execute();
  }
}
