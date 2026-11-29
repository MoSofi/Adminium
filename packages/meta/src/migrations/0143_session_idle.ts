// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0143 — a session's own idle limit, in milliseconds.
 *
 * Empty means the server's setting. A shared device signs in with a short one.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('sessions');
  if (await columnExists(db, c.dialect, table, 'idle_ms')) return;
  await db.schema.alterTable(table).addColumn('idle_ms', c.int).execute();
}
