// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE WEEKLY TEAM NOTE. Once an hour the schedule enqueues one job per
 * connection with a leave word, on the two days of the UTC week on which some
 * place's Friday morning falls; each run writes the note for the managers
 * whose own clock reads Friday 06:xx, so every place gets it on its own
 * Friday. A manager is told once a week who of their direct reports is away
 * next week (`door.weekly`): read first by its key, so a second run the same
 * hour, or one on a clock put back, writes nothing new. A manager with nobody
 * away is told nothing. An hour the server was down costs that place one
 * week's note. Each manager runs alone: one that fails is counted and stops
 * nobody. Sample managers are left out, and sample people are in no note.
 */
import { leaveCore as core } from '@adminium/manifest';
import { z } from 'zod';

import type { EnqueueJobInput } from '@adminium/meta';

import type { WriteTarget } from '../crud/write-context.js';
import type { JobRegistry } from '../jobs/registry.js';
import { hourInZone, leaveTablesOf, LEAVE_MORNING_HOUR, zoneOf, type LeaveDailyDeps } from './daily.js';
import { readSetup } from './facts.js';

export const LEAVE_WEEKLY_JOB = 'leave.weekly';
export const LEAVE_WEEKLY_SCHEDULE = 'leave-weekly';
export const LEAVE_WEEKLY_CRON = '0 * * * *';
/** The day of a manager's own week the note is written on, at the morning's hour. */
export const LEAVE_WEEKLY_DAY = 'fri';
/**
 * The days of the UTC week on which some place's Friday 06:xx falls: from
 * UTC+14 (Thursday 16:00 UTC) to UTC−12 (Friday 18:00 UTC). On any other the
 * schedule queues nothing.
 */
const UTC_DAYS: ReadonlySet<string> = new Set(['thu', 'fri']);

export type LeaveWeeklyDeps = Pick<LeaveDailyDeps, 'viewFor' | 'data' | 'connectionIds' | 'log'> & { runtime: Pick<LeaveDailyDeps['runtime'], 'door' | 'clock' | 'isSample'> };

export interface LeaveWeeklyTally {
  /** Managers whose Friday morning it was. */
  managers: number;
  notices: number;
  sampleSkipped: number;
  failed: number;
}

/** One connection's job for this hour: a second for the same hour is the first. */
export const leaveWeeklyJob = (connectionId: string, at: number): EnqueueJobInput => ({
  kind: LEAVE_WEEKLY_JOB,
  payload: { connectionId },
  dedupeKey: `leave-weekly:${connectionId}:${new Date(at).toISOString().slice(0, 13)}`,
  maxAttempts: 3,
});

/** The schedule's tick: one job for each connection with a leave word, on a day some place's Friday morning can fall. */
export async function enqueueLeaveWeekly(deps: Pick<LeaveWeeklyDeps, 'connectionIds' | 'viewFor' | 'log'>, enqueue: (input: EnqueueJobInput) => Promise<unknown>, at: number): Promise<number> {
  if (!UTC_DAYS.has(core.weekdayOf(core.dayInZone(at, 'UTC')))) return 0;
  let made = 0;
  for (const connectionId of await deps.connectionIds()) {
    try {
      const view = await deps.viewFor(connectionId);
      if (view === null || leaveTablesOf(view).length === 0) continue;
      await enqueue(leaveWeeklyJob(connectionId, at));
      made += 1;
    } catch (error) {
      deps.log.warn({ err: error, connectionId }, 'leave: the weekly note could not be queued for this connection');
    }
  }
  return made;
}

/** One connection's weekly notes. Throws only when the connection itself cannot be read, so the job is tried again. */
export async function runLeaveWeekly(deps: LeaveWeeklyDeps, connectionId: string): Promise<LeaveWeeklyTally> {
  const tally: LeaveWeeklyTally = { managers: 0, notices: 0, sampleSkipped: 0, failed: 0 };
  const view = await deps.viewFor(connectionId);
  if (view === null) return tally;
  for (const { id, rule } of leaveTablesOf(view)) {
    const { db, dialect } = await deps.data(connectionId);
    const target = { connectionId, view, table: view.table(id), db, dialect } as unknown as WriteTarget;
    const now = deps.runtime.clock();
    const setup = await readSetup(db as never, rule, now);
    const leads = new Set([...setup.people.values()].flatMap((one) => (one.managerId === null ? [] : [one.managerId])));
    const friday = [...leads].filter((managerId) => {
      if (!setup.people.has(managerId)) return false;
      const zone = zoneOf(setup, managerId);
      return hourInZone(now, zone) === LEAVE_MORNING_HOUR && core.weekdayOf(core.dayInZone(now, zone)) === LEAVE_WEEKLY_DAY;
    });
    for (const managerId of friday) {
      try {
        if (await deps.runtime.isSample(target, rule, managerId)) {
          tally.sampleSkipped += 1;
          continue;
        }
        tally.managers += 1;
        tally.notices += (await deps.runtime.door?.weekly(target, rule, managerId)) ?? 0;
      } catch (error) {
        tally.failed += 1;
        deps.log.warn({ err: error, connectionId, managerId }, 'leave: one manager\'s weekly note failed; the others went on');
      }
    }
  }
  return tally;
}

export function registerLeaveWeeklyJob(registry: JobRegistry, deps: LeaveWeeklyDeps): void {
  registry.registerJobHandler(LEAVE_WEEKLY_JOB, z.object({ connectionId: z.string().min(1) }).strict(), async (payload) => ({ ...(await runLeaveWeekly(deps, payload.connectionId)) }), { internal: true });
}
