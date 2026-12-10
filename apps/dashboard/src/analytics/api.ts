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
