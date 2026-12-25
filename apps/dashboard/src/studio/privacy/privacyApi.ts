// SPDX-License-Identifier: MIT
/**
 * The privacy page's API client: the privacy notice, one person's data by
 * their address (find, download, what an erasure does, erase), how long
 * things are kept, whether visitors can reach the public pages, and the
 * websites that may show a form in a frame. Mirrors `apps/server/src/routes/privacy/schema.ts`
 * (copied-mirror convention: change both together).
 *
 * The address a person is found by goes in a request BODY, never a URL or a
 * query key: nothing here puts it where a browser's history, a proxy's log
 * or the query cache's devtools would keep it.
 */
import { queryOptions } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import type { ReachabilityState } from '../payments/paymentsApi.js';

// --- the privacy notice ---------------------------------------------------------

export interface PrivacyNotice {
  businessName: string | null;
  noticeUrl: string | null;
  /** Both are set. */
  ready: boolean;
  /** The name every page a stranger sees uses now. */
  shownName: string;
  /** Whom a person writes to about their details (a data privacy officer); null while not set. */
  dpoContact: string | null;
  /** While an add-on keeps the people its sources find: where their details may come from, and whom it asks. */
  peopleFound: PeopleFoundNotice[];
}

/** What the privacy notice must also name for one add-on that keeps the people its sources find. */
export interface PeopleFoundNotice {
  addOn: { key: string; name: string };
  sources: { id: string; name: string; hosts: string[]; website: boolean }[];
  recipients: string[];
}

export const PRIVACY_NOTICE_QUERY_KEY = ['privacy', 'notice'] as const;

export function privacyNoticeQuery() {
  return queryOptions({
    queryKey: PRIVACY_NOTICE_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: PrivacyNotice }>('/api/v1/privacy/notice')).data,
  });
}

export async function putPrivacyNotice(body: { businessName: string | null; noticeUrl: string | null; dpoContact?: string | null }): Promise<PrivacyNotice> {
  return (await api.put<{ data: PrivacyNotice }>('/api/v1/privacy/notice', body)).data;
}

/**
 * The notice's address as the server takes it: https, a host, no user name
 * or password in it (`isHttpsPageUrl` in `@adminium/meta`).
 */
export function isHttpsAddress(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && url.hostname !== '' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

// --- one person's data ----------------------------------------------------------

export type SourceKind =
  | 'people'
  | 'copy'
  | 'outbox'
  | 'consent'
  | 'consent-confirmations'
  | 'stop-list'
  | 'campaign-mail'
  | 'campaign-failures'
  | 'documents'
  | 'invoices'
  | 'payments'
  | 'payment-events'
  | 'automation-runs'
  | 'notifications'
  | 'files'
  | 'shipping-labels'
  | 'form-answers'
  | 'form-invitations'
  | 'form-files'
  | 'chat-conversations'
  | 'chat-messages'
  | 'chat-choices'
  | 'page-visits'
  | 'found-people'
  | 'found-people-mail'
  | 'found-people-fields'
  /** A reviews add-on's reviews one of their rows left. */
  | 'reviews'
  /** The customer surfaces their address was invited to. */
  | 'surface-invites';

export type KeptByLawReason = 'tax' | 'health' | 'contract' | 'safety';

export interface FoundSource {
  id: string;
  kind: SourceKind;
  group: 'gave' | 'agreed' | 'held';
  connectionId: string | null;
  table: string | null;
  app: string | null;
  ref: string | null;
  /** An app table's label; null for Adminium's own stores (worded by `kind`). */
  label: string | null;
  keptByLaw: KeptByLawReason | null;
  /** Something they hold (a card, a pass), not a copy of their details. */
  held?: 'row' | 'trail' | undefined;
  count: number;
  keys: string[];
}

export interface PersonFound {
  address: string;
  found: boolean;
  person: { name: string | null; company: string | null } | null;
  /** The address they sign in with, masked, where that isn’t the one searched by: what is kept under it is found too. */
  signsInAs?: string | undefined;
  sources: FoundSource[];
  /** The children with no address of their own whom they follow, or followed. */
  children?: GuardedChild[];
  /** The people this address may mean, when it stands for several: nothing is found until one is picked. */
  sharing?: PickedPerson[];
  /** With somebody found: the others who only get letters at this address. They stay untouched. */
  others?: NamedPerson[];
  /** An erasure about this address was cut short, and is not finished yet. */
  unfinished?: boolean;
}

/** One of the people to pick from. */
export interface PickedPerson {
  /** The person whose own address it is; absent, somebody who only gets letters at it. */
  itself?: true;
  /** Null where only what is kept under the address itself is there. */
  row: { connectionId: string; table: string; key: string } | null;
  app: string | null;
  label: string | null;
  name: string | null;
  /** Other rows of the same person. */
  also?: { app: string; label: string; name: string | null }[];
}

/** Somebody chosen by name under an address: one of several who share it, or a child found through it. */
export interface NamedPerson {
  connectionId: string;
  table: string;
  key: string;
  app: string;
  /** The list they are on (the table's label). */
  label: string;
  name: string | null;
}

/** A child with no address: found under their guardian's, and downloaded and erased by themself. */
export interface GuardedChild extends NamedPerson {
  /** `waiting`: the link was never confirmed; `ended`: it is over. */
  link: 'active' | 'waiting' | 'ended';
}
const named = ({ connectionId, table, key }: NamedPerson) => ({ connectionId, table, key });

/** `itself`: the person whose own address it is, picked among several. */
const asked = (address: string, itself: boolean) => (itself ? { address, itself } : { address });

export async function findPerson(address: string, itself = false): Promise<PersonFound> {
  return (await api.post<{ data: PersonFound }>('/api/v1/privacy/find', asked(address, itself))).data;
}

export type StaysKind =
  | 'app-rows'
  | 'documents'
  | 'invoices'
  | 'payments'
  | 'payment-events'
  | 'shipping-bookings'
  | 'automation-runs'
  | 'notifications'
  | 'campaign-failures'
  | 'exports'
  | 'do-not-email'
  | 'held-values'
  | 'memberships';

export interface StaysItem {
  kind: StaysKind;
  reason: KeptByLawReason | 'issued-document' | 'payment-records' | 'carrier-records' | 'kept-a-while' | 'objection' | 'live-balance' | 'live-membership';
  /** Null where they are not counted (exports staff made of a table). */
  count: number | null;
  keptDays: number | null;
  forever: boolean;
  connectionId?: string | undefined;
  table?: string | undefined;
  app?: string | undefined;
  label?: string | undefined;
}

export type GoesKind = 'people' | 'special' | 'copy' | 'outbox' | 'consent' | 'consent-confirmations' | 'campaign-mail' | 'files' | 'shipping-labels' | 'form-answers' | 'form-invitations' | 'form-files' | 'chat-conversations' | 'page-visits' | 'found-people' | 'reviews' | 'text-records' | 'surface-invites' | 'status-links' | 'received-mail';

export interface GoesItem {
  kind: GoesKind;
  count: number;
  connectionId?: string | undefined;
  table?: string | undefined;
  app?: string | undefined;
  label?: string | undefined;
  /** Something they hold (a card, a pass), not a copy of their details. */
  held?: true | undefined;
}

/** A column of theirs that cannot be emptied: left as it is. */
export interface LeftColumn {
  connectionId: string;
  table: string;
  column: string;
  rows: number;
}

export interface ErasePreview {
  address: string;
  found: boolean;
  goes: GoesItem[];
  stays: StaysItem[];
  left: LeftColumn[];
  /** Their numbers another person's row still holds, masked: a shared or reassigned line. */
  sharedNumbers?: string[] | undefined;
  /** The address they sign in with, masked, where that isn’t the one asked by: what is kept under it goes too. */
  signsInAs?: string | undefined;
}

export async function previewErasure(address: string, itself = false): Promise<ErasePreview> {
  return (await api.post<{ data: ErasePreview }>('/api/v1/privacy/erase/preview', asked(address, itself))).data;
}

export interface EraseResult {
  counts: Record<string, number>;
  left: LeftColumn[];
  filesFailed: number;
  /** Whether nothing is left to do; when not, it goes on by itself. */
  done: boolean;
}

/** The erasure, confirmed by the address typed again. */
export async function erasePerson(address: string, confirm: string, itself = false): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/erase', { ...asked(address, itself), confirm })).data;
}

/** Goes on with the erasure about this address that was cut short; it was confirmed when it was asked for. */
export async function finishErasure(address: string): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/erase', { address, confirm: address, finish: true })).data;
}

/** What erasing a person known only by phone would do. The reply's `address` is the number's mask. */
export async function previewPhoneErasure(phone: string): Promise<ErasePreview> {
  return (await api.post<{ data: ErasePreview }>('/api/v1/privacy/phone/erase/preview', { phone })).data;
}

/** The erasure by phone, confirmed by the number typed again. Both go in the body, never in an address. */
export async function erasePhonePerson(phone: string, confirm: string): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/phone/erase', { phone, confirm })).data;
}

/** What erasing a child, or one of several who share the address, would do: asked for through that address. */
export async function previewChildErasure(address: string, child: NamedPerson): Promise<ErasePreview> {
  return (await api.post<{ data: ErasePreview }>('/api/v1/privacy/child/erase/preview', { address, child: named(child) })).data;
}

/** The erasure of that person, confirmed by their name typed again. */
export async function eraseChild(address: string, child: NamedPerson, confirm: string): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/child/erase', { address, child: named(child), confirm })).data;
}

/** "Download everything" for that person, asked for through the address. */
export async function requestChildExport(address: string, child: NamedPerson): Promise<PrivacyExport> {
  return (await api.post<{ data: PrivacyExport }>('/api/v1/privacy/child/exports', { address, child: named(child) })).data;
}

// --- a person with a staff account -------------------------------------------------

/** A staff account the finder found: who they are, and whether they could still sign in. */
export interface StaffFound {
  id: string;
  name: string;
  /** Their sign-in name, for an account with no mailbox; null when they sign in with an address. */
  signInName: string | null;
  /** Their address, when they sign in with one; null for a sign-in name and for an erased account. */
  email: string | null;
  status: string;
  erased: boolean;
}

/**
 * Staff accounts by name or sign-in name (`privacy.manage` alone). The words
 * typed go to the server in this one request and are kept nowhere here: not
 * in the page's address and not in a query key.
 */
export async function findStaff(q: string): Promise<StaffFound[]> {
  return (await api.get<{ data: StaffFound[] }>(`/api/v1/privacy/staff?q=${encodeURIComponent(q)}`)).data;
}

export interface StaffErasePreview extends ErasePreview {
  /** Who they will read as in the logs. */
  pseudonym: string;
}

/** What erasing a staff person would do, by their account. Refused (409/403, `details.reason`) as the erasure would be. */
export async function previewStaffErasure(userId: string): Promise<StaffErasePreview> {
  return (await api.post<{ data: StaffErasePreview }>('/api/v1/privacy/staff/erase/preview', { userId })).data;
}

export interface StaffEraseResult extends EraseResult {
  pseudonym: string;
}

/** The erasure of a staff person, confirmed by their sign-in name or address typed again. */
export async function eraseStaffPerson(userId: string, confirm: string): Promise<StaffEraseResult> {
  return (await api.post<{ data: StaffEraseResult }>('/api/v1/privacy/staff/erase', { userId, confirm })).data;
}

/** Turns their staff account off, as Team does (`users.manage`): what an erasure needs first. */
export async function turnOffStaffAccount(userId: string): Promise<void> {
  await api.patch(`/api/v1/users/${encodeURIComponent(userId)}`, { status: 'suspended' });
}

/** "Download everything" for a staff person, by their account. */
export async function requestStaffExport(userId: string): Promise<PrivacyExport> {
  return (await api.post<{ data: PrivacyExport }>('/api/v1/privacy/staff/exports', { userId })).data;
}

// --- "Download everything" ------------------------------------------------------

export interface PrivacyExport {
  id: string;
  status: 'processing' | 'ready' | 'failed' | 'expired';
  counts: Record<string, number> | null;
  createdAt: number;
  completedAt: number | null;
  expiresAt: number | null;
}

export const PRIVACY_EXPORTS_QUERY_KEY = ['privacy', 'exports'] as const;

export function privacyExportsQuery() {
  return queryOptions({
    queryKey: PRIVACY_EXPORTS_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: PrivacyExport[] }>('/api/v1/privacy/exports')).data,
    // While one is being made, look again until it is done.
    refetchInterval: (query) => (query.state.data?.some((one) => one.status === 'processing') === true ? 2_000 : false),
  });
}

export async function requestExport(address: string, itself = false): Promise<PrivacyExport> {
  return (await api.post<{ data: PrivacyExport }>('/api/v1/privacy/exports', asked(address, itself))).data;
}

/** "Download everything" for a person known only by phone. The number goes in the body, never in an address or a query key. */
export async function requestPhoneExport(phone: string): Promise<PrivacyExport> {
  return (await api.post<{ data: PrivacyExport }>('/api/v1/privacy/phone/exports', { phone })).data;
}

/** Where a ready download is fetched: the signed-in person's own, by its id (never the address). */
export function exportDownloadHref(id: string): string {
  return `/api/v1/privacy/exports/${encodeURIComponent(id)}/download`;
}

// --- how long we keep things ----------------------------------------------------

export interface KeepingRow {
  key: string;
  fixed: boolean;
  keptFor: 'forever' | 'until-erased' | 'until-removed' | 'ninety-days' | 'until-read' | number;
  options: number[];
  /** A row an add-on keeps (its form answers): the add-on, whose own settings say how long. */
  addOn?: { key: string; name: string };
}

export function keepingQuery() {
  return queryOptions({
    queryKey: ['privacy', 'keeping'] as const,
    queryFn: async () => (await api.get<{ data: { rows: KeepingRow[] } }>('/api/v1/privacy/keeping')).data.rows,
  });
}

// --- "Can visitors reach your public pages?" ------------------------------------

export interface PublicReach {
  state: ReachabilityState;
  /** This server's public address, as the answer read it; null when none is set. */
  origin: string | null;
  /** When the facts were read (ms). */
  checkedAt: number;
  /**
   * True when the check cannot tell whether visitors come through a proxy:
   * the server trusts none, and this request came straight. Worded under
   * "reachable", since such visitors would be refused.
   */
  proxyUnchecked: boolean;
}

export const PRIVACY_REACH_QUERY_KEY = ['privacy', 'reach'] as const;

export function reachQuery() {
  return queryOptions({
    queryKey: PRIVACY_REACH_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: PublicReach }>('/api/v1/privacy/reach')).data,
  });
}

// --- "Your websites" -------------------------------------------------------------

export interface ListedWebsite {
  origin: string;
  /** Who listed it; null once they are no longer known. */
  addedBy: { id: string; name: string } | null;
  addedAt: number;
  /** Its signed-in visitors' key, by its fingerprint (never the key itself); null or absent: none. */
  identityKey?: { fingerprint: string; addedBy: { id: string; name: string } | null; addedAt: number } | null;
}

export interface WebsitesList {
  websites: ListedWebsite[];
  max: number;
}

export const PRIVACY_WEBSITES_QUERY_KEY = ['privacy', 'websites'] as const;

/** A word of a manifest: one text, or the same in several languages. */
export type EmbedWords = string | Record<string, string>;

export interface EmbedScreen {
  path: string;
  label: EmbedWords | null;
  choose: { query: string; title: EmbedWords | null; any: EmbedWords | null; values: { value: string; label: string }[] } | null;
}

/** An installed app with screens a website may show. */
export interface EmbedApp {
  /** What `data-adminium-app` says. */
  app: string;
  name: EmbedWords;
  mount: string;
  screens: EmbedScreen[];
  modes: ('inline' | 'button' | 'floating')[];
}

export function embedsQuery() {
  return queryOptions({
    queryKey: ['privacy', 'embeds'] as const,
    queryFn: async () => (await api.get<{ data: { apps: EmbedApp[] } }>('/api/v1/privacy/embeds')).data.apps,
  });
}

export function websitesQuery() {
  return queryOptions({
    queryKey: PRIVACY_WEBSITES_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: WebsitesList }>('/api/v1/privacy/websites')).data,
  });
}

/** Several at once, all or none: a 422 names each line's code (`details.lines`). */
export async function addWebsites(lines: string[]): Promise<WebsitesList> {
  return (await api.post<{ data: WebsitesList }>('/api/v1/privacy/websites', { lines })).data;
}

export async function removeWebsite(origin: string): Promise<WebsitesList> {
  return (await api.post<{ data: WebsitesList }>('/api/v1/privacy/websites/remove', { origin })).data;
}

/** A website's signed-in visitors' key: a PEM block or the key in base64 sets or replaces it; null removes it. A 422 is not an Ed25519 public key. */
export async function setWebsiteKey(origin: string, key: string | null): Promise<WebsitesList> {
  return (await api.post<{ data: WebsitesList }>('/api/v1/privacy/websites/identity-key', { origin, key })).data;
}
