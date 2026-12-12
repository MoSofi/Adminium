// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0157 — several customer surfaces on one install of an app.
 *
 * ─── `adminium_surface_members` ────────────────────────────────────────────
 * The one group a surface may be closed to: the addresses its owner invited.
 * Kept per install (a later install's surfaces are its own, and uninstalling
 * takes them), keyed by the keyed hash of the address, which is what a
 * customer's session carries once it proved that mailbox. The public API reads
 * this table on every request a group's surface answers, so a person taken
 * off the list is refused on their very next request. `email` is kept so the
 * owner can see whom they invited; a privacy erase of the address removes it.
 *
 * ─── `surface` on public sessions and challenges ───────────────────────────
 * The surface a session was opened on, and the surface a sign-in link was
 * asked for. A session is a session only on its own surface; a link is built
 * from its surface's primary domain. Null is surface one (`main`), which is
 * what every row from before this wave was.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('surface_members'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('install_id', c.id, (col) => col.notNull())
    .addColumn('surface', c.str(32), (col) => col.notNull())
    .addColumn('address_hash', c.str(128), (col) => col.notNull())
    .addColumn('email', c.str(320), (col) => col.notNull())
    .addColumn('invited_by', c.id)
    .addColumn('invited_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_surface_members_install', ['install_id'], metaTable('manifests'), ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_surface_members_invited_by', ['invited_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .addUniqueConstraint('uq_adminium_surface_members_address', ['install_id', 'surface', 'address_hash'])
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_surface_members_hash', metaTable('surface_members'), ['address_hash']);

  for (const table of [metaTable('public_sessions'), metaTable('public_challenges')]) {
    if (!(await columnExists(db, c.dialect, table, 'surface'))) {
      await db.schema.alterTable(table).addColumn('surface', c.str(32)).execute();
    }
  }
}
