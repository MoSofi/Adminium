// SPDX-License-Identifier: MIT
/**
 * The Points to check page's API client: every install this person looks
 * after with its points and their marks, how many are open per install, and
 * marking one as checked or opening it again. Mirrors
 * `apps/server/src/routes/points/index.ts` (copied-mirror convention: change
 * both together).
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import type { LegalKind } from '../legal/legalApi.js';

/** Where a point's text or setting is, as far as this person may open it. */
export type PlaceView =
  | { kind: 'legal'; text: LegalKind }
  | { kind: 'words'; scope: string; tag: string; part: string; key: string; mayOpen: boolean }
  | { kind: 'email'; name: string; id: string | null }
  | { kind: 'setting'; name: string; page: string | null };

export interface MarkView {
  rev: number;
  by: string;
  on: string;
  note: string | null;
  markedAt: number;
  markedByName: string | null;
}

export interface PointView {
  key: string;
  rev: number;
  ask: 'lawyer' | 'tax';
  /** Null: every country. */
  countries: string[] | null;
  /** About the business's own country; every point is while none is known. */
  concerns: boolean;
  title: string;
  does: string;
  why: string;
  choice: string;
  where: PlaceView[];
  checked: MarkView | null;
  /** The newest check of an earlier wording, while this one is open. */
  earlier: MarkView | null;
}

export interface InstallPoints {
  installId: string;
  kind: 'app' | 'add-on';
  key: string;
  address: string;
  name: string;
  version: string;
  repository: string | null;
  country: { code: string | null; source: 'app' | 'server' | null };
  countrySetting: PlaceView | null;
  points: PointView[];
}

export interface OpenPoints {
  installId: string;
  kind: 'app' | 'add-on';
  address: string;
  open: number;
}

export interface MarkInput {
  rev: number;
  checkedBy: string;
  /** The day, `YYYY-MM-DD`. */
  checkedOn: string;
  note?: string;
}

export const POINTS_QUERY_KEY = ['points'] as const;

export function pointsQuery() {
  return queryOptions({
    queryKey: [...POINTS_QUERY_KEY, 'list'] as const,
    queryFn: async () => (await api.get<{ data: { installs: InstallPoints[] } }>('/api/v1/points')).data.installs,
  });
}

export function openPointsQuery() {
  return queryOptions({
    queryKey: [...POINTS_QUERY_KEY, 'open'] as const,
    queryFn: async () => (await api.get<{ data: { installs: OpenPoints[] } }>('/api/v1/points/open')).data.installs,
  });
}

const pointPath = (installId: string, point: string): string => `/api/v1/points/installs/${encodeURIComponent(installId)}/${encodeURIComponent(point)}`;

export async function markPoint(installId: string, point: string, input: MarkInput): Promise<InstallPoints> {
  return (await api.put<{ data: InstallPoints }>(pointPath(installId, point), input)).data;
}

export async function reopenPoint(installId: string, point: string, rev: number): Promise<InstallPoints> {
  return (await api.delete<{ data: InstallPoints }>(`${pointPath(installId, point)}?rev=${String(rev)}`)).data;
}
