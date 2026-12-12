// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE COUNTING LEVEL AND ITS KEEPING: Off, Counts only, Per visitor; when
 * counting started; and the daily sweep of what is kept past its months.
 *
 * - "Per visitor" needs the privacy notice: the banner links it, and a
 *   "yes" without a notice to read is no informed yes. Refused with
 *   {@link PerVisitorNeedsNotice} while the notice (the business's name and
 *   its address) is not set.
 * - Going DOWN from "Per visitor" (to Counts only or Off) ends the purpose
 *   the visitors said yes to: every visitor and visit row is deleted at once,
 *   and the caller writes ONE audit entry with the counts (never an id). A
 *   cookie left in a browser names nobody from then on.
 * - Going to Off stops counting; the counts kept stay until their sweep.
 * - Going UP from Off starts counting again: `privacy.countingSince` is set
 *   to that moment (a day with no views has no row, so only this can say
 *   when counting started). On boot it is set when it was never set and
 *   counting is on ({@link startCounting}).
 *
 * ─── ONE SOURCE, ONE WRITER ──────────────────────────────────
 * What is counted is `analytics.tracking`; {@link writeTracking} is the only
 * code that writes it, and the only code that writes its mirror: the old
 * level `privacy.tracking` (only when the level it reads as changes, since
 * a visitor's "yes" is dated against that row's time) and the two keeping
 * months. `views-tracking-writer.test.ts` holds that no other file sets
 * them. Turning remembering visitors off deletes their rows at once
 * ({@link signalChanged}), everywhere or at one place; each process deletes
 * them once more at its next flush (`counter.ts`).
 */
import {
  CHOICE_GROUPS,
  SIGNAL_IDS,
  clampPersonMonths,
  groupSnapshot,
  oldLevelOf,
  presetOf,
  settingsRepo,
  viewDaysRepo,
  viewFacetsRepo,
  viewLedgerRepo,
  customerActivityRepo,
  viewMonthsRepo,
  viewSaltsRepo,
  viewVisitorsRepo,
  FACET_DIMS,
  FACET_MEASURE,
  visitorsRepo,
  type AnalyticsTracking,
  type BannerWords,
  type BannerLocale,
  type DoorKey,
  type MetaDb,
  type TrackingMonths,
  type VisitorsGone,
} from '@adminium/meta';

import { visitGroupWords, visitWordingDigest } from '@adminium/legal-kit';

import { privacyNoticeReady } from '../privacy/business.js';
import { dayIn, kindsOfDoor } from './counter.js';
import type { TrackingLevel } from './level.js';
import { trackingSnapshot } from './signals.js';
import { wordingVersion } from './wording.js';

/** "Per visitor" asked for while the privacy notice is not set. */
export class PerVisitorNeedsNotice extends Error {
  constructor() {
    super('Set the privacy notice first: the banner links it, so "Per visitor" needs it.');
  }
}

/** The counting tab, as it stands. */
export interface CountingState {
  level: TrackingLevel;
  /** When counting last started (epoch ms), or null when it never has. */
  countingSince: number | null;
  viewCountsMonths: number;
  visitsMonths: number;
  /** The owner's banner words per language; null: the defaults everywhere. */
  banner: Partial<Record<BannerLocale, BannerWords>> | null;
  /** Whether the privacy notice is set ("Per visitor" needs it). */
  noticeReady: boolean;
  /** What going down from "Per visitor" would delete now. */
  kept: VisitorsGone;
}

export async function countingState(meta: MetaDb): Promise<CountingState> {
  const settings = settingsRepo(meta);
  const [tracking, countingSince, banner, noticeReady, kept] = await Promise.all([
    settings.get('analytics.tracking'),
    settings.get('privacy.countingSince'),
    settings.get('privacy.banner'),
    privacyNoticeReady(meta),
    visitorsRepo(meta).counts(),
  ]);
  return { level: oldLevelOf(tracking), countingSince, viewCountsMonths: tracking.signals.views.months, visitsMonths: tracking.signals.perVisitor.months, banner, noticeReady, kept };
}

/** What a change did. */
export interface CountingChange {
  before: TrackingLevel;
  after: TrackingLevel;
  /** The visitor rows going down from "Per visitor" deleted; null when it did not go down from it. */
  deleted: VisitorsGone | null;
  /** Set when counting started again. */
  countingSince: number | null;
}

/**
 * Change the level (and, with it, the owner's banner words): see the header.
 * `banner` undefined leaves the words as they are.
 */
export async function changeCounting(
  meta: MetaDb,
  input: { level: TrackingLevel; banner?: Partial<Record<BannerLocale, BannerWords>> | null | undefined },
  opts: { by: string | null; at: number },
): Promise<CountingChange> {
  const settings = settingsRepo(meta);
  const current = await settings.get('analytics.tracking');
  const before = oldLevelOf(current);
  const after = input.level;
  if (after === 'visitor' && before !== 'visitor' && !(await privacyNoticeReady(meta))) throw new PerVisitorNeedsNotice();
  if (input.banner !== undefined) await settings.set('privacy.banner', input.banner, { updatedBy: opts.by, at: opts.at });
  const written = await writeTracking(meta, withLevel(current, after), opts);
  return { before, after: oldLevelOf(written.after), deleted: written.deleted, countingSince: written.countingSince };
}

/**
 * The old three levels, over a setting (the Counting tab until Tracking replaces it): Off turns every measure off; Per
 * visitor turns views and remembering on; Counts only turns remembering off, and from Off turns views alone on, so
 * no measure a server never counted starts without the admin choosing it.
 */
export function withLevel(current: AnalyticsTracking, level: TrackingLevel): AnalyticsTracking {
  const next = structuredClone(current);
  const set = (id: (typeof SIGNAL_IDS)[number], on: boolean): void => {
    next.signals[id] = { ...next.signals[id], on };
    for (const door of Object.values(next.doors)) if (door?.[id]?.on !== undefined) door[id] = { ...door[id], on };
  };
  if (level === 'off') for (const id of SIGNAL_IDS) set(id, false);
  else if (level === 'visitor') {
    set('views', true);
    set('perVisitor', true);
  } else {
    if (oldLevelOf(current) === 'off') set('views', true);
    set('perVisitor', false);
  }
  return next;
}

/** What a write did. */
export interface TrackingWritten {
  before: AnalyticsTracking;
  after: AnalyticsTracking;
  /** The visitor rows that turning remembering off deleted; null when it was not turned off anywhere. */
  deleted: VisitorsGone | null;
  /** Set when counting started again (the level went up from Off). */
  countingSince: number | null;
}

/**
 * THE writer of what is counted and its mirror (see the header). A measure turned on gets `since` = now; the preset is
 * what the measures make; a person-level measure is kept at most 13 months (`clampPersonMonths`); the old level and
 * the two keeping months are written only when they change.
 */
export async function writeTracking(meta: MetaDb, next: AnalyticsTracking, opts: { by: string | null; at: number }): Promise<TrackingWritten> {
  const settings = settingsRepo(meta);
  const before = await settings.get('analytics.tracking');
  const after = clampPersonMonths(next);
  for (const id of SIGNAL_IDS) {
    const was = before.signals[id];
    const now = after.signals[id];
    if (now.on && (!was.on || now.since === null)) after.signals[id] = { ...now, since: was.on && was.since !== null ? was.since : opts.at };
  }
  after.preset = presetOf(after.signals);
  await settings.set('analytics.tracking', after, { updatedBy: opts.by, at: opts.at });
  const write = { updatedBy: opts.by, at: opts.at };
  let countingSince: number | null = null;
  const oldBefore = await settings.get('privacy.tracking');
  const oldAfter = oldLevelOf(after);
  if (oldBefore !== oldAfter) {
    // Counting starts again from now; the rows from before stay as they were.
    if (oldBefore === 'off') {
      countingSince = opts.at;
      await settings.set('privacy.countingSince', opts.at, write);
    }
    await settings.set('privacy.tracking', oldAfter, write);
  }
  if ((await settings.get('privacy.viewCountsMonths')) !== after.signals.views.months) await settings.set('privacy.viewCountsMonths', after.signals.views.months, write);
  if ((await settings.get('privacy.visitsMonths')) !== after.signals.perVisitor.months) await settings.set('privacy.visitsMonths', after.signals.perVisitor.months, write);
  const deleted = await signalChanged(meta, before, after);
  await showGroupWords(meta, after, opts.at);
  return { before, after, deleted, countingSince };
}

/**
 * The words each banner group shows under a setting, in the ledger: a version never seen opens from `at`, and the
 * group's older version closes. Every writer of the setting calls it, and so does every start.
 *
 * Each version is kept with every word it showed, in every language (`words`, as `@adminium/legal-kit` gives them),
 * and their digest (`wording`): what a "yes" was given to can be shown without the package that made it. The group
 * banner shows the kit's words alone: the owner's own words (`privacy.banner`) belong to the older "Per visitor"
 * banner, whose "yes" keeps their version with the visitor's own row, and never reach a group's version.
 */
export async function showGroupWords(meta: MetaDb, tracking: AnalyticsTracking, at: number): Promise<void> {
  const ledger = viewLedgerRepo(meta);
  for (const group of CHOICE_GROUPS) {
    await ledger.show(group, wordingVersion(tracking, group), { ...groupSnapshot(tracking, group), wording: visitWordingDigest(group), words: visitGroupWords(group) }, at);
  }
}

/**
 * What turning a person-level measure off deletes, at once: remembering visitors off everywhere ends the purpose every
 * visitor said yes to, so every visitor and visit goes; off at one place alone, that place's visits go (the visitors
 * themselves go with the daily sweep once no visit is left). Answers what went everywhere, or null.
 */
export async function signalChanged(meta: MetaDb, before: AnalyticsTracking, after: AnalyticsTracking): Promise<VisitorsGone | null> {
  const was = trackingSnapshot(before);
  const now = trackingSnapshot(after);
  // A signed-in customer's activity turned off everywhere: what it kept goes with it.
  if (was.onAnywhere('customer') && !now.onAnywhere('customer')) await customerActivityRepo(meta).deleteAll();
  if (was.onAnywhere('perVisitor') && !now.onAnywhere('perVisitor')) return visitorsRepo(meta).deleteAll();
  if (now.onAnywhere('perVisitor')) {
    for (const door of ['pages', 'forms'] as const satisfies readonly DoorKey[]) {
      if (was.offered('perVisitor', door) && !now.offered('perVisitor', door)) await visitorsRepo(meta).deleteVisitsOfKinds(kindsOfDoor(door));
    }
  }
  return null;
}

/** The keeping months of views and of one visitor's pages (Privacy → Keeping), through the one writer. */
export async function changeKeeping(meta: MetaDb, months: { views?: TrackingMonths | undefined; perVisitor?: TrackingMonths | undefined }, opts: { by: string | null; at: number }): Promise<TrackingWritten> {
  const next = structuredClone(await settingsRepo(meta).get('analytics.tracking'));
  if (months.views !== undefined) next.signals.views = { ...next.signals.views, months: months.views };
  if (months.perVisitor !== undefined) next.signals.perVisitor = { ...next.signals.perVisitor, months: months.perVisitor };
  return writeTracking(meta, next, opts);
}

/** On boot: counting is on and was never said to have started — it starts now. */
export async function startCounting(meta: MetaDb, at: number): Promise<void> {
  const settings = settingsRepo(meta);
  if ((await settings.get('privacy.countingSince')) !== null) return;
  if (oldLevelOf(await settings.get('analytics.tracking')) === 'off') return;
  await settings.set('privacy.countingSince', at, { updatedBy: null, at });
}

/** The day `months` months before `at`, in UTC, `YYYY-MM-DD`. */
export function monthsBefore(at: number, months: number): string {
  const date = new Date(at);
  date.setUTCMonth(date.getUTCMonth() - months);
  return date.toISOString().slice(0, 10);
}

/** What the daily sweep deleted. */
export interface CountingSwept {
  viewDays: number;
  /** Rows of where visitors came from: each dimension's before its measure's months. */
  viewFacets: number;
  visits: number;
  visitors: number;
  /** Days of different visitors before the `visitors` measure's months. */
  visitorDays: number;
  /** Salts of days already ended in their install's zone (the flush lets go of a counted install's at once). */
  salts: number;
  /** Monthly totals of installs removed since (the orphan sweep). */
  monthsOrphaned: number;
  /** A signed-in customer's looks past the `customer` measure's months. */
  activity: number;
}

/**
 * The daily sweep: view counts on days before `privacy.viewCountsMonths`,
 * each breakdown before its measure's months (`source`, `campaign`, `country`, `device`, `language`, `referrer`),
 * visits before `privacy.visitsMonths`, then visitors with no visit left who
 * were not seen since; a day's different visitors before the `visitors` months, and every salt of a day that has
 * ended in its install's zone; the months of an install removed since; a customer's looks past the
 * `customer` months.
 */
export async function sweepCounting(meta: MetaDb, at: number, zoneOf: (installId: string) => Promise<string> = async () => 'UTC'): Promise<CountingSwept> {
  // A person-level measure kept longer than it may be, from before the ceiling: swept at the ceiling.
  const { signals } = clampPersonMonths(await settingsRepo(meta).get('analytics.tracking'));
  const viewDays = await viewDaysRepo(meta).purgeBefore(monthsBefore(at, signals.views.months));
  const visitorDays = await viewVisitorsRepo(meta).purgeBefore(monthsBefore(at, signals.visitors.months));
  // Every salt of a day that has ended where its install is, so nobody can make that day's hashes again.
  const saltRepo = viewSaltsRepo(meta);
  let salts = 0;
  for (const installId of new Set((await saltRepo.held()).map((one) => one.installId))) {
    salts += await saltRepo.forget(installId, dayIn(await zoneOf(installId).catch(() => 'UTC'), at));
  }
  let viewFacets = 0;
  for (const measure of [...new Set(Object.values(FACET_MEASURE))]) {
    viewFacets += await viewFacetsRepo(meta).purgeBefore(FACET_DIMS.filter((dim) => FACET_MEASURE[dim] === measure), monthsBefore(at, signals[measure].months));
  }
  const cutoff = Date.parse(`${monthsBefore(at, signals.perVisitor.months)}T00:00:00Z`);
  const gone = await visitorsRepo(meta).sweep(cutoff);
  // Months are kept forever, but not those of an install removed since.
  const alive = (await meta.db.selectFrom('adminium_manifests').select('id').execute()).map((row) => row.id);
  const monthsOrphaned = await viewMonthsRepo(meta).deleteInstallsBut(alive);
  const activity = await customerActivityRepo(meta).purgeBefore(Date.parse(`${monthsBefore(at, signals.customer.months)}T00:00:00Z`));
  return { viewDays, viewFacets, visits: gone.visits, visitors: gone.visitors, visitorDays, salts, monthsOrphaned, activity };
}
