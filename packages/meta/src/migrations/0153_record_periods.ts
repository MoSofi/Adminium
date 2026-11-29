// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0153 — a record class's period as the owner set it. No row means the
 * period the app declares. What happens at the end of it is the app's, and is
 * not here: an owner changes how long, never what.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('record_periods'))
    .ifNotExists()
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(80), (col) => col.notNull())
    .addColumn('class_key', c.str(60), (col) => col.notNull())
    .addColumn('n', c.int, (col) => col.notNull())
    .addColumn('unit', c.str(8), (col) => col.notNull())
    .addColumn('reason', c.text, (col) => col.notNull())
    .addColumn('changed_by', c.id, (col) => col.notNull())
    .addColumn('changed_at', c.ts, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_record_periods', ['connection_id', 'app_key', 'class_key'])
    .execute();
}
