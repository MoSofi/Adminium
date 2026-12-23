// SPDX-License-Identifier: MIT
/**
 * Visitor counting as the server composes it: one counter, one visitor door
 * and one keeper of arrivals (where visitors came from, `arrival.ts`) per process, the minute flush, the daily sweep, and when counting
 * started. `compose.ts` calls {@link createCounting} once and hands the parts
 * to the doors (`counter`, `visitors`), the pages' HTML (`arrivals`), the privacy routes (`counter`) and the
 * scheduler ({@link registerCountingSchedules}).
 */
import { connectionTenantConfig, customerActivityRepo, settingsRepo, viewDaysRepo, viewFacetsRepo, viewSaltsRepo, viewVisitorsRepo, visitorsRepo, type DoorKey, type MetaDb } from '@adminium/meta';

import { addressKeyRing } from '../consent/keys.js';
import { privacyNoticeReady } from '../privacy/business.js';
import { createArrivals, type Arrivals } from './arrival.js';
import { createChoices, type Choices } from './choice.js';
import { createViewCounter, OWN_DOOR_KINDS, kindsOfDoor, trackingOfLevel, type ViewCounter } from './counter.js';
import { doorOfThing, rollMonths } from './months.js';
import { showGroupWords, startCounting, sweepCounting } from './tracking.js';
import { createVisitorDoor, visitorKey, type VisitorDoor } from './visitor.js';

/** Every minute: the counts and visits held in memory, written. */
export const VIEW_COUNTS_FLUSH_NAME = 'view-counts-flush';
export const VIEW_COUNTS_FLUSH_CRON = '* * * * *';
/** Daily: view counts and visits past their months (`privacy.viewCountsMonths`, `privacy.visitsMonths`). */
export const VIEW_COUNTS_SWEEP_NAME = 'view-counts-sweep';
export const VIEW_COUNTS_SWEEP_CRON = '55 3 * * *';

/** Daily, before the sweep: each day three days behind rolled into its month, kept forever. */
export const VIEW_MONTHS_ROLL_NAME = 'view-months-roll';
export const VIEW_MONTHS_ROLL_CRON = '35 3 * * *';

/** How long an install's time zone is kept between reads. */
const ZONE_KEEP_MS = 5 * 60_000;

/** The business's zone for an install's things: its database's, else UTC; kept a few minutes. */
export function zoneOfInstall(meta: MetaDb, now: () => number = Date.now): (installId: string) => Promise<string> {
  const kept = new Map<string, { at: number; zone: string }>();
  return async (installId) => {
    const held = kept.get(installId);
    if (held !== undefined && now() - held.at < ZONE_KEEP_MS) return held.zone;
    const row = await meta.db.selectFrom('adminium_manifests').select('connectionId').where('id', '=', installId).executeTakeFirst();
    const zone = row?.connectionId == null ? 'UTC' : ((await connectionTenantConfig(meta, row.connectionId))?.timezone ?? 'UTC');
    if (kept.size > 1_000) kept.clear();
    kept.set(installId, { at: now(), zone });
    return zone;
  };
}

export interface Counting {
  counter: ViewCounter;
  visitors: VisitorDoor;
  /** Where visitors came from, noted at a public page's HTML and taken at its first counted read. */
  arrivals: Arrivals;
  /** What a visitor said (`adm_choice`), where they are, and what a page tells them about asking. */
  choices: Choices;
}

export interface CountingLogger {
  warn: (obj: Record<string, unknown>, msg: string) => void;
  info: (obj: Record<string, unknown>, msg: string) => void;
}

/** The counter and the visitor door, with the level read and when counting started set (see the header). */
export async function createCounting(deps: { meta: MetaDb; secret: string; log: CountingLogger; trustProxy?: boolean; now?: () => number; nothing?: boolean }): Promise<Counting> {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const settings = settingsRepo(meta);
  const views = viewDaysRepo(meta);
  const facets = viewFacetsRepo(meta);
  const kept = visitorsRepo(meta);
  const salts = viewSaltsRepo(meta);
  const sketches = viewVisitorsRepo(meta);
  const activity = customerActivityRepo(meta);
  const ring = addressKeyRing(meta, deps.secret);
  let visitors: VisitorDoor | null = null;
  let arrivals: Arrivals | null = null;
  let choices: Choices | null = null;
  const counter = createViewCounter({
    add: (count) => views.add(count),
    addFacets: (counts) => facets.add(counts),
    takeArrival: (request) => (arrivals === null ? null : arrivals.take(request)),
    // A signed-in customer's looks, where they said yes.
    addActivity: (rows) => activity.add(rows),
    forgetActivity: (key) => activity.deleteClaimed(key),
    // A day's different visitors: the day's salt, the door's sketch, and yesterday's salt let go of.
    visitors: {
      saltOf: (installId, day) => salts.saltOf(installId, day),
      merge: (key, sketch) => sketches.merge(key, sketch),
      forget: (installId, today) => salts.forget(installId, today),
    },
    // The rows of the "yes"es whose first counted view this is, then the visits (a visit of nobody kept is dropped).
    addVisits: async (list, newcomers) => {
      if (visitors !== null) await visitors.admit(newcomers);
      return kept.addVisits(list);
    },
    // Going down from "Per visitor", once more at this process's next flush; or, at one place alone, its visits.
    dropVisitors: () => kept.deleteAll(),
    dropDoorVisits: (door) => kept.deleteVisitsOfKinds(kindsOfDoor(door)),
    // A site's or an app's door no longer remembering visitors: the visits kept there go, kind by kind (an install's
    // site pages are at its site's door, its screens and rows at its app's), and an install removed since, too.
    dropOwnDoorVisits: async (offered) => {
      const doorOf = doorOfThing(meta);
      for (const kind of OWN_DOOR_KINDS) {
        const gone: string[] = [];
        for (const installId of await kept.installsWithVisits([kind])) {
          const door = await doorOf(installId, kind);
          // Not '' it is the install's site's or app's door (`site:<key>`, `app:<key>`).
          if (door === '' || !offered(door as DoorKey)) gone.push(installId);
        }
        await kept.deleteVisitsOfKinds([kind], gone);
      }
    },
    zoneOf: zoneOfInstall(meta, now),
    // A public demo counts nothing: a count is written later, by nobody's request, and there is no place of nobody's to write it.
    readTracking: async () => (deps.nothing === true ? trackingOfLevel('off') : settings.get('analytics.tracking')),
    readNoticeReady: () => privacyNoticeReady(meta),
    askOf: (request, proof) => (choices === null ? { headers: request.headers, country: null, choice: {} } : choices.askOf(request, proof)),
    visitorOf: (request) => (visitors === null || request.protocol === undefined ? null : visitors.proofOf({ headers: request.headers as never, protocol: request.protocol })),
    now,
    onError: (error) => deps.log.warn({ err: error }, 'view counts could not be written; this minute is dropped'),
  });
  choices = createChoices({ key: visitorKey(deps.secret), snapshot: () => counter.snapshot(), trustProxy: deps.trustProxy === true });
  arrivals = createArrivals({ snapshot: () => counter.snapshot(), askOf: (request) => choices!.askOf(request), now });
  visitors = createVisitorDoor({
    meta,
    secret: deps.secret,
    level: () => counter.level(),
    levelNow: () => counter.levelNow(),
    hashForWrite: (address) => ring.hashForWrite(address),
    hashesOf: (address) => ring.hashesOf(address),
    now,
  });
  await startCounting(meta, now()).catch((error: unknown) => deps.log.warn({ err: error }, 'when counting started could not be written'));
  await counter.refresh().catch(() => counter.level());
  // The words each banner group shows now, in the ledger (a version never seen opens; the group's older one closes).
  await showGroupWords(meta, counter.snapshot().tracking, now()).catch((error: unknown) => deps.log.warn({ err: error }, 'the banner groups\' words could not be written to the ledger'));
  return { counter, visitors, arrivals, choices };
}

/** What `registerCountingSchedules` registers on. */
export interface CountingScheduler {
  registerSchedule: (name: string, cron: string, run: () => Promise<void>, opts?: { jitterMs?: number }) => void;
}

/** The minute flush, the daily roll into the months and the daily sweep. */
export function registerCountingSchedules(scheduler: CountingScheduler, deps: { meta: MetaDb; counting: Counting; log: CountingLogger }): void {
  scheduler.registerSchedule(VIEW_COUNTS_FLUSH_NAME, VIEW_COUNTS_FLUSH_CRON, () => deps.counting.counter.flush(), { jitterMs: 2_000 });
  scheduler.registerSchedule(
    VIEW_MONTHS_ROLL_NAME,
    VIEW_MONTHS_ROLL_CRON,
    async () => {
      const rolled = await rollMonths(deps.meta, Date.now());
      if (rolled.days > 0) deps.log.info({ ...rolled }, 'view counts rolled into their months');
    },
    { jitterMs: 30_000 },
  );
  scheduler.registerSchedule(VIEW_COUNTS_SWEEP_NAME, VIEW_COUNTS_SWEEP_CRON, async () => {
    const swept = await sweepCounting(deps.meta, Date.now(), zoneOfInstall(deps.meta));
    if (Object.values(swept).some((n) => n > 0)) deps.log.info({ ...swept }, 'view counts sweep');
  });
}
