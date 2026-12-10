// SPDX-License-Identifier: AGPL-3.0-only
/**
 * customerActivityRepo — adminium_customer_activity (0171): what a signed-in
 * customer looked at (plan 89 S6, WD-1).
 *
 * Written only by the server's counter, where the customer said yes
 * (`link`); each write keeps at most {@link ACTIVITY_PER_CUSTOMER} rows per
 * customer row, the newest (FP-20). Read per customer row, newest first;
 * deleted per customer row (the person erased, their yes withdrawn) and
 * swept by age.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { VIEW_INSTALL_WIDTH, VIEW_THING_WIDTH } from '../migrations/0096_view_days.js';
import { ACTIVITY_ENTRY_WIDTH, ACTIVITY_ROW_WIDTH, ACTIVITY_TABLE_WIDTH } from '../migrations/0171_customer_activity.js';
import { affected } from './util.js';

export { ACTIVITY_ENTRY_WIDTH, ACTIVITY_ROW_WIDTH, ACTIVITY_TABLE_WIDTH };

/** The most rows kept per customer row: the newest (FP-20). */
export const ACTIVITY_PER_CUSTOMER = 500;

/** One look. */
export interface CustomerActivityInput {
  installId: string;
  entry: string;
  claimedTable: string;
  claimedRow: string;
  thing: string;
  at: number;
}

export interface CustomerActivityRow extends CustomerActivityInput {
  id: string;
}

/** A customer's row. */
export interface ClaimedRowKey {
  installId?: string | undefined;
  claimedTable: string;
  claimedRow: string;
}

function fits(one: CustomerActivityInput): boolean {
  return (
    one.installId.length > 0 &&
    one.installId.length <= VIEW_INSTALL_WIDTH &&
    one.entry.length <= ACTIVITY_ENTRY_WIDTH &&
    one.claimedTable.length > 0 &&
    one.claimedTable.length <= ACTIVITY_TABLE_WIDTH &&
    one.claimedRow.length > 0 &&
    one.claimedRow.length <= ACTIVITY_ROW_WIDTH &&
    one.thing.length > 0 &&
    one.thing.length <= VIEW_THING_WIDTH &&
    Number.isSafeInteger(one.at)
  );
}

export function customerActivityRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_customer_activity' as const;
  const scope = (key: ClaimedRowKey) => {
    let q = db.selectFrom(table).where('claimedTable', '=', key.claimedTable).where('claimedRow', '=', key.claimedRow);
    if (key.installId !== undefined) q = q.where('installId', '=', key.installId);
    return q;
  };

  return {
    /** Adds looks (one past a column's width is dropped), then keeps each customer's newest {@link ACTIVITY_PER_CUSTOMER}. Answers how many were kept. */
    async add(rows: readonly CustomerActivityInput[]): Promise<number> {
      const kept = rows.filter(fits);
      if (kept.length === 0) return 0;
      for (let at = 0; at < kept.length; at += 200) {
        await db
          .insertInto(table)
          .values(kept.slice(at, at + 200).map((one) => ({ id: newId('cact'), ...one })))
          .execute();
      }
      const customers = new Map(kept.map((one) => [JSON.stringify([one.installId, one.claimedTable, one.claimedRow]), one]));
      for (const one of customers.values()) {
        const key = { installId: one.installId, claimedTable: one.claimedTable, claimedRow: one.claimedRow };
        const cut = await scope(key).select(['at', 'id']).orderBy('at', 'desc').orderBy('id', 'desc').offset(ACTIVITY_PER_CUSTOMER).limit(1).executeTakeFirst();
        if (cut === undefined) continue;
        await db
          .deleteFrom(table)
          .where('installId', '=', key.installId)
          .where('claimedTable', '=', key.claimedTable)
          .where('claimedRow', '=', key.claimedRow)
          .where((eb) => eb.or([eb('at', '<', cut.at), eb.and([eb('at', '=', cut.at), eb('id', '<=', cut.id)])]))
          .execute();
      }
      return kept.length;
    },

    /** A customer's looks, newest first. */
    async list(key: ClaimedRowKey, opts: { limit?: number } = {}): Promise<CustomerActivityRow[]> {
      const rows = await scope(key)
        .selectAll()
        .orderBy('at', 'desc')
        .orderBy('id', 'desc')
        .limit(Math.min(Math.max(opts.limit ?? ACTIVITY_PER_CUSTOMER, 1), ACTIVITY_PER_CUSTOMER))
        .execute();
      return rows.map((row) => ({ ...row, at: Number(row.at) }));
    },

    /** Deletes a customer's looks (erased, or their yes withdrawn). Answers how many went. */
    async deleteClaimed(key: ClaimedRowKey): Promise<number> {
      let q = db.deleteFrom(table).where('claimedTable', '=', key.claimedTable).where('claimedRow', '=', key.claimedRow);
      if (key.installId !== undefined) q = q.where('installId', '=', key.installId);
      return affected((await q.executeTakeFirst()).numDeletedRows);
    },

    /** Every look: a signed-in customer's activity turned off everywhere. */
    async deleteAll(): Promise<number> {
      return affected((await db.deleteFrom(table).executeTakeFirst()).numDeletedRows);
    },

    /** The sweep: every look before `at` (epoch ms). */
    async purgeBefore(at: number): Promise<number> {
      return affected((await db.deleteFrom(table).where('at', '<', at).executeTakeFirst()).numDeletedRows);
    },
  };
}

export type CustomerActivityRepo = ReturnType<typeof customerActivityRepo>;
