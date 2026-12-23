// SPDX-License-Identifier: MIT
/**
 * Wave 0274 — when staff's refund at the end of a membership was decided.
 *
 * `adminium_membership_periods.end_refund_at`: the moment `end_refund` was
 * written, before the payment service is told of the end. Every refund made
 * from then on counts towards it, also where the end itself is written down
 * later than that. Null where nothing was to be given, and on rows from
 * before: those count from the end.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const periods = metaTable('membership_periods');
  if (!(await columnExists(db, c.dialect, periods, 'end_refund_at'))) await db.schema.alterTable(periods).addColumn('end_refund_at', c.ts).execute();
}
