// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HOW A REVIEW GOES OUT: the app's `review.publish` word, read when a review
 * is taken, when one is published, and when the public reads reviews.
 *
 * The app's settings say how reviews go out (`mode`) and whether its site
 * shows them (`site`). When a review is taken:
 *  - the site shows none: it waits, marked taken private (`site-off`), and is
 *    never published, even after the site shows reviews again;
 *  - its person did not say it may be shown (`mayPublish`): it waits, marked
 *    `not-allowed`, for good;
 *  - `check`: it waits, the filter's reasons kept as advice;
 *  - `hold`: published at once, or waiting when the filter found something;
 *  - `open`: published at once, the reasons kept as advice.
 * A mode applies to reviews taken after it is set: nothing already taken
 * moves when it changes. Publishing, by anyone, is refused while the site
 * shows no reviews and for a review taken private; and while the site shows
 * none, no review and no total is read through the app's keys.
 */
import { REVIEW_PUBLISH_MODES, type Review, type ReviewPublish, type ReviewPublishMode } from '@adminium/manifest';
import { appOutboxesRepo, reviewModerationRepo, settingsRepo, type MetaDb, type ReviewHold } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import { yesNo } from '../automations/yes-no.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk, parseRecordId } from '../crud/records.js';
import { settingsRow } from '../crud/settings-row.js';
import { ForbiddenError } from '../errors.js';
import { negotiateLocale } from '../plugins/surfaces.js';
import type { OwnContact } from './filter.js';
import { reviewWordsOf } from './host.js';
import { followPath } from './path.js';
import { reviewTableKind } from './tables.js';

type Db = Kysely<SourceDatabase>;

/** What the filter and the publish word read, and what Adminium keeps beside a review. */
export interface TakeModeration {
  /** The language the review was written in (the page's). */
  locale: string;
  /** The business's own ways to be reached, let through; its names, never abuse. */
  own: OwnContact;
  spared: readonly string[];
  /** An app's table by its ref (the settings). */
  table: (ref: string) => ResolvedTable | null;
  /** The keeper's totals: a review published at once is added to them in the take's transaction. */
  totals: ResolvedTable | null;
  /** Whether this row's review was deleted: it is never reviewed again. */
  wasDeleted: () => Promise<boolean>;
  /** Why it waits, kept beside it before the take commits (written again by a later take of a row whose take did not land). */
  keepHold: (hold: { reasons: string[]; private: 'site-off' | 'not-allowed' | null; mode: 'check' | 'hold' | 'open'; held: boolean }) => Promise<void>;
}

/** What the app's settings say now. */
export interface PublishSettings {
  mode: ReviewPublishMode;
  siteOn: boolean;
}

/** A word with no `publish` takes every review to wait, as before it had one. */
export const NO_PUBLISH: PublishSettings = { mode: 'check', siteOn: true };

/** One setting of the app, as its settings row holds it now; undefined when there is no row or no table. */
async function settingOf(db: Db, table: (ref: string) => ResolvedTable | null, ref: { table: string; column: string }): Promise<unknown> {
  const resolved = table(ref.table);
  if (resolved === null) return undefined;
  return (await settingsRow(db, resolved.id, [ref.column]))?.[ref.column];
}

/** How reviews go out and whether the site shows them, read on `db` (the take's own transaction). A mode the column does not hold is `check`. */
export async function publishSettingsOf(db: Db, table: (ref: string) => ResolvedTable | null, publish: ReviewPublish | undefined): Promise<PublishSettings> {
  if (publish === undefined) return NO_PUBLISH;
  const mode = await settingOf(db, table, publish.mode);
  const site = await settingOf(db, table, publish.site);
  return { mode: (REVIEW_PUBLISH_MODES as readonly unknown[]).includes(mode) ? (mode as ReviewPublishMode) : 'check', siteOn: yesNo(site) === true };
}

/** What becomes of a review taken now. */
export interface PublishDecision {
  state: 'published' | 'waiting';
  private: 'site-off' | 'not-allowed' | null;
  /** Kept waiting for the filter's reasons. */
  held: boolean;
}

export function decidePublish(settings: PublishSettings, reasons: readonly string[], mayPublish: boolean): PublishDecision {
  if (!settings.siteOn) return { state: 'waiting', private: 'site-off', held: false };
  if (!mayPublish) return { state: 'waiting', private: 'not-allowed', held: false };
  if (settings.mode === 'check') return { state: 'waiting', private: null, held: false };
  if (settings.mode === 'hold' && reasons.length > 0) return { state: 'waiting', private: null, held: true };
  return { state: 'published', private: null, held: false };
}

/** The sentence a refused publish answers. */
const PRIVATE_SAYS: Readonly<Record<NonNullable<ReviewHold['private']>, string>> = {
  'site-off': 'This review came while the site showed no reviews, so it stays private.',
  'not-allowed': 'The customer did not say this review may be shown, so it stays private.',
};

/**
 * Whether a review may be published now, by anyone: refused (thrown) while
 * the app's site shows no reviews, for a review taken private, and, where the
 * word asks the person (`mayPublish`), unless the row reviewed holds their
 * yes now: a review kept before its take was asked, or whose person took the
 * yes back, is not published. A review of an app whose word has no `publish`
 * is published as before.
 */
export async function assertPublishable(meta: MetaDb, view: SnapshotView, db: Db, review: Row): Promise<void> {
  const app = String(review['app'] ?? '');
  const subjectTable = String(review['subject_table'] ?? '');
  const subjectKey = String(review['subject_key'] ?? '');
  const hold = await reviewModerationRepo(meta).holdOf({ connectionId: view.connectionId, app, subjectTable, subjectKey });
  if (hold?.private !== null && hold?.private !== undefined) throw new ForbiddenError(PRIVATE_SAYS[hold.private], 'TABLE_FORBIDDEN', { reason: 'review-private', private: hold.private });
  const word = await reviewWordByRef(meta, view, app, subjectTable);
  if (word?.word.publish === undefined) return;
  const settings = await publishSettingsOf(db, word.table, word.word.publish);
  if (!settings.siteOn) throw new ForbiddenError('The site shows no reviews right now, so none can be published. Switch "Show reviews on our site" on first.', 'TABLE_FORBIDDEN', { reason: 'reviews-not-shown' });
  if (word.word.publish.mayPublish !== undefined && !(await personSaidYes(view, db, word.table(subjectTable), subjectKey, word.word.publish.mayPublish))) {
    throw new ForbiddenError(PRIVATE_SAYS['not-allowed'], 'TABLE_FORBIDDEN', { reason: 'review-private', private: 'not-allowed' });
  }
}

/** Whether the row reviewed holds its person's yes along the word's `mayPublish` path now; a row that is gone holds none. */
async function personSaidYes(view: SnapshotView, db: Db, table: ResolvedTable | null, subjectKey: string, path: readonly string[]): Promise<boolean> {
  if (table === null || table.primaryKey.length !== 1) return false;
  const row = (await fetchByPk(db, table, parseRecordId(table, subjectKey))) ?? null;
  if (row === null) return false;
  return yesNo((await followPath(db, view, table, row, path, 'column'))?.value) === true;
}

/** An app's review word by the ref of its reviewed table. */
async function reviewWordByRef(meta: MetaDb, view: SnapshotView, app: string, tableRef: string): Promise<{ word: Review; table: (ref: string) => ResolvedTable | null } | null> {
  return (await reviewWordsOf(meta, view, app)).find((one) => one.tableRef === tableRef) ?? null;
}

/**
 * Whether the public may read this table now through an app's key: false
 * for a reviews add-on's reviews or totals while that app's site shows no
 * reviews (its word's `publish.site` off). Any other table: true, with no
 * read of the meta store.
 */
export async function reviewsReadable(meta: MetaDb, installs: AddOnInstalls, view: SnapshotView, db: Db, app: string | null, tableId: string): Promise<boolean> {
  if (app === null) return true;
  const kind = reviewTableKind(installs, view.connectionId, tableId);
  if (kind === null) return true;
  for (const host of await reviewWordsOf(meta, view, app)) {
    if (host.word.by.addOn !== kind.tables.addOn || host.word.publish === undefined) continue;
    if (!(await publishSettingsOf(db, host.table, host.word.publish)).siteOn) return false;
  }
  return true;
}

/**
 * The business's own ways to be reached, which a review may name: its reply
 * address and its domain, its phone (the app's outbox settings), and this
 * server's own public address. And its name, which is never abuse.
 */
export async function ownContactOf(meta: MetaDb, db: Db, app: string, connectionId: string): Promise<OwnContact & { names: string[] }> {
  const emails: string[] = [];
  const domains: string[] = [];
  const phones: string[] = [];
  const names: string[] = [];
  const origin = await settingsRepo(meta).get('system.publicOrigin');
  if (typeof origin === 'string') {
    try {
      domains.push(new URL(origin).hostname);
    } catch {
      // No address of its own.
    }
  }
  try {
    const stored = await appOutboxesRepo(meta).findOnConnection(app, connectionId);
    const settings = stored === null ? undefined : (JSON.parse(stored.definition) as { settings?: { table: string; name?: string; phone?: string; replyTo?: string } }).settings;
    if (settings !== undefined) {
      const row = await settingsRow(db, settings.table);
      const text = (column: string | undefined) => {
        const value = column === undefined ? undefined : row?.[column];
        return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
      };
      const reply = text(settings.replyTo);
      if (reply !== null && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(reply)) {
        emails.push(reply);
        domains.push(reply.split('@')[1]!);
      }
      const phone = text(settings.phone);
      if (phone !== null) phones.push(phone);
      const name = text(settings.name);
      if (name !== null) names.push(name);
    }
  } catch {
    // Nothing of its own to let through.
  }
  return { emails, domains: [...new Set(domains)], phones, names };
}

/**
 * What a take reads for the filter and the publish word, and what it keeps
 * beside the review: one row of the app (`pk` of the reviewed table), in the
 * language its page was read in.
 */
export async function takeModeration(input: {
  meta: MetaDb;
  db: Db;
  connectionId: string;
  host: { app: string; tableRef: string; table: (ref: string) => ResolvedTable | null; keeper: { totals: string } | null };
  view: SnapshotView;
  reviewed: ResolvedTable;
  pk: Row;
  acceptLanguage: string | undefined;
}): Promise<TakeModeration> {
  const { meta, host } = input;
  const own = await ownContactOf(meta, input.db, host.app, input.connectionId);
  const name = { connectionId: input.connectionId, app: host.app, subjectTable: host.tableRef, subjectKey: String(input.pk[input.reviewed.primaryKey[0]!] ?? '') };
  const moderation = reviewModerationRepo(meta);
  return {
    locale: negotiateLocale(input.acceptLanguage) ?? 'en-US',
    own,
    spared: own.names,
    table: host.table,
    totals: host.keeper === null ? null : input.view.linkTable(host.keeper.totals),
    wasDeleted: () => moderation.wasDeleted(name),
    keepHold: (hold) => moderation.keepHold({ ...name, ...hold }),
  };
}
