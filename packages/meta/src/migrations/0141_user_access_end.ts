// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0141 — the moment an account's access ends by itself, a UTC instant.
 *
 * Empty for almost everybody. The status stays as it was until the stop job
 * runs: the account reads as suspended from this moment on regardless.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, indexExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('users');
  if (!(await columnExists(db, c.dialect, table, 'access_ends_at'))) {
    await db.schema.alterTable(table).addColumn('access_ends_at', c.ts).execute();
  }
  if (!(await indexExists(db, c.dialect, table, 'ix_adminium_users_access_ends_at'))) {
    await db.schema.createIndex('ix_adminium_users_access_ends_at').on(table).column('access_ends_at').execute();
  }
}
