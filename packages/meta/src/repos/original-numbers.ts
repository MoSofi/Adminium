// SPDX-License-Identifier: MIT
/**
 * The number an original is being made under, held from before it is asked
 * whose the number is until the original is written: one row at a time
 * (wave 0297). Given back by `markOriginal`, in the transaction that writes
 * the original, or by {@link release}.
 */
import { randomUUID } from 'node:crypto';

import type { Kysely } from 'kysely';

import type { MetaDb } from '../connect.js';
import type { MetaDB } from '../schema/tables.js';
import { affected, isDuplicateKeyError } from './util.js';

/** Who asks for a number: the digest of the number in its series, and of the row its document is made of. */
export interface NumberClaim {
  key: string;
  holder: string;
}

/** The number, held: the token is of this one hold, so that one given back or taken over is not mistaken for the next. */
export interface NumberHold extends NumberClaim {
  token: string;
}

export function originalNumbersRepo(meta: Pick<MetaDb, 'db'>) {
  const db = meta.db as unknown as Kysely<MetaDB>;
  return {
    /**
     * The number, held for this row from now on, or null: another row has it. Of one that its own row holds already the
     * hold is shared, so that a document whose making stopped halfway is made as soon as somebody tries again; another
     * row's, held since before `staleBefore`, was left behind, and is taken over.
     */
    async hold({ key, holder }: NumberClaim, at: number, staleBefore: number): Promise<NumberHold | null> {
      const token = randomUUID();
      try {
        await db.insertInto('adminium_original_numbers').values({ claimKey: key, holder, token, madeAt: at }).execute();
        return { key, holder, token };
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      const own = await db.updateTable('adminium_original_numbers').set({ madeAt: at }).where('claimKey', '=', key).where('holder', '=', holder).executeTakeFirst();
      if (affected(own.numUpdatedRows) > 0) {
        // Given back in between, it is asked for again.
        const shared = await db.selectFrom('adminium_original_numbers').select('token').where('claimKey', '=', key).where('holder', '=', holder).executeTakeFirst();
        return shared === undefined ? null : { key, holder, token: shared.token };
      }
      const left = await db.updateTable('adminium_original_numbers').set({ holder, token, madeAt: at }).where('claimKey', '=', key).where('madeAt', '<', staleBefore).executeTakeFirst();
      return affected(left.numUpdatedRows) > 0 ? { key, holder, token } : null;
    },

    async release({ key, token }: NumberHold): Promise<void> {
      await db.deleteFrom('adminium_original_numbers').where('claimKey', '=', key).where('token', '=', token).execute();
    },
  };
}
