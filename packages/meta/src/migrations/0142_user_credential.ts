// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0142 — who last held a working sign-in link for this account.
 *
 * Stamped only when a person other than the account's holder was handed the
 * link itself, on a printed slip or in a reply. Something that needs proof the
 * account's holder did a thing reads it: inside this window, it may have been
 * whoever held the link.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('users');
  if (!(await columnExists(db, c.dialect, table, 'credential_issued_by'))) {
    await db.schema.alterTable(table).addColumn('credential_issued_by', c.id).execute();
  }
  if (!(await columnExists(db, c.dialect, table, 'credential_issued_at'))) {
    await db.schema.alterTable(table).addColumn('credential_issued_at', c.ts).execute();
  }
}
