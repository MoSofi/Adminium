// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0182 — what a malware scanner said about a stranger's file.
 *
 * A file a stranger sends (a guest's upload, a form's file) is handed to the
 * owner's scanner when one is set up. One column on `files`, `scan`:
 *   - `clean`: the scanner looked and found nothing;
 *   - `not-scanned`: a scanner is set up and could not answer, so the file is
 *     served as a download only, and never shown as checked;
 *   - null: no scanner was set up when it came, or it is not a stranger's.
 * A file the scanner found something in is never kept, so it has no row.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const files = metaTable('files');
  if (!(await columnExists(db, c.dialect, files, 'scan'))) await db.schema.alterTable(files).addColumn('scan', c.str(16)).execute();
}
