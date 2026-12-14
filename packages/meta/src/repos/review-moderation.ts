// SPDX-License-Identifier: AGPL-3.0-only
/**
 * reviewModerationRepo — adminium_review_holds and adminium_review_deletions
 * (0185): what Adminium keeps of a review beside the add-on's own row, by the
 * review's name on a connection (its app and the row it reviews).
 *
 * A hold keeps codes only, never the words that matched; a deletion keeps
 * the reason, the stars, who and when, never the words or the name.
 */
import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { REVIEW_APP_WIDTH, REVIEW_SUBJECT_KEY_WIDTH, REVIEW_SUBJECT_TABLE_WIDTH } from '../migrations/0185_review_moderation.js';
import { affected, isDuplicateKeyError, readBool, writeBool } from './util.js';

/** A review, by its name on a connection. */
export interface ReviewName {
  connectionId: string;
  app: string;
  subjectTable: string;
  subjectKey: string;
}

export interface ReviewHold extends ReviewName {
  /** The filter's codes, in its order. */
  reasons: string[];
  /** Why it is never published, or null. */
  private: 'site-off' | 'not-allowed' | null;
  mode: 'check' | 'hold' | 'open';
  held: boolean;
  createdAt: number;
}

export interface ReviewDeletion extends ReviewName {
  reason: string;
  stars: number;
  deletedBy: string | null;
  deletedAt: number;
}

function fits(name: ReviewName): void {
  if (name.app.length > REVIEW_APP_WIDTH || name.subjectTable.length > REVIEW_SUBJECT_TABLE_WIDTH || name.subjectKey.length > REVIEW_SUBJECT_KEY_WIDTH) throw new Error('A review name is longer than its columns.');
}

export function reviewModerationRepo(meta: MetaDb) {
  const { db } = meta;
  const holdOf = (row: { connectionId: string; app: string; subjectTable: string; subjectKey: string; reasons: string; private: string | null; mode: string; held: unknown; createdAt: number | string }): ReviewHold => ({
    connectionId: row.connectionId,
    app: row.app,
    subjectTable: row.subjectTable,
    subjectKey: row.subjectKey,
    reasons: row.reasons === '' ? [] : row.reasons.split(','),
    private: row.private === 'site-off' || row.private === 'not-allowed' ? row.private : null,
    mode: row.mode === 'hold' || row.mode === 'open' ? row.mode : 'check',
    held: readBool(row.held),
    createdAt: Number(row.createdAt),
  });
  return {
    /** The hold of a review as it was taken: written again over an older one (a take whose source write did not land). */
    async keepHold(hold: Omit<ReviewHold, 'createdAt'>, at: number = Date.now()): Promise<void> {
      fits(hold);
      const values = { reasons: hold.reasons.join(','), private: hold.private, mode: hold.mode, held: writeBool(meta, hold.held), createdAt: at };
      await db.transaction().execute(async (trx) => {
        await trx
          .deleteFrom('adminium_review_holds')
          .where('connectionId', '=', hold.connectionId)
          .where('app', '=', hold.app)
          .where('subjectTable', '=', hold.subjectTable)
          .where('subjectKey', '=', hold.subjectKey)
          .execute();
        await trx.insertInto('adminium_review_holds').values({ id: newId('rvh'), connectionId: hold.connectionId, app: hold.app, subjectTable: hold.subjectTable, subjectKey: hold.subjectKey, ...values }).execute();
      });
    },

    /** A review's hold, or null when it has none (taken before holds were kept). */
    async holdOf(name: ReviewName): Promise<ReviewHold | null> {
      const row = await db
        .selectFrom('adminium_review_holds')
        .selectAll()
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('subjectTable', '=', name.subjectTable)
        .where('subjectKey', '=', name.subjectKey)
        .executeTakeFirst();
      return row === undefined ? null : holdOf(row as never);
    },

    /** The holds of one app's reviews on a connection, by their rows' names: what the Reviews screen shows beside each. */
    async holdsOf(connectionId: string, app: string, subjects: readonly { subjectTable: string; subjectKey: string }[]): Promise<ReviewHold[]> {
      if (subjects.length === 0) return [];
      const rows = await db
        .selectFrom('adminium_review_holds')
        .selectAll()
        .where('connectionId', '=', connectionId)
        .where('app', '=', app)
        .where('subjectKey', 'in', [...new Set(subjects.map((one) => one.subjectKey))])
        .execute();
      const wanted = new Set(subjects.map((one) => `${one.subjectTable}\u0000${one.subjectKey}`));
      return rows.map((row) => holdOf(row as never)).filter((hold) => wanted.has(`${hold.subjectTable}\u0000${hold.subjectKey}`));
    },

    /** A review's hold forgotten: the review is gone. */
    async dropHold(name: ReviewName): Promise<void> {
      await db
        .deleteFrom('adminium_review_holds')
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('subjectTable', '=', name.subjectTable)
        .where('subjectKey', '=', name.subjectKey)
        .execute();
    },

    /** A review deleted, kept for good. False when one is kept already for its row. */
    async keepDeletion(deletion: Omit<ReviewDeletion, 'deletedAt'>, at: number = Date.now()): Promise<boolean> {
      fits(deletion);
      try {
        await db
          .insertInto('adminium_review_deletions')
          .values({ id: newId('rvd'), connectionId: deletion.connectionId, app: deletion.app, subjectTable: deletion.subjectTable, subjectKey: deletion.subjectKey, reason: deletion.reason, stars: deletion.stars, deletedBy: deletion.deletedBy, deletedAt: at })
          .execute();
        return true;
      } catch (error) {
        if (isDuplicateKeyError(error)) return false;
        throw error;
      }
    },

    /** Whether a row's review was deleted: it is never reviewed again. */
    async wasDeleted(name: ReviewName): Promise<boolean> {
      const row = await db
        .selectFrom('adminium_review_deletions')
        .select('id')
        .where('connectionId', '=', name.connectionId)
        .where('app', '=', name.app)
        .where('subjectTable', '=', name.subjectTable)
        .where('subjectKey', '=', name.subjectKey)
        .executeTakeFirst();
      return row !== undefined;
    },

    /** How many reviews were deleted on a connection. */
    async countDeletions(connectionId: string): Promise<number> {
      const row = await db.selectFrom('adminium_review_deletions').select((eb) => eb.fn.countAll<number | string | bigint>().as('n')).where('connectionId', '=', connectionId).executeTakeFirst();
      return Number(row?.n ?? 0);
    },

    /** A connection's holds and deletions forgotten: kept rows of nothing. Answers how many went. */
    async forgetConnection(connectionId: string): Promise<number> {
      const holds = affected((await db.deleteFrom('adminium_review_holds').where('connectionId', '=', connectionId).executeTakeFirst()).numDeletedRows);
      const deletions = affected((await db.deleteFrom('adminium_review_deletions').where('connectionId', '=', connectionId).executeTakeFirst()).numDeletedRows);
      return holds + deletions;
    },
  };
}

export type ReviewModerationRepo = ReturnType<typeof reviewModerationRepo>;
