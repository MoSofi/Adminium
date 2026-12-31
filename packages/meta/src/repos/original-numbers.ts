// SPDX-License-Identifier: MIT
/**
 * The number an original is being made under, held from before it is asked
 * whose the number is until the original is written: one row at a time
 * (wave 0297). Given back by `markOriginal`, in the transaction that writes
 * the original, or by {@link release}.
 */
import type { Kysely } from 'kysely';

import type { MetaDb } from '../connect.js';
import type { MetaDB } from '../schema/tables.js';
import { affected, isDuplicateKeyError } from './util.js';

export interface NumberHold {
  key: string;
  holder: string;
}

export function originalNumbersRepo(meta: Pick<MetaDb, 'db'>) {
  const db = meta.db as unknown as Kysely<MetaDB>;
  return {
    /**
     * Whether the number is the holder's from now on. What a row held itself it goes on holding, so that one whose
     * making stopped halfway is made as soon as somebody tries again; another row's, held since before `staleBefore`,
     * was left behind, and is taken over.
     */
    async hold({ key, holder }: NumberHold, at: number, staleBefore: number): Promise<boolean> {
      try {
        await db.insertInto('adminium_original_numbers').values({ claimKey: key, holder, madeAt: at }).execute();
        return true;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
      const rows = await db.updateTable('adminium_original_numbers').set({ holder, madeAt: at }).where('claimKey', '=', key).where((eb) => eb.or([eb('holder', '=', holder), eb('madeAt', '<', staleBefore)])).executeTakeFirst();
      return affected(rows.numUpdatedRows) > 0;
    },

    async release({ key, holder }: NumberHold): Promise<void> {
      await db.deleteFrom('adminium_original_numbers').where('claimKey', '=', key).where('holder', '=', holder).execute();
    },
  };
}
