// SPDX-License-Identifier: MIT
/**
 * Wave 0260 — the private links of status pages.
 *
 * One row per row of an app's or an add-on's table somebody may follow: which
 * install's page, which table and row, whose it was when the link was made,
 * the hash the link is found by, and the link itself sealed with the server's
 * key (so a second mail gives the same link). A new link takes the old one's
 * place, and the old one stops at once.
 *
 * Beside it, which member of staff was handed which link, and when, so that a
 * link somebody copied can be told from one only a message carried, and all
 * the links one person copied can be ended when they leave.
 *
 * Holds no value of the row. No archive carries it: a file must never bring
 * back a link somebody ended.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const STATUS_LINK_CONNECTION_WIDTH = 64;
export const STATUS_LINK_INSTALL_WIDTH = 64;
export const STATUS_LINK_PAGE_WIDTH = 40;
export const STATUS_LINK_TABLE_WIDTH = 200;
export const STATUS_LINK_ROW_WIDTH = 200;
export const STATUS_LINK_PERSON_WIDTH = 200;
export const STATUS_LINK_HASH_WIDTH = 64;
export const STATUS_LINK_SEALED_WIDTH = 255;
export const STATUS_LINK_BY_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('status_links'))
    .ifNotExists()
    .addColumn('install_id', c.str(STATUS_LINK_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('page', c.str(STATUS_LINK_PAGE_WIDTH), (col) => col.notNull())
    .addColumn('row_key', c.str(STATUS_LINK_ROW_WIDTH), (col) => col.notNull())
    .addColumn('connection_id', c.str(STATUS_LINK_CONNECTION_WIDTH), (col) => col.notNull())
    .addColumn('table_name', c.str(STATUS_LINK_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('person_key', c.str(STATUS_LINK_PERSON_WIDTH))
    .addColumn('token_hash', c.str(STATUS_LINK_HASH_WIDTH), (col) => col.notNull().unique())
    .addColumn('sealed', c.str(STATUS_LINK_SEALED_WIDTH), (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('created_by', c.str(STATUS_LINK_BY_WIDTH))
    .addPrimaryKeyConstraint('pk_adminium_status_links', ['install_id', 'page', 'row_key'])
    .execute();
  // Asked by a row's key at every row made and deleted.
  await createIndexUnlessMade(db, c.dialect, 'idx_adminium_status_links_row', metaTable('status_links'), ['connection_id', 'table_name', 'row_key']);
  await db.schema
    .createTable(metaTable('status_link_copies'))
    .ifNotExists()
    .addColumn('token_hash', c.str(STATUS_LINK_HASH_WIDTH), (col) => col.notNull())
    .addColumn('user_id', c.str(STATUS_LINK_BY_WIDTH), (col) => col.notNull())
    .addColumn('copied_at', c.ts, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_status_link_copies', ['token_hash', 'user_id'])
    .execute();
}
