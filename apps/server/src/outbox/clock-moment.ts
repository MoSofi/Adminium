// SPDX-License-Identifier: MIT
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

type WeekDay = (typeof WEEK_DAYS)[number];
type OrSetting<T> = T | { setting: { table: string; column: string } };

/**
 * The day and the hour of a message by the clock as they stand: said in the
 * manifest, or read from the app's settings row. Null when a setting holds
 * nothing that can be read as one: no message then, never one at a guess.
 */
export async function clockOf(every: { day?: OrSetting<WeekDay> | undefined; at: OrSetting<string> }, read: (source: { table: string; column: string }) => Promise<unknown>): Promise<{ day: WeekDay | undefined; at: string } | null> {
  const day = typeof every.day === 'object' ? await read(every.day.setting) : every.day;
  if (typeof every.day === 'object' && !(WEEK_DAYS as readonly unknown[]).includes(day)) return null;
  const said = typeof every.at === 'object' ? await read(every.at.setting) : every.at;
  // `08:00`, or `08:00:00` as a time column spells it.
  const at = typeof said === 'string' ? /^([01]\d|2[0-3]):[0-5]\d(?=$|:00$)/.exec(said.trim())?.[0] : undefined;
  return at === undefined ? null : { day: day as WeekDay | undefined, at };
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

/** The calendar week (Monday to Sunday) or, with no `weekly`, the day that `moment` is in on the clock of `zone`: one mail each. */
export function clockSpan(weekly: boolean, moment: number, zone: string): { from: number; to: number } {
  const today = venueClock(new Date(moment), zone).day;
  const first = weekly ? daysBefore(today, weekdayOf(today) - 1) : today;
  // A midnight a clock change skips is the hour after it.
  const start = (day: string): number | null => (wallOn(day, '00:00', zone) ?? wallOn(day, '01:00', zone))?.getTime() ?? null;
  const from = start(first) ?? moment;
  return { from, to: start(daysBefore(first, weekly ? -7 : -1)) ?? from + (weekly ? 7 : 1) * 24 * 3_600_000 };
}
