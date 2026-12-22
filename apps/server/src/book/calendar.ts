// SPDX-License-Identifier: MIT
/**
 * THE DAYS A BOOKING IS COUNTED BY — on the business's own calendar, never in
 * steps of twenty-four hours: a week runs Monday to Sunday, a month from the
 * day of the month a membership began, and a day begins at its own midnight,
 * summer or winter. Pure.
 */
import { venueClock, wallTimeToInstant } from '../crud/venue-time.js';

export const DAY_MS = 86_400_000;

const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
const text = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A day so many days on (or back). */
export const addDays = (day: string, days: number): string => text(at(day) + days * DAY_MS);

/** The business's day a moment falls on. */
export const dayAt = (ms: number, zone: string): string => venueClock(new Date(ms), zone).day;

/** The moment a day begins there. */
export function dayStarts(day: string, zone: string): number {
  return (wallTimeToInstant(`${day} 00:00`, zone) ?? new Date(at(day))).getTime();
}

/** A stretch of days: `from` counted, `to` not. */
export interface Days {
  from: string;
  to: string;
}

/** The week a day is in, Monday to Sunday. */
export function weekOf(day: string): Days {
  const from = addDays(day, -((new Date(at(day)).getUTCDay() + 6) % 7));
  return { from, to: addDays(from, 7) };
}

/** The `d`-th of a month, or its last day where it has no such day (the 31st, in June). */
function dayOfMonth(year: number, month: number, d: number): string {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return text(Date.UTC(year, month, Math.min(d, last)));
}

/** The month a day is in, counted from the day of the month something began on: from the 27th to the 26th. */
export function monthFrom(began: string, day: string): Days {
  const d = Number(began.slice(8, 10));
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1];
  const here = dayOfMonth(year, month, d);
  return day >= here ? { from: here, to: dayOfMonth(year, month + 1, d) } : { from: dayOfMonth(year, month - 1, d), to: here };
}

/** One mark that stands against a person, and when it was made. */
export interface Mark {
  key: string;
  at: number;
}

/**
 * Until when booking is stopped: `most` marks within `days` days stop it for
 * `block` days from the last of them. The marks that cause it come with it:
 * lifting it means setting aside as many of those as it takes.
 */
export function blockOf(marks: readonly Mark[], rule: { most: number; days: number; block: number }): { until: number; marks: string[] } | null {
  if (rule.most < 1 || rule.block < 1) return null;
  const sorted = [...marks].sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
  let found: { until: number; marks: string[] } | null = null;
  for (let last = rule.most - 1; last < sorted.length; last += 1) {
    const first = sorted[last - rule.most + 1]!;
    if (sorted[last]!.at - first.at > rule.days * DAY_MS) continue;
    found = { until: sorted[last]!.at + rule.block * DAY_MS, marks: sorted.slice(last - rule.most + 1, last + 1).map((mark) => mark.key) };
  }
  return found;
}
