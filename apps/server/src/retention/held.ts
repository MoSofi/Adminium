// SPDX-License-Identifier: MIT
/**
 * WHAT HOLDS A PERSON, and since when nothing does (`health.kept.by`,
 * `recordClasses.keep.while`; `held-by.ts` in the manifest): read from the
 * app's own rows each time it is asked. No day is written on the person, so a
 * membership taken up again holds from that moment, and nothing says to
 * somebody who reads the person that a clock is running.
 *
 * Days are the business's calendar's, not this server's.
 */
import type { HeldBy } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { localDate } from '../payments/record.js';
import { dayOf } from '../public-api/minors.js';

type Db = Kysely<SourceDatabase>;

export interface HeldClock {
  now: number;
  /** The business's own. */
  timezone: string;
}

/** The sources, with the app's tables as this database has them. */
export interface Holds {
  by: readonly HeldBy[];
  /** A table of the app, by its ref; null when it is not here. */
  table: (ref: string) => ResolvedTable | null;
  /** The table a link of one of them points at; null when it links nowhere. */
  linked: (table: ResolvedTable, column: string) => ResolvedTable | null;
}

export type Held = { held: true } | { held: false; ended: string | null; /** Something held them and says no day it ended. */ undated: boolean } | { held: 'unreadable'; source: string };

const msOf = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;

/** A day (`YYYY-MM-DD`) so many days on. */
export const dayAfter = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** A stored day, or the day of a stored moment on the business's calendar; null when empty. */
function dayIn(value: unknown, timezone: string, table: ResolvedTable, column: string): string | null {
  if (table.columns.get(column)?.logicalType === 'date') return dayOf(value);
  const at = msOf(value);
  return at === null ? null : localDate(at, timezone);
}

/** Moments of rows that others link to, read together: by the link's value as it was given. */
type Linked = ReadonlyMap<string, unknown>;

/** The day so many days on from a moment of the row, or of the row it links to; null while there is no such moment (an order not paid yet). */
async function countedDay(db: Db, holds: Holds, table: ResolvedTable, rule: { via?: string | undefined; from: string; days: string | number }, row: Row, linked: Linked, clock: HeldClock): Promise<string | null> {
  let from: string | null;
  if (rule.via === undefined) from = dayIn(row[rule.from], clock.timezone, table, rule.from);
  else {
    const target = holds.linked(table, rule.via);
    const key = row[rule.via];
    if (target === null || key === null || key === undefined) return null;
    // Two spellings of a key may be one to the database: it is asked by itself then.
    const at = linked.has(String(key)) ? linked.get(String(key)) : ((await momentsOf(db, target, rule.from, [key])).at(0)?.at as unknown);
    from = dayIn(at, clock.timezone, target, rule.from);
  }
  const days = typeof rule.days === 'number' ? rule.days : Number(row[rule.days]);
  return from === null || !Number.isInteger(days) || (typeof rule.days === 'string' && (row[rule.days] === null || row[rule.days] === undefined)) ? null : dayAfter(from, days);
}

const momentsOf = async (db: Db, target: ResolvedTable, column: string, keys: readonly unknown[]): Promise<{ key: unknown; at: unknown }[]> =>
  (await db
    .selectFrom(target.id as never)
    .select([sql.ref(target.primaryKey[0]!).as('key'), sql.ref(column).as('at')] as never)
    .where(sql.ref(target.primaryKey[0]!), 'in', keys as never)
    .execute()) as { key: unknown; at: unknown }[];

/** So many people, or linked rows, one statement asks about. */
const TOGETHER = 200;

/**
 * Whether one of these holds the person now, and if not, the day the last of
 * them ended: null when none ever did, or none says when. `unreadable` where a
 * source is not here as it was written: whoever asks deletes nothing on it.
 */
export const personHeld = async (db: Db, holds: Holds, person: unknown, clock: HeldClock): Promise<Held> => (await askOf(db, holds, [person], clock))!.get(String(person))!;

/** The same of many people, by their key. */
export async function peopleHeld(db: Db, holds: Holds, people: readonly unknown[], clock: HeldClock): Promise<Map<string, Held>> {
  const asked = new Map(people.map((person) => [String(person), person]));
  const keys = [...asked.keys()];
  // Whose a row is, is told by its key as it is written there. Where two spellings could be one person to the database, each is asked about alone.
  const plain = keys.every((key) => /^[\w-]+$/.test(key)) && new Set(keys.map(folded)).size === keys.length;
  const out = new Map<string, Held>();
  for (let at = 0; at < keys.length; at += TOGETHER) {
    const some = keys.slice(at, at + TOGETHER);
    const held = plain ? await askOf(db, holds, some.map((key) => asked.get(key)), clock) : null;
    for (const key of some) out.set(key, held?.get(key) ?? (await personHeld(db, holds, asked.get(key), clock)));
  }
  return out;
}
const folded = (key: string): string => key.toLowerCase();

/** All of these people in one go; null when a row names one of several in a way that does not say which. */
async function askOf(db: Db, holds: Holds, people: readonly unknown[], clock: HeldClock): Promise<Map<string, Held> | null> {
  const today = localDate(clock.now, clock.timezone);
  const found = new Map(people.map((person) => [folded(String(person)), { key: String(person), held: false, last: null as string | null, undated: false }]));
  const only = people.length === 1 ? [...found.values()][0]! : null;
  const answer = (unreadable?: string): Map<string, Held> =>
    new Map([...found.values()].map((one): [string, Held] => [one.key, one.held ? { held: true } : unreadable !== undefined ? { held: 'unreadable', source: unreadable } : { held: false, ended: one.last, undated: one.undated }]));
  for (const source of holds.by) {
    const left = people.filter((person) => !found.get(folded(String(person)))!.held);
    if (left.length === 0) break;
    const table = holds.table(source.table);
    if (table === null || !table.columns.has(source.person)) return answer(source.table);
    const counted = typeof source.until === 'object' ? source.until : undefined;
    const columns = [...new Set([source.open?.column, source.ended, typeof source.until === 'string' ? source.until : undefined, counted?.via ?? counted?.from, typeof counted?.days === 'string' ? counted.days : undefined])].filter((name): name is string => name !== undefined);
    if (columns.some((name) => !table.columns.has(name))) return answer(source.table);
    const target = counted?.via === undefined ? null : holds.linked(table, counted.via);
    if (counted?.via !== undefined && target?.columns.has(counted.from) !== true) return answer(source.table);
    const rows = (await db
      .selectFrom(table.id as never)
      .select([...new Set([...columns, source.person])].map((name) => sql.ref(name).as(name)) as never)
      .where(sql.ref(source.person), 'in', left as never)
      .execute()) as Row[];
    const linked = new Map<string, unknown>();
    if (target !== null) {
      const keys = [...new Map(rows.map((row) => row[counted!.via!]).filter((key) => key !== null && key !== undefined).map((key) => [String(key), key])).values()];
      for (let at = 0; at < keys.length; at += TOGETHER) for (const one of await momentsOf(db, target, counted!.from, keys.slice(at, at + TOGETHER))) linked.set(String(one.key), one.at);
    }
    for (const row of rows) {
      const whose = only ?? found.get(folded(String(row[source.person])));
      if (whose === undefined) return null;
      if (whose.held) continue;
      const seen = (day: string): void => {
        if (whose.last === null || day > whose.last) whose.last = day;
      };
      if (source.until !== undefined) {
        // With `open`, a row in another state holds nothing: a class that was called off, a pack that was given back.
        if (source.open !== undefined && !source.open.in.includes(String(row[source.open.column]))) continue;
        const until = typeof source.until === 'string' ? dayIn(row[source.until], clock.timezone, table, source.until) : await countedDay(db, holds, table, source.until, row, linked, clock);
        // One that says of itself that it holds, up to a day it does not have.
        if (until === null) {
          if (source.open !== undefined) whose.undated = true;
        } else if (until >= today) whose.held = true;
        else seen(until);
        continue;
      }
      if (source.open!.in.includes(String(row[source.open!.column]))) {
        whose.held = true;
        continue;
      }
      const ended = msOf(row[source.ended!]);
      if (ended === null) whose.undated = true;
      else seen(localDate(ended, clock.timezone));
    }
  }
  return answer();
}
