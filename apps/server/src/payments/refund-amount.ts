// SPDX-License-Identifier: MIT
/**
 * A PART OF THE MONEY GOES BACK (`refundOn.amount`): the sum the app worked
 * out for a move, read off the row the move left, and what of it was not paid
 * online. `refund-moves.ts` gives the online part back; the rest (cash, a
 * transfer, a voucher) is a person's to give, and is marked with its sum.
 */
import { currencyScale, ratioText, toRatio } from '@adminium/manifest';
import { keptPaymentsRepo, type PayableProfile, type PayableRef, type PaymentAttempt } from '@adminium/meta';
import { sql } from 'kysely';

import type { Row } from '../crud/mask.js';
import { fromMinorUnits, type PayableSources } from './payables.js';
import type { RefundDeps } from './refunds.js';

type Mapping = NonNullable<PayableProfile['mapping']>;

/** A stored amount in the currency's smallest unit; a finer part is rounded as the currency is written (half away from nothing). Empty is nothing. */
function smallest(value: unknown, unit: 'units' | 'minor' | null, scale: number): bigint {
  const ratio = toRatio(value);
  return ratio === null ? 0n : BigInt(ratioText(ratio, unit === 'minor' ? 0 : scale).replace('.', ''));
}

const written = (units: bigint, scale: number): string => fromMinorUnits(String(units > 0n ? units : 0n), scale) ?? '0';

/** The sum an app's column says goes back, in the currency's places; null where nothing does (empty, 0, or less). */
export function sumToGive(value: unknown, unit: 'units' | 'minor' | null, scale: number): string | null {
  const units = smallest(value, unit, scale);
  return units > 0n ? written(units, scale) : null;
}

/** Whether a column that says "voided" says so. */
const says = (value: unknown): boolean => value !== null && value !== undefined && value !== false && value !== 0 && !['', '0', 'f', 'false'].includes(String(value));

/**
 * What the record holds of money that was not paid online: its payments by
 * hand, less what the app says went back of each. `online`: every online
 * payment ever begun for it.
 */
export async function paidByHand(deps: Pick<RefundDeps, 'meta'> & { sources: Pick<PayableSources, 'table'> }, mapping: Mapping, ref: PayableRef, key: unknown, online: readonly PaymentAttempt[], currency: string): Promise<string> {
  const scale = currencyScale(currency);
  const own = mapping.payments;
  let held = 0n;
  for (const one of await keptPaymentsRepo(deps.meta).forPayable(ref)) {
    if (!one.voided && one.attemptId === null && one.mode === 'live') held += smallest(one.amount, null, scale) - smallest(one.refundedAmount, null, scale);
  }
  if (own.kind !== 'table' || ref.connectionId === null) return written(held, scale);
  const payments = await deps.sources.table(ref.connectionId, own.table);
  if (payments === null) return written(held, scale);
  const { db } = payments.target;
  const ours = new Set(online.map((one) => one.id));
  const rows = ((await db.selectFrom(payments.table.id as never).selectAll().where(sql.ref(own.link), '=', key).execute()) as Row[]).filter((row) => !ours.has(String(row[own.reference] ?? '')) && !(own.voided !== null && says(row[own.voided])));
  for (const row of rows) held += smallest(row[own.amount], own.amountUnit, scale) - [own.refunded, own.refundedElsewhere].reduce((gone, column) => gone + (column == null ? 0n : smallest(row[column], own.amountUnit, scale)), 0n);
  const refunds = mapping.refunds?.model === 'rows' ? mapping.refunds : null;
  const [pk] = payments.table.primaryKey;
  const refundTable = refunds === null || pk === undefined || rows.length === 0 ? null : await deps.sources.table(ref.connectionId, refunds.table);
  if (refunds !== null && refundTable !== null) {
    const given = (await refundTable.target.db.selectFrom(refundTable.table.id as never).select(sql<unknown>`${sql.ref(refunds.amount)}`.as('amount')).where(sql.ref(refunds.payment), 'in', rows.map((row) => row[pk!])).execute()) as Row[];
    for (const row of given) held -= smallest(row['amount'], own.amountUnit, scale);
  }
  return written(held, scale);
}
