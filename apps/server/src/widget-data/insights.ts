// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Insights card (plan 89 D4): a board's figures that moved most.
 *
 * WHICH figures is the nightly job's choice (`jobs/insights.ts`, stored in
 * `adminium_insights`, never in the page layout). WHAT each line says is read
 * here, when the card is shown, as the person looking: each line's figure is
 * the board's own card, run again through the widget-data read with their
 * grants (usually from the cache the board's own batch just filled). A figure
 * they may not read, or that no longer says how far it moved, is left out;
 * the lines are ranked by how far it moved for them.
 *
 * A line has no words of its own: the card's title, the change as a signed
 * percentage, and a tone and icon for its direction.
 */
import { insightsRepo, pagesRepo, type InsightLine, type MetaDb } from '@adminium/meta';
import { queryDescriptorSchema, type QueryDescriptor } from '@adminium/engine/config';
import { z } from 'zod';

import { ForbiddenError, ValidationFailedError } from '../errors.js';
import type { ShapedPayload, ShapedRecordList } from './shapers.js';

/** The widget the lines are for. */
export const INSIGHTS_WIDGET = 'auto-insights';
/** The most lines a board keeps (the card's largest pool). */
export const INSIGHT_LINES_MAX = 24;

const insightsSpecSchema = z.object({ page: z.string().min(1).max(64) }).strict();

/** One figure card of a board: its instance id, its title, its binding. */
export interface BoardFigure {
  figureId: string;
  title: string;
  descriptor: QueryDescriptor;
}

interface LayoutItemLike {
  i?: unknown;
  widget?: unknown;
  config?: unknown;
}

/** A dashboard page's layout items; none for any other page. */
export function boardItemsOf(envelope: unknown): LayoutItemLike[] {
  const doc = envelope as { kind?: unknown; config?: { layout?: { items?: unknown } } } | null;
  if (doc === null || typeof doc !== 'object' || doc.kind !== 'dashboard') return [];
  const items = doc.config?.layout?.items;
  return Array.isArray(items) ? items.filter((item): item is LayoutItemLike => typeof item === 'object' && item !== null) : [];
}

/** Whether the board carries an Insights card. */
export function hasInsightsCard(envelope: unknown): boolean {
  return boardItemsOf(envelope).some((item) => item.widget === INSIGHTS_WIDGET);
}

/**
 * The board's figures that can say how far they moved: a `table-query` of
 * shape `metric+delta` (a figure and the one it is compared with).
 */
export function boardFigures(envelope: unknown): BoardFigure[] {
  const out: BoardFigure[] = [];
  for (const item of boardItemsOf(envelope)) {
    if (typeof item.i !== 'string' || item.i === '' || typeof item.config !== 'object' || item.config === null) continue;
    const config = item.config as { binding?: unknown; title?: unknown };
    const binding = queryDescriptorSchema.safeParse(config.binding);
    if (!binding.success || binding.data.kind !== 'table-query' || binding.data.shape !== 'metric+delta') continue;
    const title = typeof config.title === 'string' && config.title.trim() !== '' ? config.title : binding.data.source.name;
    out.push({ figureId: item.i, title, descriptor: binding.data as QueryDescriptor });
  }
  return out;
}

/** How far a shaped figure moved; null when it does not say. */
export function lineOf(shaped: ShapedPayload | unknown): InsightLine | null {
  const answer = shaped as { shape?: unknown; value?: unknown; prior?: unknown; deltaPct?: unknown };
  if (answer?.shape !== 'metric+delta') return null;
  const { value, prior, deltaPct } = answer;
  if (typeof value !== 'number' || typeof prior !== 'number' || typeof deltaPct !== 'number') return null;
  if (![value, prior, deltaPct].every(Number.isFinite)) return null;
  return { score: Math.abs(deltaPct), deltaPct, value, prior };
}

/** `+40%`, `−12%`: the change as a person reads it, with no words. */
export function changeTag(deltaPct: number): string {
  const percent = Math.round(Math.abs(deltaPct) * 100);
  return `${deltaPct < 0 ? '−' : '+'}${percent}%`;
}

export interface AnswerInsightsInput {
  descriptor: QueryDescriptor;
  meta: MetaDb;
  now: number;
  /** Whether the person looking may open the board. */
  canView: (pageId: string) => Promise<boolean>;
  /** One figure, read as the person looking (the widget-data read). */
  read: (descriptor: QueryDescriptor) => Promise<unknown>;
}

/** The board's lines, as the person looking reads them. */
export async function answerInsights(input: AnswerInsightsInput): Promise<ShapedRecordList> {
  const spec = insightsSpecSchema.safeParse(input.descriptor.insights ?? {});
  if (!spec.success || input.descriptor.shape !== 'record-list') {
    throw new ValidationFailedError('An `insights` binding names its board (`insights.page`) and reads a "record-list".', { issues: spec.success ? [] : spec.error.issues });
  }
  const pageId = spec.data.page;
  if (!(await input.canView(pageId))) throw new ForbiddenError('You do not have access to this page.', 'PAGE_FORBIDDEN');
  const empty: ShapedRecordList = { shape: 'record-list', rows: [], columns: [], total: 0 };
  const page = await pagesRepo(input.meta).findById(pageId);
  if (page === null || !hasInsightsCard(page.config)) return empty;

  const repo = insightsRepo(input.meta);
  // Shown: the board is one the nightly job reads, for 14 days.
  await repo.markViewed(page.id, input.now);
  const figures = new Map(boardFigures(page.config).map((figure) => [figure.figureId, figure]));
  const rows: Record<string, unknown>[] = [];
  for (const stored of (await repo.linesOf(page.id)).slice(0, INSIGHT_LINES_MAX)) {
    const figure = figures.get(stored.figureId);
    if (figure === undefined) continue;
    let line: InsightLine | null;
    try {
      line = lineOf(await input.read(figure.descriptor));
    } catch {
      // Not theirs to read (or not readable now): no line.
      continue;
    }
    if (line === null || line.deltaPct === 0) continue;
    const up = line.deltaPct > 0;
    rows.push({ id: figure.figureId, icon: up ? 'trend-up' : 'trend-down', tone: up ? 'pos' : 'danger', tag: changeTag(line.deltaPct), title: figure.title, score: line.score });
  }
  rows.sort((a, b) => (b['score'] as number) - (a['score'] as number));
  return { ...empty, rows: rows as ShapedRecordList['rows'], total: rows.length };
}
