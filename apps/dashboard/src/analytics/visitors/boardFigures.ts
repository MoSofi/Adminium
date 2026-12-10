// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A Visitors card as a figure for a board ("Add to a board"): the same counts, read by the server's visitor
 * figures, drawn on the card a board draws that shape on. On a board the figure follows the board's own period
 * and comparison, and keeps the place it was narrowed to here. No connection: its days are UTC's.
 */
import { COMPARE_PARAM, PERIOD_PARAM } from '../../pages/placePeriod.js';
import type { BoardFigure } from '../api.js';
import type { Row } from './model.js';
import type { BreakdownDim } from './visitorsApi.js';

/** What a card shows, as the server's visitor figures name it. */
export type VisitorsAsk =
  | { figure: 'series' }
  | { figure: 'tops'; kind: 'page' | 'site-page' | 'row-view' | 'form-sent' | 'app-screen' }
  | { figure: 'breakdown'; dim: BreakdownDim };

/** The cards a board draws each shape on, and their size (columns × half-rows). */
const CARD = {
  series: { widget: 'chart-line-area', shape: 'timeseries', w: 8, h: 6 },
  list: { widget: 'chart-bar', shape: 'categorical', w: 6, h: 6 },
} as const;

/** The most a top list or a breakdown holds on a board. */
export const BOARD_TOP = 10;

export function boardFigureOf(ask: VisitorsAsk, words: { title: string; sub: string }, installId: string | null): BoardFigure {
  const card = ask.figure === 'series' ? CARD.series : CARD.list;
  const visitors: Record<string, unknown> = { figure: ask.figure, param: PERIOD_PARAM, compareParam: COMPARE_PARAM };
  if (ask.figure === 'tops') {
    visitors['kinds'] = [ask.kind];
    visitors['top'] = BOARD_TOP;
  }
  if (ask.figure === 'breakdown') {
    visitors['dim'] = ask.dim;
    visitors['top'] = BOARD_TOP;
  }
  if (installId !== null) visitors['installId'] = installId;
  return {
    title: words.title,
    widget: card.widget,
    w: card.w,
    h: card.h,
    config: {
      subtitle: words.sub,
      binding: { v: 2, kind: 'visitor-figures', connectionId: '', source: { name: 'visitors' }, shape: card.shape, visitors },
    },
  };
}

/** A board's top list is of one kind: the top pages go there as the kind most of their views are. */
export function pagesKind(rows: readonly Row[]): 'page' | 'site-page' {
  let site = 0;
  let landing = 0;
  for (const row of rows) {
    if (row.where?.kind === 'site') site += row.views;
    else landing += row.views;
  }
  return site > landing ? 'site-page' : 'page';
}
