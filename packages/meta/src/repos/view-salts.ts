// SPDX-License-Identifier: AGPL-3.0-only
/**
 * viewSaltsRepo — adminium_view_salts (0169): one random salt per install and
 * day, so every process hashes a visitor alike that day (plan 89 V4, N13).
 *
 * {@link ViewSaltsRepo.saltOf} answers the day's salt, making it when there is
 * none: two processes making it at once both read the one that was kept.
 * {@link ViewSaltsRepo.held} and {@link ViewSaltsRepo.forget} let the server
 * delete each day's salt as soon as the day has ended in its install's zone.
 */
import { randomBytes } from 'node:crypto';

import type { MetaDb } from '../connect.js';
import { VIEW_SALT_WIDTH } from '../migrations/0169_view_visitors.js';
import { affected, isDuplicateKeyError } from './util.js';

export { VIEW_SALT_WIDTH };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function viewSaltsRepo(meta: MetaDb) {
  const { db } = meta;
  const read = async (installId: string, day: string): Promise<string | null> =>
    (await db.selectFrom('adminium_view_salts').select('salt').where('installId', '=', installId).where('day', '=', day).executeTakeFirst())?.salt ?? null;

  return {
    /** The install's salt of the day (`YYYY-MM-DD`), made when there is none. */
    async saltOf(installId: string, day: string): Promise<string> {
      if (!DAY_RE.test(day)) throw new Error('A salt\'s day is written YYYY-MM-DD.');
      const held = await read(installId, day);
      if (held !== null) return held;
      const salt = randomBytes(32).toString('base64url');
      try {
        await db.insertInto('adminium_view_salts').values({ installId, day, salt }).execute();
        return salt;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
        const kept = await read(installId, day);
        if (kept === null) throw error;
        return kept;
      }
    },

    /** Every salt kept: install and day. */
    async held(): Promise<{ installId: string; day: string }[]> {
      return db.selectFrom('adminium_view_salts').select(['installId', 'day']).orderBy('installId').orderBy('day').execute();
    },

    /** Deletes an install's salts of the days before `day`. Answers how many went. */
    async forget(installId: string, day: string): Promise<number> {
      const res = await db.deleteFrom('adminium_view_salts').where('installId', '=', installId).where('day', '<', day).executeTakeFirst();
      return affected(res.numDeletedRows);
    },
  };
}

export type ViewSaltsRepo = ReturnType<typeof viewSaltsRepo>;
