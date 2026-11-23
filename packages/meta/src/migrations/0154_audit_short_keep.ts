// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0154 — `short_keep` on the activity log: a sign-in event of somebody who
 * only uses an app's screens, kept 30 days whatever the setting says. Marked
 * when it is written, because today's role says nothing about who the person
 * was then, and a failed sign-in for an unknown name has no person at all.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('audit_log');
  if (!(await columnExists(db, c.dialect, table, 'short_keep'))) {
    await db.schema.alterTable(table).addColumn('short_keep', c.bool, (col) => col.notNull().defaultTo(c.boolDefault(false))).execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_audit_log_short_keep', table, ['category', 'short_keep', 'created_at']);
}
