// SPDX-License-Identifier: MIT
/**
 * Wave 0283 — which uninstall was looked into for old receipts.
 *
 * `adminium_app_tables.receipts_looked_at`: the moment of the last uninstall
 * that dropped this table and was followed up later, by a start of the server
 * (one of a version that did not set aside what named the dropped rows). It is
 * done once for each uninstall: whoever puts the data back from a copy
 * afterwards has the old rows again, with all that names them. Kept here and
 * not in the audit log, which is kept for a time only. Null for a table whose
 * uninstalls had nothing left to follow up.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const tables = metaTable('app_tables');
  if (!(await columnExists(db, c.dialect, tables, 'receipts_looked_at'))) await db.schema.alterTable(tables).addColumn('receipts_looked_at', c.ts).execute();
}
