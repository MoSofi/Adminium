// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes → Resend, on the wire: mirrors `apps/server/src/email/resend/routes.ts`
 * (copied-mirror convention from app/bootstrap.ts: change both together).
 *
 * THE KEY IS NEVER KEPT HERE. Saving it is a plain call, not a react-query
 * mutation, because a mutation keeps its variables in the cache for minutes.
 * No reply holds it: an account says only its last four characters.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import type { MailboxReader, MailboxWayReason } from './mailboxesApi.js';

export type ResendFailureCode = 'auth' | 'sending-only' | 'rate-limited' | 'quota' | 'above-quota' | 'window' | 'not-found' | 'too-large' | 'unavailable' | 'network' | 'answer';
export type ResendErrorCode = ResendFailureCode | 'too-many';
export type ResendHealth = 'off' | 'failing' | 'window-closing' | 'waiting-for-app' | 'held-back' | 'catching-up' | 'healthy';
export type ResendWebhookState = 'registered' | 'not-reachable' | 'failed';

export interface ResendAccount {
  id: string;
  revision: number;
  address: string | null;
  keyHint: string;
  webhook: 'registered' | 'none';
  reader: string | null;
  health: ResendHealth;
  error: { code: ResendErrorCode; at: number } | null;
  failingSince: number | null;
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  waitingSince: number | null;
  /** When Resend stops keeping the oldest mail waiting. */
  keptUntil: number | null;
  backlog: number;
  heldBack: 'backpressure' | 'no-reader' | null;
  gmailCode: { code: string; at: number } | null;
  baselineAt: number;
  createdAt: number;
}

export interface ResendState {
  account: ResendAccount | null;
  available: boolean;
  reason: Exclude<MailboxWayReason, 'later'> | null;
  /** Whether Resend could reach this server now, so it can say the moment mail arrives. */
  reachable: boolean;
  readers: MailboxReader[];
}

export type ResendConnectResult = { connected: true; account: ResendAccount; webhook: ResendWebhookState } | { connected: false; account: null; failure: ResendFailureCode };

export const RESEND_QUERY_KEY = ['settings', 'mailboxes', 'resend'] as const;

export function resendQuery() {
  return queryOptions({
    queryKey: RESEND_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: ResendState }>('/api/v1/mail/resend')).data,
    // Gmail's code arrives within a minute of the person asking for it.
    refetchInterval: 30_000,
  });
}

export async function connectResend(key: string): Promise<ResendConnectResult> {
  return (await api.post<{ data: ResendConnectResult }>('/api/v1/mail/resend', { key })).data;
}

export async function replaceResendKey(revision: number, key: string): Promise<ResendConnectResult> {
  return (await api.put<{ data: ResendConnectResult }>('/api/v1/mail/resend/key', { revision, key })).data;
}

export async function setResendAddress(revision: number, address: string | null): Promise<ResendAccount> {
  return (await api.put<{ data: ResendAccount }>('/api/v1/mail/resend/address', { revision, address })).data;
}

export async function setResendReader(revision: number, reader: string | null): Promise<ResendAccount> {
  return (await api.put<{ data: ResendAccount }>('/api/v1/mail/resend/reader', { revision, reader })).data;
}

export async function registerResendWebhook(): Promise<{ account: ResendAccount; webhook: ResendWebhookState }> {
  return (await api.post<{ data: { account: ResendAccount; webhook: ResendWebhookState } }>('/api/v1/mail/resend/webhook')).data;
}

export async function removeResend(): Promise<{ webhookDeleted: boolean }> {
  return (await api.delete<{ data: { webhookDeleted: boolean } }>('/api/v1/mail/resend')).data;
}
