// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVE MORNING. Once an hour the schedule enqueues one job per connection
 * with a leave word; each run does the morning's work for the people whose
 * location's clock reads 06:xx, so every place gets its own morning:
 *  - whoever decides their waiting requests now is told, the next person up
 *    once the wait has run out, and whoever covers for them from today;
 *  - a sick report whose last day has gone by asks whether they are still off;
 *  - this year's yearly notice once its time has come, and on a leaver's last
 *    day what they are owed;
 *  - the roles that follow the app's data, a Starter becoming an Employee on
 *    their first day among them.
 * Everything is level-based and each notice is read first by its key, so a
 * second run the same day, or one on a clock put back, writes nothing new. An
 * hour the server was down costs that place one day. Each person runs alone:
 * one that fails is counted and stops nobody. Sample people are left out.
 */
import { z } from 'zod';

import type { EnqueueJobInput } from '@adminium/meta';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { WriteTarget } from '../crud/write-context.js';
import type { JobRegistry } from '../jobs/registry.js';
import { readSetup, type LeaveSetup } from './facts.js';
import type { LeaveRuntime } from './types.js';

export const LEAVE_DAILY_JOB = 'leave.daily';
export const LEAVE_DAILY_SCHEDULE = 'leave-daily';
export const LEAVE_DAILY_CRON = '0 * * * *';
/** The hour of a person's own clock their morning's work is done in. */
export const LEAVE_MORNING_HOUR = 6;

/** What the roles that follow the data did, one account at a time. */
export interface LeaveRolesTally {
  added: number;
  removed: number;
  moved: number;
  failed: number;
}

export interface LeaveDailyDeps {
  runtime: Pick<LeaveRuntime, 'door' | 'periods' | 'clock' | 'isSample'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  data(connectionId: string): Promise<Pick<WriteTarget, 'db' | 'dialect'>>;
  connectionIds(): Promise<string[]>;
  /**
   * The roles of the app that holds this table brought in line for these
   * accounts, each alone. `known` is every account a person here has: one that
   * holds such a role and is none of them is looked at too.
   */
  reconcile?: ((input: { connectionId: string; tableId: string; userIds: readonly string[]; known: readonly string[]; at: number }) => Promise<LeaveRolesTally>) | undefined;
  log: { warn(fields: object, message: string): void };
}

export interface LeaveDailyTally {
  /** People whose morning it was. */
  people: number;
  notices: number;
  sampleSkipped: number;
  failed: number;
  roles: LeaveRolesTally;
}

/** The hour a clock in this zone reads at this moment, 0 to 23. */
export function hourInZone(instant: number, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(instant));
  return Number(hour) % 24;
}

/** The zone a person's day is counted in: their location's, else UTC (as `todayOf`). */
export const zoneOf = (setup: LeaveSetup, personId: string): string => {
  const location = setup.people.get(personId)?.locationId ?? null;
  return (location === null ? undefined : setup.zones.get(location)) ?? 'UTC';
};

/** The tables of a connection that hold a leave word. */
export function leaveTablesOf(view: SnapshotView): { id: string; rule: TableLeaveRule }[] {
  return view.model.tables.flatMap((table) => (table.leave === undefined ? [] : [{ id: table.id, rule: table.leave }]));
}

/** One connection's job for this hour: a second for the same hour is the first. */
export const leaveDailyJob = (connectionId: string, at: number): EnqueueJobInput => ({
  kind: LEAVE_DAILY_JOB,
  payload: { connectionId },
  dedupeKey: `leave-daily:${connectionId}:${new Date(at).toISOString().slice(0, 13)}`,
  maxAttempts: 3,
});

/** The schedule's tick: one job for each connection with a leave word. A connection that cannot be read is skipped. */
export async function enqueueLeaveDaily(deps: Pick<LeaveDailyDeps, 'connectionIds' | 'viewFor' | 'log'>, enqueue: (input: EnqueueJobInput) => Promise<unknown>, at: number): Promise<number> {
  let made = 0;
  for (const connectionId of await deps.connectionIds()) {
    try {
      const view = await deps.viewFor(connectionId);
      if (view === null || leaveTablesOf(view).length === 0) continue;
      await enqueue(leaveDailyJob(connectionId, at));
      made += 1;
    } catch (error) {
      deps.log.warn({ err: error, connectionId }, 'leave: the morning job could not be queued for this connection');
    }
  }
  return made;
}

/** One connection's morning. Throws only when the connection itself cannot be read, so the job is tried again. */
export async function runLeaveDaily(deps: LeaveDailyDeps, connectionId: string): Promise<LeaveDailyTally> {
  const tally: LeaveDailyTally = { people: 0, notices: 0, sampleSkipped: 0, failed: 0, roles: { added: 0, removed: 0, moved: 0, failed: 0 } };
  const view = await deps.viewFor(connectionId);
  if (view === null) return tally;
  for (const { id, rule } of leaveTablesOf(view)) {
    const { db, dialect } = await deps.data(connectionId);
    const target = { connectionId, view, table: view.table(id), db, dialect } as unknown as WriteTarget;
    const now = deps.runtime.clock();
    const setup = await readSetup(db as never, rule, now);
    const morning = [...setup.people.keys()].filter((personId) => hourInZone(now, zoneOf(setup, personId)) === LEAVE_MORNING_HOUR);
    const accounts: string[] = [];
    for (const personId of morning) {
      try {
        if (await deps.runtime.isSample(target, rule, personId)) {
          tally.sampleSkipped += 1;
          continue;
        }
        tally.people += 1;
        const userId = setup.people.get(personId)?.userId ?? null;
        if (userId !== null) accounts.push(userId);
        tally.notices += (await deps.runtime.door?.daily(target, rule, personId)) ?? 0;
        tally.notices += (await deps.runtime.periods?.daily(target, rule, personId)) ?? 0;
      } catch (error) {
        tally.failed += 1;
        deps.log.warn({ err: error, connectionId, personId }, 'leave: one person\'s morning failed; the others went on');
      }
    }
    if (deps.reconcile === undefined) continue;
    const known = [...setup.people.values()].flatMap((one) => (one.userId === null ? [] : [one.userId]));
    try {
      const roles = await deps.reconcile({ connectionId, tableId: id, userIds: accounts, known, at: now });
      for (const key of ['added', 'removed', 'moved', 'failed'] as const) tally.roles[key] += roles[key];
    } catch (error) {
      tally.roles.failed += 1;
      deps.log.warn({ err: error, connectionId }, 'leave: the roles that follow the data were not brought in line this morning');
    }
  }
  return tally;
}

export function registerLeaveDailyJob(registry: JobRegistry, deps: LeaveDailyDeps): void {
  registry.registerJobHandler(LEAVE_DAILY_JOB, z.object({ connectionId: z.string().min(1) }).strict(), async (payload) => ({ ...(await runLeaveDaily(deps, payload.connectionId)) }), { internal: true });
}
