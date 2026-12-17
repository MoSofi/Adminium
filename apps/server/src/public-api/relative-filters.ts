// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FILTERS ON THE VENUE'S CALENDAR — `today` and `from-today` — worked out on
 * every request, never when the scope compiles.
 *
 * A compiled scope is cached for half a minute, so a date written into it at
 * compile time would still be yesterday's for up to thirty seconds after
 * midnight, and a condition with no value refuses to compile at all. So the
 * compiled resource keeps these conditions as they were written, and each
 * request turns them into plain bounds on the venue's own clock:
 *
 *  - `today`: from the start of today to the start of tomorrow;
 *  - `from-today`: from the start of today on — for `days` days when given.
 *
 * A bound is spelled the way the column keeps a value: a date as the day, a
 * time as the instant the day starts where the venue is (and, in a column
 * with no zone, as the server's wall clock, which is how such a column is
 * written). A column that is not a date or a time — the schema moved since the
 * endpoint was saved — matches nothing: a filter that cannot be worked out
 * never widens a read.
 */
import type { LogicalType } from '@adminium/engine';

import type { RecordFilter } from '../crud/filters.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { venueClock, wallTimeToInstant } from '../crud/venue-time.js';
import { normalizeWriteValue } from '../crud/write-values.js';

export const RELATIVE_FILTER_OPS = ['today', 'from-today', 'not-after-now', 'not-before-now'] as const;
export type RelativeOp = (typeof RELATIVE_FILTER_OPS)[number];

export interface RelativeCondition {
  column: string;
  op: RelativeOp;
  /** `from-today` only: how many days, today included. */
  days?: number;
  /** `not-after-now` and `not-before-now` only: an empty value passes too (a lesson with no opening time is open). */
  orEmpty?: true;
}

/** A resource's mandatory filter as compiled: fixed conditions, and the ones the calendar decides. */
export interface ScopeWhere {
  fixed: RecordFilter | null;
  relative: readonly RelativeCondition[];
}

/** The column types a calendar filter applies to. */
export const DAY_TYPES: ReadonlySet<LogicalType> = new Set(['date', 'timestamp', 'timestamptz']);

export function isRelativeOp(op: string): op is RelativeOp {
  return (RELATIVE_FILTER_OPS as readonly string[]).includes(op);
}

/** The day `n` days after a `YYYY-MM-DD`. */
function plusDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** A row the table cannot hold: its key is never empty. */
function nothing(table: ResolvedTable): RecordFilter {
  return { column: table.primaryKey[0] ?? '', op: 'is_null' };
}

/** The mandatory filter as of `now`, in the venue's zone; null when there is none. */
export function mandatoryAt(where: ScopeWhere, table: ResolvedTable, timezone: string, now: Date = new Date()): RecordFilter | null {
  if (where.relative.length === 0) return where.fixed;
  const today = venueClock(now, timezone).day;
  const conditions: RecordFilter[] = where.fixed === null ? [] : [where.fixed];
  for (const condition of where.relative) {
    if (condition.op === 'not-after-now' || condition.op === 'not-before-now') {
      conditions.push(momentBound(table, condition.column, condition.op === 'not-after-now' ? 'notAfter' : 'notBefore', 'now', timezone, now, condition.orEmpty === true));
      continue;
    }
    const column = table.columns.get(condition.column);
    if (column === undefined || !DAY_TYPES.has(column.logicalType)) {
      conditions.push(nothing(table));
      continue;
    }
    const bound = (day: string): unknown => {
      if (column.logicalType === 'date') return day;
      const start = wallTimeToInstant(`${day} 00:00`, timezone);
      return start === null ? null : normalizeWriteValue(column, start.toISOString());
    };
    const end = condition.op === 'today' ? plusDays(today, 1) : condition.days === undefined ? null : plusDays(today, condition.days);
    const from = bound(today);
    const to = end === null ? undefined : bound(end);
    if (from === null || to === null) {
      conditions.push(nothing(table));
      continue;
    }
    conditions.push({ column: condition.column, op: 'gte', value: from });
    if (to !== undefined) conditions.push({ column: condition.column, op: 'lt', value: to });
  }
  return conditions.length === 1 ? (conditions[0] as RecordFilter) : { and: conditions };
}

/**
 * A time window on a write: the time is no more than `within` minutes ahead,
 * and a past time always passes (a kiosk takes an arrival from an hour before
 * the visit, and a late one too). Instants only — now plus the minutes — so a
 * clock change or the venue's midnight moves nothing.
 */
export interface TimeWindow {
  within: number;
}

/** The furthest a window reaches: a day. A longer one is no window. */
export const TIME_WINDOW_MAX_MINUTES = 1440;

/** One state `writable_when` asks of a column: one of these values, still ahead, or inside a window. */
/**
 * The state a row must be in to be changed: one of some values (`null` for
 * "still empty"), `from-now` (a time still ahead), `from-today` (a date today
 * or later, on the venue's calendar), `before-today` (a date before today
 * there) or a time window.
 */
export type WritableState = readonly (string | number | boolean | null)[] | 'from-now' | 'from-today' | 'before-today' | TimeWindow | MomentWindow;

export function isTimeWindow(when: WritableState): when is TimeWindow {
  return typeof when === 'object' && !Array.isArray(when) && 'within' in when;
}

/**
 * A window read from moments: after one, before another, and — keyed by a
 * link — only while the linked row meets `where`. Keyed by a date or a time of
 * the row, each end is that column's moment and names no column; keyed by a
 * link, each end names the linked row's column. Settings are named by their
 * table's id. Judged inside the write, never in its WHERE (a moment may read
 * a setting or another row).
 */
export interface MomentWindow {
  after?: MomentWindowEnd | undefined;
  before?: MomentWindowEnd | undefined;
  /** Conditions on the linked row, in the states' condition shape. */
  where?: readonly Readonly<Record<string, unknown>>[] | undefined;
}

/** One end of a {@link MomentWindow}: a moment with its column (and link) given by the key. */
export interface MomentWindowEnd {
  column?: string | undefined;
  time?: string | Readonly<Record<string, unknown>> | undefined;
  plus?: Readonly<Record<string, unknown>> | undefined;
  minus?: Readonly<Record<string, unknown>> | undefined;
  or?: readonly Readonly<Record<string, unknown>>[] | undefined;
}

export function isMomentWindow(when: WritableState): when is MomentWindow {
  return typeof when === 'object' && !Array.isArray(when) && !('within' in when);
}

/**
 * Inside the window (`at most now + minutes`), or — `beyond` — later than
 * it, spelled as the column keeps a time. The UPDATE asks the first; only the
 * question "was it the window that refused this row?" asks the second.
 */
export function aheadWithin(table: ResolvedTable, column: string, minutes: number, now: Date, side: 'inside' | 'beyond' = 'inside'): RecordFilter {
  const found = table.columns.get(column);
  if (found === undefined || (found.logicalType !== 'timestamp' && found.logicalType !== 'timestamptz')) return nothing(table);
  const bound = normalizeWriteValue(found, new Date(now.getTime() + minutes * 60_000).toISOString());
  return { column, op: side === 'inside' ? 'lte' : 'gt', value: bound };
}

/**
 * "Still ahead": a time after now, spelled as the column keeps one — the
 * state `writable_when: {column: 'from-now'}` asks a row to be in.
 */
/** A date today or later on the venue's calendar (a time: from the start of today there). */
export function fromToday(table: ResolvedTable, column: string, timezone: string, now: Date = new Date()): RecordFilter {
  return mandatoryAt({ fixed: null, relative: [{ column, op: 'from-today' }] }, table, timezone, now) ?? nothing(table);
}

/** The earliest day every engine keeps in a date column (MySQL's floor). */
const FIRST_DAY = '1000-01-01';

/**
 * A date before today on the venue's calendar — `from-today`'s other side. An
 * empty value is neither.
 *
 * A DATE column only. `from-today` is a lower bound, so a value spelled in a
 * way the comparison misreads is refused; this is an upper bound, and the same
 * misreading would let a row through. A time compared as text is exactly that
 * risk (MySQL reads a `Z` bound in the session's zone), so a time is refused
 * here outright. And a floor: SQLite ranks any number below any text, so a day
 * kept as a number (some tools store epochs in a date column) would otherwise
 * always be "before today".
 */
export function beforeToday(table: ResolvedTable, column: string, timezone: string, now: Date = new Date()): RecordFilter {
  const found = table.columns.get(column);
  if (found === undefined || found.logicalType !== 'date') return nothing(table);
  const today = venueClock(now, timezone).day;
  return {
    and: [
      { column, op: 'gte', value: FIRST_DAY },
      { column, op: 'lt', value: today },
    ],
  };
}

export function afterNow(table: ResolvedTable, column: string, now: Date = new Date()): RecordFilter {
  const found = table.columns.get(column);
  if (found === undefined || (found.logicalType !== 'timestamp' && found.logicalType !== 'timestamptz')) return nothing(table);
  return { column, op: 'gt', value: normalizeWriteValue(found, now.toISOString()) };
}

/**
 * A date or a time on one side of now (or of today) on the venue's clock:
 * `notAfter` keeps what has come (a lesson opened, a release passed),
 * `notBefore` what has not ended (access until a day). A date column reads
 * "now" as today. `orEmpty` lets an empty value through as well (no opening
 * time: open; no end: open-ended). An upper bound carries a floor, as
 * `beforeToday` does: SQLite ranks a number below any text, so a time kept as
 * an epoch would otherwise always have "come". A column that is neither a
 * date nor a time matches nothing.
 */
export function momentBound(
  table: ResolvedTable,
  column: string,
  side: 'notAfter' | 'notBefore',
  when: 'now' | 'today',
  timezone: string,
  now: Date = new Date(),
  orEmpty = false,
): RecordFilter {
  const found = table.columns.get(column);
  if (found === undefined || !DAY_TYPES.has(found.logicalType)) return nothing(table);
  const today = venueClock(now, timezone).day;
  let bound: RecordFilter;
  if (found.logicalType === 'date') {
    bound = side === 'notAfter' ? { and: [{ column, op: 'gte', value: FIRST_DAY }, { column, op: 'lte', value: today }] } : { column, op: 'gte', value: today };
  } else {
    const instant = (day: string): unknown => {
      const start = wallTimeToInstant(`${day} 00:00`, timezone);
      return start === null ? null : normalizeWriteValue(found, start.toISOString());
    };
    // "Today" for a time: before tomorrow starts (notAfter), from today's start on (notBefore).
    const at = when === 'now' ? normalizeWriteValue(found, now.toISOString()) : instant(side === 'notAfter' ? plusDays(today, 1) : today);
    if (at === null) return nothing(table);
    const floor = normalizeWriteValue(found, `${FIRST_DAY}T00:00:00.000Z`);
    bound =
      side === 'notAfter'
        ? { and: [{ column, op: 'gte', value: floor }, { column, op: when === 'now' ? 'lte' : 'lt', value: at }] }
        : { column, op: 'gte', value: at };
  }
  return orEmpty ? { or: [bound, { column, op: 'is_null' }] } : bound;
}
