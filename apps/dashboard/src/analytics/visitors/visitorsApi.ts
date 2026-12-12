// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The analytics read (`GET /api/v1/analytics/visitors`) as the Visitors tab
 * asks it: once for the period, and once for the days it is held against.
 * Each answer is the period's own; the tab never adds them up.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import type { DayRange } from './period.js';

export const VIEW_KINDS = ['page', 'form-page', 'form-opened', 'form-sent', 'site-page', 'row-view', 'app-screen'] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];

export const MEASURE_IDS = ['views', 'visitors', 'source', 'campaign', 'country', 'device', 'language', 'referrer', 'measure', 'clicks', 'appScreens', 'perVisitor', 'customer'] as const;
export type MeasureId = (typeof MEASURE_IDS)[number];

export const BREAKDOWN_DIMS = ['source', 'utm_source', 'utm_medium', 'utm_campaign', 'country', 'device', 'browser', 'os', 'language', 'referrer', 'width', 'time', 'scroll', 'click', 'outlink'] as const;
export type BreakdownDim = (typeof BREAKDOWN_DIMS)[number];

/** Whether strangers can reach the server, as the forms answer it. */
export type ReachState = 'operator-off' | 'network-off' | 'desktop' | 'not-set' | 'this-computer' | 'private-network' | 'dot-local' | 'not-https' | 'proxy-hidden' | 'reachable';

export interface VisitorsData {
  from: string;
  to: string;
  countingSince: number | null;
  measures: { id: MeasureId; on: boolean; since: number | null }[];
  totals: { kind: ViewKind; views: number }[];
  series: { day: string; kind: ViewKind; views: number }[];
  tops: { kind: ViewKind; installId: string; thing: string; place: string; views: number }[];
  installs: { installId: string; key: string | null; kind: 'app' | 'add-on' | null }[];
  left: { installId: string; kind: ViewKind; place: string; reason: 'no-read' | 'row-limit' | 'read-logged' }[];
  breakdowns: { dim: BreakdownDim; views: number; values: { value: string; views: number }[] }[];
  visitors: { day: string; about: number }[];
  history: { month: string; kind: ViewKind; views: number; visitorDays: number }[];
  named: {
    things: { kind: ViewKind; installId: string; thing: string; place: string; name: string | null }[];
    installs: { installId: string; name: string | null; site: string | null; counted: { place: string; label: string }[] }[];
  };
  reach: ReachState | null;
}

/** How many things each kind lists: enough that a thing missing from the period before was not counted there. */
export const TOP_ASKED = 50;

/** Narrowed to one install (an app, its site, the landing pages or the forms), or everywhere. */
export interface Where {
  installId?: string | undefined;
}

export function visitorsQuery(range: Pick<DayRange, 'from' | 'to'>, where: Where = {}) {
  const params = new URLSearchParams({ from: range.from, to: range.to, top: String(TOP_ASKED) });
  if (where.installId !== undefined) params.set('installId', where.installId);
  return queryOptions({
    queryKey: ['analytics', 'visitors', range.from, range.to, where.installId ?? null] as const,
    queryFn: async () => (await api.get<{ data: VisitorsData }>(`/api/v1/analytics/visitors?${params.toString()}`)).data,
    staleTime: 60_000,
  });
}
