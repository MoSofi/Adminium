// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0179 — the files that came with a received mail.
 *
 * One row per part of a mail that was looked at as a file: kept, or refused
 * with the reason. `event_id` is the stored mail it came with
 * (`adminium_inbound_events`), and `part` its place among the mail's parts
 * (-1 for the mail's whole text, kept as a file when the stored text was cut).
 * The two are unique together, so reading a mail again keeps nothing twice.
 *
 * What a kept file is:
 * - `file_id`: its `adminium_files` row, of kind `mail`. NULL when it was
 *   refused, or once it is removed.
 * - `type_key`: what its bytes are (the sniffed kind), never what the mail said.
 * - `scan`: `clean`, `none` (no scanner is set up), `not-scanned` (the scanner
 *   could not be reached) or `found` (the scanner found something; nothing is
 *   kept). `scan_name` is what it found, in the scanner's words.
 * - `preview`: whether it may be shown on a page: a picture the server read and
 *   wrote again, that no scanner refused or could not check. Everything else
 *   is a download.
 * - `related`: it was a picture inside the mail's own HTML.
 *
 * Where it is in its life, `state`: `waiting` (no app took it yet), `held` (a
 * write names it and has not committed), `attached` (an app's row holds it),
 * `refused`, or `removed`. A held file names its owner (connection, table,
 * key and column) so a write that stopped half way can be finished.
 * `expires_at` is when the row's next step is due: a waiting file is removed
 * then, with the stored mail's own keep; a refused or removed row is dropped
 * then; a held row keeps the time it goes back to, an attached one has none.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('mail_files');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('event_id', c.id, (col) => col.notNull())
    .addColumn('part', c.int, (col) => col.notNull())
    .addColumn('file_id', c.id)
    .addColumn('name', c.str(255), (col) => col.notNull())
    .addColumn('size', c.bigint, (col) => col.notNull())
    .addColumn('type_key', c.str(16))
    .addColumn('state', c.str(12), (col) => col.notNull())
    .addColumn('refused', c.str(16))
    .addColumn('scan', c.str(12), (col) => col.notNull())
    .addColumn('scan_name', c.str(200))
    .addColumn('preview', c.bool, (col) => col.notNull())
    .addColumn('related', c.bool, (col) => col.notNull())
    .addColumn('owner_connection_id', c.id)
    .addColumn('owner_table', c.str(255))
    .addColumn('owner_key', c.str(255))
    .addColumn('owner_column', c.str(128))
    .addColumn('held_at', c.ts)
    .addColumn('attached_at', c.ts)
    .addColumn('expires_at', c.ts)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_mail_files_part', table, ['event_id', 'part'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_mail_files_file', table, ['file_id']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_mail_files_state', table, ['state', 'expires_at']);
}
