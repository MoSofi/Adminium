// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0226 — when a refund happened at the payment service (plan 92 LA21).
 *
 * ─── `adminium_refunds.occurred_at` ────────────────────────────────────────
 * The moment the service says the refund was made (Stripe's refund
 * `created`, PayPal's `create_time`), or, where it says none, the moment its
 * refund event was made. A refund made in the service's own dashboard used to
 * be dated only by when Adminium heard of it: a ledger that dates its lines
 * by money moving needs the service's own moment. Null for every refund
 * before this wave and for one the service never dated: the money event then
 * takes when it succeeded.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const refunds = metaTable('refunds');
  if (!(await columnExists(db, c.dialect, refunds, 'occurred_at'))) await db.schema.alterTable(refunds).addColumn('occurred_at', c.ts).execute();
}
