// SPDX-License-Identifier: MIT
/**
 * WHAT A TIMETABLE WANTS, against what is there: read once, then worked out
 * with no write at all. The run writes it (`run.ts`); a dry run of a slot's or
 * a closure's save shows it (`preview.ts`).
 *
 * A PLAN IS A COMPARISON, NEVER A MEMORY. It looks at the slots as they are
 * stored now and at the rows as they stand, never at what somebody changed. A
 * run that stopped half way, a slot saved twice and a new day are then one
 * case, and running it again when all is right does nothing.
 *
 * ONE ROW A SLOT A WEEK. The slot stands for one day of each week, and a week
 * that has a row of the slot — to come, over, or cancelled — is given no
 * second. So a cancelled row never comes back under another weekday.
 *
 *  - The row the slot wants and has: brought into step with it, each group of
 *    columns left alone once its mark says it was changed by hand.
 *  - A slot moved to another weekday: an empty row moves to the new day of its
 *    week; one somebody is in stays where it is.
 *  - A slot switched off or ended, a day that is closed: an empty row goes
 *    (or is cancelled, while old rows still name it); one somebody is in stays
 *    until a person cancels it.
 *  - Nothing is made or moved into the past, and a row that has started is
 *    never touched.
 *  - Every row to come, made by hand too: its worked-out columns and the
 *    copies the rule refreshes, when what they read has changed.
 */
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import type { Timetable } from '@adminium/manifest';

import type { SourceDatabase } from '../connections/manager.js';
import { tableRulesFor, type ColumnCopy } from '../crud/column-rules.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { compareKeys } from '../crud/booking-guard.js';
import { clockOf, dayPlus, readDay, readInstant, wallOn } from '../crud/moments.js';
import { venueClock } from '../crud/venue-time.js';
import { dayInWeek, emptyValue, heldCount, holdsSame, isHeld, isYes, mondayOf, timetableRuntime, TimetableSources, workedOut, type TimetableRuntime } from './rule.js';

type Db = Kysely<SourceDatabase>;

export interface TimetableTarget {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
  rule: Timetable;
  runtime: TimetableRuntime;
  db: Db;
  dialect: Dialect;
  zone: string;
}

/** The tables of a connection whose rows a timetable makes. */
export function timetableTables(view: SnapshotView): { table: ResolvedTable; rule: Timetable }[] {
  return view.model.tables
    .filter((table) => table.timetable !== undefined && table.primaryKey !== null)
    .map((table) => ({ table: view.table(table.id), rule: table.timetable! }))
    .filter((one) => one.table.primaryKey.length === 1)
    .sort((a, b) => (a.table.id < b.table.id ? -1 : 1));
}

export function timetableTarget(at: Omit<TimetableTarget, 'runtime'>): TimetableTarget {
  return { ...at, runtime: timetableRuntime(at.table.id, at.rule, at.view.model.relations) };
}

/** Everything a plan is made of. */
export interface TimetableFacts {
  now: Date;
  today: string;
  /** How many weeks ahead rows are made. */
  ahead: number;
  slots: Row[];
  /** The rows from this week's Monday on, or still to come. */
  rows: Row[];
  closures: Row[];
  sources: TimetableSources;
  /** The copies to read again, in the order they run. */
  copies: ColumnCopy[];
}

export type KeptBecause = 'held' | 'past' | 'by-hand';

export type TimetableStep =
  | { do: 'make'; slot: Row; day: string; start: Date; end: Date; values: Row }
  | {
      do: 'change';
      slot: Row | null;
      row: Row;
      /** The day it will stand for, when the slot moved to another weekday. */
      day: string;
      /** What places it anew: its day, its time, its room, its teacher. */
      placed: Row;
      /** The rest: written with it, and alone when its new place is refused. */
      rest: Row;
      /** Worked out again, or copied again: the same rows' figures, nothing a slot says. */
      refreshed: string[];
      start: Date | null;
      end: Date | null;
      /** Only while nobody is in it. */
      whileEmpty: boolean;
      byHand: string[];
    }
  | { do: 'remove'; slot: Row; row: Row }
  | { do: 'keep'; slot: Row; row: Row; because: KeptBecause; byHand: string[] };

export const keyColumn = (table: ResolvedTable): string => table.primaryKey[0]!;

/** The columns a rule's copies are read again through: the links it names, and the links those copies fill. */
export function refreshedCopies(target: Pick<TimetableTarget, 'view' | 'table' | 'rule'>): ColumnCopy[] {
  const through = new Set(target.rule.refresh ?? []);
  if (through.size === 0) return [];
  const out: ColumnCopy[] = [];
  for (const copy of tableRulesFor({ view: target.view, table: target.table })?.copies ?? []) {
    if (copy.mode !== 'always' || !through.has(copy.via)) continue;
    out.push(copy);
    through.add(copy.column);
  }
  return out;
}

/** Read what a plan needs: a handful of statements, however many slots there are. */
export async function readFacts(target: TimetableTarget, now: Date): Promise<TimetableFacts> {
  const { db, rule, table } = target;
  const today = venueClock(now, target.zone).day;
  const monday = mondayOf(today);
  const ref = (column: string) => db.dynamic.ref(column);
  const slots = (await db.selectFrom(rule.slots.table).selectAll().execute()) as Row[];
  // By the day it stands for, or by its own start (a little wide: SQLite compares a stored moment as text).
  const rows = (await db
    .selectFrom(table.id)
    .selectAll()
    .where((eb) => eb.or([eb(ref(rule.slots.day), '>=', monday as never), eb(ref(rule.time.start), '>=', dayPlus(monday, -1) as never)]))
    .orderBy(ref(rule.time.start))
    .orderBy(ref(keyColumn(table)))
    .execute()) as Row[];
  const closures =
    rule.closures === undefined
      ? []
      : ((await db
          .selectFrom(rule.closures.table)
          .selectAll()
          .where((eb) => eb(ref(rule.closures!.to), '>=', monday as never))
          .execute()) as Row[]);
  const sources = new TimetableSources(db);
  const ahead = typeof rule.ahead === 'number' ? rule.ahead : Number((await sources.setting(rule.ahead.table))?.[rule.ahead.column] ?? 0);
  const copies = refreshedCopies(target);
  const open = rows.filter((row) => isOpenRow(rule, row, now));
  await sources.forRows(target.runtime, open);
  await needCopies(sources, copies, open);
  return { now, today, ahead: Number.isFinite(ahead) && ahead > 0 ? Math.min(Math.trunc(ahead), 52) : 0, slots, rows, closures, sources, copies };
}

/** The linked rows of the copies to read again, link by link: a copy may fill the link the next one reads through. */
async function needCopies(sources: TimetableSources, copies: readonly ColumnCopy[], rows: readonly Row[]): Promise<void> {
  const standing = rows.map((row) => ({ ...row }));
  const done = new Set<string>();
  for (const copy of copies) {
    if (!done.has(copy.via)) {
      await sources.need(copy.toTable, copy.toColumn, standing.map((row) => row[copy.via]));
      done.add(copy.via);
    }
    for (const row of standing) takeCopy(sources, copy, row);
  }
}

/** One copy as the timetable's own save takes it, an empty link leaving nothing behind; whether it wrote. */
function takeCopy(sources: TimetableSources, copy: ColumnCopy, row: Row): boolean {
  if (emptyValue(row[copy.via])) {
    row[copy.column] = null;
    return true;
  }
  const from = sources.row(copy.toTable, copy.toColumn, row[copy.via]);
  if (from === null) return false;
  row[copy.column] = from[copy.from] ?? null;
  return true;
}

/** A row a timetable may still change: in its open state, and not started. */
export function isOpenRow(rule: Timetable, row: Row, now: Date): boolean {
  const start = readInstant(row[rule.time.start]);
  return String(row[rule.state.column]) === rule.state.open && start !== null && start.getTime() > now.getTime();
}

const dayIn = (row: Row, column: string | undefined): string | null => (column === undefined ? null : readDay(row[column]));

/** Whether a slot's place is closed on a day. */
export function isClosed(rule: Timetable, closures: readonly Row[], place: unknown, day: string): boolean {
  const spec = rule.closures;
  if (spec === undefined) return false;
  return closures.some((closure) => {
    if (spec.active !== undefined && !isYes(closure[spec.active])) return false;
    const from = dayIn(closure, spec.from);
    const to = dayIn(closure, spec.to);
    if (from === null || to === null || day < from || day > to) return false;
    const where = spec.place === undefined ? null : closure[spec.place];
    return emptyValue(where) || (!emptyValue(place) && String(where) === String(place));
  });
}

/** Whether a slot runs on a day at all, whatever is closed. */
function runsOn(rule: Timetable, slot: Row, day: string): boolean {
  if (rule.slots.active !== undefined && !isYes(slot[rule.slots.active])) return false;
  const from = dayIn(slot, rule.slots.from);
  const until = dayIn(slot, rule.slots.until);
  return (from === null || day >= from) && (until === null || day <= until);
}

/** The time a slot gives a day: a time the clocks skip is the hour after, one they pass twice the first; its length is real minutes. */
export function timeOn(rule: Timetable, slot: Row, day: string, zone: string): { start: Date; end: Date } | null {
  const clock = clockOf(slot[rule.slots.starts]);
  const minutes = Number(slot[rule.slots.minutes]);
  if (clock === null || !Number.isFinite(minutes) || minutes <= 0) return null;
  const start = wallOn(day, clock, zone);
  return start === null ? null : { start, end: new Date(start.getTime() + minutes * 60_000) };
}

/** Everything the timetable wants done, slot by slot; rows of no slot last. `only`: the slots asked about. */
export function planTimetable(target: TimetableTarget, facts: TimetableFacts, only?: (slot: Row) => boolean): TimetableStep[] {
  const { rule, table } = target;
  const steps: TimetableStep[] = [];
  const slotKey = target.view.table(rule.slots.table).primaryKey[0]!;
  const bySlot = new Map<string, Row[]>();
  for (const row of facts.rows) {
    const slot = row[rule.slots.link];
    if (emptyValue(slot) || dayIn(row, rule.slots.day) === null) continue;
    bySlot.set(String(slot), [...(bySlot.get(String(slot)) ?? []), row]);
  }
  const seen = new Set<Row>();
  const slots = [...facts.slots].sort((a, b) => compareKeys(String(a[slotKey] ?? ''), String(b[slotKey] ?? '')));
  for (const slot of slots) {
    const mine = emptyValue(slot[slotKey]) ? [] : (bySlot.get(String(slot[slotKey])) ?? []);
    for (const row of mine) seen.add(row);
    if (only === undefined || only(slot)) steps.push(...planSlot(target, facts, slot, mine));
  }
  // Rows made by hand (or of a slot that is gone): their own figures alone.
  if (only === undefined) {
    for (const row of facts.rows) {
      if (seen.has(row) || !isOpenRow(rule, row, facts.now)) continue;
      const refreshed = refreshOf(target, facts, row, row, null);
      if (Object.keys(refreshed).length > 0) steps.push(changeOf(table, null, row, dayIn(row, rule.slots.day) ?? '', {}, refreshed, Object.keys(refreshed), rule, false, []));
    }
  }
  return steps;
}

function planSlot(target: TimetableTarget, facts: TimetableFacts, slot: Row, mine: readonly Row[]): TimetableStep[] {
  const { rule, zone } = target;
  const { now, today } = facts;
  const steps: TimetableStep[] = [];
  const weeks = new Map<string, Row[]>();
  for (const row of mine) {
    const monday = mondayOf(dayIn(row, rule.slots.day)!);
    weeks.set(monday, [...(weeks.get(monday) ?? []), row]);
  }
  const last = dayPlus(today, facts.ahead * 7);
  const since = dayIn(slot, rule.slots.since);
  for (let monday = mondayOf(today); monday <= last; monday = dayPlus(monday, 7)) if (!weeks.has(monday)) weeks.set(monday, []);
  const refreshOnly = (row: Row) => {
    const refreshed = refreshOf(target, facts, row, row, slot);
    if (Object.keys(refreshed).length > 0) steps.push(changeOf(target.table, slot, row, dayIn(row, rule.slots.day)!, {}, refreshed, Object.keys(refreshed), rule, false, []));
  };
  for (const [monday, rows] of [...weeks].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const named = dayInWeek(monday, slot[rule.slots.weekday]);
    const day = named !== null && runsOn(rule, slot, named) && !isClosed(rule, facts.closures, rule.slots.place === undefined ? null : slot[rule.slots.place], named) ? named : null;
    const time = day === null ? null : timeOn(rule, slot, day, zone);
    // A slot whose time cannot be read wants nothing and takes nothing away.
    if (day !== null && time === null) {
      rows.filter((row) => isOpenRow(rule, row, now)).forEach(refreshOnly);
      continue;
    }
    if (rows.length === 0) {
      if (day === null || time === null || facts.ahead === 0 || day > last || (since !== null && day < since) || time.start.getTime() <= now.getTime()) continue;
      steps.push({ do: 'make', slot, day, start: time.start, end: time.end, values: madeValues(rule, slot, day, time) });
      continue;
    }
    // The week's own day is one row's: the one that stands for it, else the first that may move there.
    let claimed = rows.some((row) => dayIn(row, rule.slots.day) === day);
    for (const row of rows) {
      const stands = dayIn(row, rule.slots.day)!;
      if (!isOpenRow(rule, row, now)) continue;
      if (since !== null && stands < since) {
        refreshOnly(row);
        continue;
      }
      const wanted = day !== null && (stands === day || !claimed);
      if (wanted) claimed = true;
      if (!wanted) {
        if (!isHeld(rule, row)) steps.push({ do: 'remove', slot, row });
        else steps.push(...stays(target, facts, slot, row, 'held'));
        continue;
      }
      steps.push(...inStep(target, facts, slot, row, day!, time!));
    }
  }
  return steps;
}

/** The values a new row starts with: what the slot carries, its day and its time. */
function madeValues(rule: Timetable, slot: Row, day: string, time: { start: Date; end: Date }): Row {
  const values: Row = { [rule.slots.link]: undefined, [rule.slots.day]: day, [rule.time.start]: time.start.toISOString(), [rule.time.end]: time.end.toISOString() };
  for (const group of rule.carries ?? []) for (const pair of group.columns) values[pair.column] = slot[pair.from] ?? null;
  if (rule.person !== undefined) {
    values[rule.person.column] = slot[rule.person.from] ?? null;
    values[rule.person.usual] = slot[rule.person.from] ?? null;
  }
  return values;
}

/** A row left where it is, with its own figures still brought up to date. */
function stays(target: TimetableTarget, facts: TimetableFacts, slot: Row, row: Row, because: KeptBecause): TimetableStep[] {
  const refreshed = refreshOf(target, facts, row, row, null);
  const day = dayIn(row, target.rule.slots.day)!;
  const byHand = markedOn(target.rule, row);
  const kept: TimetableStep = { do: 'keep', slot, row, because, byHand };
  if (Object.keys(refreshed).length === 0) return [kept];
  return [kept, changeOf(target.table, slot, row, day, {}, refreshed, Object.keys(refreshed), target.rule, false, byHand)];
}

const markedOn = (rule: Timetable, row: Row): string[] => [rule.time.byHand, ...(rule.carries ?? []).map((group) => group.byHand)].filter((mark) => isYes(row[mark]));

/** A row the slot wants: what differs from the slot, group by group, and what differs from its rules. */
function inStep(target: TimetableTarget, facts: TimetableFacts, slot: Row, row: Row, day: string, time: { start: Date; end: Date }): TimetableStep[] {
  const { rule, table } = target;
  const stands = dayIn(row, rule.slots.day)!;
  const held = isHeld(rule, row);
  const byHand: string[] = [];
  const placed: Row = {};
  const rest: Row = {};
  const differs = (column: string, value: unknown) => !holdsSame(table, column, row[column], value);
  const placing = placingColumns(table);
  const put = (column: string, value: unknown) => {
    if (differs(column, value)) (placing.has(column) ? placed : rest)[column] = value instanceof Date ? value.toISOString() : (value ?? null);
  };

  const timeByHand = isYes(row[rule.time.byHand]);
  if (stands !== day) {
    // Another weekday: people booked the day they booked.
    if (held) return stays(target, facts, slot, row, 'held');
    if (timeByHand) byHand.push(rule.time.byHand);
    else if (time.start.getTime() <= facts.now.getTime()) return stays(target, facts, slot, row, 'past');
    else {
      placed[rule.slots.day] = day;
      put(rule.time.start, time.start);
      put(rule.time.end, time.end);
    }
  } else if (differs(rule.time.start, time.start) || differs(rule.time.end, time.end)) {
    if (timeByHand) byHand.push(rule.time.byHand);
    else if (time.start.getTime() <= facts.now.getTime()) return stays(target, facts, slot, row, 'past');
    else {
      put(rule.time.start, time.start);
      put(rule.time.end, time.end);
    }
  }
  let whileEmpty = placed[rule.slots.day] !== undefined;
  const heldBack: string[] = [];
  for (const group of rule.carries ?? []) {
    const moved = group.columns.filter((pair) => {
      // A number the slot leaves empty is the rules' to work out (below).
      if (emptyValue(slot[pair.from]) && target.runtime.worked.some((one) => one.kind === 'less' && one.column === pair.column)) return false;
      return differs(pair.column, slot[pair.from] ?? null);
    });
    if (moved.length === 0) continue;
    if (isYes(row[group.byHand])) byHand.push(group.byHand);
    else if (group.kept === true && held) heldBack.push(...moved.map((pair) => pair.column));
    else {
      if (group.kept === true) whileEmpty = true;
      for (const pair of moved) put(pair.column, slot[pair.from] ?? null);
    }
  }
  if (rule.person !== undefined) {
    const { column, usual, from } = rule.person;
    const who = slot[from] ?? null;
    // Taught as usual: by whoever usually does, or by nobody yet. Anybody else is a stand-in, and stays.
    const asUsual = emptyValue(row[usual]) ? emptyValue(row[column]) : holdsSame(table, column, row[column], row[usual]);
    if (asUsual) put(column, who);
    put(usual, who);
  }

  const next = { ...row, ...placed, ...rest };
  const refreshed = refreshOf(target, facts, next, row, slot);
  for (const [column, value] of Object.entries(refreshed)) rest[column] = value;
  const changes = Object.keys(placed).length + Object.keys(rest).length > 0;
  const out: TimetableStep[] = [];
  if (heldBack.length > 0) out.push({ do: 'keep', slot, row, because: 'held', byHand: [] });
  if (changes) out.push(changeOf(table, slot, row, day, placed, rest, Object.keys(refreshed), rule, whileEmpty, byHand));
  else if (byHand.length > 0 && heldBack.length === 0) out.push({ do: 'keep', slot, row, because: 'by-hand', byHand });
  return out;
}

/** The columns that place a row: its resources and its time, as its `occupies` rule names them. */
function placingColumns(table: ResolvedTable): ReadonlySet<string> {
  const rule = table.table.occupies;
  if (rule === undefined) return new Set();
  return new Set([...(typeof rule.resource === 'string' ? [rule.resource] : rule.resource), rule.start, rule.end, rule.minutes, rule.day, rule.until].filter((column): column is string => column !== undefined));
}

/** What a row's own figures should be, where they are not: worked-out columns, and the copies read again. */
export function refreshOf(target: TimetableTarget, facts: TimetableFacts, next: Row, row: Row, slot: Row | null): Row {
  const { rule, table, runtime } = target;
  const out: Row = {};
  // A row that is placed anew has its figures worked out by its own save (`fill.ts`), from what it then links to.
  const moves = [rule.time.start, ...runtime.vias].some((column) => !holdsSame(table, column, row[column], next[column]));
  if (!moves) {
    const worked = workedOut(runtime, next, facts.sources, target.zone, facts.now, row);
    for (const one of runtime.worked) {
      const value = worked.get(one.column) ?? null;
      if (one.kind === 'less') {
        // Somebody's own number, and a row no slot carries, are left; so is a group changed by hand.
        const group = (rule.carries ?? []).find((g) => g.columns.some((pair) => pair.column === one.column));
        const pair = group?.columns.find((p) => p.column === one.column);
        if (slot === null || group === undefined || pair === undefined || isYes(row[group.byHand]) || !emptyValue(slot[pair.from])) continue;
      }
      if (value === null && table.columns.get(one.column)?.nullable === false) continue;
      if (!holdsSame(table, one.column, row[one.column], value)) out[one.column] = value instanceof Date ? value.toISOString() : value;
    }
  }
  if (facts.copies.length > 0) {
    const standing = { ...row };
    let differs = false;
    for (const copy of facts.copies) {
      if (!takeCopy(facts.sources, copy, standing)) continue;
      if (!holdsSame(table, copy.column, row[copy.column], standing[copy.column])) differs = true;
    }
    // The save reads the copies itself: it is told the links to read them through, unchanged.
    // A link that changes in the same save is read anew anyway.
    if (differs) for (const via of rule.refresh ?? []) if (row[via] !== undefined && holdsSame(table, via, row[via], next[via])) out[via] = row[via];
  }
  return out;
}

function changeOf(table: ResolvedTable, slot: Row | null, row: Row, day: string, placed: Row, rest: Row, refreshed: string[], rule: Timetable, whileEmpty: boolean, byHand: string[]): TimetableStep {
  const next = { ...row, ...placed };
  return { do: 'change', slot, row, day, placed, rest, refreshed, start: readInstant(next[rule.time.start]), end: readInstant(next[rule.time.end]), whileEmpty, byHand };
}

export { heldCount };
