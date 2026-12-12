// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Analytics place's own reads. The figures themselves come through the boards' one batch
 * (`api/widgetData.ts`); this is what the place needs around them.
 */
import { queryOptions } from '@tanstack/react-query';

import type { PageEnvelope } from '@adminium/engine/config';

import { api } from '../app/api.js';
import type { ReachabilityState } from '../studio/payments/paymentsApi.js';

export interface AnalyticsPlaceFacts {
  /** The business's own time zone: "This month" is counted in it. */
  zone: string;
  /** Whether visitors can reach this server; null for a person who may not see visitors. */
  reach: ReachabilityState | null;
  /** Whether anything is counted, and since when; null for a person who may not see visitors. */
  counting: { on: boolean; since: number | null } | null;
}

export function placeQuery() {
  return queryOptions({
    queryKey: ['analytics', 'place'] as const,
    queryFn: async () => (await api.get<{ data: AnalyticsPlaceFacts }>('/api/v1/analytics/place')).data,
    staleTime: 60_000,
  });
}

export interface OverviewFacts {
  /** The databases this person reads a table of: the selector's choices. */
  connections: { id: string; name: string; engine: string }[];
  connectionId: string | null;
  /** The board this connection's Overview was saved as; the place draws it instead of the automatic one. */
  saved: { pageId: string; slug: string; title: string } | null;
  /** The automatic board, never stored; null when there is none to draw (no tables read yet, no dated table). */
  board: PageEnvelope | null;
  /** Some figures were left out because this person reads only some of their rows. */
  heldToRows: boolean;
  /** May save the Overview as a board (make pages). */
  canSave: boolean;
}

export const OVERVIEW_QUERY_ROOT = ['analytics', 'overview'] as const;

export function overviewQuery(connectionId: string | undefined) {
  return queryOptions({
    queryKey: [...OVERVIEW_QUERY_ROOT, connectionId ?? null] as const,
    queryFn: async () =>
      (await api.get<{ data: OverviewFacts }>(`/api/v1/analytics/overview${connectionId === undefined ? '' : `?connectionId=${encodeURIComponent(connectionId)}`}`)).data,
  });
}

/** Saves the Overview as a board of its own; answers where it is. */
export async function saveOverview(input: { connectionId: string; title: string; layout: unknown }): Promise<{ pageId: string; slug: string }> {
  return (await api.post<{ data: { pageId: string; slug: string } }>('/api/v1/analytics/overview', input)).data;
}

export interface BoardSummary {
  pageId: string;
  slug: string;
  title: string;
  connectionId: string | null;
  figures: number;
  createdAt: number;
  updatedAt: number;
  editedBy: string | null;
  /** Kept in the place (`analytics`), a database's saved Overview (`overview`), or in Pages (null). */
  place: 'analytics' | 'overview' | null;
  /** The app it came with, or null for a board made here. */
  appKey: string | null;
  canEdit: boolean;
  canMove: boolean;
}

export const BOARDS_QUERY_KEY = ['analytics', 'boards'] as const;

export function boardsQuery() {
  return queryOptions({
    queryKey: BOARDS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: { boards: BoardSummary[]; canCreate: boolean } }>('/api/v1/analytics/boards')).data,
  });
}

/** A new, empty board kept in the place; answers where it is. */
export async function createBoard(title: string): Promise<{ pageId: string; slug: string }> {
  return (await api.post<{ data: { pageId: string; slug: string } }>('/api/v1/analytics/boards', { title })).data;
}

/** Shows a board in the place (`analytics`) or in Pages (null). */
export async function moveBoard(pageId: string, place: 'analytics' | null): Promise<void> {
  await api.put(`/api/v1/analytics/boards/${encodeURIComponent(pageId)}/place`, { place });
}

export type BoardUndo = 'available' | 'undone' | 'later' | 'changed' | 'expired';

export interface BoardChangeView {
  id: string;
  /** Milo's tool (`add_figure`, `set_board_period`, …), `layout` for a person's save, `add_to_board` for a figure added. */
  tool: string;
  summary: { figures: { id: string; title: string }[]; fields: string[]; period?: string | undefined; compare?: string | undefined };
  userId: string;
  userName: string | null;
  createdAt: number;
  undoneAt: number;
  undo: BoardUndo;
}

export function boardChangesQuery(pageId: string) {
  return queryOptions({
    queryKey: ['analytics', 'board-changes', pageId] as const,
    queryFn: async () => (await api.get<{ data: { revision: number; changes: BoardChangeView[] } }>(`/api/v1/pages/${encodeURIComponent(pageId)}/board-changes`)).data,
  });
}

/** Puts a change back (the board as it was before it): refused with 409 when the board changed since. */
export async function undoBoardChange(pageId: string, changeId: string): Promise<void> {
  await api.post(`/api/v1/pages/${encodeURIComponent(pageId)}/board-changes/${encodeURIComponent(changeId)}/undo`, {});
}

export interface FigureAlert {
  id: string;
  title: string;
  connectionId: string;
  crosses: 'above' | 'below' | 'change';
  line: number;
  everyMinutes: number;
  by: { notice: boolean; email: boolean };
  pageId: string | null;
  widgetId: string | null;
  enabled: boolean;
  /** Why it stopped: it can no longer read the figure (`lost-read`), three reads failed (`failures`), or no saver. */
  paused: string | null;
  /** When a crossing last told the person; null while it never has. */
  lastFiredAt: number | null;
  createdAt: number;
}

export interface NewFigureAlert {
  title: string;
  connectionId: string;
  descriptor: Record<string, unknown>;
  crosses: 'above' | 'below' | 'change';
  line: number;
  everyMinutes: 15 | 60 | 1440;
  by: { notice: boolean; email: boolean };
  pageId?: string | undefined;
  widgetId?: string | undefined;
}

export const ALERTS_QUERY_KEY = ['analytics', 'alerts'] as const;

/** A person's own figure alert, in their name. */
export async function createFigureAlert(alert: NewFigureAlert): Promise<FigureAlert> {
  return (await api.post<{ data: FigureAlert }>('/api/v1/analytics/alerts', alert)).data;
}

/** The person's own alerts, newest first ("Your alerts"). */
export function alertsQuery() {
  return queryOptions({
    queryKey: ALERTS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: FigureAlert[] }>('/api/v1/analytics/alerts')).data,
  });
}

/** Deletes one of the person's own alerts. */
export async function deleteFigureAlert(id: string): Promise<void> {
  await api.delete(`/api/v1/analytics/alerts/${encodeURIComponent(id)}`);
}

/** A board as it was right after one change (History › a version), read-only. */
export function boardVersionQuery(pageId: string, changeId: string) {
  return queryOptions({
    queryKey: ['analytics', 'board-version', pageId, changeId] as const,
    queryFn: async () =>
      (await api.get<{ data: { layout: { items?: { i: string; widget: string; x: number; y: number; w: number; h: number; config?: { title?: unknown } }[] } } }>(
        `/api/v1/pages/${encodeURIComponent(pageId)}/board-changes/${encodeURIComponent(changeId)}/version`,
      )).data.layout,
  });
}

/** Puts a version back as a new one ("Restore"). */
export async function restoreBoardVersion(pageId: string, changeId: string): Promise<void> {
  await api.post(`/api/v1/pages/${encodeURIComponent(pageId)}/board-changes/${encodeURIComponent(changeId)}/restore`, {});
}

/** A new board with the same cards, kept in the place. */
export async function duplicateBoard(pageId: string, title: string): Promise<{ pageId: string; slug: string }> {
  return (await api.post<{ data: { pageId: string; slug: string } }>(`/api/v1/analytics/boards/${encodeURIComponent(pageId)}/duplicate`, { title })).data;
}

/** The span a board email's figures cover when they follow the board's period. */
export type BoardEmailPeriod = '7-days-before' | '30-days-before' | 'month-before';

/** What a board email carries to each person, read under their own access, before anything is saved. */
export interface BoardEmailPreview {
  pageId: string;
  figures: { id: string; title: string }[];
  /** The days those figures would cover were it sent now (`YYYY-MM-DD`, both in). */
  days: { from: string; to: string };
  recipients: {
    userId: string;
    name: string | null;
    state: 'all' | 'some' | 'none' | 'no-board' | 'gone';
    shown: string[];
    leftOut: string[];
    /** Only in the asker's own row: another person's figures are theirs. */
    values?: Record<string, { value: number | null; deltaPct: number | null }>;
  }[];
}

export function boardEmailPreviewQuery(pageId: string, recipients: readonly string[], period: BoardEmailPeriod = '7-days-before') {
  return queryOptions({
    queryKey: ['analytics', 'board-email-preview', pageId, recipients.join(','), period] as const,
    enabled: recipients.length > 0,
    retry: false,
    queryFn: async () =>
      (await api.post<{ data: BoardEmailPreview }>('/api/v1/scheduled-reports/board-preview', { pageId, recipients: [...recipients], boardOptions: { period } })).data,
  });
}

/** Colleagues by name, for a recipient picker. */
export function peopleNamedQuery(q: string) {
  return queryOptions({
    queryKey: ['analytics', 'people', q] as const,
    staleTime: 60_000,
    queryFn: async () => (await api.get<{ people: { id: string; name: string; sample: boolean }[] }>(`/api/v1/people?limit=8&q=${encodeURIComponent(q)}`)).people,
  });
}

/** Starts the board email: weekly, to staff; listed in Scheduled reports. An empty zone is the business's. */
export async function startBoardEmail(input: { pageId: string; name: string; recipients: string[]; dayOfWeek: number; time: string; period: BoardEmailPeriod }): Promise<void> {
  await api.post('/api/v1/scheduled-reports', {
    pageId: input.pageId,
    name: input.name,
    kind: 'board',
    recipients: input.recipients,
    boardOptions: { period: input.period },
    schedule: { frequency: 'weekly', dayOfWeek: input.dayOfWeek, time: input.time, timezone: '' },
  });
}

/** A figure to put on a board: its card, size and configuration with the figure's `binding`. */
export interface BoardFigure {
  title: string;
  widget: string;
  w: number;
  h: number;
  config: Record<string, unknown>;
}

/** Puts a figure on a board, at its bottom. */
export async function addFigureToBoard(pageId: string, figure: BoardFigure): Promise<{ pageId: string; slug: string; instanceId: string }> {
  return (await api.post<{ data: { pageId: string; slug: string; instanceId: string } }>(`/api/v1/analytics/boards/${encodeURIComponent(pageId)}/figures`, figure)).data;
}
