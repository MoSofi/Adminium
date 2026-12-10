// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The days a period of the Analytics place's control covers, and the days it
 * is held against, as the server's own period words read them (the
 * descriptor's `period` param): `today`, `7d` and `30d` (the days ending
 * today), `month` (the 1st to today, held against the same days of the month
 * before, never past its end), `last-month` (held against the month before
 * it), and `YYYY-MM-DD..YYYY-MM-DD` (both days in, at most 400). A run of
 * days is held against as many days just before it; "the same period last
 * year" is the same days a year back, 29 February read as the 28th.
 *
 * Days are this browser's calendar days. Anything else reads as 30 days, the
 * control's default, so a bookmark from a newer build still opens.
 */

export type Compare = 'prior' | 'year' | 'none';

export interface DayRange {
  /** First and last day, both in (`YYYY-MM-DD`). */
  from: string;
  to: string;
  /** How many days. */
  days: number;
}

export interface PeriodRanges {
  range: DayRange;
  /** The days held against, or null for `none`. */
  against: DayRange | null;
}

/** The longest range the read takes a day at a time. */
export const RANGE_DAYS_MAX = 400;

const DAY_MS = 86_400_000;
const RANGE = /^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/;

/** A day as `YYYY-MM-DD`, read from its UTC parts. */
export function dayText(at: Date): string {
  return at.toISOString().slice(0, 10);
}

function dayOf(text: string): Date | null {
  const at = Date.parse(`${text}T00:00:00Z`);
  if (!Number.isFinite(at)) return null;
  const date = new Date(at);
  // `Date.parse` rolls 31 February on to March: a day that does not exist is no day.
  return dayText(date) === text ? date : null;
}

function plusDays(day: Date, n: number): Date {
  return new Date(day.getTime() + n * DAY_MS);
}

function rangeOf(first: Date, last: Date): DayRange {
  return { from: dayText(first), to: dayText(last), days: Math.round((last.getTime() - first.getTime()) / DAY_MS) + 1 };
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** The same day a year back; 29 February becomes the 28th. */
function yearBack(day: Date): Date {
  const year = day.getUTCFullYear() - 1;
  const month = day.getUTCMonth();
  return new Date(Date.UTC(year, month, Math.min(day.getUTCDate(), lastDayOfMonth(year, month))));
}

/** Today on this browser's calendar, as a UTC midnight. */
export function todayOf(now: Date): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** The days a period covers and the days it is held against. */
export function periodRanges(period: string, compare: Compare, now: Date = new Date()): PeriodRanges {
  const today = todayOf(now);
  let range: DayRange;
  let prior: DayRange;
  const run = (n: number): void => {
    range = rangeOf(plusDays(today, -(n - 1)), today);
    prior = rangeOf(plusDays(today, -(2 * n - 1)), plusDays(today, -n));
  };
  const custom = RANGE.exec(period);
  const first = custom === null ? null : dayOf(custom[1]!);
  const last = custom === null ? null : dayOf(custom[2]!);
  if (period === 'today') run(1);
  else if (period === '7d') run(7);
  else if (period === 'month' || period === 'last-month') {
    const year = today.getUTCFullYear();
    const month = today.getUTCMonth();
    if (period === 'month') {
      range = rangeOf(new Date(Date.UTC(year, month, 1)), today);
      const before = new Date(Date.UTC(year, month - 1, 1));
      const length = Math.min(range.days, lastDayOfMonth(before.getUTCFullYear(), before.getUTCMonth()));
      prior = rangeOf(before, plusDays(before, length - 1));
    } else {
      const start = new Date(Date.UTC(year, month - 1, 1));
      range = rangeOf(start, plusDays(new Date(Date.UTC(year, month, 1)), -1));
      const before = new Date(Date.UTC(year, month - 2, 1));
      prior = rangeOf(before, plusDays(start, -1));
    }
  } else if (first !== null && last !== null && first <= last && last <= today && (last.getTime() - first.getTime()) / DAY_MS < RANGE_DAYS_MAX) {
    range = rangeOf(first, last);
    prior = rangeOf(plusDays(first, -range.days), plusDays(first, -1));
  } else run(30);
  const chosen = range!;
  if (compare === 'none') return { range: chosen, against: null };
  if (compare === 'year') return { range: chosen, against: rangeOf(yearBack(dayOf(chosen.from)!), yearBack(dayOf(chosen.to)!)) };
  return { range: chosen, against: prior! };
}

/** Every day of a range, in order. */
export function daysOf(range: Pick<DayRange, 'from' | 'to'>): string[] {
  const first = dayOf(range.from);
  const last = dayOf(range.to);
  if (first === null || last === null) return [];
  const out: string[] = [];
  for (let at = first; at <= last && out.length <= RANGE_DAYS_MAX; at = plusDays(at, 1)) out.push(dayText(at));
  return out;
}
