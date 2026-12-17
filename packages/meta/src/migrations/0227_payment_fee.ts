// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0227 — what the payment service kept of a payment (plan 92 LA16, LM2).
 *
 * ─── `adminium_payment_attempts.fee_amount`, `.fee_currency` ───────────────
 * The service's own fee for taking the payment, as it says once the money is
 * settled (Stripe's balance transaction `fee`, PayPal's `paypal_fee`): a
 * decimal in major units and its currency, which may differ from the
 * payment's. Kept so the app's payments table, and a ledger that dates its
 * lines from it, can carry the fee beside the money taken. Null for every
 * payment before this wave and for a service that does not say.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const attempts = metaTable('payment_attempts');
  if (!(await columnExists(db, c.dialect, attempts, 'fee_amount'))) await db.schema.alterTable(attempts).addColumn('fee_amount', c.str(32)).execute();
  if (!(await columnExists(db, c.dialect, attempts, 'fee_currency'))) await db.schema.alterTable(attempts).addColumn('fee_currency', c.str(3)).execute();
}
