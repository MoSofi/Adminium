// SPDX-License-Identifier: MIT
/**
 * WHAT AN ERROR REPORT HOLDS: this list and nothing else.
 *
 *   where    `server`, `background job`, `dashboard` or `customer page`
 *   kind     the kind of error, from closed lists: `TypeError`, `DatabaseError 23505` (`kinds.ts`)
 *   places   where in OUR code it happened, up to ten lines: `crud/write.js:412` (`places.ts`)
 *   route    which route or screen, as its pattern: `/api/v1/data/:connection/:table`; never an address
 *   version  the Adminium version
 *   app      an app or add-on and its version, only when it is in the public catalogue; else `private app`
 *   browser  a browser's family and major version: `Safari 26`; null for the server's own errors
 *   count    how often, in these ten minutes
 *
 * and, for speed, per route pattern and hour: how many requests, and how long
 * they took (typical, slow, slowest).
 *
 * NEVER in it: the error's message (dropped, not cleaned), a name, an email,
 * an IP address, a person's or a deployment's id, an address, the name of a
 * table or a column, anything typed or stored, a database's address, a key, a
 * cookie, the name of a customer's own file.
 *
 * Every object here is `.strict()` and every text has a shape, so a field
 * nobody decided on is refused and not passed along. The batch is checked
 * against this schema when it is made AND again when it is sent, whatever
 * happened to it in between. {@link ERROR_REPORT_KEYS} and its neighbours are
 * pinned by `error-reports-format.test.ts`: a new field fails that test, and
 * the owner of a deployment is promised this list (the settings page, and
 * adminium.app's dialog, show it), so adding one is a decision, not an edit.
 */
import { z } from 'zod';

import { isKnownKind } from './kinds.js';

/** The batch's `v`. */
export const ERROR_REPORTS_VERSION = 1;

/** Where an error happened. */
export const REPORT_PLACES = ['server', 'background job', 'dashboard', 'customer page'] as const;
export type ReportWhere = (typeof REPORT_PLACES)[number];

/** What an app or add-on outside the public catalogue is called: its key may name the customer. */
export const PRIVATE_APP = 'private app';

/** The most lines of our code one report names. */
export const PLACES_MAX = 10;
/** The most kinds of error in one batch, and in one hour. */
export const KINDS_PER_HOUR = 50;
/** The most route patterns one batch gives times for. */
export const SPEED_ROWS_MAX = 300;

/** The browser families a report may name. */
export const BROWSER_FAMILIES = ['Chrome', 'Edge', 'Firefox', 'Opera', 'Safari', 'Samsung Internet'] as const;

/** `crud/write.js:412`, `@adminium/meta/repos/jobs.js:90`, `assets/index-Bx3.js:1:20412`. */
const PLACE = /^(?:@adminium\/)?[A-Za-z0-9_][A-Za-z0-9_./-]{0,150}\.(?:js|mjs|ts|tsx):\d{1,6}(?::\d{1,8})?$/;
/** A route's pattern as the code registers it, a screen's, or a job's kind: no space, no query, no `@`. */
const ROUTE = /^[A-Za-z/][A-Za-z0-9_./:*$()|^+?[\]{}\\-]{0,199}$/;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,5}(?:-[a-z]{1,8}\.\d{1,4})?$/;
const BROWSER = new RegExp(`^(?:${BROWSER_FAMILIES.join('|')}) \\d{1,4}$`);
/** `bookings 0.2.15` or `private app`. */
const APP = /^(?:private app|[a-z0-9][a-z0-9-]{0,62} \d{1,4}\.\d{1,4}\.\d{1,5})$/;

export const reportRoute = z.string().regex(ROUTE);
export const reportVersion = z.string().regex(VERSION);

export const errorReportSchema = z
  .object({
    where: z.enum(REPORT_PLACES),
    kind: z.string().max(130).refine(isKnownKind, { message: 'not a listed kind' }),
    places: z.array(z.string().regex(PLACE)).max(PLACES_MAX),
    route: reportRoute.nullable(),
    version: reportVersion,
    app: z.string().regex(APP).nullable(),
    browser: z.string().regex(BROWSER).nullable(),
    count: z.number().int().min(1).max(1_000_000),
  })
  .strict();
export type ErrorReport = z.infer<typeof errorReportSchema>;

export const speedRowSchema = z
  .object({
    route: reportRoute,
    /** The hour, as its first millisecond. */
    hour: z.number().int().nonnegative(),
    requests: z.number().int().min(1).max(100_000_000),
    /** Milliseconds: half the requests were at least this fast... */
    typical: z.number().int().nonnegative().max(86_400_000),
    /** ...nineteen of twenty were... */
    slow: z.number().int().nonnegative().max(86_400_000),
    /** ...and the slowest one took this. */
    slowest: z.number().int().nonnegative().max(86_400_000),
  })
  .strict();
export type SpeedRow = z.infer<typeof speedRowSchema>;

export const errorBatchSchema = z
  .object({
    v: z.literal(ERROR_REPORTS_VERSION),
    version: reportVersion,
    errors: z.array(errorReportSchema).max(KINDS_PER_HOUR),
    speed: z.array(speedRowSchema).max(SPEED_ROWS_MAX),
  })
  .strict();
export type ErrorBatch = z.infer<typeof errorBatchSchema>;

/** Every field that leaves, and no other: held equal to the schemas and to a built batch by a test. */
export const ERROR_BATCH_KEYS: readonly string[] = ['v', 'version', 'errors', 'speed'];
export const ERROR_REPORT_KEYS: readonly string[] = ['where', 'kind', 'places', 'route', 'version', 'app', 'browser', 'count'];
export const SPEED_ROW_KEYS: readonly string[] = ['route', 'hour', 'requests', 'typical', 'slow', 'slowest'];
