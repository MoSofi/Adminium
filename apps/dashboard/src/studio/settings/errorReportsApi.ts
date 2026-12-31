// SPDX-License-Identifier: MIT
/**
 * Settings → Error reports, on the wire: `GET /api/v1/settings/error-reports`
 * mirrors `settingsErrorReportsReply` in
 * `apps/server/src/routes/error-reports/index.ts`, and a batch the one in
 * `apps/server/src/error-reports/format.ts` (change both together).
 */
import { infiniteQueryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

export interface SentBatch {
  at: number;
  /** Exactly what was sent. Only the two lists' lengths are read here; the rest is shown as it is. */
  batch: { v: number; version: string; errors: readonly { count: number }[]; speed: readonly unknown[] };
}

export interface ErrorReportsSettings {
  on: boolean;
  /** Whether the browsers of the customer pages' visitors report too. */
  visitors: boolean;
  changedAt: number | null;
  /** Where the account's owner changes it; null where the operator gave no address. */
  accountUrl: string | null;
  total: number;
  /** One part of them, the newest first. */
  sent: SentBatch[];
  /** Where the part after it begins; null after the last. */
  next: number | null;
}

export function errorReportsQuery() {
  return infiniteQueryOptions({
    queryKey: ['settings', 'error-reports'] as const,
    queryFn: async ({ pageParam }) => (await api.get<{ data: ErrorReportsSettings }>(`/api/v1/settings/error-reports${pageParam === null ? '' : `?before=${String(pageParam)}`}`)).data,
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next,
  });
}
