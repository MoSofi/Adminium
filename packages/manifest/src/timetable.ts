// SPDX-License-Identifier: MIT
/**
 * `table.timetable` — DATED ROWS MADE FROM A WEEKLY TIMETABLE: the classes of
 * a studio, the lessons of a course. The word sits on the table of dated
 * rows and names everything else.
 *
 * ```json
 * "timetable": {
 *   "slots": { "table": "weekly", "link": "slot_id", "day": "slot_on", "weekday": "weekday", "starts": "starts",
 *              "minutes": "minutes", "from": "from_on", "until": "until_on", "active": "active", "place": "location_id" },
 *   "time": { "start": "starts_at", "end": "ends_at", "byHand": "time_by_hand" },
 *   "carries": [{ "byHand": "room_by_hand", "columns": [{ "column": "room_id", "from": "room_id" }] }],
 *   "person": { "column": "teacher_id", "from": "teacher_id", "usual": "usual_teacher_id" },
 *   "ahead": { "table": "settings", "column": "weeks_ahead" },
 *   "state": { "column": "state", "open": "planned", "cancelled": "cancelled" },
 *   "held": ["booked"], "place": "location_id",
 *   "closures": { "table": "closures", "from": "from_on", "to": "to_on", "place": "location_id" },
 *   "refusals": { "table": "not_made", "link": "slot_id", "day": "slot_on", "reason": "reason",
 *                 "reasons": [{ "resource": "teacher_id", "value": "teacher" }], "other": "other" }
 * }
 * ```
 *
 * Adminium makes one row a slot a week, so many weeks ahead, on the venue's
 * clock; keeps the rows to come in step with their slot; leaves alone what
 * was changed by hand, one mark a group of columns; and writes down each row
 * it could not make. `rules` are columns worked out on every row — when
 * booking opens, until when a cancel is free — from the row's own start and
 * the settings nearest to it: `levels`, most specific first, the first one
 * that is filled in.
 *
 * Every table the word names sits under a key called `table`, and nothing is
 * keyed by a column's name, so the installer maps each to the real table.
 */
import { z } from 'zod';

import { BOOKING_WEEKDAYS } from './booking.js';
import { occupiedColumns } from './occupies.js';
import { refSchema, settingRefSchema, valueFits, type ColumnShape, type ReferenceIssue, type TableIndex, type TableShape } from './refs.js';

/** The most weeks rows are made ahead. */
export const TIMETABLE_WEEKS_MAX = 52;

/** Where a rule reads its number: a column of a row this one links to, or of the settings row. */
const levelSchema = z.union([z.object({ via: refSchema, column: refSchema }).strict(), settingRefSchema]);
/** Most specific first; the first level that is filled in is the one that counts. */
const levelsSchema = z.array(levelSchema).min(1).max(4);
export type TimetableLevel = z.infer<typeof levelSchema>;

const ruleSchema = z.union([
  /** A moment so many hours before the start (or before another worked-out moment). `neverEarlier`: it does not move earlier on a row somebody is in, unless the row itself moves. */
  z.object({ column: refSchema, hoursBefore: levelsSchema, of: refSchema.optional(), neverEarlier: z.literal(true).optional() }).strict(),
  /**
   * When booking opens: so many `days` ahead at the row's own time of day; or, while the setting `weekly.when` says so and
   * no linked row has days of its own, at one moment for a whole week — the `weekday` and `time` in the week before it.
   */
  z
    .object({
      column: refSchema,
      opens: z.object({ days: levelsSchema, weekly: z.object({ when: settingRefSchema, is: z.string().min(1).max(60), weekday: settingRefSchema, time: settingRefSchema }).strict().optional() }).strict(),
    })
    .strict(),
  /** The value of the first level that is filled in. */
  z.object({ column: refSchema, takes: levelsSchema }).strict(),
  /** A number of the row less so many (the places kept for the desk), never under none. A number somebody gave the row stands. */
  z.object({ column: refSchema, less: levelsSchema, of: refSchema }).strict(),
]);
export type TimetableColumnRule = z.infer<typeof ruleSchema>;

export const timetableSchema = z
  .object({
    /** The weekly slots, this table's link to one, and the column that keeps the day of the slot a row stands for. */
    slots: z
      .object({
        table: refSchema,
        link: refSchema,
        day: refSchema,
        weekday: refSchema,
        starts: refSchema,
        minutes: refSchema,
        /** The first and the last day it runs; an empty one is no bound. */
        from: refSchema.optional(),
        until: refSchema.optional(),
        active: refSchema.optional(),
        /** A change of the slot holds from this day: rows of earlier days are left as they are. */
        since: refSchema.optional(),
        place: refSchema.optional(),
      })
      .strict(),
    time: z.object({ start: refSchema, end: refSchema, byHand: refSchema }).strict(),
    /** What a slot gives its rows, in groups: each group is left alone once its mark is set. `kept`: also while somebody is in the row. */
    carries: z
      .array(z.object({ byHand: refSchema, columns: z.array(z.object({ column: refSchema, from: refSchema }).strict()).min(1).max(8), kept: z.literal(true).optional() }).strict())
      .max(8)
      .optional(),
    /** Who is there, and who usually is: a stand-in is no change by hand, and stays when the slot changes. */
    person: z.object({ column: refSchema, from: refSchema, usual: refSchema }).strict().optional(),
    /** How many weeks ahead rows are made. */
    ahead: z.union([z.number().int().min(1).max(TIMETABLE_WEEKS_MAX), settingRefSchema]),
    state: z.object({ column: refSchema, open: z.string().min(1), cancelled: z.string().min(1) }).strict(),
    /** Counts of the row (booked, waiting): somebody is in it while one of them is above none. */
    held: z.array(refSchema).min(1).max(4),
    /** The row's place, compared with a closure's. */
    place: refSchema.optional(),
    closures: z.object({ table: refSchema, from: refSchema, to: refSchema, active: refSchema.optional(), place: refSchema.optional() }).strict().optional(),
    /** Where a row that could not be made (or moved) is written down, once a slot and day. */
    refusals: z
      .object({
        table: refSchema,
        link: refSchema,
        day: refSchema,
        reason: refSchema,
        /** The reason for each resource the rows take (`occupies`), and for anything else. */
        reasons: z.array(z.object({ resource: refSchema, value: z.string().min(1) }).strict()).max(2),
        other: z.string().min(1),
        detail: refSchema.optional(),
        seen: refSchema.optional(),
      })
      .strict(),
    /** Links whose copies are read again on every row to come, and the copies through what those fill (a teacher's pay rule, and its figures). */
    refresh: z.array(refSchema).min(1).max(4).optional(),
    rules: z.array(ruleSchema).min(1).max(16).optional(),
  })
  .strict();
export type Timetable = z.infer<typeof timetableSchema>;

/** The columns Adminium alone writes on a timetable's rows: every worked-out one but a number somebody may give the row. */
export const timetableDecidedColumns = (rule: { rules?: readonly { column: string }[] | undefined }): string[] => (rule.rules ?? []).filter((one) => !('less' in one)).map((one) => one.column);

interface TimetableColumn extends ColumnShape {
  rules?: unknown;
}
interface TimetableTable extends TableShape<TimetableColumn> {
  unique?: readonly (readonly string[])[] | undefined;
  occupies?: { resource: string | readonly string[] } | undefined;
}

const INTS = ['int', 'bigint'];
const MOMENT = ['timestamptz'];

/** Everything in a table's timetable that names something the manifest does not declare, or a column of the wrong kind. */
export function timetableIssues(table: TimetableTable, rule: Timetable, index: TableIndex, kind: string, oneRow: (ref: string) => boolean, at: (...rest: (string | number)[]) => (string | number)[]): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const here = (...rest: (string | number)[]) => at('timetable', ...rest);
  if (kind === 'add-on') return [{ path: here(), message: 'a timetable makes an app\'s own rows: an add-on\'s table has none' }];
  const say = (path: (string | number)[], message: string) => void out.push({ path: here(...path), message });
  const want = (tableRef: string, column: string | undefined, types: readonly string[] | null, path: (string | number)[], what: string): TimetableColumn | undefined => {
    if (column === undefined || index.table(tableRef) === undefined) return undefined;
    const found = index.column(tableRef, column) as TimetableColumn | undefined;
    if (found === undefined) say(path, `"${tableRef}" has no column "${column}"`);
    else if (types !== null && !types.includes(found.type)) say(path, `"${tableRef}.${column}" must be ${what}`);
    else return found;
    return undefined;
  };
  const known = (ref: string, path: (string | number)[]): boolean => {
    if (index.table(ref) !== undefined) return true;
    say(path, `"${ref}" is not a table of this app`);
    return false;
  };
  const setting = (ref: { table: string; column: string }, types: readonly string[], path: (string | number)[], what: string): TimetableColumn | undefined => {
    if (!known(ref.table, [...path, 'table'])) return undefined;
    if (!oneRow(ref.table)) say([...path, 'table'], `"${ref.table}" may hold more than one row, so it cannot hold a setting`);
    return want(ref.table, ref.column, types, [...path, 'column'], what);
  };
  const weekdays = (column: TimetableColumn | undefined, path: (string | number)[], name: string) => {
    if (column !== undefined && (column.enum ?? []).join(',') !== BOOKING_WEEKDAYS.join(',')) say(path, `"${name}" must be an enum of ${BOOKING_WEEKDAYS.join(', ')}`);
  };
  const own = (column: string | undefined, types: readonly string[] | null, path: (string | number)[], what = '') => want(table.ref, column, types, path, what);
  /** A set of two columns no two rows share: what keeps two servers from making one row twice. */
  const together = (ref: string, a: string, b: string, path: (string | number)[]) => {
    const sets = (index.table(ref) as TimetableTable | undefined)?.unique ?? [];
    if (!sets.some((set) => set.length === 2 && set.includes(a) && set.includes(b))) say(path, `"${ref}" needs a unique set of "${a}" and "${b}": one row a slot and day`);
  };
  const same = (mine: TimetableColumn | undefined, theirs: TimetableColumn | undefined, path: (string | number)[], names: string) => {
    if (mine === undefined || theirs === undefined) return;
    if (mine.type !== theirs.type || (mine.type === 'fk' && mine.references !== theirs.references)) say(path, `${names} do not hold the same thing`);
  };

  // ── the slots ──
  const slots = rule.slots;
  if (known(slots.table, ['slots', 'table'])) {
    if (slots.table === table.ref) say(['slots', 'table'], 'the weekly slots are kept in a table of their own');
    weekdays(want(slots.table, slots.weekday, ['enum'], ['slots', 'weekday'], `an enum of ${BOOKING_WEEKDAYS.join(', ')}`), ['slots', 'weekday'], `${slots.table}.${slots.weekday}`);
    want(slots.table, slots.starts, ['text'], ['slots', 'starts'], 'a text column holding HH:MM');
    want(slots.table, slots.minutes, INTS, ['slots', 'minutes'], 'an int');
    for (const key of ['from', 'until', 'since'] as const) want(slots.table, slots[key], ['date'], ['slots', key], 'a date');
    want(slots.table, slots.active, ['bool'], ['slots', 'active'], 'a bool');
    const link = own(slots.link, ['fk'], ['slots', 'link'], `a link to "${slots.table}"`);
    if (link !== undefined && link.references !== slots.table) say(['slots', 'link'], `"${table.ref}.${slots.link}" must be a link to "${slots.table}"`);
    if (link !== undefined && link.nullable !== true) say(['slots', 'link'], `"${table.ref}.${slots.link}" is empty on a row made by hand: it is nullable`);
    const day = own(slots.day, ['date'], ['slots', 'day'], 'a date');
    if (day !== undefined && day.nullable !== true) say(['slots', 'day'], `"${table.ref}.${slots.day}" is empty on a row made by hand: it is nullable`);
    together(table.ref, slots.link, slots.day, ['slots', 'day']);
  }

  // ── the row ──
  own(rule.time.start, MOMENT, ['time', 'start'], 'a timestamptz');
  own(rule.time.end, MOMENT, ['time', 'end'], 'a timestamptz');
  own(rule.time.byHand, ['bool'], ['time', 'byHand'], 'a bool');
  const marks = new Set([rule.time.byHand]);
  const carried = new Set([rule.time.start, rule.time.end, slots.link, slots.day]);
  (rule.carries ?? []).forEach((group, g) => {
    own(group.byHand, ['bool'], ['carries', g, 'byHand'], 'a bool');
    if (marks.has(group.byHand)) say(['carries', g, 'byHand'], `"${group.byHand}" is the mark of another group: each has its own`);
    marks.add(group.byHand);
    group.columns.forEach((pair, p) => {
      const mine = own(pair.column, null, ['carries', g, 'columns', p, 'column']);
      const theirs = want(slots.table, pair.from, null, ['carries', g, 'columns', p, 'from'], '');
      same(mine, theirs, ['carries', g, 'columns', p], `"${table.ref}.${pair.column}" and "${slots.table}.${pair.from}"`);
      if (carried.has(pair.column)) say(['carries', g, 'columns', p, 'column'], `"${pair.column}" is given twice`);
      carried.add(pair.column);
    });
  });
  if (rule.person !== undefined) {
    const mine = own(rule.person.column, null, ['person', 'column']);
    const usual = own(rule.person.usual, null, ['person', 'usual']);
    const theirs = want(slots.table, rule.person.from, null, ['person', 'from'], '');
    same(mine, theirs, ['person', 'from'], `"${table.ref}.${rule.person.column}" and "${slots.table}.${rule.person.from}"`);
    same(mine, usual, ['person', 'usual'], `"${table.ref}.${rule.person.column}" and "${table.ref}.${rule.person.usual}"`);
    if (usual !== undefined && usual.nullable !== true) say(['person', 'usual'], `"${table.ref}.${rule.person.usual}" is empty where nobody is usual: it is nullable`);
    if (carried.has(rule.person.column)) say(['person', 'column'], `"${rule.person.column}" is given twice`);
    carried.add(rule.person.column);
  }
  if (typeof rule.ahead !== 'number') setting(rule.ahead, INTS, ['ahead'], 'an int');
  const state = own(rule.state.column, ['enum'], ['state', 'column'], 'an enum');
  for (const key of ['open', 'cancelled'] as const) {
    if (state !== undefined && !valueFits(state, rule.state[key])) say(['state', key], `"${rule.state[key]}" is not a value of "${table.ref}.${rule.state.column}"`);
  }
  rule.held.forEach((column, h) => own(column, INTS, ['held', h], 'an int'));

  // ── the closures and the refusals ──
  const place = own(rule.place, null, ['place']);
  if (rule.closures !== undefined && known(rule.closures.table, ['closures', 'table'])) {
    want(rule.closures.table, rule.closures.from, ['date'], ['closures', 'from'], 'a date');
    want(rule.closures.table, rule.closures.to, ['date'], ['closures', 'to'], 'a date');
    want(rule.closures.table, rule.closures.active, ['bool'], ['closures', 'active'], 'a bool');
    if (rule.closures.place !== undefined) {
      const theirs = want(rule.closures.table, rule.closures.place, null, ['closures', 'place'], '');
      if (rule.place === undefined || slots.place === undefined) say(['closures', 'place'], 'a closure of one place asks where a row and a slot are: name `place` and `slots.place`');
      same(place, theirs, ['closures', 'place'], `"${table.ref}.${rule.place ?? ''}" and "${rule.closures.table}.${rule.closures.place}"`);
      same(place, want(slots.table, slots.place, null, ['slots', 'place'], ''), ['slots', 'place'], `"${table.ref}.${rule.place ?? ''}" and "${slots.table}.${slots.place ?? ''}"`);
    }
  }
  const refusals = rule.refusals;
  if (known(refusals.table, ['refusals', 'table'])) {
    const link = want(refusals.table, refusals.link, ['fk'], ['refusals', 'link'], `a link to "${slots.table}"`);
    if (link !== undefined && link.references !== slots.table) say(['refusals', 'link'], `"${refusals.table}.${refusals.link}" must be a link to "${slots.table}"`);
    want(refusals.table, refusals.day, ['date'], ['refusals', 'day'], 'a date');
    together(refusals.table, refusals.link, refusals.day, ['refusals', 'day']);
    const reason = want(refusals.table, refusals.reason, ['enum'], ['refusals', 'reason'], 'an enum');
    if (reason !== undefined) {
      refusals.reasons.forEach((one, r) => {
        if (!valueFits(reason, one.value)) say(['refusals', 'reasons', r, 'value'], `"${one.value}" is not a value of "${refusals.table}.${refusals.reason}"`);
      });
      if (!valueFits(reason, refusals.other)) say(['refusals', 'other'], `"${refusals.other}" is not a value of "${refusals.table}.${refusals.reason}"`);
    }
    want(refusals.table, refusals.detail, ['text'], ['refusals', 'detail'], 'a text');
    want(refusals.table, refusals.seen, ['bool'], ['refusals', 'seen'], 'a bool');
    const taken = table.occupies === undefined ? [] : occupiedColumns(table.occupies);
    refusals.reasons.forEach((one, r) => {
      if (!taken.includes(one.resource)) say(['refusals', 'reasons', r, 'resource'], `"${one.resource}" is not something a row of "${table.ref}" takes (occupies)`);
    });
    for (const resource of taken) if (!refusals.reasons.some((one) => one.resource === resource)) say(['refusals', 'reasons'], `a row of "${table.ref}" takes "${resource}": say the reason written down when it is taken`);
  }

  // ── what is worked out ──
  (rule.refresh ?? []).forEach((column, r) => own(column, ['fk'], ['refresh', r], 'a link'));
  const worked = new Set<string>();
  const levels = (list: readonly TimetableLevel[], types: readonly string[] | null, path: (string | number)[], what: string, like?: TimetableColumn) =>
    list.forEach((level, l) => {
      let found: TimetableColumn | undefined;
      if ('table' in level) found = setting(level, types ?? ['int', 'bigint', 'bool', 'text', 'money', 'decimal', 'enum', 'fk'], [...path, l], what);
      else {
        const link = own(level.via, ['fk'], [...path, l, 'via'], 'a link');
        if (link?.references !== undefined) found = want(link.references, level.column, types, [...path, l, 'column'], what);
      }
      if (like !== undefined && found !== undefined && found.type !== like.type) say([...path, l, 'column'], `"${found.ref}" does not hold what "${table.ref}.${like.ref}" holds`);
    });
  (rule.rules ?? []).forEach((one, r) => {
    const path = ['rules', r];
    const moment = 'hoursBefore' in one || 'opens' in one;
    const column = own(one.column, moment ? MOMENT : 'less' in one ? INTS : null, [...path, 'column'], moment ? 'a timestamptz' : 'an int');
    if (moment && column !== undefined && column.nullable !== true) say([...path, 'column'], `"${table.ref}.${one.column}" is empty while nothing says when: it is nullable`);
    if (worked.has(one.column)) say([...path, 'column'], `"${one.column}" is worked out twice`);
    if (!('less' in one) && carried.has(one.column)) say([...path, 'column'], `"${one.column}" comes from the slot: it is not worked out too`);
    if (column?.rules !== undefined && column.rules !== null && Object.keys(column.rules).some((key) => ['formula', 'copy', 'stamp', 'rollup', 'band', 'balance', 'code', 'sequence'].includes(key))) say([...path, 'column'], `"${table.ref}.${one.column}" has a rule of its own that writes it`);
    if ('hoursBefore' in one) {
      if (one.of !== undefined && !worked.has(one.of)) say([...path, 'of'], `"${one.of}" is not a moment worked out before this one`);
      levels(one.hoursBefore, INTS, [...path, 'hoursBefore'], 'an int');
    } else if ('opens' in one) {
      levels(one.opens.days, INTS, [...path, 'opens', 'days'], 'an int');
      const weekly = one.opens.weekly;
      if (weekly !== undefined) {
        const when = setting(weekly.when, ['enum'], [...path, 'opens', 'weekly', 'when'], 'an enum');
        if (when !== undefined && !valueFits(when, weekly.is)) say([...path, 'opens', 'weekly', 'is'], `"${weekly.is}" is not a value of "${weekly.when.table}.${weekly.when.column}"`);
        weekdays(setting(weekly.weekday, ['enum'], [...path, 'opens', 'weekly', 'weekday'], `an enum of ${BOOKING_WEEKDAYS.join(', ')}`), [...path, 'opens', 'weekly', 'weekday'], `${weekly.weekday.table}.${weekly.weekday.column}`);
        setting(weekly.time, ['text'], [...path, 'opens', 'weekly', 'time'], 'a text column holding HH:MM');
      }
    } else if ('takes' in one) levels(one.takes, null, [...path, 'takes'], '', column);
    else {
      own(one.of, INTS, [...path, 'of'], 'an int');
      levels(one.less, INTS, [...path, 'less'], 'an int');
    }
    worked.add(one.column);
  });
  return out;
}
