// SPDX-License-Identifier: AGPL-3.0-only
/**
 * TEXT THAT IS NO DAY AND NO TIME, as the write path refuses it before it
 * reaches a database (`unstorableText` in `crud/column-rules.ts`).
 *
 * Postgres and MySQL refuse text that names no day in a `date` column, and no
 * moment or time of day in a `timestamp`, `timestamptz` or `time` one; SQLite
 * keeps any text in any of them, so "the first of December" or a 30 February
 * was stored there as a date, and every reader after it (a formula, a due
 * day, a sort) read nonsense. Two parts:
 *
 *  - on EVERY engine, text that is plainly no day or time: no digit in it at
 *    all (but the words Postgres reads, `today`, `epoch` and so on, left to
 *    the database), or a day of the calendar that does not exist (a 30
 *    February, a 13th month), or a clock past its hours, minutes or seconds.
 *    Both other engines refuse each of these, so nothing either keeps today
 *    is refused; the database stays the judge of every other spelling it
 *    reads (`20261201`, `Dec 1 2026`, a time zone's name);
 *  - on SQLITE, where nothing else judges, only the spellings its own date
 *    functions read: `YYYY-MM-DD`, then a time `HH:MM[:SS[.fff]]` and a zone
 *    (`Z`, `+01:00`) if any; a time of day `H:MM[:SS[.fff]]`.
 */
import type { Dialect, LogicalType } from '@adminium/engine';

/** What Postgres reads as a day or a time with no digit in it. */
const WORDS: ReadonlySet<string> = new Set(['today', 'tomorrow', 'yesterday', 'now', 'epoch', 'infinity', '-infinity', 'allballs']);

/** A day by its numbers, `2026-12-01` (`2026-1-5` too), and whatever follows a `T` or a space. */
const DAY = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](.*))?$/i;
/** A day with no dashes, `20261201`. */
const COMPACT = /^(\d{4})(\d{2})(\d{2})$/;
/** A clock, `09:30`, `9:30:15.5`, and whatever follows it (a zone). */
const CLOCK = /^(\d{1,3}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(.*)$/;
/** A zone as SQLite reads one after a time. */
const ZONE = /^\s*(?:Z|[+-]\d{2}:?\d{2})$/i;

const daysIn = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Whether a day by its numbers is on the calendar. */
const onCalendar = (year: number, month: number, day: number): boolean => month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);

/**
 * Whether a clock's numbers are past what a time of day has: minutes or
 * seconds past 59 (60 seconds, a leap second, Postgres reads), hours past 24
 * (24 only as `24:00:00`), but past 838 on MySQL, whose `TIME` holds a span.
 */
function pastTheClock(hours: number, minutes: number, seconds: number, dialect: Dialect | undefined, span: boolean): boolean {
  if (minutes > 59 || seconds > (dialect === 'sqlite' ? 59 : 60)) return true;
  if (span && dialect === 'mysql') return hours > 838;
  return hours > 24 || (hours === 24 && (minutes > 0 || seconds > 0));
}

/** Text a `time` column takes no time of day from. */
function noTime(text: string, dialect: Dialect | undefined): boolean {
  const clock = CLOCK.exec(text);
  if (clock === null) return dialect === 'sqlite';
  const [, hours, minutes, seconds = '0', rest = ''] = clock as unknown as string[];
  if (pastTheClock(Number(hours), Number(minutes), Number(seconds), dialect, true)) return true;
  return dialect === 'sqlite' && (hours!.length > 2 || rest.trim() !== '');
}

/** Text a `date`, `timestamp` or `timestamptz` column takes no day (and moment) from. */
function noDay(text: string, dialect: Dialect | undefined): boolean {
  const compact = COMPACT.exec(text);
  if (compact !== null) return !onCalendar(Number(compact[1]), Number(compact[2]), Number(compact[3])) || dialect === 'sqlite';
  const day = DAY.exec(text);
  if (day === null) return dialect === 'sqlite';
  const [, year, month, date, rest] = day as unknown as [string, string, string, string, string | undefined];
  if (!onCalendar(Number(year), Number(month), Number(date))) return true;
  if (dialect === 'sqlite' && (month.length !== 2 || date.length !== 2)) return true;
  if (rest === undefined) return false;
  const clock = CLOCK.exec(rest.trim());
  if (clock === null) return dialect === 'sqlite';
  const [, hours, minutes, seconds = '0', zone = ''] = clock as unknown as string[];
  if (pastTheClock(Number(hours), Number(minutes), Number(seconds), dialect, false)) return true;
  return dialect === 'sqlite' && (hours!.length !== 2 || (zone.trim() !== '' && !ZONE.test(zone)));
}

/**
 * Whether text sent for a column of this type names no day, moment or time
 * of day: refused `invalid`, as Postgres and MySQL refuse it. Blank text is
 * none; `dialect` left out judges only what every engine refuses.
 */
export function namesNoWhen(type: LogicalType, value: string, dialect?: Dialect): boolean {
  const text = value.trim();
  if (text === '') return true;
  if (!/\d/.test(text)) return dialect === 'sqlite' || !WORDS.has(text.toLowerCase());
  if (type === 'time') return noTime(text, dialect);
  return noDay(text, dialect);
}
