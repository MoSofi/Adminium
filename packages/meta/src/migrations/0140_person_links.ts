// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0140 — which account is which person row of an app.
 *
 * The account lives here and the person's row in the app's own database, so
 * no transaction covers both. This row is the carrier: written when the
 * person is invited, and marked linked once the row holds their account. A
 * write that failed leaves `linked_at` empty, and their next sign-in repairs it.
 *
 * `live_user_id` is the account while the link stands and empty once it has
 * ended, so one account holds one row of a table at a time while an ended link
 * stays on record. Two NULLs never collide in a unique index on any engine.
 *
 * `reset_id` has no foreign key: the token sweep removes spent tokens.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { indexExists } from './probe.js';

export const PERSON_LINK_TABLE_WIDTH = 200;
export const PERSON_LINK_ROW_WIDTH = 200;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('person_links');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.id, (col) => col.notNull())
    .addColumn('table_ref', c.str(PERSON_LINK_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('row_key', c.str(PERSON_LINK_ROW_WIDTH), (col) => col.notNull())
    .addColumn('user_id', c.id, (col) => col.notNull())
    .addColumn('live_user_id', c.id)
    .addColumn('reset_id', c.id)
    .addColumn('confirm_hash', c.str(64))
    .addColumn('confirm_expires_at', c.ts)
    .addColumn('linked_at', c.ts)
    .addColumn('ended_at', c.ts)
    .addColumn('created_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    // In the one statement: MySQL has no transactional DDL, so a second statement could not be re-run after a crash.
    .addUniqueConstraint('uq_adminium_person_links_row', ['install_id', 'table_ref', 'row_key'])
    .addUniqueConstraint('uq_adminium_person_links_live', ['install_id', 'table_ref', 'live_user_id'])
    .addUniqueConstraint('uq_adminium_person_links_confirm', ['confirm_hash'])
    .addForeignKeyConstraint('fk_adminium_person_links_user_id', ['user_id'], metaTable('users'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  if (!(await indexExists(db, c.dialect, table, 'ix_adminium_person_links_user'))) {
    await db.schema.createIndex('ix_adminium_person_links_user').on(table).column('user_id').execute();
  }
}
