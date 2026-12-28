// SPDX-License-Identifier: MIT
/**
 * The privacy page's API client: the privacy notice, a person's data by
 * an address or a number (find, download, what an erasure does, erase), how long
 * things are kept, whether visitors can reach the public pages, and the
 * websites that may show a form in a frame. Mirrors `apps/server/src/routes/privacy/schema.ts`
 * (copied-mirror convention: change both together).
 *
 * The address or number a person is found by goes in a request BODY, never a URL or a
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

export type KeptByLawReason = 'tax' | 'health' | 'contract' | 'safety' | 'working-time';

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
  /** It may be somebody else's: for somebody to look at, and in no download. */
  unsure?: true | undefined;
  /** Of an unsure one: the numbers on the first few, or the records they are about. */
  names?: string[] | undefined;
  keys: string[];
}

/** What was typed: an address or a phone number. */
export type Asked = { address: string } | { phone: string };

/** One of the people an address or a number may mean. */
export interface PersonLine {
  /** Names them in the next request; another one once what is known of them has changed. */
  id: string;
  /** `own`: it is theirs; `letters`: only their letters go there; `child`: somebody here follows them; `address`, `number`: what is kept under it with nobody's name. */
  by: 'own' | 'letters' | 'child' | 'address' | 'number';
  /** Found by a number whose country isn’t known: it may be another one. */
  maybe: boolean;
  name: string | null;
  /** The lists they are on. */
  places: { app: string; label: string }[];
  /** With nobody's name: how the phone numbers on those rows end. */
  phoneEnds: string[];
  /** A child's: `waiting`, the link was never confirmed; `ended`, it is over. */
  link?: 'active' | 'waiting' | 'ended' | undefined;
  /** What hangs on them; null where the list is too long to count it for each. */
  holds: Hold[] | null;
}

/** One place somebody's data is kept, with how much. */
export type Hold = Pick<FoundSource, 'kind' | 'app' | 'label' | 'held' | 'count' | 'unsure' | 'names'>;

export interface PeopleFound {
  /** What was searched by, as it may be shown: the address, or the number masked. */
  address: string;
  found: boolean;
  people: PersonLine[];
  /** How many more there are than the list names. */
  more: number;
  /** A number nobody has: the forms of it that were looked for. */
  looked: string[];
  /** An erasure about it was cut short, and is not finished yet. */
  unfinished: boolean;
  /** …and has stopped trying by itself. */
  stuck: boolean;
}

export async function findPeople(asked: Asked): Promise<PeopleFound> {
  return (await api.post<{ data: PeopleFound }>('/api/v1/privacy/find', asked)).data;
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
  | 'memberships'
  /** What stands under the address their letters go to, which they never signed in with. */
  | 'other-address'
  /** What holds a number of theirs, with somebody's name and no address. */
  | 'other-number';

export interface StaysItem {
  kind: StaysKind;
  reason: KeptByLawReason | 'issued-document' | 'payment-records' | 'carrier-records' | 'kept-a-while' | 'objection' | 'live-balance' | 'live-membership' | 'not-proved';
  /** Null where they are not counted (exports staff made of a table). */
  count: number | null;
  keptDays: number | null;
  forever: boolean;
  connectionId?: string | undefined;
  table?: string | undefined;
  app?: string | undefined;
  label?: string | undefined;
  /** For `other-address` and `other-number`: what stands there. */
  source?: SourceKind | undefined;
  /** For `memberships`: only the address on it waits for its end (`address`), or that address is of whoever pays (`payer`). */
  holds?: 'address' | 'payer' | undefined;
}

export type GoesKind = 'people' | 'special' | 'copy' | 'outbox' | 'consent' | 'consent-confirmations' | 'campaign-mail' | 'files' | 'shipping-labels' | 'form-answers' | 'form-invitations' | 'form-files' | 'chat-conversations' | 'page-visits' | 'found-people' | 'reviews' | 'text-records' | 'surface-invites' | 'status-links' | 'pin-codes' | 'received-mail' | 'desk';

/** What a support desk loses of a person, by the key the server sends as a `desk` item's label. */
export type DeskItem = 'addresses' | 'files' | 'subjects' | 'customerMessages' | 'chatLines' | 'cc' | 'held' | 'ratingComments' | 'noteFiles';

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
  /** What a person calls them; absent from an older server. */
  label?: string | undefined;
  columnLabel?: string | undefined;
}

export interface ErasePreview {
  address: string;
  found: boolean;
  goes: GoesItem[];
  stays: StaysItem[];
  left: LeftColumn[];
  /** Their numbers another person's row still holds, masked: a shared or reassigned line. */
  sharedNumbers?: string[] | undefined;
  /** What of theirs still runs, by table (a membership nobody ended): an erasure ends none of it. */
  running?: { connectionId: string; table: string; app: string; label: string; count: number }[] | undefined;
  /** What a support desk leaves for a person to see to; null when no desk is in scope. */
  desk?: DeskLeft | null | undefined;
}

/** The desk's requests still open, the notes that may name them, and their mail in a connected mailbox. */
export interface DeskLeft {
  openTickets: string[];
  notesToCheck: number;
  mailboxCopies: { mailbox: string; count: number }[];
}

/** An erasure's preview for the people ticked: their names, and what is typed again to confirm it. */
export interface PeopleErasePreview extends ErasePreview {
  names: string[];
  confirm: 'name' | 'address' | 'phone';
}

export async function previewErasure(asked: Asked, people: string[]): Promise<PeopleErasePreview> {
  return (await api.post<{ data: PeopleErasePreview }>('/api/v1/privacy/erase/preview', { ...asked, people })).data;
}

export interface EraseResult {
  counts: Record<string, number>;
  left: LeftColumn[];
  filesFailed: number;
  /** Whether nothing is left to do; when not, it goes on by itself. */
  done: boolean;
  /** What was kept, and why, by kind and number. */
  kept: StaysItem[];
  /** One gone on with: who came to the address since it began. They were not touched. */
  since: { name: string | null; app: string | null; label: string | null }[];
}

/** The erasure of the people ticked, confirmed by what the preview asks for, typed again. */
export async function erasePeople(asked: Asked, people: string[], confirm: string): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/erase', { ...asked, people, confirm })).data;
}

/** Goes on with the erasure about this address or number that was cut short; it was confirmed when it was asked for. */
export async function finishErasure(asked: Asked): Promise<EraseResult> {
  return (await api.post<{ data: EraseResult }>('/api/v1/privacy/erase', { ...asked, confirm: 'address' in asked ? asked.address : asked.phone, finish: true })).data;
}

// --- texts that may be left from people removed earlier ---------------------------

/** A row whose person's fields are blank while a text worked out from them, or an add-on's row, still says something. */
export interface TextsLeftRow {
  connectionId: string;
  database: string;
  table: string;
  tableLabel: string;
  key: string;
  /** The add-on whose row it is, by its name; null: a row with a text Adminium worked out. */
  addOn: string | null;
  /** The row would be deleted, not emptied. */
  whole: boolean;
  /** Each text as it stands, and as it would be; null: empty. */
  texts: { column: string; label: string; text: string; after: string | null }[];
}

export interface TextsLeft {
  /** Adminium is looking through a database now: nothing is decided meanwhile. */
  looking: boolean;
  total: number;
  /** Found, but more than the list has room for: looked for again once those on it are decided. */
  more: number;
  rows: TextsLeftRow[];
}

export const TEXTS_LEFT_QUERY_KEY = ['privacy', 'texts-left'] as const;

export function textsLeftQuery() {
  return queryOptions({
    queryKey: TEXTS_LEFT_QUERY_KEY,
    queryFn: async () => (await api.get<{ data: TextsLeft }>('/api/v1/privacy/texts-left')).data,
    // Everything on the list is decided, and the next ones are being looked for.
    refetchInterval: ({ state: { data } }) => (data !== undefined && data.rows.length === 0 && data.more > 0 ? 10_000 : false),
  });
}

/** Empties the chosen texts for good, or keeps them and takes them off the list. */
export async function decideTextsLeft(action: 'empty' | 'keep', rows: readonly TextsLeftRow[]): Promise<{ rows: number; kept: number }> {
  return (await api.post<{ data: { rows: number; kept: number } }>('/api/v1/privacy/texts-left', { action, rows: rows.map(({ connectionId, table, key }) => ({ connectionId, table, key })) })).data;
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

export interface StaffEraseResult extends Pick<EraseResult, 'counts' | 'left' | 'filesFailed'> {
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

/** One person's file: several people are asked for one by one. */
export async function requestExport(asked: Asked, person: string): Promise<PrivacyExport> {
  return (await api.post<{ data: PrivacyExport }>('/api/v1/privacy/exports', { ...asked, people: [person] })).data;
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

/** What the apps and add-ons the answers name by key are called. */
export function appNamesQuery() {
  return queryOptions({
    queryKey: ['privacy', 'app-names'] as const,
    queryFn: async () => (await api.get<{ data: { names: Record<string, string> } }>('/api/v1/privacy/app-names')).data.names,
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
