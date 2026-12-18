// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MOMENT of a message by the clock (`outbox.producers[].every`): the
 * latest `at` on the venue's clock that is not after now — of any day, or of
 * `day` when it runs once a week. A day's
 * wall time that does not exist (the hour the clocks skip) is read as the
 * engine reads it everywhere else (`wallOn`).
 */
import { WEEK_DAYS } from '@adminium/manifest';

import { wallOn } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';

const DAY_MS = 86_400_000;

/** The ISO weekday (Monday 1 … Sunday 7) of a `YYYY-MM-DD` day, read as a calendar date. */
function weekdayOf(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

/** A `YYYY-MM-DD` day so many days earlier. */
function daysBefore(day: string, count: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) - count * DAY_MS).toISOString().slice(0, 10);
}

/** The latest instant, not after `now`, that is `at` (HH:MM) on the clock of `zone`, on `day` when named; null when none can be read. */
export function clockMoment(day: (typeof WEEK_DAYS)[number] | undefined, at: string, zone: string, now: number): number | null {
  const today = venueClock(new Date(now), zone).day;
  const back = day === undefined ? 0 : (weekdayOf(today) - (WEEK_DAYS.indexOf(day) + 1) + 7) % 7;
  const candidate = wallOn(daysBefore(today, back), at, zone)?.getTime() ?? null;
  if (candidate === null) return null;
  // Today is the day, but its time has not come: the one before (yesterday's, or last week's).
  if (candidate > now) return wallOn(daysBefore(today, back + (day === undefined ? 1 : 7)), at, zone)?.getTime() ?? null;
  return candidate;
}
