// SPDX-License-Identifier: MIT
/**
 * A TIMETABLE'S RULE, READY TO RUN (`table.timetable`): the links its levels
 * read through made into tables and keys, the rows those name read once for
 * many dated rows, and the columns worked out on each — when booking opens,
 * until when a cancel is free, how many places the public may take.
 *
 * One reading for both writers: every save of a dated row (`fill.ts`) and the
 * run that keeps the rows to come in step (`run.ts`), so neither ever finds
 * the other's figures wrong.
 */
import type { Timetable, TimetableLevel } from '@adminium/manifest';
import { BOOKING_WEEKDAYS } from '@adminium/manifest';
import type { Kysely } from 'kysely';
import type { Relation } from '@adminium/engine';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedColumn, ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { addVenueDays, clockOf, dayPlus, readDay, readInstant, wallOn } from '../crud/moments.js';
import { settingsRow } from '../crud/settings-row.js';
import { venueClock } from '../crud/venue-time.js';
import { booleanOf, normalizeWriteValue } from '../crud/write-values.js';

type Db = Kysely<SourceDatabase>;

/** Where one level reads: a column of the row `via` names, or of a settings table's one row. */
interface Level {
  via?: string;
  table: string;
  key: string;
  column: string;
}

type Worked =
  | { column: string; kind: 'before'; of?: string | undefined; levels: Level[]; neverEarlier: boolean }
  | { column: string; kind: 'opens'; days: Level[]; weekly?: { when: Level; is: string; weekday: Level; time: Level } | undefined }
  | { column: string; kind: 'takes'; levels: Level[] }
  | { column: string; kind: 'less'; of: string; levels: Level[] };

export interface TimetableRuntime {
  rule: Timetable;
  worked: readonly Worked[];
  /** The links of the row a worked-out column reads through. */
  vias: readonly string[];
}

const compiled = new WeakMap<object, TimetableRuntime>();

/** The rule of a table with its links resolved; made once per stored rule. */
export function timetableRuntime(tableId: string, rule: Timetable, relations: readonly Relation[]): TimetableRuntime {
  const known = compiled.get(rule);
  if (known !== undefined) return known;
  const levelOf = (level: TimetableLevel): Level[] => {
    if ('table' in level) return [{ table: level.table, key: '', column: level.column }];
    const relation = relations.find((one) => one.through === null && one.from.tableId === tableId && one.from.columns.length === 1 && one.from.columns[0] === level.via);
    // A link the snapshot lost reads nothing: the next level answers.
    return relation === undefined ? [] : [{ via: level.via, table: relation.to.tableId, key: relation.to.columns[0]!, column: level.column }];
  };
  const levels = (list: readonly TimetableLevel[]) => list.flatMap(levelOf);
  const setting = (ref: { table: string; column: string }): Level => ({ table: ref.table, key: '', column: ref.column });
  const worked = (rule.rules ?? []).map((one): Worked => {
    if ('hoursBefore' in one) return { column: one.column, kind: 'before', of: one.of, levels: levels(one.hoursBefore), neverEarlier: one.neverEarlier === true };
    if ('opens' in one) {
      const weekly = one.opens.weekly;
      return { column: one.column, kind: 'opens', days: levels(one.opens.days), weekly: weekly === undefined ? undefined : { when: setting(weekly.when), is: weekly.is, weekday: setting(weekly.weekday), time: setting(weekly.time) } };
    }
    if ('takes' in one) return { column: one.column, kind: 'takes', levels: levels(one.takes) };
    return { column: one.column, kind: 'less', of: one.of, levels: levels(one.less) };
  });
  const vias = [...new Set(worked.flatMap((one) => (one.kind === 'opens' ? one.days : one.levels)).flatMap((level) => (level.via === undefined ? [] : [level.via])))];
  const out = { rule, worked, vias };
  compiled.set(rule, out);
  return out;
}

export const emptyValue = (value: unknown): boolean => value === null || value === undefined || value === '';
const numberIn = (value: unknown): number | null => (emptyValue(value) || typeof value === 'boolean' || !Number.isFinite(Number(value)) ? null : Number(value));
const yes = (value: unknown): boolean => booleanOf(value) === true;
export { yes as isYes };

/** How many keys one read names at once: SQLite and MySQL take a long list, never an endless one. */
const KEYS_AT_ONCE = 200;

/**
 * The rows a run or a save reads beside the dated rows, each once: settings
 * rows, and rows named by a link. `need` reads what is missing in one go, so
 * a thousand dated rows ask for their rooms and teachers a handful of times.
 */
export class TimetableSources {
  private readonly rows = new Map<string, Map<string, Row | null>>();
  private readonly settings = new Map<string, Row | null>();

  constructor(private readonly db: Db) {}

  async setting(table: string): Promise<Row | null> {
    const known = this.settings.get(table);
    if (known !== undefined) return known;
    const row = (await settingsRow(this.db, table)) ?? null;
    this.settings.set(table, row);
    return row;
  }

  async need(table: string, key: string, values: Iterable<unknown>): Promise<void> {
    const name = `${table}\u0000${key}`;
    let held = this.rows.get(name);
    if (held === undefined) this.rows.set(name, (held = new Map()));
    const missing = new Map<string, unknown>();
    for (const value of values) if (!emptyValue(value) && !held.has(String(value))) missing.set(String(value), value);
    const keys = [...missing.values()];
    for (let i = 0; i < keys.length; i += KEYS_AT_ONCE) {
      const some = keys.slice(i, i + KEYS_AT_ONCE);
      const found = (await this.db
        .selectFrom(table)
        .selectAll()
        .where((eb) => eb(this.db.dynamic.ref(key), 'in', some as never[]))
        .execute()) as Row[];
      for (const row of found) held.set(String(row[key]), row);
      for (const value of some) if (!held.has(String(value))) held.set(String(value), null);
    }
  }

  /** A row already read by {@link need}; null for an empty link or a row that is gone. */
  row(table: string, key: string, value: unknown): Row | null {
    return emptyValue(value) ? null : (this.rows.get(`${table}\u0000${key}`)?.get(String(value)) ?? null);
  }

  /** What the worked-out columns of these rows read. */
  async forRows(runtime: TimetableRuntime, rows: readonly Row[]): Promise<void> {
    for (const one of runtime.worked) {
      const levels = one.kind === 'opens' ? [...one.days, ...(one.weekly === undefined ? [] : [one.weekly.when, one.weekly.weekday, one.weekly.time])] : one.levels;
      for (const level of levels) {
        if (level.via === undefined) await this.setting(level.table);
        else await this.need(level.table, level.key, rows.map((row) => row[level.via!]));
      }
    }
  }

  /** What a level holds for a row; undefined when it is left empty. */
  at(level: Level, row: Row): unknown {
    const from = level.via === undefined ? (this.settings.get(level.table) ?? null) : this.row(level.table, level.key, row[level.via]);
    const value = from?.[level.column];
    return emptyValue(value) ? undefined : value;
  }

  first(levels: readonly Level[], row: Row): unknown {
    for (const level of levels) {
      const value = this.at(level, row);
      if (value !== undefined) return value;
    }
    return undefined;
  }
}

/** The Monday of a day's week: a slot has one row a week, and a week starts on Monday. */
export function mondayOf(day: string): string {
  const at = new Date(`${day}T00:00:00Z`).getUTCDay();
  return dayPlus(day, -((at + 6) % 7));
}

/** The day of the week starting on `monday` that a weekday names. */
export function dayInWeek(monday: string, weekday: unknown): string | null {
  const at = (BOOKING_WEEKDAYS as readonly string[]).indexOf(String(weekday));
  return at < 0 ? null : dayPlus(monday, at);
}

/** Whether somebody is in a row: booked, waiting, whatever the rule counts. */
export const isHeld = (rule: Timetable, row: Row): boolean => rule.held.some((column) => (numberIn(row[column]) ?? 0) > 0);
export const heldCount = (rule: Timetable, row: Row): number => rule.held.reduce((sum, column) => sum + Math.max(0, numberIn(row[column]) ?? 0), 0);

/**
 * The worked-out columns of a row, as values to compare or write: a moment as
 * a Date, anything else as its source holds it; null when nothing says one.
 *
 * `before` is the row as stored: a free-cancel moment does not move earlier
 * under somebody who is in the row, unless the row itself moves — and one that
 * would then already be past is the start.
 */
export function workedOut(runtime: TimetableRuntime, row: Row, sources: TimetableSources, zone: string, now: Date, before: Row | null): Map<string, unknown> {
  const { rule } = runtime;
  const out = new Map<string, unknown>();
  const start = readInstant(row[rule.time.start]);
  for (const one of runtime.worked) {
    if (one.kind === 'takes') out.set(one.column, sources.first(one.levels, row) ?? null);
    else if (one.kind === 'less') {
      const of = numberIn(row[one.of]);
      out.set(one.column, of === null ? null : Math.max(0, of - (numberIn(sources.first(one.levels, row)) ?? 0)));
    } else if (one.kind === 'before') {
      const base = one.of === undefined ? start : ((out.get(one.of) as Date | null | undefined) ?? null);
      const hours = numberIn(sources.first(one.levels, row));
      let at = base === null || hours === null ? null : new Date(base.getTime() - hours * 3_600_000);
      if (one.neverEarlier && before !== null && start !== null && isHeld(rule, before)) {
        const stood = readInstant(before[one.column]);
        const moved = readInstant(before[rule.time.start])?.getTime() !== start.getTime();
        if (moved) at = at !== null && at.getTime() <= now.getTime() ? start : at;
        else if (stood !== null && (at === null || at.getTime() < stood.getTime())) at = stood;
      }
      out.set(one.column, at);
    } else out.set(one.column, start === null ? null : opensAt(one, row, start, sources, zone));
  }
  return out;
}

/** When booking of a row opens: days ahead at its own time of day, or the moment a whole week is let go in the week before. */
function opensAt(one: Extract<Worked, { kind: 'opens' }>, row: Row, start: Date, sources: TimetableSources, zone: string): Date | null {
  // Days a linked row gives itself ("open 7 days ahead" on a kind of class) win over a studio that lets weeks go.
  const own = numberIn(sources.first(one.days.filter((level) => level.via !== undefined), row));
  if (own === null && one.weekly !== undefined && String(sources.at(one.weekly.when, row) ?? '') === one.weekly.is) {
    const day = dayInWeek(dayPlus(mondayOf(venueClock(start, zone).day), -7), sources.at(one.weekly.weekday, row));
    const time = clockOf(sources.at(one.weekly.time, row)) ?? '00:00';
    return day === null ? null : wallOn(day, time, zone);
  }
  const days = own ?? numberIn(sources.first(one.days, row));
  return days === null ? null : addVenueDays(start, -days, zone);
}

/** A value as its column keeps one: a moment spelled the way every write spells it, a yes as the column's own. */
export function spelled(table: ResolvedTable, column: string, value: unknown): unknown {
  const found: ResolvedColumn | undefined = table.columns.get(column);
  if (value === null || value === undefined || found === undefined) return value ?? null;
  if (value instanceof Date) return normalizeWriteValue(found, value.toISOString());
  if (found.logicalType === 'boolean') return booleanOf(value) ?? value;
  return normalizeWriteValue(found, value);
}

/** Whether a stored value and a wanted one say the same, whatever each engine hands back. */
export function holdsSame(table: ResolvedTable, column: string, stored: unknown, wanted: unknown): boolean {
  if (emptyValue(stored) || emptyValue(wanted)) return emptyValue(stored) === emptyValue(wanted);
  switch (table.columns.get(column)?.logicalType) {
    case 'timestamp':
    case 'timestamptz':
      return readInstant(stored)?.getTime() === readInstant(wanted)?.getTime();
    case 'date':
      return readDay(stored) === readDay(wanted);
    case 'boolean':
      return yes(stored) === yes(wanted);
    case 'integer':
    case 'bigint':
    case 'decimal':
    case 'float':
      return Number(stored) === Number(wanted);
    default:
      return String(stored) === String(wanted);
  }
}
