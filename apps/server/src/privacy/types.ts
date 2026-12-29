// SPDX-License-Identifier: MIT
/**
 * The words of a person's data, found: what a source is, and what was found
 * in it (`sources.ts` finds them; `meta-sources.ts` finds Adminium's own).
 */
import type { KeptByLawReason } from '@adminium/manifest';

/** What a source is. */
export const SOURCE_KINDS = [
  'people',
  'copy',
  'outbox',
  'consent',
  // A tick on an app's public page waiting for, or confirmed by, the click in its mail (`people/confirm-tick.ts`).
  'consent-confirmations',
  'stop-list',
  'campaign-mail',
  'campaign-failures',
  'documents',
  'invoices',
  'payments',
  'payment-events',
  'automation-runs',
  'notifications',
  'files',
  // Parcels booked for one of their orders, and whether a label file is held.
  'shipping-labels',
  // A forms add-on's answers given by the address, and the survey invitations sent to it.
  'form-answers',
  'form-invitations',
  // The files a form's answers came with (a file question).
  'form-files',
  // A website chat's conversations (by the address typed, or the row of theirs it became), its messages, and the automatic answerer's choices.
  'chat-conversations',
  'chat-messages',
  'chat-choices',
  // "Pages they saw": the pages a visitor who said yes to "Per visitor" saw, joined to the address of a form they sent.
  'page-visits',
  // A person a source found (`addOn.leads`): who found them and when, the tell mails sent to them, and the sources of their fields.
  'found-people',
  'found-people-mail',
  'found-people-fields',
  // A reviews add-on's reviews one of their people rows left (`reviews.ts`): kept, without their name, by an erasure.
  'reviews',
  // The customer surfaces their address was invited to (a shop's trade or members' list): each invitation is the membership.
  'surface-invites',
] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

/**
 * Where it is shown: what the person gave (their rows, copies of them,
 * files), what they agreed to or asked (consent, the do-not-email list), and
 * what the business keeps about them (mail sent, documents, payments, logs).
 */
export type SourceGroup = 'gave' | 'agreed' | 'held';

/** One place a person is kept, with what was found there. */
export interface FoundSource {
  /** Stable within one search, and safe as a file name: `people-crm-contacts`, `consent`. */
  id: string;
  kind: SourceKind;
  group: SourceGroup;
  /** An app table's: its database, snapshot id, app and the app's short name; its label. Null for Adminium's own stores. */
  connectionId: string | null;
  table: string | null;
  app: string | null;
  ref: string | null;
  label: string | null;
  /** The law keeps this table's rows (`keep: {law}`): an erasure leaves them. */
  keptByLaw: KeptByLawReason | null;
  /** Something they hold on an add-on's table (`row`: a card, a pass), or what happened to it (`trail`); not a copy of their details. */
  held?: 'row' | 'trail';
  count: number;
  /** Of the documents: how many are the original of an issued row, which the law keeps. */
  originals?: number;
  /** The rows' keys (row keys as the record pages name them; ids for Adminium's stores), at most {@link ROWS_MAX}. */
  keys: string[];
  /** It may be somebody else's, and nothing tells: named for somebody to look at (`PersonFound.unsure`), with no {@link rows}, and in no download. */
  unsure?: true;
  /** Of an unsure one: the numbers on the first few, or the records they are about, to look them up by. */
  names?: string[];
  /** The rows as the download writes them (never sent by the find route). */
  rows: Record<string, unknown>[];
  /**
   * The rows as the download's CSV file writes them, when they differ from
   * the JSON's: a form's answers with each question a column of its own,
   * under its label. Absent: the CSV writes {@link rows}.
   */
  csvRows?: Record<string, unknown>[];
}


/** What goes, as the erase dialog counts it: the dashboard has words for each (`privacyWords.ts`). */
export const GOES_KINDS = ['people', 'special', 'copy', 'outbox', 'consent', 'consent-confirmations', 'campaign-mail', 'files', 'shipping-labels', 'form-answers', 'form-invitations', 'form-files', 'chat-conversations', 'page-visits', 'found-people', 'reviews', 'text-records', 'surface-invites', 'received-mail', 'status-links', 'pin-codes', 'desk'] as const;
export type GoesKind = (typeof GOES_KINDS)[number];

/** What stays, by kind and by reason: the dashboard has words for each too. */
export const STAYS_KINDS = ['app-rows', 'documents', 'invoices', 'payments', 'payment-events', 'shipping-bookings', 'automation-runs', 'notifications', 'campaign-failures', 'exports', 'do-not-email', 'held-values', 'memberships', 'other-address', 'other-number'] as const;
export type StaysKind = (typeof STAYS_KINDS)[number];

export type StaysReason = KeptByLawReason | 'issued-document' | 'payment-records' | 'carrier-records' | 'kept-a-while' | 'objection' | 'live-balance' | 'live-membership' | 'not-proved';

export interface StaysItem {
  kind: StaysKind;
  reason: StaysReason;
  /** How many of theirs; null where they are not counted (exports staff made of a table). */
  count: number | null;
  /** Kept for this many days; null with `forever` false: as long as the app keeps them. */
  keptDays: number | null;
  forever: boolean;
  /** An app table's, for `app-rows`. */
  connectionId?: string;
  table?: string;
  app?: string;
  label?: string;
  /** For `other-address` and `other-number`: what it is, as the search names it (`types.ts`). */
  source?: SourceKind;
  /** For `memberships`: what of them is left on it. `address`: that alone, their own row is emptied at once; `payer`: only the address of whoever pays. Absent: their row, whole. */
  holds?: 'address' | 'payer';
}

/** A thing that stays, as an answer and a kept plan name it: without where it is. */
export type KeptItem = Omit<StaysItem, 'connectionId'>;
