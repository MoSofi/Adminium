// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Calendar days, written `YYYY-MM-DD`, with no time and no zone. Two of them
 * compare as text. The one place a zone comes in is `dayInZone`: which day it
 * is now for somebody in that location.
 */

export type CivilDay = string;
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

const BY_UTC_DAY: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MS_PER_DAY = 86_400_000;

const partsOf = (day: CivilDay): [number, number, number] => [Number(day.slice(0, 4)), Number(day.slice(5, 7)), Number(day.slice(8, 10))];
const pad = (value: number, width: number): string => String(value).padStart(width, '0');
const written = (year: number, month: number, day: number): CivilDay => `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

/** Whether a value is a real day of the calendar. */
export function isCivilDay(value: unknown): value is CivilDay {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = partsOf(value);
  return year >= 1000 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** How many days a month has. */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The day as a count of days, for arithmetic. */
export const dayNumber = (day: CivilDay): number => {
  const [year, month, date] = partsOf(day);
  return Date.UTC(year, month - 1, date) / MS_PER_DAY;
};

export const fromDayNumber = (value: number): CivilDay => new Date(value * MS_PER_DAY).toISOString().slice(0, 10);

export const addDays = (day: CivilDay, count: number): CivilDay => fromDayNumber(dayNumber(day) + count);

/** Days from `from` to `to`: 0 for the same day, negative when `to` is earlier. */
export const daysBetween = (from: CivilDay, to: CivilDay): number => dayNumber(to) - dayNumber(from);

export const weekdayOf = (day: CivilDay): Weekday => BY_UTC_DAY[new Date(dayNumber(day) * MS_PER_DAY).getUTCDay()]!;

export const yearOf = (day: CivilDay): number => Number(day.slice(0, 4));
export const yearStart = (year: number): CivilDay => written(year, 1, 1);
export const yearEnd = (year: number): CivilDay => written(year, 12, 31);
export const daysInYear = (year: number): number => daysBetween(yearStart(year), yearEnd(year)) + 1;

export const laterDay = (a: CivilDay, b: CivilDay): CivilDay => (a > b ? a : b);
export const earlierDay = (a: CivilDay, b: CivilDay): CivilDay => (a < b ? a : b);

/** Every day from `from` to `to`, both counted. */
export function daysFrom(from: CivilDay, to: CivilDay): CivilDay[] {
  const out: CivilDay[] = [];
  for (let at = dayNumber(from), end = dayNumber(to); at <= end; at += 1) out.push(fromDayNumber(at));
  return out;
}

/** The same day `count` months on. A day the month does not have becomes its last. */
export function addMonths(day: CivilDay, count: number): CivilDay {
  const [year, month, date] = partsOf(day);
  const months = year * 12 + (month - 1) + count;
  const toYear = Math.floor(months / 12);
  const toMonth = months - toYear * 12 + 1;
  return written(toYear, toMonth, Math.min(date, daysInMonth(toYear, toMonth)));
}

export const isFirstOfMonth = (day: CivilDay): boolean => day.slice(8) === '01';
export const isLastOfMonth = (day: CivilDay): boolean => {
  const [year, month, date] = partsOf(day);
  return date === daysInMonth(year, month);
};

/** How many calendar months of `from`'s year lie wholly between the two days. */
export function fullMonths(from: CivilDay, to: CivilDay): number {
  const year = yearOf(from);
  let count = 0;
  for (let month = 1; month <= 12; month += 1) {
    if (from <= written(year, month, 1) && to >= written(year, month, daysInMonth(year, month))) count += 1;
  }
  return count;
}

/** Which day it is at this instant in a time zone. */
export function dayInZone(instant: number, timeZone: string): CivilDay {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(instant));
  const read = (type: string): string => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}
