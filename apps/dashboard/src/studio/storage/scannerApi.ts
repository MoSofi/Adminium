// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The malware scanner's data layer over `/api/v1/storage/scanner`
 * (`apps/server/src/routes/storage/scanner.ts`). Shapes mirror the server's
 * Zod replies (`routes/storage/schema.ts`): change both together.
 *
 * Nothing here is secret: a socket path, or a host and a port. "Test" is a
 * 200 whatever it found, as a destination's is: the answer carries why.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

export type ScannerSetting = { via: 'socket'; path: string } | { via: 'host'; host: string; port: number };

/** `unreachable`: a setting not saved yet that did not answer as clamd, said the same whatever the reason. */
export type ScannerFailure = 'refused' | 'no-socket' | 'timeout' | 'too-big' | 'closed' | 'error' | 'not-clamd' | 'network-policy' | 'unreachable';

export interface ScannerHealth {
  state: 'off' | 'ok' | 'down';
  version: string | null;
  reason: ScannerFailure | null;
  checkedAt: number | null;
}

export interface ScannerView {
  setting: ScannerSetting | null;
  timeoutSeconds: number;
  allowed: boolean;
  socketAllowed: boolean;
  /** The last answer the server kept; null before any. Drawn at once, then asked live ({@link scannerHealthQuery}). */
  health: ScannerHealth | null;
  toldAt: number | null;
  /** Files the rescan passed over after the scanner gave no answer for them again and again: a download only. The newest named. */
  unscannable: { count: number; files: { id: string; name: string; createdAt: number }[] };
}

export interface ScannerCheck {
  ok: boolean;
  version: string | null;
  detects: boolean | null;
  reason: ScannerFailure | null;
}

export const SCANNER_QUERY_KEY = ['storage', 'scanner'] as const;

/** clamd's own default port. */
export const CLAMD_PORT = 3310;

export function scannerQuery() {
  return queryOptions({
    queryKey: SCANNER_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: ScannerView }>('/api/v1/storage/scanner')).data,
    retry: false,
  });
}

/** Its health asked live: up to 5 seconds on a host that does not answer, so the card is drawn before it. */
export function scannerHealthQuery(enabled: boolean) {
  return queryOptions({
    queryKey: [...SCANNER_QUERY_KEY, 'health'] as const,
    queryFn: async () => (await api.get<{ data: ScannerHealth }>('/api/v1/storage/scanner/health')).data,
    enabled,
    retry: false,
  });
}

export async function saveScanner(setting: ScannerSetting, timeoutSeconds: number): Promise<ScannerView> {
  return (await api.put<{ data: ScannerView }>('/api/v1/storage/scanner', { setting, timeoutSeconds })).data;
}

export async function removeScanner(): Promise<ScannerView> {
  return (await api.delete<{ data: ScannerView }>('/api/v1/storage/scanner')).data;
}

export async function testScanner(setting?: ScannerSetting): Promise<ScannerCheck> {
  return (await api.post<{ data: ScannerCheck }>('/api/v1/storage/scanner/test', setting === undefined ? {} : { setting })).data;
}

/** What the form holds while it is being typed. */
export interface ScannerDraft {
  via: 'socket' | 'host';
  path: string;
  host: string;
  port: string;
  timeoutSeconds: string;
}

export function draftFromView(view: ScannerView): ScannerDraft {
  const setting = view.setting;
  return {
    via: setting?.via ?? (view.socketAllowed ? 'socket' : 'host'),
    path: setting?.via === 'socket' ? setting.path : '',
    host: setting?.via === 'host' ? setting.host : '',
    port: setting?.via === 'host' ? String(setting.port) : String(CLAMD_PORT),
    timeoutSeconds: String(view.timeoutSeconds),
  };
}

/** The setting a draft names, or null while it names none that could be sent. */
export function settingFromDraft(draft: ScannerDraft): ScannerSetting | null {
  if (draft.via === 'socket') {
    const path = draft.path.trim();
    return path.startsWith('/') && path.length > 1 ? { via: 'socket', path } : null;
  }
  const host = draft.host.trim();
  const port = Number(draft.port);
  return host !== '' && Number.isInteger(port) && port >= 1 && port <= 65_535 ? { via: 'host', host, port } : null;
}

/** The timeout a draft names, held to what the server takes. */
export function timeoutFromDraft(draft: ScannerDraft): number | null {
  const seconds = Number(draft.timeoutSeconds);
  return Number.isInteger(seconds) && seconds >= 5 && seconds <= 300 ? seconds : null;
}
