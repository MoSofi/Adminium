// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0144 — the account a notification names as its actor.
 *
 * A notification says who did the thing ("Ann mentioned you") by name. The
 * account beside the name lets the erasure of that person find the notices
 * other people were sent about them, and write the pseudonym in place of the
 * name. Empty for the system, a rule, and every row written before.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, indexExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('notifications');
  if (!(await columnExists(db, c.dialect, table, 'actor_id'))) {
    await db.schema.alterTable(table).addColumn('actor_id', c.id).execute();
  }
  if (!(await indexExists(db, c.dialect, table, 'ix_adminium_notifications_actor_id'))) {
    await db.schema.createIndex('ix_adminium_notifications_actor_id').on(table).column('actor_id').execute();
  }
}
