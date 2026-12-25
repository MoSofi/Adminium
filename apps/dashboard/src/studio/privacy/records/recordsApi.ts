// SPDX-License-Identifier: MIT
/**
 * Record keeping's API client. Mirrors `apps/server/src/routes/privacy/records.ts`
 * (copied-mirror convention: change both together).
 */
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';

import { ApiError, api, csrfHeaders } from '../../../app/api.js';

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
  /** It only counts for now, and deletes from that day. */
  waits?: { from: string; rows: number; why: 'new' | 'import' | 'many'; of?: { label: string; rows: number }[] } | null;
  /** Rows past their time that could not go: other records need them, and which. */
  stays?: { rows: number; by: string[] } | null;
  /** Rows past their time that go once other records have gone in their own time, and which. */
  together?: { rows: number; by: string[] } | null;
  /** Files of rows an earlier version deleted without them. */
  filesLeft?: number;
  /** Rows at add-ons, of rows that are gone, that may be somebody's who is on hold; and their tables. */
  copiesHeld?: { rows: number; by: string[] } | null;
  /** Some of its tables are kept by law, and the app names no period the law asks for. */
  lawKept?: boolean;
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

// --- holds ----------------------------------------------------------------------

export interface RecordHold {
  id: string;
  connectionId: string;
  app: string;
  table: string;
  person: string;
  userId: string | null;
  reason: string;
  placedBy: string;
  placedAt: number;
  liftedBy: string | null;
  liftedAt: number | null;
  active: boolean;
  personName: string | null;
  placedByName: string | null;
  appName: string | null;
}

/** Somebody whose "delete my details" a hold refused, until they are deleted. */
export interface ForgetAsked {
  connectionId: string;
  table: string;
  person: string;
  personName: string | null;
  appName: string;
  askedAt: number;
  /** What they answered when the app asked what becomes of what they made. */
  choice: string | null;
  /** No hold is in the way any more. */
  due: boolean;
}

export interface HoldCandidate {
  connectionId: string;
  app: string;
  appName: string;
  table: string;
  key: string;
  name: string;
  onHold: boolean;
}

export const RECORD_HOLDS_KEY = ['privacy', 'records', 'holds'] as const;

export function recordHoldsQuery() {
  return queryOptions({
    queryKey: RECORD_HOLDS_KEY,
    queryFn: async () => {
      const { data, asked } = await api.get<{ data: RecordHold[]; asked?: ForgetAsked[] }>('/api/v1/privacy/records/holds');
      return { holds: data, asked: asked ?? [] };
    },
  });
}

export function holdCandidatesQuery(q: string) {
  return queryOptions({
    queryKey: [...RECORD_HOLDS_KEY, 'people', q] as const,
    queryFn: async () => (await api.get<{ data: HoldCandidate[] }>(`/api/v1/privacy/records/people?${new URLSearchParams({ q }).toString()}`)).data,
    staleTime: 10_000,
  });
}

export async function placeHold(body: { person: { connectionId: string; table: string; key: string }; reason: string }): Promise<RecordHold> {
  return (await api.post<{ data: RecordHold }>('/api/v1/privacy/records/holds', body)).data;
}

export async function liftHold(id: string): Promise<void> {
  await api.post(`/api/v1/privacy/records/holds/${encodeURIComponent(id)}/lift`, {});
}

// --- who opened what --------------------------------------------------------------

export type LogKind = 'list' | 'record' | 'file' | 'export' | 'privacy' | 'zip' | 'read-log' | 'count';

export interface LogFilters {
  who?: string | undefined;
  whose?: string | undefined;
  kind?: LogKind | undefined;
  /** Day strings from the date controls; sent as the instants that bound them. */
  fromDay?: string | undefined;
  toDay?: string | undefined;
}

export interface LogRow {
  id: string;
  at: number;
  actorId: string;
  actorLabel: string;
  connectionId: string;
  table: string;
  row: string;
  subject: string | null;
  door: LogKind;
  title: string | null;
  whose: string | null;
  app: string | null;
  top: boolean;
}

export interface LogPage {
  data: LogRow[];
  next: { beforeAt: number; beforeId: string } | null;
  total: number;
  all: number;
  options: { who: { id: string; label: string }[]; whose: { key: string; label: string }[] };
}

export const RECORD_LOG_KEY = ['privacy', 'records', 'log'] as const;

function logFilterValues(filters: LogFilters): Record<string, string> {
  const out: Record<string, string> = {};
  if (filters.who !== undefined) out['who'] = filters.who;
  if (filters.whose !== undefined) out['whose'] = filters.whose;
  if (filters.kind !== undefined) out['kind'] = filters.kind;
  if (filters.fromDay !== undefined) out['from'] = String(new Date(`${filters.fromDay}T00:00:00`).getTime());
  if (filters.toDay !== undefined) out['to'] = String(new Date(`${filters.toDay}T23:59:59.999`).getTime());
  return out;
}

export async function readLogPage(filters: LogFilters, before?: { beforeAt: number; beforeId: string }): Promise<LogPage> {
  const query = new URLSearchParams({ ...logFilterValues(filters), ...(before === undefined ? {} : { beforeAt: String(before.beforeAt), beforeId: before.beforeId }) }).toString();
  return api.get<LogPage>(`/api/v1/privacy/records/log${query === '' ? '' : `?${query}`}`);
}

/** The log as a CSV, saved by the browser. The server writes the export to the log first. */
export async function exportLog(filters: LogFilters): Promise<void> {
  const values = logFilterValues(filters);
  const body = { ...values, ...(values['from'] === undefined ? {} : { from: Number(values['from']) }), ...(values['to'] === undefined ? {} : { to: Number(values['to']) }) };
  const response = await fetch('/api/v1/privacy/records/log/export', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...csrfHeaders() },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new ApiError(response.status, 'EXPORT_FAILED', `Export failed with status ${String(response.status)}`, null);
  const url = URL.createObjectURL(await response.blob());
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = 'read-log.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// ── files left behind ───────────────────────────────────────────────────────

export interface LeftUnread {
  kind: 'database' | 'paused' | 'table' | 'folder' | 'removed' | 'set-aside' | 'apart';
  database: string | null;
  table: string | null;
}

export interface LeftFile {
  id: string;
  name: string;
  mime: string;
  bytes: number;
  at: number;
  /** Where a picture is read from; null for anything else. */
  picture: string | null;
  /** The record it was attached to, where that is known. */
  record: { database: string; table: string; label: string } | null;
}

export interface LeftFiles {
  look: string | null;
  state: 'never' | 'looking' | 'looked' | 'failed' | 'deleting';
  at: number | null;
  files: number;
  bytes: number;
  oldest: number | null;
  /** Something could not be read, so nothing is listed. */
  stopped: boolean;
  unread: LeftUnread[];
  gone: { at: number; files: number; bytes: number; kept: number } | null;
  list: LeftFile[];
  next: string | null;
}

export const LEFT_FILES_KEY = ['privacy', 'records', 'files-left'] as const;

export function leftFilesQuery() {
  return infiniteQueryOptions({
    queryKey: LEFT_FILES_KEY,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }): Promise<LeftFiles> => (await api.get<{ data: LeftFiles }>(`/api/v1/privacy/records/files-left${pageParam === null ? '' : `?after=${encodeURIComponent(pageParam)}`}`)).data,
    getNextPageParam: (last) => last.next,
    // Read again while the server is at it, and left alone once it is done.
    refetchInterval: (query) => (['looking', 'deleting'].includes(query.state.data?.pages[0]?.state ?? '') ? 3_000 : false),
  });
}

export async function lookForLeftFiles(): Promise<void> {
  await api.post('/api/v1/privacy/records/files-left/look', {});
}

export async function deleteLeftFiles(look: string): Promise<void> {
  await api.post('/api/v1/privacy/records/files-left/delete', { look });
}
