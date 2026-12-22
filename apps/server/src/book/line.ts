// SPDX-License-Identifier: MIT
/**
 * THE WAITING LIST AS IT STANDS (`book.list`): its rows, their order, the
 * offers that are open, and the moments its rules turn on. Read by the judge's
 * facts, the page and the pass that moves it on (`list.ts`) alike; nothing
 * here writes.
 */
import type { Book } from '@adminium/manifest';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { Reads } from '../crud/capacity/count.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { quietAt, quietHours, toldAt, type QuietHours } from '../crud/quiet-hours.js';
import { booleanOf } from '../crud/write-values.js';
import { rowsOf } from '../public-api/enrol.js';
import { blockOf, DAY_MS } from './calendar.js';
import type { BookAt } from './facts.js';

type Db = Kysely<SourceDatabase>;
export type ListRule = NonNullable<Book['list']>;

export interface Line {
  rule: ListRule;
  table: ResolvedTable;
  key: string;
}

/** The bookings' waiting list, its table found; null when the rule has none. */
export function lineOf(at: BookAt): Line | null {
  const rule = at.rule.list;
  if (rule === undefined) return null;
  const table = at.view.linkTable(rule.table);
  return table === null || table.primaryKey.length !== 1 ? null : { rule, table, key: table.primaryKey[0]! };
}

const MINUTE = 60_000;
const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;

/** What the business set: how long an offer stands, how many places one person waits for, the lapses, the quiet hours. */
export interface LineSettings {
  claim: number;
  most: number;
  lapse: { most: number; days: number; block: number };
  quiet: QuietHours | null;
  /** How long before the class somebody moved up can still say no. */
  back: number;
}

export async function lineSettings(line: Line, db: Db): Promise<LineSettings> {
  const { rule } = line;
  const reads = new Reads(db);
  const number = async (value: Parameters<Reads['number']>[0], or: number) => Math.max(0, (await reads.number(value)) ?? or);
  return {
    claim: (await number(rule.minutes, 0)) * MINUTE,
    most: await number(rule.most, 0),
    lapse: { most: await number(rule.lapse.most, 0), days: await number(rule.lapse.days, 0), block: await number(rule.lapse.back, 0) },
    quiet: await quietHours(rule.quiet, (source) => reads.setting(source)),
    back: (await number(rule.promoted.minutes, 0)) * MINUTE,
  };
}

/** A class's moments, for its list. */
export interface LineTimes {
  startsAt: number;
  /** When the list closes. */
  cutoff: number;
  /** Until when somebody moved up can give the place back for nothing. */
  freeUntil: number;
}

export function lineTimes(at: BookAt, line: Line, session: Row, settings: Pick<LineSettings, 'back'>): LineTimes {
  const rule = at.rule.session;
  const startsAt = ms(session[rule.starts]) ?? 0;
  const cancelUntil = (rule.cancelUntil === undefined ? null : ms(session[rule.cancelUntil])) ?? startsAt;
  const cutoff = (line.rule.cutoff === undefined ? null : ms(session[line.rule.cutoff])) ?? startsAt;
  return { startsAt, cutoff: Math.min(cutoff, startsAt), freeUntil: Math.min(startsAt, Math.max(cancelUntil, startsAt - settings.back)) };
}

/** Whether a class has a list at all. */
export const lineOn = (line: Line, session: Row): boolean => line.rule.on === undefined || booleanOf(session[line.rule.on]) === true;

/**
 * Whether the list may book somebody now: they can be told, and still say no
 * for as long as an offer stands. At night that is a class later in the day.
 */
export const movesNow = (times: LineTimes, settings: LineSettings, now: number, zone: string): boolean =>
  now < times.cutoff && toldAt(now, settings.quiet, zone) + settings.claim <= times.freeUntil;

/** Whether a place may be offered now: not at night, not into the night, and for as long as an offer stands before the list closes. */
export const offersNow = (times: LineTimes, settings: LineSettings, now: number, zone: string): boolean => {
  const until = now + settings.claim;
  return settings.claim > 0 && until <= times.cutoff && until <= times.freeUntil && quietAt(now, settings.quiet, zone) === null && quietAt(until - 1, settings.quiet, zone) === null;
};

/**
 * The last moment at which a place that frees still goes to the list: its
 * closing, or — where nobody could be told in time any more — the evening
 * before. What a person is told while they wait.
 */
export function movesUntil(times: LineTimes, settings: LineSettings, zone: string): number {
  const last = Math.min(times.cutoff, times.freeUntil - settings.claim);
  const night = quietAt(last, settings.quiet, zone);
  return night === null || night.to + settings.claim <= times.freeUntil ? last : Math.min(last, night.from);
}

/** The rows of a class's list that wait or were offered a place, the first in line first. */
export async function lineRows(at: BookAt, line: Line, db: Db, session: string, settings: LineSettings, now: number): Promise<Row[]> {
  const { rule } = line;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const rows = await rowsOf(store, line.table, [{ column: rule.session, op: 'eq', value: session as never }, { column: rule.state.column, op: 'in', value: [rule.state.waiting, rule.state.offered] as never }], 500);
  if (rows.length === 0) return [];
  const last = await lastInLine(at, line, db, rows.map((row) => String(row[rule.person])), settings, now);
  const rank = (row: Row): [number, number, number] => [last.has(String(row[rule.person])) ? 1 : 0, rule.priority === undefined ? 0 : -(Number(row[rule.priority]) || 0), ms(row[rule.joined]) ?? 0];
  return rows
    .map((row, index) => ({ row, rank: rank(row), index }))
    .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2] || a.index - b.index)
    .map((one) => one.row);
}

/** Of some people, who let so many offers go by that they are last on every list for a while. */
async function lastInLine(at: BookAt, line: Line, db: Db, people: readonly string[], settings: LineSettings, now: number): Promise<Set<string>> {
  const { rule } = line;
  const { lapse } = settings;
  if (lapse.most < 1 || lapse.block < 1 || people.length === 0) return new Set();
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const rows = await rowsOf(store, line.table, [{ column: rule.person, op: 'in', value: [...new Set(people)] as never }, { column: rule.lapsed, op: 'not_null' }], 2000);
  const byPerson = new Map<string, { key: string; at: number }[]>();
  for (const row of rows) {
    const when = ms(row[rule.lapsed]);
    if (when === null || when < now - (lapse.days + lapse.block) * DAY_MS) continue;
    const person = String(row[rule.person]);
    byPerson.set(person, [...(byPerson.get(person) ?? []), { key: String(row[line.key]), at: when }]);
  }
  return new Set([...byPerson].filter(([, lapses]) => (blockOf(lapses, lapse)?.until ?? 0) > now).map(([person]) => person));
}

/** Whether somebody ahead of a person waits for the class and was not asked yet, at a time the list may move. */
export async function waitedFor(at: BookAt, db: Db, session: Row, person: string, now: number): Promise<boolean> {
  const line = lineOf(at);
  if (line === null || !lineOn(line, session)) return false;
  const settings = await lineSettings(line, db);
  if (!movesNow(lineTimes(at, line, session, settings), settings, now, at.zone)) return false;
  for (const row of await lineRows(at, line, db, String(session[at.sessions.key]), settings, now)) {
    if (String(row[line.rule.person]) === person) return false;
    if (String(row[line.rule.state.column]) === line.rule.state.waiting && ms(row[line.rule.passed.at]) === null) return true;
  }
  return false;
}

/** An offer nobody has answered yet: a place kept for its person. One with a booking behind it is counted as that booking. */
export interface OpenOffer {
  key: string;
  person: string;
  until: number;
  spot: string | null;
}

export async function openOffers(at: BookAt, line: Line, db: Db, session: string, taken: ReadonlySet<string>, now: number): Promise<OpenOffer[]> {
  const { rule } = line;
  const rows = await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, line.table, [{ column: rule.session, op: 'eq', value: session as never }, { column: rule.state.column, op: 'eq', value: rule.state.offered as never }], 500);
  return rows.flatMap((row) => {
    const until = ms(row[rule.until]);
    const booking = text(row[rule.booking]);
    return until === null || until <= now || (booking !== null && taken.has(booking)) ? [] : [{ key: String(row[line.key]), person: String(row[rule.person]), until, spot: rule.spot === undefined ? null : text(row[rule.spot]) }];
  });
}
