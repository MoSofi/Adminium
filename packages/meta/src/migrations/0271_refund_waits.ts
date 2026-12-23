// SPDX-License-Identifier: MIT
/**
 * Wave 0271 — money that is to go back, written down before anything can stop
 * it.
 *
 * `adminium_membership_periods.end_refund`: what staff give back of a period's
 * charge as they end its membership, written before the end itself, so a server
 * stopped in between gives it back later. Null where they gave nothing.
 *
 * `adminium_payment_attempts.owed_waits`: what is asked again by itself once the
 * bank has decided a dispute on the payment. Kept past a lost one: it may still
 * be won.
 *
 * `adminium_payment_attempts.dispute_took`: what the bank took with a lost
 * dispute, all of it. A refund on its way then counts as part of it; one that
 * fails later was not, and the difference is written down from this.
 *
 * `dispute_checked_at`, `dispute_checked_by`, `dispute_check_note`: who looked at
 * the payment's dispute. It was the payment's one check until now, which also
 * ticked off what the dispute hid: a check made since an open dispute began was a
 * look at that dispute, and moves over.
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const periods = metaTable('membership_periods');
  const attempts = metaTable('payment_attempts');
  if (!(await columnExists(db, c.dialect, periods, 'end_refund'))) await db.schema.alterTable(periods).addColumn('end_refund', c.str(40)).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'owed_waits'))) await db.schema.alterTable(attempts).addColumn('owed_waits', c.json).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'dispute_took'))) await db.schema.alterTable(attempts).addColumn('dispute_took', c.json).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'dispute_checked_by'))) await db.schema.alterTable(attempts).addColumn('dispute_checked_by', c.id).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'dispute_check_note'))) await db.schema.alterTable(attempts).addColumn('dispute_check_note', c.str(500)).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'dispute_checked_at'))) await db.schema.alterTable(attempts).addColumn('dispute_checked_at', c.ts).execute();
  const table = sql.table(attempts);
  // In two steps: MySQL reads a column set earlier in the same statement as its new value.
  await sql`update ${table} set dispute_checked_at = checked_at, dispute_checked_by = checked_by, dispute_check_note = check_note where dispute_state = 'open' and checked_at is not null and checked_at >= disputed_at and dispute_checked_at is null`.execute(db);
  await sql`update ${table} set checked_at = null, checked_by = null, check_note = null, check_code = null where dispute_state = 'open' and problem_code is not null and dispute_checked_at is not null and checked_at = dispute_checked_at`.execute(db);
}
