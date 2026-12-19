// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0232 — a chat agent's "Available" switch.
 *
 * `adminium_chat_available`: one row per website chat install and person,
 * written when they switch "Available" on or off in the chat's inbox. It is
 * a person's own state, not the business's data, so it lives here and not in
 * the add-on's tables. While it is on, and the person has a dashboard page
 * open or made a request in the last ten minutes, the chat counts someone as
 * there (`chat/presence.ts`). No row is the switch off.
 *
 * `install_id` is the chat add-on's install (`adminium_manifests.id`), as the
 * answerer's tally keys it. A person removed takes their rows with them.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

/** The longest install id kept: the answerer's tally's width. */
export const CHAT_AVAILABLE_INSTALL_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('chat_available'))
    .ifNotExists()
    .addColumn('install_id', c.str(CHAT_AVAILABLE_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('user_id', c.id, (col) => col.notNull())
    .addColumn('available', c.bool, (col) => col.notNull())
    .addColumn('changed_at', c.ts, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_chat_available', ['install_id', 'user_id'])
    .addForeignKeyConstraint('fk_adminium_chat_available_user', ['user_id'], metaTable('users'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
}
