// SPDX-License-Identifier: MIT
/**
 * THE SPOTS OF A CLASS'S ROOM, and how many places they leave. Where a room
 * has its spots picked, nobody is in a class without one to stand on: a spot
 * out of order that day is a place less, for the judge, the waiting list and
 * the page alike. Somebody booked on a spot that breaks keeps their place, and
 * so one of the spots that work: it is theirs to be moved to, and not free.
 */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { booleanOf } from '../crud/write-values.js';
import { holdsAll, rowsAmong } from '../public-api/enrol.js';
import type { BookAt } from './at.js';
import { dayAt } from './calendar.js';
import type { Spot } from './judge.js';

type Db = Kysely<SourceDatabase>;

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';
export const whole = (value: unknown): number | null => (empty(value) || !Number.isFinite(Number(value)) ? null : Math.trunc(Number(value)));

/** The spots of some classes' rooms, each on the class's own day; null: no spot is picked there. By the order asked. */
export async function spotsOf(at: BookAt, db: Db, sessions: readonly Row[]): Promise<(Spot[] | null)[]> {
  const { spot } = at.rule;
  if (spot === undefined) return sessions.map(() => null);
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const rooms = at.view.table(spot.asked.table);
  const roomKey = rooms.primaryKey[0] ?? 'id';
  const named = [...new Map(sessions.map((one) => one[spot.session]).filter((room) => !empty(room)).map((room) => [String(room), room])).values()];
  const asking = named.length === 0 ? [] : (await rowsAmong(store, rooms, roomKey, named)).filter((room) => booleanOf(room[spot.asked.column]) === true);
  if (asking.length === 0) return sessions.map(() => null);
  const table = at.view.table(spot.table);
  const key = table.primaryKey[0] ?? 'id';
  const byRoom = new Map<string, Row[]>(asking.map((room) => [String(room[roomKey]), []]));
  for (const row of await rowsAmong(store, table, spot.room, asking.map((room) => room[roomKey]))) {
    if (whole(row[spot.number]) !== null && holdsAll(row, spot.where)) byRoom.get(String(row[spot.room]))?.push(row);
  }
  const outs = new Map<string, { first: string | null; last: string | null }[]>();
  const all = [...byRoom.values()].flat();
  if (spot.out !== undefined && all.length > 0) {
    for (const row of await rowsAmong(store, at.view.table(spot.out.table), spot.out.spot, all.map((one) => one[key]))) {
      const of = String(row[spot.out.spot]);
      outs.set(of, [...(outs.get(of) ?? []), { first: readDay(row[spot.out.from]), last: readDay(row[spot.out.until]) }]);
    }
  }
  return sessions.map((session) => {
    const rows = byRoom.get(String(session[spot.session]));
    const startsAt = readInstant(session[at.rule.session.starts]);
    if (rows === undefined || startsAt === null) return null;
    const day = dayAt(startsAt.getTime(), at.zone);
    return rows.map((row): Spot => {
      const out = outs.get(String(row[key]))?.find(({ first, last }) => (first === null || first <= day) && (last === null || last >= day));
      return { key: String(row[key]), number: whole(row[spot.number])!, usable: out === undefined, outUntil: out?.last ?? null };
    });
  });
}

export const usableOf = (spots: readonly Spot[]): number => spots.filter((spot) => spot.usable).length;

/** How many places a class has: its own number (none: no limit is kept here, the table's own says the same), and no more than there are spots to stand on. */
export const placesOf = (at: BookAt, session: Row, spots: readonly Spot[] | null): number =>
  Math.min(whole(session[at.limit.size]) ?? Number.MAX_SAFE_INTEGER, spots === null ? Number.MAX_SAFE_INTEGER : usableOf(spots));

/** The rooms a written spot, block or room is about, where the write may have given a spot back; none for one that only takes. */
export async function roomsIn(at: BookAt, db: Db, event: { table: { id: string }; action: string; before?: Row | null | undefined; after?: Row | null | undefined }): Promise<unknown[]> {
  const { spot } = at.rule;
  if (spot === undefined) return [];
  const rows = [event.before, event.after].filter((row): row is Row => row !== null && row !== undefined);
  const said = (column: string) => [...new Map(rows.map((row) => row[column]).filter((value) => !empty(value)).map((value) => [String(value), value])).values()];
  if (event.table.id === spot.out?.table) {
    // (A spot just put out of order gives nobody a place.)
    if (event.action === 'create') return [];
    const spots = at.view.table(spot.table);
    const found = await rowsAmong({ db: db as never, view: at.view, dialect: at.dialect }, spots, spots.primaryKey[0] ?? 'id', said(spot.out.spot));
    return [...new Set(found.map((row) => row[spot.room]))].filter((room) => !empty(room));
  }
  if (event.table.id === spot.table) return event.action === 'delete' ? [] : said(spot.room);
  if (event.table.id === spot.asked.table && event.action === 'update' && booleanOf(event.before?.[spot.asked.column]) !== booleanOf(event.after?.[spot.asked.column])) return said(at.view.table(spot.asked.table).primaryKey[0] ?? 'id');
  return [];
}
