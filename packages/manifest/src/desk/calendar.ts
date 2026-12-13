// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WORKING TIME: the minutes a desk is open between two instants, and the
 * instant a number of working minutes runs out.
 *
 * A calendar is a time zone, the weekly spans written in its wall time, and
 * the closed days. It is all input: the closed days are copied in by whoever
 * calls (a holiday calendar's days are written into the desk's own table
 * first), so nothing here reads anything, and an edit elsewhere changes no
 * count until it is handed in.
 *
 *  - A span is `HH:MM` to `HH:MM`. An end not after its start runs past
 *    midnight into the next day (`22:00`–`02:00`); `24:00` is the end of the
 *    day. A day with no spans is closed.
 *  - A closed day closes the spans that START on it. A night span begun the
 *    evening before still runs into it.
 *  - Spans become real instants in the zone, so a day the clocks change counts
 *    the hours it really has. Spans that overlap are counted once.
 *  - Time counts on whole minutes: an instant counts from the start of its
 *    minute. So counts add up exactly: from a to b and on to c is a to c.
 *  - A calendar with no working time says so (`noHours`), and every question
 *    asked of it answers at once. Nothing here can loop for ever: a count
 *    looks at most `HORIZON_DAYS` ahead and answers null past it.
 *
 * Pure: no I/O, no clock of its own.
 */
import { dateOfDayNumber, dayNumberAt, dayTextOf, instantOfWall, knownZone } from './zone.js';

/** The days of the week as a calendar names them. */
export const DESK_WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type DeskWeekday = (typeof DESK_WEEKDAYS)[number];

/** What a calendar is made from: the zone, each weekday's spans, and the closed days (`yyyy-mm-dd`). */
export interface WorkingCalendarInput {
  zone: string;
  week: Partial<Record<DeskWeekday, readonly (readonly [string, string])[]>>;
  closed: readonly string[];
}

/** A calendar ready to count on. Made by {@link workingCalendar}; never changed after. */
export interface WorkingCalendar {
  /** The zone the spans are read in: UTC when the one given is not known here. */
  readonly zone: string;
  /** True when no weekday has any working time: every count is 0, and nothing is ever reached. */
  readonly noHours: boolean;
  /** The spans that start on a day, by day number, as instants on the minute grid. */
  readonly spansOn: (day: number) => readonly (readonly [number, number])[];
}

/** How many days ahead a count looks before it answers null. Three years: any target a desk sets is far inside it. */
export const HORIZON_DAYS = 1100;

const MINUTE = 60_000;
const TIME = /^(?:([01]\d|2[0-3]):([0-5]\d)|(24):(00))$/;
/** Sunday first, as `Date.getUTCDay` counts. */
const BY_UTC_DAY: readonly DeskWeekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Minutes into the day of an `HH:MM`, or null when it is not one. */
function minutesOf(time: string): number | null {
  const match = TIME.exec(time);
  if (match === null) return null;
  return match[3] === undefined ? Number(match[1]) * 60 + Number(match[2]) : 24 * 60;
}

/** An instant on the minute grid: the start of its minute. */
export const onMinute = (at: number): number => Math.floor(at / MINUTE) * MINUTE;

/**
 * The week as minutes of the day, each span a start and a length. A span that
 * is not two times, or has no length, is left out.
 */
function weekOf(input: WorkingCalendarInput['week']): ReadonlyMap<DeskWeekday, readonly (readonly [number, number])[]> {
  const out = new Map<DeskWeekday, (readonly [number, number])[]>();
  for (const day of DESK_WEEKDAYS) {
    const spans: (readonly [number, number])[] = [];
    for (const span of input[day] ?? []) {
      const start = minutesOf(span[0]);
      const end = minutesOf(span[1]);
      if (start === null || end === null || start === 24 * 60) continue;
      // An end not after the start runs past midnight; 00:00 to 00:00 is the whole day.
      const length = end > start ? end - start : end + 24 * 60 - start;
      spans.push([start, length]);
    }
    if (spans.length > 0) out.set(day, spans);
  }
  return out;
}

/** A calendar to count on. The closed days are copied: changing the array afterwards changes nothing. */
export function workingCalendar(input: WorkingCalendarInput): WorkingCalendar {
  const zone = knownZone(input.zone);
  const week = weekOf(input.week);
  const closed = new Set(input.closed);
  const cache = new Map<number, readonly (readonly [number, number])[]>();
  const spansOn = (day: number): readonly (readonly [number, number])[] => {
    const known = cache.get(day);
    if (known !== undefined) return known;
    const date = dateOfDayNumber(day);
    const weekday = BY_UTC_DAY[new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay()]!;
    const out: (readonly [number, number])[] = [];
    if (!closed.has(dayTextOf(day))) {
      for (const [startMinutes, length] of week.get(weekday) ?? []) {
        const endMinutes = startMinutes + length;
        const endDate = dateOfDayNumber(day + Math.floor(endMinutes / (24 * 60)));
        const endWithin = endMinutes % (24 * 60);
        const start = onMinute(instantOfWall({ ...date, hour: Math.floor(startMinutes / 60), minute: startMinutes % 60 }, zone));
        const end = onMinute(instantOfWall({ ...endDate, hour: Math.floor(endWithin / 60), minute: endWithin % 60 }, zone));
        if (end > start) out.push([start, end]);
      }
      out.sort((a, b) => a[0] - b[0]);
    }
    if (cache.size > 4096) cache.clear();
    cache.set(day, out);
    return out;
  };
  return { zone, noHours: week.size === 0, spansOn };
}

/** The calendar's open time from the day of `from` on, as merged spans in order, until `stop` says enough or the horizon ends. */
function walk(calendar: WorkingCalendar, from: number, lastDay: number, visit: (start: number, end: number) => boolean): void {
  let current: [number, number] | null = null;
  // A night span begun the day before may still be running at `from`.
  for (let day = dayNumberAt(from, calendar.zone) - 1; day <= lastDay; day += 1) {
    for (const [start, end] of calendar.spansOn(day)) {
      if (current !== null && start <= current[1]) {
        current[1] = Math.max(current[1], end);
        continue;
      }
      if (current !== null && !visit(current[0], current[1])) return;
      current = [start, end];
    }
  }
  if (current !== null) visit(current[0], current[1]);
}

/**
 * The working minutes from `from` to `to`, both instants (ms). Zero when `to`
 * is not after `from`, and on a calendar with no working time.
 */
export function workingMinutesBetween(calendar: WorkingCalendar, from: number, to: number): number {
  const a = onMinute(from);
  const b = onMinute(to);
  if (b <= a || calendar.noHours) return 0;
  let total = 0;
  walk(calendar, a, dayNumberAt(b, calendar.zone), (start, end) => {
    if (start >= b) return false;
    const lo = Math.max(a, start);
    const hi = Math.min(b, end);
    if (hi > lo) total += hi - lo;
    return true;
  });
  return total / MINUTE;
}

/**
 * The instant `minutes` working minutes after `from`: the first instant by
 * which that many have been counted. `from` itself (on its minute) for none.
 * Null on a calendar with no working time, or when the minutes are not used up
 * within {@link HORIZON_DAYS} days.
 */
export function addWorkingMinutes(calendar: WorkingCalendar, from: number, minutes: number): number | null {
  const a = onMinute(from);
  if (minutes <= 0) return a;
  if (calendar.noHours) return null;
  let left = Math.ceil(minutes) * MINUTE;
  let found: number | null = null;
  walk(calendar, a, dayNumberAt(a, calendar.zone) + HORIZON_DAYS, (start, end) => {
    const lo = Math.max(a, start);
    if (end <= lo) return true;
    if (end - lo >= left) {
      found = lo + left;
      return false;
    }
    left -= end - lo;
    return true;
  });
  return found;
}

/** The weekly spans of a desk's `hour_spans` rows, as a calendar takes them. A row whose weekday is not one is left out. */
export function weekFromSpans(rows: readonly { weekday: unknown; starts: unknown; ends: unknown }[]): WorkingCalendarInput['week'] {
  const week: Partial<Record<DeskWeekday, (readonly [string, string])[]>> = {};
  for (const row of rows) {
    const day = typeof row.weekday === 'string' ? (row.weekday.slice(0, 3).toLowerCase() as DeskWeekday) : null;
    if (day === null || !DESK_WEEKDAYS.includes(day) || typeof row.starts !== 'string' || typeof row.ends !== 'string') continue;
    (week[day] ??= []).push([row.starts.slice(0, 5), row.ends.slice(0, 5)]);
  }
  return week;
}
