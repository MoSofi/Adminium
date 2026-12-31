// SPDX-License-Identifier: MIT
/**
 * ERROR REPORTS: what went wrong in this deployment, told to its operator
 * without a word of what was in it.
 *
 * ── THE SWITCH ─────────────────────────────────────────────────────────────
 * Off, and nothing else, until the server's operator turns it on over its own
 * channel (`operator/endpoint.ts`, `POST /error-reports`); it takes effect at
 * once and is kept in the operator's own table, so a restart keeps it and no
 * setting, import, export or archive carries it. While it is off nothing is
 * collected, a crash writes nothing, and a batch that was already waiting is
 * let go unsent, also when it is on again by then. A server nobody operates (`ADMINIUM_OPERATOR_LISTEN` and
 * `ADMINIUM_OPERATOR_EVENTS_URL` unset) has no error reports at all: this
 * module is never made there.
 *
 * `visitors` is a second switch: whether the browsers of the people who visit
 * the customer's public pages may give their errors too. Off, the pages are
 * sent with no script for it and the address for it answers 404.
 *
 * ── WHAT IS CAUGHT ─────────────────────────────────────────────────────────
 *  - a request answered with 500, whichever route's own handler answered it;
 *  - a job that failed for the last time, and a schedule that could not run;
 *  - a crash: its report is written to disk as the process ends (`files.ts`)
 *    and sent after the restart;
 *  - an uncaught error in the dashboard, or in a customer page, that its
 *    browser gave to this server (`browser.ts`).
 *
 * ── WHAT IS KEPT AND SENT ──────────────────────────────────────────────────
 * {@link build} names every field; the error itself is let go at once. The
 * same report again only adds to its count. Every {@link FLUSH_EVERY_MS} one
 * batch goes out as a signed event (`operator/events.ts`), with at most
 * {@link KINDS_PER_HOUR} different reports in an hour, and once it was taken
 * it is written, word for word, to the list Settings → Error reports shows.
 */
import { operatorHoldsRepo, type MetaDb } from '@adminium/meta';

import { browserOf, browserPlaces, type BrowserError } from './browser.js';
import type { Catalogue } from './catalogue.js';
import type { ErrorReportFiles, SentBatch } from './files.js';
import { ERROR_REPORTS_VERSION, KINDS_PER_HOUR, PRIVATE_APP, errorBatchSchema, errorReportSchema, type ErrorBatch, type ErrorReport, type ReportWhere } from './format.js';
import { kindName, kindOf } from './kinds.js';
import { createPlaces, type Places } from './places.js';
import { addOnOfJob, appOfRoute, isTimed, jobRoute, routePattern, scheduleRoute } from './routes.js';
import { DASHBOARD_SCREENS } from './screens.js';
import { createSpeedTotals, HOUR_MS } from './speed.js';

/** The switch's row in the operator's table. */
export const ERROR_REPORTS_HOLD = 'error-reports';
/** What its reason says while visitors' browsers may report too. */
const WITH_VISITORS = 'visitors';

/** The job that sends a batch (`operator/events.ts`, which reads this folder and so isn't read from here). */
const SENDING_JOB = 'operator.event';

/** How often what was gathered is sent. */
export const FLUSH_EVERY_MS = 10 * 60_000;
/** How long a boot that could not read the switch waits before it asks again. */
const RETRY_MS = 30_000;

export interface ErrorReportsSwitch {
  on: boolean;
  /** Whether customers' visitors' browsers report too; never true while `on` is false. */
  visitors: boolean;
  /** When the operator last changed it; null when they never did. */
  changedAt: number | null;
}

/** One report as it is held: the app is still a key, and becomes a name (or `private app`) when it is sent. */
interface Held {
  where: ReportWhere;
  kind: string;
  places: string[];
  route: string | null;
  version: string;
  appKey: string | null;
  /** The folder an app's customer page was served from; its places are files in it, and may be the owner's own. */
  pageRoot: string | null;
  /** A name already worked out (a crash's, read back from disk). */
  app: string | null;
  browser: string | null;
}

export interface ErrorReportsDeps {
  meta: MetaDb;
  version: string;
  files: ErrorReportFiles;
  catalogue: Catalogue;
  places?: Places;
  now?: () => number;
  flushEveryMs?: number;
  log?: { warn(fields: object, message: string): void } | undefined;
}

export interface ErrorReports {
  state(): ErrorReportsSwitch;
  /** The operator's switch, kept before it takes effect. */
  set(input: { on: boolean; visitors: boolean }, at?: number): Promise<ErrorReportsSwitch>;
  /** Read the switch and, where it is on, send what a crash left behind. */
  start(): Promise<void>;
  /** Hand over what is gathered and stop. */
  stop(): Promise<void>;
  /** Where a batch goes: the signed events (`operator/events.ts`). */
  sendWith(send: (batch: ErrorBatch) => Promise<void>): void;
  requestFailed(error: unknown, routeUrl: string | undefined): void;
  requestAnswered(routeUrl: string | undefined, ms: number): void;
  /** `known`: this server has a handler for the kind, so its name is one our code wrote. */
  jobFailed(error: unknown, kind: string, known: boolean): void;
  scheduleFailed(error: unknown, name: string): void;
  /** `site`: the app's page is a site, drawn by this server's own bundle (`root`) from the owner's document. */
  browserFailed(input: { where: 'dashboard' | 'customer page'; error: BrowserError; userAgent: unknown; root: string | null; appKey?: string | null; site?: boolean; route?: string | null }): void;
  /** The process is ending on this error: write its report now. */
  crashed(error: unknown): void;
  /** One batch of what is gathered; also what the timer does. */
  flush(all?: boolean): Promise<void>;
  /** A batch was taken by the receiver. */
  wasSent(batch: ErrorBatch): Promise<void>;
  /** What was sent, newest first, in parts (`files.ts`). */
  sent(limit: number, before?: number | null): Promise<{ total: number; rows: SentBatch[]; next: number | null }>;
}

const OFF: ErrorReportsSwitch = { on: false, visitors: false, changedAt: null };

export function createErrorReports(deps: ErrorReportsDeps): ErrorReports {
  const now = deps.now ?? Date.now;
  const speed = createSpeedTotals();
  const held = new Map<string, { report: Held; count: number }>();
  /** The different reports of this hour, sent ones included. */
  let hour = { start: 0, kinds: new Set<string>() };
  let current: ErrorReportsSwitch = OFF;
  let places: Places | null = deps.places ?? null;
  let send: ((batch: ErrorBatch) => Promise<void>) | null = null;
  let timer: NodeJS.Timeout | null = null;
  let retry: NodeJS.Timeout | null = null;
  let flushing: Promise<void> = Promise.resolve();
  /** Counts the operator's changes: what was gathered before one is not sent after it. */
  let changes = 0;

  const placesNow = (): Places => (places ??= createPlaces());

  function add(report: Held, count = 1): void {
    const key = JSON.stringify(report);
    const start = Math.floor(now() / HOUR_MS) * HOUR_MS;
    if (hour.start !== start) hour = { start, kinds: new Set() };
    if (!hour.kinds.has(key)) {
      if (hour.kinds.size >= KINDS_PER_HOUR) return;
      hour.kinds.add(key);
    }
    const already = held.get(key);
    if (already === undefined) held.set(key, { report, count });
    else already.count += count;
  }

  /** An error of this process as a report's fields; the error is let go here. */
  function ofServer(where: ReportWhere, error: unknown, route: string | null, appKey: string | null): Held {
    const read = placesNow();
    return {
      where,
      kind: kindOf(error),
      places: read.of(error),
      route,
      version: deps.version,
      appKey: appKey ?? deps.catalogue.ownerOf(read.paths(error)),
      pageRoot: null,
      app: null,
      browser: null,
    };
  }

  /** What the app of a report is called: by its key, or by the very files its page was served from. */
  async function appNameOf(one: Held): Promise<string | null> {
    if (one.app !== null || one.appKey === null) return one.app;
    if (one.pageRoot === null) return deps.catalogue.nameOf(one.appKey);
    return deps.catalogue.nameOfPage(one.appKey, one.pageRoot, one.places.map((place) => place.replace(/(?::\d+){1,2}$/, '')));
  }

  /** THE REPORT: every field by its name, and no other. */
  function build(one: Held, app: string | null, count: number): ErrorReport {
    return {
      where: one.where,
      kind: one.kind,
      // The files of a private app, and of an owner's own build of a public one, are the owner's: their names may name them.
      places: one.pageRoot !== null && app === PRIVATE_APP ? [] : one.places,
      route: one.route,
      version: one.version,
      app,
      browser: one.browser,
      count,
    };
  }

  /** Never let the telling of an error be an error of its own. */
  function quietly(work: () => void): void {
    if (!current.on) return;
    try {
      work();
    } catch (err) {
      deps.log?.warn({ err }, 'an error report could not be made');
    }
  }

  function forget(): void {
    held.clear();
    speed.clear();
  }

  async function flushNow(all: boolean): Promise<void> {
    if (!current.on || send === null) return;
    const before = changes;
    const rows = speed.take(now(), all);
    if (held.size === 0 && rows.length === 0) return;
    const waiting = [...held.values()];
    held.clear();
    // Unread, the names worked out before still stand; a key with none is `private app`.
    await deps.catalogue.refresh().catch((err: unknown) => deps.log?.warn({ err }, 'the installed packages could not be read for the error reports'));
    // Two private apps' errors may be one report once neither has a name.
    const merged = new Map<string, ErrorReport>();
    for (const one of waiting) {
      const report = build(one.report, await appNameOf(one.report), one.count);
      const key = JSON.stringify({ ...report, count: 0 });
      const same = merged.get(key);
      if (same === undefined) merged.set(key, report);
      else same.count += report.count;
    }
    const checked = [...merged.values()].filter((report) => errorReportSchema.safeParse(report).success);
    // What was gathered over the turn of an hour may be more than one batch holds.
    for (let from = 0; from === 0 || from < checked.length; from += KINDS_PER_HOUR) {
      const batch = errorBatchSchema.parse({ v: ERROR_REPORTS_VERSION, version: deps.version, errors: checked.slice(from, from + KINDS_PER_HOUR), speed: from === 0 ? rows : [] });
      if (!current.on || changes !== before || (batch.errors.length === 0 && batch.speed.length === 0)) return;
      await send(batch);
    }
  }

  /** One at a time; a batch that cannot be queued is let go with a line in the log. */
  function flush(all = false): Promise<void> {
    flushing = flushing.then(() => flushNow(all)).catch((err: unknown) => deps.log?.warn({ err }, 'the error reports could not be handed over'));
    return flushing;
  }

  function tick(): void {
    if (timer !== null) return;
    timer = setInterval(() => void flush(), deps.flushEveryMs ?? FLUSH_EVERY_MS);
    timer.unref();
  }
  function stopTicking(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  /** On from now: what a crash left behind goes first, at once, in case the next one is minutes away. */
  async function begin(): Promise<void> {
    tick();
    await deps.catalogue.refresh().catch((err: unknown) => deps.log?.warn({ err }, 'the installed packages could not be read for the error reports'));
    const crashes = await deps.files.takeCrashes();
    for (const crash of crashes) {
      add({ where: crash.where, kind: crash.kind, places: crash.places, route: crash.route, version: crash.version, appKey: null, pageRoot: null, app: crash.app, browser: crash.browser }, crash.count);
    }
    if (crashes.length > 0) await flush();
  }

  async function readSwitch(): Promise<void> {
    const row = await operatorHoldsRepo(deps.meta).get(ERROR_REPORTS_HOLD);
    current = row === null ? OFF : { on: row.held, visitors: row.held && row.reason === WITH_VISITORS, changedAt: row.changedAt };
    if (current.on) await begin();
    // Off: a crash written before it was turned off is not sent later.
    else await deps.files.takeCrashes();
  }

  return {
    state: () => current,

    async set(input, at = now()) {
      const visitors = input.on && input.visitors;
      // Said again unchanged (an operator repeats it after every wake): the day it was changed stays, and what waits goes.
      if (current.changedAt !== null && current.on === input.on && current.visitors === visitors) return current;
      const row = await operatorHoldsRepo(deps.meta).set({ name: ERROR_REPORTS_HOLD, held: input.on, reason: visitors ? WITH_VISITORS : null }, at);
      const before = current.on;
      changes += 1;
      current = { on: row.held, visitors, changedAt: row.changedAt };
      if (!row.held) {
        stopTicking();
        forget();
        await deps.files.takeCrashes();
      } else if (!before) await begin();
      // The visitors' part taken back alone: what their browsers gave until now goes with it.
      else if (!visitors) for (const [key, one] of held) if (one.report.where === 'customer page') held.delete(key);
      return current;
    },

    async start() {
      await deps.files.trim(now()).catch((err: unknown) => deps.log?.warn({ err }, 'the list of sent error reports could not be cut back'));
      try {
        await readSwitch();
      } catch (err) {
        deps.log?.warn({ err }, 'whether error reports are on could not be read; they stay off until it can be');
        retry = setInterval(() => {
          void readSwitch().then(
            () => {
              if (retry !== null) clearInterval(retry);
              retry = null;
            },
            () => undefined,
          );
        }, RETRY_MS);
        retry.unref();
      }
    },

    async stop() {
      if (retry !== null) clearInterval(retry);
      retry = null;
      stopTicking();
      await flush(true);
    },

    sendWith(next) {
      send = next;
    },

    requestFailed(error, routeUrl) {
      quietly(() => {
        add(ofServer('server', error, routePattern(routeUrl), appOfRoute(routeUrl)));
      });
    },

    requestAnswered(routeUrl, ms) {
      if (!current.on) return;
      const route = routePattern(routeUrl);
      if (route !== null && isTimed(route)) speed.add(route, now(), ms);
    },

    jobFailed(error, kind, known) {
      // The report that a report could not be sent: it says nothing of this server.
      if (kind === SENDING_JOB) return;
      quietly(() => {
        add(ofServer('background job', error, known ? jobRoute(kind) : null, known ? addOnOfJob(kind) : null));
      });
    },

    scheduleFailed(error, name) {
      quietly(() => {
        add(ofServer('background job', error, scheduleRoute(name), null));
      });
    },

    browserFailed(input) {
      quietly(() => {
        if (input.where === 'customer page' && !current.visitors) return;
        add({
          where: input.where,
          kind: kindName(input.error.name),
          places: browserPlaces(input.error, input.root),
          route: input.where === 'dashboard' ? (DASHBOARD_SCREENS.has(input.error.screen ?? '') ? input.error.screen! : null) : (input.route ?? null),
          version: deps.version,
          appKey: input.appKey ?? null,
          pageRoot: input.appKey == null || input.site === true ? null : (input.root ?? ''),
          // A site is the owner's own, whichever template it began as; the files are this server's.
          app: input.site === true ? PRIVATE_APP : null,
          browser: browserOf(input.userAgent),
        });
      });
    },

    crashed(error) {
      quietly(() => {
        const one = ofServer('server', error, null, null);
        const report = errorReportSchema.safeParse(build(one, one.appKey === null ? null : deps.catalogue.nameOf(one.appKey), 1));
        if (report.success) deps.files.keepCrash(report.data, now());
      });
    },

    flush,

    async wasSent(batch) {
      await deps.files.keepSent(batch, now()).catch((err: unknown) => deps.log?.warn({ err }, 'a sent error report could not be noted'));
    },

    sent: (limit, before = null) => deps.files.sent(limit, before, now()),
  };
}

declare module 'fastify' {
  interface FastifyInstance {
    /** Error reports to the server's operator; null where nobody operates this server (`error-reports/reports.ts`). */
    errorReports?: ErrorReports | null;
  }
}
