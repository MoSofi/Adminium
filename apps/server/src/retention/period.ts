// SPDX-License-Identifier: MIT
/**
 * HOW LONG A RECORD CLASS IS KEPT, and the days that follow from it.
 *
 * The owner may change the app's period. Where the class says the law keeps its
 * rows (`law`), the app's own period is the law's as the app names it, and
 * nothing shorter is taken: not by the page, and not by the nightly pass, for a
 * period that was set before this was so.
 */
import type { RecordClass } from '@adminium/manifest';

export interface Period {
  n: number;
  unit: 'days' | 'months' | 'years';
}

/** The day before which a row is due: `at`, less the period, on the UTC calendar. */
export function cutoffDay(at: number, n: number, unit: 'days' | 'months' | 'years'): string {
  const day = new Date(at);
  if (unit === 'days') day.setUTCDate(day.getUTCDate() - n);
  else {
    const months = unit === 'months' ? n : n * 12;
    const wanted = day.getUTCMonth() - months;
    const date = day.getUTCDate();
    day.setUTCDate(1);
    day.setUTCMonth(wanted);
    // The 31st of a month that has 30: its last day.
    const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate();
    day.setUTCDate(Math.min(date, last));
  }
  return day.toISOString().slice(0, 10);
}

/** `day` (`YYYY-MM-DD`) moved on by a period, on the UTC calendar, the last day of a shorter month standing for its 31st. */
export function addPeriod(day: string, n: number, unit: 'days' | 'months' | 'years'): string {
  const at = new Date(`${day}T00:00:00.000Z`);
  if (unit === 'days') at.setUTCDate(at.getUTCDate() + n);
  else {
    const date = at.getUTCDate();
    at.setUTCDate(1);
    at.setUTCMonth(at.getUTCMonth() + (unit === 'months' ? n : n * 12));
    at.setUTCDate(Math.min(date, new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return at.toISOString().slice(0, 10);
}

/** Whether one period is over before another that starts on the same day. */
export function shorterThan(one: Period, other: Period): boolean {
  return addPeriod('2001-01-01', one.n, one.unit) < addPeriod('2001-01-01', other.n, other.unit);
}

/** The least a class may be kept, where the app names one for the law. */
export function lawPeriodOf(entry: RecordClass): Period | null {
  return entry.law === undefined ? null : { n: entry.keep.n, unit: entry.keep.unit };
}

/** The period a class is kept for: the owner's, unless the law's is longer; else the app's. */
export function periodInForce(entry: RecordClass, set: Period | null | undefined): Period {
  const declared = { n: entry.keep.n, unit: entry.keep.unit };
  if (set === null || set === undefined) return declared;
  return lawPeriodOf(entry) !== null && shorterThan(set, declared) ? declared : { n: set.n, unit: set.unit };
}
