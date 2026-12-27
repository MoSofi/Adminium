// SPDX-License-Identifier: MIT
/**
 * What really moved. The books hold money that went from one hand to another,
 * once, on the day it did. Adminium knows a payment in more states than that:
 * a refund that is owed, asked for or on its way; one the service refuses days
 * later; a dispute the bank has not decided; a payment made to try things out.
 * Whoever makes the books' documents asks here instead of reading the states.
 */
import { DEMO_PAYMENT_KEY } from '@adminium/add-on-contracts';
import { appTablesRepo, type MetaDb, type OutsidePart, type PaymentAttempt, type RefundRow } from '@adminium/meta';

import { sampleKeyOf, sampleKeysOf } from '../apps/sample-ledger.js';
import type { SendRow } from '../outside-sends/service.js';
import { isOfDispute } from '../payments/dispute-rows.js';
import { pkOfRowKey, type PayableSources } from '../payments/payables.js';

/** Money that went back after a payment, or that came back again because its refund failed or its dispute was won. */
export interface Moved {
  /** One for each movement, the same at every reading. */
  ref: string;
  way: 'back' | 'returned';
  because: 'refund' | 'dispute';
  /** Decimal text in `currency`, which for a bank's money need not be the payment's. */
  amount: string;
  currency: string;
  at: number;
}

/** Providers whose payments are never real money, in any mode. */
export const NOT_REAL: readonly string[] = [DEMO_PAYMENT_KEY];
/** A payment with real money in it. A test one and one of the demo service have none, whatever state they show. */
export const realMoney = (one: Pick<PaymentAttempt, 'mode' | 'provider'>): boolean => one.mode === 'live' && !NOT_REAL.includes(one.provider);

/**
 * What went back of one payment. Read from its refunds alone: a lost dispute
 * is one of them, less what was refunded during it, so the same money is
 * never in here twice. What is owed, asked for or on its way is not in here;
 * neither is a refund that was refused before it was ever done.
 */
export function movedBack(attempt: Pick<PaymentAttempt, 'id' | 'mode' | 'provider' | 'dispute'>, refunds: readonly RefundRow[]): Moved[] {
  if (!realMoney(attempt)) return [];
  const { id, dispute } = attempt;
  // A dispute won after all: the bank's own day for it, not the one it was heard on.
  const won = dispute !== null && dispute.outcome === 'won' ? { of: { id, dispute }, at: dispute.closedAt } : null;
  const out: Moved[] = [];
  for (const one of refunds) {
    if (one.settledAt === null) continue;
    const about = { because: one.source === 'dispute' ? 'dispute' : 'refund', amount: one.amount, currency: one.currency } as const;
    out.push({ ref: `back:${one.id}`, way: 'back', ...about, at: one.occurredAt ?? one.settledAt });
    if (one.state === 'failed') out.push({ ref: `returned:${one.id}`, way: 'returned', ...about, at: (won !== null && isOfDispute(one, won.of) ? won.at : null) ?? one.undoneAt ?? one.updatedAt });
  }
  return out;
}

/** The rows among these that are sample data: what an app came with, and all that a rehearsal made. */
export async function sampleRowsAmong(meta: MetaDb, sources: Pick<PayableSources, 'table'>, parts: readonly OutsidePart[]): Promise<SendRow[]> {
  const tables = new Map<string, OutsidePart[]>();
  for (const part of parts) {
    const at = JSON.stringify([part.connectionId, part.tableName]);
    tables.set(at, [...(tables.get(at) ?? []), part]);
  }
  const out = new Map<string, SendRow>();
  for (const [at, rows] of tables) {
    const { connectionId, tableName } = rows[0]!;
    // Most databases hold none, and then nothing is asked of them.
    if (!(await appTablesRepo(meta).forConnection(connectionId)).some((one) => one.role === 'sample-ledger' && one.state === 'created')) continue;
    const found = await sources.table(connectionId, tableName);
    if (found === null) continue;
    const samples = await sampleKeysOf(meta, found.target.db, connectionId, found.table);
    for (const { rowKey } of samples.size === 0 ? [] : rows) {
      const pk = pkOfRowKey(found.table, rowKey);
      const key = pk === null ? null : sampleKeyOf(found.table, pk);
      if (key !== null && samples.has(key)) out.set(`${at}${rowKey}`, { connectionId, tableName, rowKey });
    }
  }
  return [...out.values()];
}
