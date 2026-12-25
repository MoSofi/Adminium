// SPDX-License-Identifier: MIT
/**
 * boardChangesRepo — adminium_board_changes (0167): what Milo changed on a
 * board, so it can be undone.
 *
 * The pages store keeps no history, so this is a board's history: a
 * change is written with the page config as it was before it, and the newest
 * {@link BOARD_HISTORY_MAX} rows of a board are kept. Whether a change can
 * still be undone is {@link undoStateOf}'s: one undo goes back one change,
 * the newest standing one, and only while the board is as that change (or the
 * undo of the one after it) left it, within {@link BOARD_UNDO_MS}.
 */
import { z } from 'zod';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import { BOARD_CHANGE_TOOL_WIDTH } from '../migrations/0167_board_changes.js';
import { DAY_MS, packJson, readJsonOrNull, rowsInOrder } from './util.js';

/** A board keeps this many changes; the oldest goes when one more is written. */
export const BOARD_HISTORY_MAX = 10;
/** A change can be undone for this long. */
export const BOARD_UNDO_MS = DAY_MS;

export { BOARD_CHANGE_TOOL_WIDTH };

/** What one change did, as ids and titles a screen (or Milo) puts into words. */
export const boardChangeSummarySchema = z.object({
  /** The figures it touched, by instance id, with their titles after the change (before, for a removed one). */
  figures: z.array(z.object({ id: z.string(), title: z.string() })).max(60).default([]),
  /** What it set: `title`, `binding`, `position`, `size`, `period`, … */
  fields: z.array(z.string()).max(20).default([]),
  /** For `set_board_period`: the period it set, and what figures are held against. */
  period: z.string().optional(),
  compare: z.string().optional(),
});
export type BoardChangeSummary = z.infer<typeof boardChangeSummarySchema>;

export interface BoardChange {
  id: string;
  pageId: string;
  userId: string;
  tool: string;
  summary: BoardChangeSummary;
  /** The page config before the change; null for a board Milo made. */
  configBefore: Record<string, unknown> | null;
  revisionAfter: number;
  createdAt: number;
  undoneAt: number;
  undoneRevision: number;
}

/**
 * Whether a change can be undone now:
 * - `available`: it is the newest standing change and the board is as it left it;
 * - `undone`: it was;
 * - `later`: a newer change stands — that one is undone first;
 * - `changed`: the board was edited since (by someone, or by hand);
 * - `expired`: it is older than {@link BOARD_UNDO_MS}.
 */
export type BoardUndoState = 'available' | 'undone' | 'later' | 'changed' | 'expired';

function decode(row: {
  id: string;
  pageId: string;
  userId: string;
  tool: string;
  summary: unknown;
  configBefore: unknown;
  revisionAfter: number | string;
  createdAt: number | string;
  undoneAt: number | string;
  undoneRevision: number | string;
}): BoardChange {
  const summary = boardChangeSummarySchema.safeParse(readJsonOrNull(row.summary) ?? {});
  const before = readJsonOrNull(row.configBefore);
  return {
    id: row.id,
    pageId: row.pageId,
    userId: row.userId,
    tool: row.tool,
    summary: summary.success ? summary.data : { figures: [], fields: [] },
    configBefore: before !== null && typeof before === 'object' && !Array.isArray(before) ? (before as Record<string, unknown>) : null,
    revisionAfter: Number(row.revisionAfter),
    createdAt: Number(row.createdAt),
    undoneAt: Number(row.undoneAt),
    undoneRevision: Number(row.undoneRevision),
  };
}

/**
 * The undo state of `change` among its board's history (`history`, any order)
 * while the board stands at `revision`.
 */
export function undoStateOf(change: BoardChange, history: readonly BoardChange[], revision: number, now: number): BoardUndoState {
  if (change.undoneAt > 0) return 'undone';
  const newer = history.filter((other) => other.id !== change.id && (other.createdAt > change.createdAt || (other.createdAt === change.createdAt && other.id > change.id)));
  if (newer.some((other) => other.undoneAt === 0)) return 'later';
  if (now - change.createdAt > BOARD_UNDO_MS) return 'expired';
  // The board as this change left it: its own write, or the undo of the change right after it.
  const next = newer.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))[0];
  const expected = next === undefined ? change.revisionAfter : next.undoneRevision;
  return revision === expected ? 'available' : 'changed';
}

export function boardChangesRepo(meta: MetaDb) {
  const { db } = meta;
  const columns = ['id', 'pageId', 'userId', 'tool', 'summary', 'configBefore', 'revisionAfter', 'createdAt', 'undoneAt', 'undoneRevision'] as const;

  return {
    /** Write one change and drop the board's oldest past {@link BOARD_HISTORY_MAX}. */
    async record(input: {
      pageId: string;
      userId: string;
      tool: string;
      summary: BoardChangeSummary;
      configBefore: Record<string, unknown> | null;
      revisionAfter: number;
      at: number;
    }): Promise<BoardChange> {
      const id = newId('bch');
      await db.transaction().execute(async (trx) => {
        await trx
          .insertInto('adminium_board_changes')
          .values({
            id,
            pageId: input.pageId,
            userId: input.userId,
            tool: input.tool.slice(0, BOARD_CHANGE_TOOL_WIDTH),
            summary: packJson(input.summary),
            configBefore: input.configBefore === null ? null : packJson(input.configBefore),
            revisionAfter: input.revisionAfter,
            createdAt: input.at,
          })
          .execute();
        const kept = await trx
          .selectFrom('adminium_board_changes')
          .select(['id'])
          .where('pageId', '=', input.pageId)
          .orderBy('createdAt', 'desc')
          .orderBy('id', 'desc')
          .limit(BOARD_HISTORY_MAX)
          .execute();
        await trx
          .deleteFrom('adminium_board_changes')
          .where('pageId', '=', input.pageId)
          .where(
            'id',
            'not in',
            kept.map((row) => row.id),
          )
          .execute();
      });
      const row = await db.selectFrom('adminium_board_changes').select(columns).where('id', '=', id).executeTakeFirstOrThrow();
      return decode(row);
    },

    /** A board's history, newest first. */
    async list(pageId: string): Promise<BoardChange[]> {
      const rows = await rowsInOrder(db, 'adminium_board_changes', db.selectFrom('adminium_board_changes').select('id').where('pageId', '=', pageId).orderBy('createdAt', 'desc').orderBy('id', 'desc'));
      return rows.map(decode);
    },

    async find(id: string): Promise<BoardChange | null> {
      const row = await db.selectFrom('adminium_board_changes').select(columns).where('id', '=', id).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /** Stamp a change undone, with the revision the undo wrote. False when it already was. */
    async markUndone(id: string, revision: number, at: number): Promise<boolean> {
      const result = await db.updateTable('adminium_board_changes').set({ undoneAt: at, undoneRevision: revision }).where('id', '=', id).where('undoneAt', '=', 0).executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    /** A board went: its history goes with it. */
    async removeBoard(pageId: string): Promise<void> {
      await db.deleteFrom('adminium_board_changes').where('pageId', '=', pageId).execute();
    },
  };
}

export type BoardChangesRepo = ReturnType<typeof boardChangesRepo>;
