// SPDX-License-Identifier: MIT
/**
 * Wave 0273 — money given back that no refund here says.
 *
 * `adminium_payment_attempts.owed_given`: what a person ticked off as paid
 * another way, and what the payment service says it gave back that was not
 * heard of yet. It counts as given wherever it is worked out what is still
 * owed, also after the mark it belonged to is gone. Null for nothing.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const attempts = metaTable('payment_attempts');
  if (!(await columnExists(db, c.dialect, attempts, 'owed_given'))) await db.schema.alterTable(attempts).addColumn('owed_given', c.json).execute();
}
