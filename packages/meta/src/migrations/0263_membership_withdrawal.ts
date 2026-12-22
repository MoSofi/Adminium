// SPDX-License-Identifier: MIT
/**
 * Wave 0263 — that a membership ended by a withdrawal.
 *
 * `adminium_memberships.withdrawal`: `contract`, withdrawn from inside the
 * legal period after it was made; `renewal`, inside the cooling-off after a
 * renewal; null for any other end. A bank debit may be confirmed days after
 * the withdrawal: what it took is owed back by the same sum as a charge paid
 * before it, and this says so.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'withdrawal'))) await db.schema.alterTable(memberships).addColumn('withdrawal', c.str(16)).execute();
}
