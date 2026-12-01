// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0156 — the customer surface a row was made through.
 *
 * A row a guest creates on a surface other than surface one (an order on the
 * trade shop) is recorded here, by its connection, table and key, so the mail
 * the app sends about it links to that surface's own domain. No app column is
 * needed: the record is the engine's. A row with no record was made on
 * surface one, or before surfaces, or by staff: its links go where they
 * always went.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

/** How long a table ref and a row key may be: as the holds keep them. */
export const ROW_SURFACE_KEY_WIDTH = 200;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('row_surfaces'))
    .ifNotExists()
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('table_ref', c.str(ROW_SURFACE_KEY_WIDTH), (col) => col.notNull())
    .addColumn('row_key', c.str(ROW_SURFACE_KEY_WIDTH), (col) => col.notNull())
    .addColumn('surface', c.str(32), (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_row_surfaces', ['connection_id', 'table_ref', 'row_key'])
    .execute();
}
