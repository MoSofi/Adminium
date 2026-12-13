// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Mailboxes, on the wire: mirrors `apps/server/src/email/mailbox/routes.ts`
 * (copied-mirror convention from app/bootstrap.ts: change both together).
 *
 * A PASSWORD IS NEVER KEPT HERE. Connecting and changing are plain calls, not
 * react-query mutations, because a mutation keeps its variables in the cache
 * for minutes. No reply holds a password: a mailbox says only that one is saved.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';

export const MAILBOX_STEPS = ['find', 'secure', 'sign-in', 'open', 'read'] as const;
export type MailboxStep = (typeof MAILBOX_STEPS)[number];

export type MailboxFailureCode =
  | 'not-found'
  | 'network-policy'
  | 'refused'
  | 'timeout'
  | 'tls'
  | 'no-starttls'
  | 'not-imap'
  | 'login-disabled'
  | 'auth'
  | 'no-inbox'
  | 'dropped'
  // Microsoft and Google.
  | 'signed-out'
  | 'app-refused'
  | 'no-access'
  | 'rate-limited'
  | 'provider-error'
  | 'unreachable';

export type MailboxWay = 'imap' | 'microsoft' | 'google' | 'resend';
export type MailboxWayReason = 'network-off' | 'trial-mode' | 'hosted-mode' | 'later';
export type MailboxHealth = 'off' | 'needs-person' | 'failing' | 'waiting-for-app' | 'held-back' | 'catching-up' | 'healthy';
export type MailboxTestState = 'waiting' | 'passed' | 'plus-failed' | 'not-arrived';

export interface Mailbox {
  id: string;
  revision: number;
  way: MailboxWay;
  address: string;
  host: string;
  port: number;
  /** Over IMAP the user name; with Microsoft or Google the account that signed in. */
  username: string;
  passwordSaved: true;
  /** Microsoft: a shared mailbox, read with `username`'s sign-in. */
  shared: boolean;
  /** When the provider ends the sign-in by itself (Google, an app in testing); null when it did not say. */
  signInEndsAt: number | null;
  /** The app that reads it; null: none, and its mail stays in the mailbox. */
  reader: string | null;
  health: MailboxHealth;
  paused: { reason: 'numbering-changed' | 'gap'; at: number; count: number | null } | null;
  error: { code: MailboxFailureCode | 'numbering-changed'; step: MailboxStep | null; detail: string | null; at: number } | null;
  failingSince: number | null;
  checkedAt: number | null;
  okAt: number | null;
  lastMessageAt: number | null;
  backlog: number;
  heldBack: 'backpressure' | 'no-reader' | null;
  plusAddressing: 'unknown' | 'yes' | 'no';
  test: { state: MailboxTestState; sentAt: number; plainAt: number | null; plusAt: number | null } | null;
  /** Whose checks its mail's senders are judged by: what the last test mail showed over IMAP (null before any), the provider's own otherwise. */
  senderCheck: { state: 'found' | 'none' | 'no-dmarc' | 'unclear' | 'provider'; server: string | null; at: number | null } | null;
  baselineAt: number;
  createdAt: number;
}

export interface MailboxWayView {
  way: MailboxWay;
  available: boolean;
  reason: MailboxWayReason | null;
}

export interface MailboxReader {
  key: string;
  name: string;
}

export interface MailboxesList {
  mailboxes: Mailbox[];
  ways: MailboxWayView[];
  /** Whether this server sends mail, which "Send a test" needs. */
  sending: boolean;
  readers: MailboxReader[];
  /** The owner's apps at Microsoft and Google. Never a secret. */
  apps: MailboxAppView[];
  /** The address to register at the providers, and per provider why it cannot work. */
  callback: { uri: string | null; problems: Record<MailboxProvider, CallbackProblem | null> };
}

export type MailboxProvider = 'microsoft' | 'google';
export type CallbackProblem = 'not-set' | 'not-https' | 'raw-ip' | 'local-name';

export interface MailboxAppView {
  provider: MailboxProvider;
  saved: boolean;
  clientId: string | null;
  audience: 'work' | 'personal' | 'any' | null;
  tenant: string | null;
  /** True once saved: a secret is kept, and never shown again. */
  secretSaved: boolean;
  updatedAt: number | null;
}

export type SignInOutcome =
  | 'connected'
  | 'signed-in-again'
  | 'other-account'
  | 'another-account'
  | 'no-access'
  | 'missing-permission'
  | 'declined'
  | 'app-refused'
  | 'already-connected'
  | 'expired'
  | 'failed';

export interface SignInStatus {
  state: 'waiting' | 'ended';
  outcome: SignInOutcome | null;
  signedInAs: string | null;
  mailboxId: string | null;
  signInEndsAt: number | null;
}

export interface MailboxFailure {
  step: MailboxStep;
  code: MailboxFailureCode;
  /** At most 200 characters of the server's own words, or null. */
  detail: string | null;
}

export interface MailboxConnectResult {
  connected: boolean;
  mailbox: Mailbox | null;
  passed: MailboxStep[];
  failure: MailboxFailure | null;
}

export interface MailboxHour {
  at: number;
  received: number;
  done: number;
  ignored: number;
  failed: number;
  waiting: number;
}

export interface MailboxEvent {
  at: number;
  state: 'done' | 'ignored' | 'failed' | 'waiting' | 'erased';
  reason: string | null;
  tooLarge: boolean;
}

export interface MailboxDay {
  mailbox: Mailbox;
  hours: MailboxHour[];
  recent: MailboxEvent[];
}

export const MAILBOXES_QUERY_KEY = ['settings', 'mailboxes'] as const;

export function mailboxesQuery() {
  return queryOptions({
    queryKey: MAILBOXES_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: MailboxesList }>('/api/v1/mailboxes')).data,
  });
}

export function mailboxDayQuery(id: string) {
  return queryOptions({
    queryKey: [...MAILBOXES_QUERY_KEY, id] as const,
    queryFn: async () => (await api.get<{ data: MailboxDay }>(`/api/v1/mailboxes/${encodeURIComponent(id)}`)).data,
  });
}

const one = (id: string, tail = ''): string => `/api/v1/mailboxes/${encodeURIComponent(id)}${tail}`;

/** Every step is run, and the mailbox is saved only when all pass. */
export async function connectMailbox(body: { address: string; host: string; port: number; username?: string; password: string }): Promise<MailboxConnectResult> {
  return (await api.post<{ data: MailboxConnectResult }>('/api/v1/mailboxes', body)).data;
}

/** The same steps again. Leave the password out to keep the saved one. */
export async function changeMailbox(id: string, body: { revision: number; host: string; port: number; username?: string; password?: string }): Promise<MailboxConnectResult> {
  return (await api.patch<{ data: MailboxConnectResult }>(one(id), body)).data;
}

export async function setMailboxReader(id: string, revision: number, reader: string | null): Promise<Mailbox> {
  return (await api.put<{ data: Mailbox }>(one(id, '/reader'), { revision, reader })).data;
}

export async function startMailboxFromNow(id: string, revision: number): Promise<MailboxConnectResult> {
  return (await api.post<{ data: MailboxConnectResult }>(one(id, '/start-from-now'), { revision })).data;
}

export async function bringInMailbox(id: string, revision: number): Promise<MailboxConnectResult> {
  return (await api.post<{ data: MailboxConnectResult }>(one(id, '/bring-in'), { revision })).data;
}

export async function testMailbox(id: string): Promise<Mailbox> {
  return (await api.post<{ data: Mailbox }>(one(id, '/test'))).data;
}

export async function removeMailbox(id: string): Promise<void> {
  await api.delete(one(id));
}

/** Saves the owner's app. The secret is sent only when typed, and never comes back. */
export async function saveMailboxApp(provider: MailboxProvider, body: { clientId: string; clientSecret?: string; audience?: 'work' | 'personal'; tenant?: string | null }): Promise<MailboxAppView> {
  return (await api.put<{ data: MailboxAppView }>(`/api/v1/mailboxes/apps/${provider}`, body)).data;
}

/** Starts a sign-in: the provider's page to open. */
export async function startMailboxSignIn(body: { provider: MailboxProvider; address?: string; shared?: boolean; mailboxId?: string }): Promise<{ id: string; authorizeUrl: string }> {
  return (await api.post<{ data: { id: string; authorizeUrl: string } }>('/api/v1/mailboxes/sign-in', body)).data;
}

export async function mailboxSignInStatus(id: string): Promise<SignInStatus> {
  return (await api.get<{ data: SignInStatus }>(`/api/v1/mailboxes/sign-in/${encodeURIComponent(id)}`)).data;
}

export async function mailboxDay(id: string): Promise<MailboxDay> {
  return (await api.get<{ data: MailboxDay }>(one(id))).data;
}
