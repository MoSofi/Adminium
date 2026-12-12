// SPDX-License-Identifier: AGPL-3.0-only
/**
 * outboxDayCountsRepo — adminium_outbox_day_counts (0161): how many messages
 * of a capped producer (`dailyCap`) one install let go on one day.
 *
 * `take` is the one way a message counts: it takes a place under the cap in
 * one statement, so two messages queued at once never both take the last
 * one. A message that found no place waits for a person; releasing it later
 * takes nothing (a person decided it goes). A message whose row was not
 * written after all gives its place back (`giveBack`): the count lives in
 * meta, the message in the app's database, so no one transaction holds both.
 */
import type { MetaDb } from '../connect.js';
import { OUTBOX_DAY_KIND_WIDTH } from '../migrations/0161_legal_texts.js';
import { isDuplicateKeyError } from './util.js';

export function outboxDayCountsRepo(meta: MetaDb) {
  const { db } = meta;
  const check = (kind: string, day: string): void => {
    if (kind.length === 0 || kind.length > OUTBOX_DAY_KIND_WIDTH) throw new Error('An outbox kind is empty or longer than its column.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('A day is written YYYY-MM-DD.');
  };
  return {
    /** How many the install let go of this kind on this day. */
    async used(manifestId: string, kind: string, day: string): Promise<number> {
      const row = await db.selectFrom('adminium_outbox_day_counts').select('amount').where('manifestId', '=', manifestId).where('kind', '=', kind).where('day', '=', day).executeTakeFirst();
      return row === undefined ? 0 : Number(row.amount);
    },

    /** Take one place under `cap` for the day: true when it was free, false when the day is full. */
    async take(manifestId: string, kind: string, day: string, cap: number): Promise<boolean> {
      check(kind, day);
      if (!Number.isSafeInteger(cap) || cap < 1) return false;
      const raise = async (): Promise<boolean> => {
        const updated = await db
          .updateTable('adminium_outbox_day_counts')
          .set((eb) => ({ amount: eb('amount', '+', 1) }))
          .where('manifestId', '=', manifestId)
          .where('kind', '=', kind)
          .where('day', '=', day)
          .where('amount', '<', cap)
          .executeTakeFirst();
        return Number(updated.numUpdatedRows) > 0;
      };
      if (await raise()) return true;
      try {
        await db.insertInto('adminium_outbox_day_counts').values({ manifestId, kind, day, amount: 1 }).execute();
        return true;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        // Its row is there: made by another message just now, or the day is full.
        return raise();
      }
    },

    /** Give back a place `take` gave, when the message that took it was not kept after all. Never below nothing. */
    async giveBack(manifestId: string, kind: string, day: string): Promise<void> {
      check(kind, day);
      await db
        .updateTable('adminium_outbox_day_counts')
        .set((eb) => ({ amount: eb('amount', '-', 1) }))
        .where('manifestId', '=', manifestId)
        .where('kind', '=', kind)
        .where('day', '=', day)
        .where('amount', '>', 0)
        .execute();
    },
  };
}

export type OutboxDayCountsRepo = ReturnType<typeof outboxDayCountsRepo>;
