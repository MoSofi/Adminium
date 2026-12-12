// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0176 — an inbound event's body as bytes, and a large one in a file.
 *
 * Mail is bytes, not text: a raw message can hold 8-bit parts that UTF-8
 * would change. And mail can be large, which one row should not hold.
 *
 * - `body_form`: how `sealed_body` is to be read. NULL is text, as every row
 *   before this wave. `bytes` is the exact bytes, kept as base64 before they
 *   are sealed. `text-file` and `bytes-file` say the body is in a sealed file
 *   and `sealed_body` holds only where (sealed, so a changed row cannot point
 *   a job at another file).
 * - `body_file`: the same place, plain, so the file can be removed after the
 *   body is dropped from the row. Cleared once the file is gone. Never a path
 *   anyone types: a storage key the file store made.
 * - `sealed_head`: what the failed list and a hold may read without the body
 *   (for mail, its header lines), sealed as the body is. Dropped with it.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('inbound_events');
  if (!(await columnExists(db, c.dialect, table, 'body_form'))) await db.schema.alterTable(table).addColumn('body_form', c.str(12)).execute();
  if (!(await columnExists(db, c.dialect, table, 'body_file'))) await db.schema.alterTable(table).addColumn('body_file', c.text).execute();
  if (!(await columnExists(db, c.dialect, table, 'sealed_head'))) await db.schema.alterTable(table).addColumn('sealed_head', c.text).execute();
  // The clean-up looks for files whose body has gone: few rows ever have a form.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_inbound_events_form', table, ['body_form']);
}
