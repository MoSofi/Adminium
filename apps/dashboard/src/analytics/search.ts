// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's address: `/analytics?tab=&period=&compare=&connection=&board=`.
 *
 * - `tab`: `overview` (the default, left out), `boards` or `visitors`;
 * - `period` and `compare`: the one period control of the whole place (`period.ts`), left out at their defaults;
 * - `connection`: the database the Overview is drawn from (absent: the person's last one, else the first);
 * - `board`: a board opened from Boards, by its slug;
 * - `alerts`: the person's own alerts open over the place ("Your alerts").
 *
 * Every value is checked as it is read, so a hand-typed address never reaches the figures with a word they do not
 * know: it falls back to the default.
 */
import { DEFAULT_PERIOD, parseCompare, parsePeriod, type Compare } from './period.js';

export const ANALYTICS_TABS = ['overview', 'boards', 'visitors'] as const;
export type AnalyticsTab = (typeof ANALYTICS_TABS)[number];

export interface AnalyticsSearch {
  tab?: Exclude<AnalyticsTab, 'overview'> | undefined;
  period?: string | undefined;
  compare?: Exclude<Compare, 'prior'> | undefined;
  connection?: string | undefined;
  board?: string | undefined;
  /** The board's History opens over it (a link from a change Milo cannot undo). */
  history?: '1' | undefined;
  /** "Your alerts" opens over the place (the header's button, and a paused alert's notice). */
  alerts?: '1' | undefined;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,127}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** A flag set to 1: the router reads a typed-in `?alerts=1` as the number, and its own links as the text. */
function isOne(value: unknown): boolean {
  return value === '1' || value === 1;
}

export function validateAnalyticsSearch(search: Record<string, unknown>): AnalyticsSearch {
  const tab = search['tab'] === 'boards' || search['tab'] === 'visitors' ? search['tab'] : undefined;
  const period = parsePeriod(search['period']);
  const compare = parseCompare(search['compare']);
  const connection = typeof search['connection'] === 'string' && ID_RE.test(search['connection']) ? search['connection'] : undefined;
  const board = typeof search['board'] === 'string' && SLUG_RE.test(search['board']) ? search['board'] : undefined;
  return {
    ...(tab === undefined ? {} : { tab }),
    ...(period === DEFAULT_PERIOD ? {} : { period }),
    ...(compare === 'prior' ? {} : { compare }),
    ...(connection === undefined ? {} : { connection }),
    ...(board === undefined ? {} : { board }),
    ...(board !== undefined && isOne(search['history']) ? { history: '1' as const } : {}),
    ...(isOne(search['alerts']) ? { alerts: '1' as const } : {}),
  };
}

/** The tab an address opens. */
export function tabOf(search: AnalyticsSearch): AnalyticsTab {
  return search.tab ?? 'overview';
}
