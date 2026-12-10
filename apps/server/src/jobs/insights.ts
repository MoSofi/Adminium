// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The nightly Insights job (plan 89 D4, FP-9): which of a board's figures
 * moved most, for its Insights card.
 *
 * BOUNDED. Only candidate boards are read: a board whose card was shown in
 * the last 14 days (`adminium_insights`' board row, stamped when the card is
 * shown) and one of whose sources changed since the job last read it — a
 * write through Adminium since then, the board's layout saved since then, or
 * a read more than 7 days old (a write the database's own application made
 * is never seen, so such a board is read again weekly; the card reads its
 * figures fresh anyway, only WHICH figures it shows can be that old). One
 * board, one figure at a time, so never two reads of one database at once;
 * each read under the figure time limit; the run stops at its deadline, and
 * the boards it did not reach are the first the next night (read longest ago
 * first). It starts at a random minute between 01:00 and 05:00, picked when
 * the server starts.
 *
 * AS WHOM. As the person who saved the board, under their grants; a board
 * nobody saved (made from a template, or by an app) is read as the instance,
 * a personal column still masked. Either way nothing it reads is shown: the
 * card reads each chosen figure again as the person looking
 * (`widget-data/insights.ts`).
 *
 * Its lines go to `adminium_insights`, never into the page layout.
 */
import { insightsRepo, pagesRepo, usersRepo, type InsightLine, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import type { ConnectionManager } from '../connections/manager.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { resolveSource } from '../widget-data/compiler.js';
import { boardFigures, hasInsightsCard, INSIGHT_LINES_MAX, lineOf } from '../widget-data/insights.js';
import { readDescriptorAs } from '../widget-data/read-as.js';
import type { JobHandlerContext, JobRegistry } from './registry.js';

export const INSIGHTS_JOB_KIND = 'insights.nightly';
export const INSIGHTS_SCHEDULE_NAME = 'insights-nightly';
/** A board is read while its card was shown this recently. */
export const INSIGHTS_SHOWN_MS = 14 * 86_400_000;
/** A board read longer ago than this is read again, whatever was written. */
export const INSIGHTS_STALE_MS = 7 * 86_400_000;
/** How long one night's run may take. */
export const INSIGHTS_DEADLINE_MS = 20 * 60_000;

/** A minute between 01:00 and 05:00, as a daily cron. */
export function insightsCron(random: () => number = Math.random): string {
  const minute = Math.min(239, Math.floor(random() * 240));
  return `${minute % 60} ${1 + Math.floor(minute / 60)} * * *`;
}

export interface InsightsDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  /** Writes through Adminium since a moment (`WidgetDataCache.writtenSince`). */
  written: { writtenSince(connectionId: string, tableId: string, since: number): boolean | null };
  now?: () => number;
  deadlineMs?: number;
}

export interface InsightsRun {
  /** Boards shown in the last 14 days. */
  boards: number;
  /** Read tonight. */
  read: number;
  /** Nothing changed since the last read. */
  unchanged: number;
  /** Gone, or with no Insights card any more: their lines removed. */
  removed: number;
  /** Not reached before the deadline. */
  left: number;
  /** Figure reads that failed (the figure has no line). */
  failed: number;
}

export async function runInsights(deps: InsightsDeps, signal?: AbortSignal): Promise<InsightsRun> {
  const now = deps.now ?? Date.now;
  const started = now();
  const deadline = started + (deps.deadlineMs ?? INSIGHTS_DEADLINE_MS);
  const stopped = (): boolean => signal?.aborted === true || now() >= deadline;
  const repo = insightsRepo(deps.meta);
  const boards = await repo.shownSince(started - INSIGHTS_SHOWN_MS);
  const run: InsightsRun = { boards: boards.length, read: 0, unchanged: 0, removed: 0, left: 0, failed: 0 };
  const views = new Map<string, Awaited<ReturnType<typeof loadSnapshotView>>>();
  const viewOf = async (connectionId: string) => {
    let view = views.get(connectionId);
    if (view === undefined) {
      view = await loadSnapshotView(deps.meta, connectionId);
      views.set(connectionId, view);
    }
    return view;
  };

  for (const [index, board] of boards.entries()) {
    if (stopped()) {
      run.left = boards.length - index;
      break;
    }
    const page = await pagesRepo(deps.meta).findById(board.boardId);
    if (page === null || !hasInsightsCard(page.config)) {
      await repo.removeBoard(board.boardId);
      run.removed += 1;
      continue;
    }
    const figures = boardFigures(page.config);

    // Did a source change since the last read?
    let changed = board.computedAt === 0 || started - board.computedAt >= INSIGHTS_STALE_MS || page.updatedAt >= board.computedAt;
    for (const figure of changed ? [] : figures) {
      try {
        const table = resolveSource(await viewOf(figure.descriptor.connectionId), figure.descriptor);
        if (deps.written.writtenSince(figure.descriptor.connectionId, table.id, board.computedAt) !== false) changed = true;
      } catch {
        // A table gone is a change.
        changed = true;
      }
      if (changed) break;
    }
    if (!changed) {
      run.unchanged += 1;
      continue;
    }

    const saver = page.createdBy === null ? null : await usersRepo(deps.meta).findById(page.createdBy);
    const userId = saver === null || saver === undefined ? null : saver.id;
    const lines: { figureId: string; line: InsightLine }[] = [];
    let finished = true;
    for (const figure of figures) {
      if (stopped()) {
        finished = false;
        break;
      }
      try {
        const line = lineOf(await readDescriptorAs(deps.meta, deps.manager, { userId, connectionId: figure.descriptor.connectionId, descriptor: figure.descriptor, at: new Date(now()) }));
        if (line !== null && line.deltaPct !== 0) lines.push({ figureId: figure.figureId, line });
      } catch {
        run.failed += 1;
      }
    }
    if (!finished) {
      // Part read: the board keeps last night's lines and is the first the next night.
      run.left = boards.length - index;
      break;
    }
    lines.sort((a, b) => b.line.score - a.line.score);
    await repo.replace(page.id, lines.slice(0, INSIGHT_LINES_MAX), now());
    run.read += 1;
  }
  return run;
}

export function registerInsightsHandler(registry: JobRegistry, deps: InsightsDeps): void {
  registry.registerJobHandler(
    INSIGHTS_JOB_KIND,
    z.object({}).passthrough(),
    async (_payload: unknown, ctx: JobHandlerContext) => {
      const run = await runInsights(deps, ctx.signal);
      ctx.log('insights: night read', { ...run });
      return { ...run };
    },
    { internal: true },
  );
}
