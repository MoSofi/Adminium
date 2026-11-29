// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0151 — holds: a person whose records must not be deleted for now.
 *
 * `adminium_holds` says who and why. Which rows that is lives in the source
 * database, which the sweep cannot join to, so `adminium_hold_keys` keeps a
 * snapshot of their row keys, refreshed at the start of every sweep. At most
 * one active hold per person is enforced by the repo, in a transaction: a NULL
 * `lifted_at` cannot be part of a unique index on every engine.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const HOLD_APP_WIDTH = 80;
export const HOLD_KEY_WIDTH = 200;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const holds = metaTable('holds');
  await db.schema
    .createTable(holds)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app_key', c.str(HOLD_APP_WIDTH), (col) => col.notNull())
    .addColumn('person_table', c.str(HOLD_KEY_WIDTH), (col) => col.notNull())
    .addColumn('person_key', c.str(HOLD_KEY_WIDTH), (col) => col.notNull())
    .addColumn('user_id', c.id)
    .addColumn('reason', c.text, (col) => col.notNull())
    .addColumn('placed_by', c.id, (col) => col.notNull())
    .addColumn('placed_at', c.ts, (col) => col.notNull())
    .addColumn('lifted_by', c.id)
    .addColumn('lifted_at', c.ts)
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_holds_active', holds, ['lifted_at', 'connection_id']);

  const keys = metaTable('hold_keys');
  await db.schema
    .createTable(keys)
    .ifNotExists()
    .addColumn('hold_id', c.id, (col) => col.notNull())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('table_ref', c.str(HOLD_KEY_WIDTH), (col) => col.notNull())
    .addColumn('row_key', c.str(HOLD_KEY_WIDTH), (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_hold_keys', ['hold_id', 'connection_id', 'table_ref', 'row_key'])
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_hold_keys_row', keys, ['connection_id', 'table_ref', 'row_key']);
}
