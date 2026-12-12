// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0162 — the version 1 copy of a landing page, kept when the engine moves
 * a landing pages add-on's stored pages to the site format.
 *
 * One row per install and page row: the page's draft and published copy as
 * they were stored (their JSON text), written and committed before the page is
 * rewritten, so a stop between the two leaves nothing lost and a second run
 * finds the copy already there. `adminium pages restore-v1 <install>` writes
 * them back. The rows go with the install's uninstall or erase.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

/** A page row's key as text: a landing pages table's key is a number. */
export const LANDING_V1_ROW_KEY_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const copies = metaTable('landing_v1');
  await db.schema
    .createTable(copies)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.id, (col) => col.notNull())
    .addColumn('row_key', c.str(LANDING_V1_ROW_KEY_WIDTH), (col) => col.notNull())
    .addColumn('draft', c.text)
    .addColumn('published', c.text)
    .addColumn('copied_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ux_adminium_landing_v1_row', copies, ['install_id', 'row_key'], { unique: true });
}
