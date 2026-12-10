// SPDX-License-Identifier: AGPL-3.0-only
/**
 * insightsRepo — adminium_insights (0164): a board's Insights lines (plan 89 D4).
 *
 * The board's own row (figure `''`) says when its card was last shown and when
 * the nightly job last read it; one row per figure says how far that figure
 * moved when the job read it. Written by the job ({@link InsightsRepo.replace},
 * every line of a board at once) and by the card being shown
 * ({@link InsightsRepo.markViewed}, at most once an hour a board). Never read
 * as a person's figures: the card reads each line's figure again, as the
 * person looking.
 */
import { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { INSIGHT_BOARD_WIDTH, INSIGHT_FIGURE_WIDTH } from '../migrations/0164_insights.js';
import { HOUR_MS, isDuplicateKeyError, packJson, readJsonOrNull } from './util.js';

export { INSIGHT_BOARD_WIDTH, INSIGHT_FIGURE_WIDTH };

/** How far one figure moved, as the job read it. */
export const insightLineSchema = z.object({
  /** What the lines are ranked by: the size of the change, `|deltaPct|`. */
  score: z.number().finite(),
  deltaPct: z.number().finite(),
  value: z.number().finite(),
  prior: z.number().finite(),
});
export type InsightLine = z.infer<typeof insightLineSchema>;

export interface StoredInsight {
  figureId: string;
  line: InsightLine;
  computedAt: number;
}

export interface InsightBoard {
  boardId: string;
  viewedAt: number;
  computedAt: number;
}

/** A board's own row is written again at most this often when its card is shown. */
export const INSIGHT_VIEW_STAMP_MS = HOUR_MS;

export function insightsRepo(meta: MetaDb) {
  const { db } = meta;

  async function boardRow(boardId: string): Promise<InsightBoard | null> {
    const row = await db.selectFrom('adminium_insights').select(['boardId', 'viewedAt', 'computedAt']).where('boardId', '=', boardId).where('figureId', '=', '').executeTakeFirst();
    return row === undefined ? null : { boardId: row.boardId, viewedAt: Number(row.viewedAt), computedAt: Number(row.computedAt) };
  }

  return {
    board: boardRow,

    /** The card was shown: the board is one the job reads, for 14 days. Returns whether a row was written. */
    async markViewed(boardId: string, at: number): Promise<boolean> {
      const board = await boardRow(boardId);
      if (board === null) {
        try {
          await db.insertInto('adminium_insights').values({ boardId, figureId: '', line: null, computedAt: 0, viewedAt: at }).execute();
          return true;
        } catch (error) {
          // Shown in two places at once: the other wrote it.
          if (isDuplicateKeyError(error)) return false;
          throw error;
        }
      }
      if (at - board.viewedAt < INSIGHT_VIEW_STAMP_MS) return false;
      await db.updateTable('adminium_insights').set({ viewedAt: at }).where('boardId', '=', boardId).where('figureId', '=', '').execute();
      return true;
    },

    /** Boards whose card was shown since `since`, the one read longest ago first: what a night's run resumes by. */
    async shownSince(since: number): Promise<InsightBoard[]> {
      const rows = await db
        .selectFrom('adminium_insights')
        .select(['boardId', 'viewedAt', 'computedAt'])
        .where('figureId', '=', '')
        .where('viewedAt', '>=', since)
        .orderBy('computedAt', 'asc')
        .orderBy('boardId', 'asc')
        .execute();
      return rows.map((row) => ({ boardId: row.boardId, viewedAt: Number(row.viewedAt), computedAt: Number(row.computedAt) }));
    },

    /** A board's lines, the biggest move first. */
    async linesOf(boardId: string): Promise<StoredInsight[]> {
      const rows = await db.selectFrom('adminium_insights').select(['figureId', 'line', 'computedAt']).where('boardId', '=', boardId).where('figureId', '<>', '').execute();
      const lines: StoredInsight[] = [];
      for (const row of rows) {
        const line = insightLineSchema.safeParse(readJsonOrNull(row.line));
        if (line.success) lines.push({ figureId: row.figureId, line: line.data, computedAt: Number(row.computedAt) });
      }
      return lines.sort((a, b) => b.line.score - a.line.score || a.figureId.localeCompare(b.figureId));
    },

    /** Every line of a board at once, and the board marked read at `at` (its lines too when there are none). */
    async replace(boardId: string, lines: readonly { figureId: string; line: InsightLine }[], at: number): Promise<void> {
      await db.transaction().execute(async (trx) => {
        await trx.deleteFrom('adminium_insights').where('boardId', '=', boardId).where('figureId', '<>', '').execute();
        if (lines.length > 0) {
          await trx
            .insertInto('adminium_insights')
            .values(lines.map((one) => ({ boardId, figureId: one.figureId, line: packJson(insightLineSchema.parse(one.line)), computedAt: at, viewedAt: 0 })))
            .execute();
        }
        const updated = await trx.updateTable('adminium_insights').set({ computedAt: at }).where('boardId', '=', boardId).where('figureId', '=', '').executeTakeFirst();
        if (Number(updated.numUpdatedRows) === 0) await trx.insertInto('adminium_insights').values({ boardId, figureId: '', line: null, computedAt: at, viewedAt: 0 }).execute();
      });
    },

    /** A board read and found as it was: only its time moves on. */
    async touch(boardId: string, at: number): Promise<void> {
      await db.updateTable('adminium_insights').set({ computedAt: at }).where('boardId', '=', boardId).where('figureId', '=', '').execute();
    },

    /** A board gone, or with no Insights card any more. */
    async removeBoard(boardId: string): Promise<void> {
      await db.deleteFrom('adminium_insights').where('boardId', '=', boardId).execute();
    },
  };
}

export type InsightsRepo = ReturnType<typeof insightsRepo>;
