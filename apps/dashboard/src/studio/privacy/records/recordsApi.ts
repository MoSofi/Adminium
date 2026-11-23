// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Record keeping's API client. Mirrors `apps/server/src/routes/privacy/records.ts`
 * (copied-mirror convention: change both together).
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../../app/api.js';

export type PeriodUnit = 'days' | 'months' | 'years';
export interface Period {
  n: number;
  unit: PeriodUnit;
}

export interface ServerRecordRow {
  key: 'read-log' | 'sign-in-events' | 'activity-log';
  days: number;
  setting: number;
  floorDays: number | null;
  changeable: boolean;
}

export interface RecordClassRow {
  key: string;
  label: Record<string, string>;
  what: Record<string, string> | null;
  tables: string[];
  then: 'delete' | 'empty' | 'bundle';
  law: string | null;
  declared: Period;
  keep: Period;
  changed: { by: string; at: number; reason: string } | null;
  counts: { ref: string; label: string; rows: number | null }[];
  firstDue: string | null;
  logged: boolean;
}

export interface RecordApp {
  app: string;
  name: unknown;
  connectionId: string;
  classes: RecordClassRow[];
}

export interface RecordClasses {
  nextSweepAt: number | null;
  server: ServerRecordRow[];
  apps: RecordApp[];
}

export type SweepState = 'ran' | 'did-not-run' | 'partial' | 'never-ran';
export interface SweepReport {
  state: SweepState;
  at: number | null;
  reason: string | null;
  classes: Record<string, { action: string; count: number; failed: boolean }>;
}

export const RECORD_CLASSES_KEY = ['privacy', 'records', 'classes'] as const;
export const RECORD_SWEEP_KEY = ['privacy', 'records', 'sweep'] as const;

export function recordClassesQuery() {
  return queryOptions({
    queryKey: RECORD_CLASSES_KEY,
    queryFn: async () => (await api.get<{ data: RecordClasses }>('/api/v1/privacy/records/classes')).data,
  });
}

export function recordSweepQuery() {
  return queryOptions({
    queryKey: RECORD_SWEEP_KEY,
    queryFn: async () => (await api.get<{ data: SweepReport }>('/api/v1/privacy/records/sweep')).data,
  });
}

export async function putClassPeriod(target: { app: string; key: string; connectionId: string }, body: { keep: Period | null; reason: string }): Promise<void> {
  const query = new URLSearchParams({ connectionId: target.connectionId }).toString();
  await api.put(`/api/v1/privacy/records/classes/${encodeURIComponent(target.app)}/${encodeURIComponent(target.key)}?${query}`, body);
}

export async function putServerPeriod(key: 'read-log' | 'activity-log', body: { days: number; reason: string }): Promise<void> {
  await api.put(`/api/v1/privacy/records/server/${key}`, body);
}

export async function retrySweep(): Promise<{ retried: number; state: SweepState }> {
  return (await api.post<{ data: { retried: number; state: SweepState } }>('/api/v1/privacy/records/sweep/retry', {})).data;
}
