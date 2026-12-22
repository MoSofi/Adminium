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

/** The day so many days on from a moment of the row, or of the row it links to; null while there is no such moment (an order not paid yet). */
async function countedDay(db: Db, holds: Holds, table: ResolvedTable, rule: { via?: string | undefined; from: string; days: string | number }, row: Row, clock: HeldClock): Promise<string | null> {
  let from: string | null;
  if (rule.via === undefined) from = dayIn(row[rule.from], clock.timezone, table, rule.from);
  else {
    const target = holds.linked(table, rule.via);
    if (target === null || row[rule.via] === null || row[rule.via] === undefined) return null;
    const parent = (await db.selectFrom(target.id as never).select(sql.ref(rule.from).as('at') as never).where(sql.ref(target.primaryKey[0]!), '=', row[rule.via] as never).executeTakeFirst()) as { at?: unknown } | undefined;
    from = dayIn(parent?.at, clock.timezone, target, rule.from);
  }
  const days = typeof rule.days === 'number' ? rule.days : Number(row[rule.days]);
  return from === null || !Number.isInteger(days) || (typeof rule.days === 'string' && (row[rule.days] === null || row[rule.days] === undefined)) ? null : dayAfter(from, days);
}

/**
 * Whether one of these holds the person now, and if not, the day the last of
 * them ended: null when none ever did, or none says when. `unreadable` where a
 * source is not here as it was written: whoever asks deletes nothing on it.
 */
export async function personHeld(db: Db, holds: Holds, person: unknown, clock: HeldClock): Promise<Held> {
  const today = localDate(clock.now, clock.timezone);
  let last: string | null = null;
  let undated = false;
  const seen = (day: string): void => {
    if (last === null || day > last) last = day;
  };
  for (const source of holds.by) {
    const table = holds.table(source.table);
    if (table === null || !table.columns.has(source.person)) return { held: 'unreadable', source: source.table };
    const counted = typeof source.until === 'object' ? source.until : undefined;
    const columns = [...new Set([source.open?.column, source.ended, typeof source.until === 'string' ? source.until : undefined, counted?.via ?? counted?.from, typeof counted?.days === 'string' ? counted.days : undefined])].filter((name): name is string => name !== undefined);
    if (columns.some((name) => !table.columns.has(name))) return { held: 'unreadable', source: source.table };
    if (counted?.via !== undefined && holds.linked(table, counted.via)?.columns.has(counted.from) !== true) return { held: 'unreadable', source: source.table };
    const rows = (await db
      .selectFrom(table.id as never)
      .select(columns.map((name) => sql.ref(name).as(name)) as never)
      .where(sql.ref(source.person), '=', person as never)
      .execute()) as Row[];
    for (const row of rows) {
      if (source.until !== undefined) {
        // With `open`, a row in another state holds nothing: a class that was called off, a pack that was given back.
        if (source.open !== undefined && !source.open.in.includes(String(row[source.open.column]))) continue;
        const until = typeof source.until === 'string' ? dayIn(row[source.until], clock.timezone, table, source.until) : await countedDay(db, holds, table, source.until, row, clock);
        // One that says of itself that it holds, up to a day it does not have.
        if (until === null) {
          if (source.open !== undefined) undated = true;
          continue;
        }
        if (until >= today) return { held: true };
        seen(until);
        continue;
      }
      if (source.open!.in.includes(String(row[source.open!.column]))) return { held: true };
      const ended = msOf(row[source.ended!]);
      if (ended === null) undated = true;
      else seen(localDate(ended, clock.timezone));
    }
  }
  return { held: false, ended: last, undated };
}
