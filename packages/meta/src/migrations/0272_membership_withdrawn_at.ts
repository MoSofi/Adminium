// SPDX-License-Identifier: MIT
/**
 * Wave 0272 — when a member withdrew.
 *
 * `adminium_memberships.withdrawn_at`: the moment of the withdrawal, which can
 * come days after the membership itself ended (by its business, or by the
 * member's own cancel) while the withdrawal period still runs. The day a refund
 * is due is counted from it. Null for one that was never withdrawn from, and for
 * a withdrawal made before this wave: that one ended the membership itself.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'withdrawn_at'))) await db.schema.alterTable(memberships).addColumn('withdrawn_at', c.ts).execute();
}
