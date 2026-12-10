// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISITS AS A FUNNEL'S STEPS: what a landing pages add-on may read of the
 * visits the engine counts, beyond its own pages and the forms on them.
 *
 *   GET /api/v1/landing/<add-on>/visits/steps     what may be a step: each app's site
 *                                                 with its pages and counted buttons
 *                                                 and links, each app's counted
 *                                                 entries (product views) with their
 *                                                 most seen rows, and the add-on's own
 *                                                 counted buttons and links
 *   GET /api/v1/landing/<add-on>/visits?kind=…    one kind's counts, per day
 *
 * The kinds ({@link VISIT_STEP_KINDS}), closed:
 *
 *  - `site-page`: a page of an app's site, by its page id, under the app's install;
 *  - `row-view`: a look at one row of an app's counted entry (a product view), by
 *    the row's key at its table (`place`), under the app's install; no key reads
 *    every row of the table together ("any product");
 *  - `click`: a click on a button or link a page marks "Count clicks", by the
 *    name the page gives it: on an app's site (under the app's install) or on
 *    the add-on's own landing pages (no install named).
 *
 * Counts only: per day, summed over every visitor, never one visitor's visits.
 * Each answer says whether the measure is counted now (Analytics › Tracking):
 * a step whose measure is off keeps the days it has and gains none.
 *
 * Answered only to an add-on whose manifest asks for {@link VISIT_STEPS_FLOOR}
 * or later (`compatibility.minAdminiumVersion`); an older engine has no such
 * route, so an add-on offers these steps only once the steps read answers.
 *
 * Pure: constants and types, no I/O.
 */

/** The kinds a funnel may read here. */
export const VISIT_STEP_KINDS = ['site-page', 'row-view', 'click'] as const;
export type VisitStepKind = (typeof VISIT_STEP_KINDS)[number];

/** The first engine release that answers these reads: the add-on's manifest must ask for it or a later one. */
export const VISIT_STEPS_FLOOR = '0.3.97';

/** The most things one read names, and the longest range it covers (days, both ends included). */
export const VISIT_THINGS_MAX = 50;
export const VISIT_DAYS_MAX = 400;

/** The most rows of one counted entry the steps read offers by name (the most seen over the last 90 days). */
export const VISIT_ROWS_OFFERED = 20;

/** One kind's counts: each thing's days that had views (a day with none has no row). */
export interface VisitStepCounts {
  /** Whether the measure is counted now at the place the things are counted at. */
  counting: boolean;
  /** When the measure was last switched on; null when it never was. */
  since: number | null;
  /** `thing` is `''` for every row of a table read together. */
  things: { thing: string; days: { day: string; views: number }[] }[];
}

/** What may be a step, as far as the person may see it. */
export interface VisitSteps {
  sites: {
    installId: string;
    app: string;
    /** The site's name, in its own language. */
    name: string;
    /** Whether a site's page views, and its clicks, are counted now. */
    counting: { pages: boolean; clicks: boolean };
    pages: { id: string; title: string }[];
    /** The names its buttons and links are counted under. */
    clicks: string[];
  }[];
  entries: {
    installId: string;
    app: string;
    /** The counted rows' table: what a `row-view` read names as `place`. */
    place: string;
    /** The name the app shows its counted rows under ("Products"). */
    label: string;
    counting: boolean;
    /** Its most seen rows, by key, each with its own name where one was found. */
    rows: { key: string; name: string | null }[];
  }[];
  /** The add-on's own landing pages: the names their buttons and links are counted under, and whether clicks count. */
  own: { counting: boolean; clicks: string[] };
}
