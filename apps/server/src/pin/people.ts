// SPDX-License-Identifier: MIT
/** Who may stand at a PIN door, what it says to them, and what is planned: read from the add-on's own rows, no more than the door lists. */
import type { Dialect, LogicalType } from '@adminium/engine';
import type { PinDoor } from '@adminium/manifest';
import type { Kysely, SelectQueryBuilder } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { bindWriteValue, booleanOf } from '../crud/write-values.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { openColumn, say, valueOf, type StatusValue } from '../status/draw.js';
import type { LivePinDoor, PinDoorsDeps } from './doors.js';

/** The most names a tablet lists. */
export const PIN_NAMES_MAX = 400;
const HOUR = 3_600_000;
/** The largest key a whole-number column of each kind holds. */
const KEY_MOST: Partial<Record<LogicalType, number>> = { integer: 2_147_483_647, bigint: Number.MAX_SAFE_INTEGER };
/** Whether a column could hold a key somebody sent. */
function couldBe(kind: LogicalType, key: string): boolean {
  const most = KEY_MOST[kind];
  if (most !== undefined) return /^(0|[1-9]\d{0,15})$/.test(key) && Number(key) <= most;
  return kind === 'uuid' ? /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key) : !key.includes('\0');
}

export interface PinPerson {
  /** The person's row at this place. */
  rowKey: string;
  row: Row;
  /** Whose PIN it is: the same at every place they work at. */
  whoKey: string;
  name: string;
}

export type PinValue = StatusValue | { kind: 'minutes'; value: number };

export interface PinAct {
  id: string;
  label: string;
  hint: string | null;
  icon: 'in' | 'break' | 'back' | 'out' | null;
  /** What is said once it is written, "{time}" where its time goes. */
  done: string | null;
  /** The likely one now. */
  first: boolean;
  /** Offered beside the others, only now. */
  extra: boolean;
}

/** A value a person reads of their own row, with its words around it ("{value}"). */
export interface PinShown {
  label: string;
  value: PinValue;
}

/** A planned time within the hour: its start, or its end. */
export interface PinNear {
  at: number;
  ends: boolean;
}

export type PinReads = ReturnType<typeof pinReads>;

export function pinReads(deps: PinDoorsDeps) {
  const cell = (table: ResolvedTable, name: string, value: unknown, dialect: Dialect): unknown => {
    const column = table.columns.get(name)!;
    const bound = bindWriteValue(column, value, dialect);
    return typeof bound === 'boolean' && dialect !== 'postgres' ? (bound ? 1 : 0) : bound;
  };

  const personOf = (live: LivePinDoor, row: Row): PinPerson => {
    const { people } = live.door;
    return { rowKey: rowKeyOf(live.table(people.table), row), row, whoKey: String(row[people.who]), name: String(row[people.name] ?? '').slice(0, 80) };
  };

  /** The people of a place who may stand at its tablet, as a query. */
  async function listed(live: LivePinDoor, placeKey: string): Promise<{ db: Kysely<SourceDatabase>; table: ResolvedTable; query: SelectQueryBuilder<SourceDatabase, string, Row> }> {
    const { people } = live.door;
    const table = live.table(people.table);
    const { db, dialect } = await deps.data(live.connectionId);
    let query = db.selectFrom(table.id).selectAll().where(db.dynamic.ref(people.place), '=', placeKey as never).where(db.dynamic.ref(people.who), 'is not', null);
    for (const one of people.where ?? []) query = one.eq === null ? query.where(db.dynamic.ref(one.column), 'is', null) : query.where(db.dynamic.ref(one.column), '=', cell(table, one.column, one.eq, dialect) as never);
    return { db, table, query: query as never };
  }

  /** Whether a row stands on the list of a place. */
  const stands = (live: LivePinDoor, row: Row, placeKey: string): boolean => {
    const { people } = live.door;
    return String(row[people.place]) === placeKey && row[people.who] !== null && row[people.who] !== undefined && holdsWhere(live.door, row);
  };

  /**
   * A row by its key. The key is whatever somebody sent: one the column could
   * not hold finds nothing (one database refuses to compare it, another reads
   * "1x" as 1), and a row counts only under exactly its own key.
   */
  async function rowBy(live: LivePinDoor, ref: string, rowKey: string): Promise<Row | null> {
    const table = live.table(ref);
    const pk = pkOfRowKey(table, rowKey);
    if (pk === null) return null;
    const [name, value] = Object.entries(pk)[0]!;
    if (!couldBe(table.columns.get(name)!.logicalType, rowKey)) return null;
    const { db } = await deps.data(live.connectionId);
    const row = (await db.selectFrom(table.id).selectAll().where(db.dynamic.ref(name), '=', value as never).executeTakeFirst()) as Row | undefined;
    return row === undefined || rowKeyOf(table, row) !== rowKey ? null : row;
  }

  return {
    rowBy,
    personOf,

    /** The place a tablet stands at: its name and its clock. */
    async place(live: LivePinDoor, placeKey: string): Promise<{ name: string; zone: string } | null> {
      const { places } = live.door;
      const row = await rowBy(live, places.table, placeKey);
      if (row === null) return null;
      const zone = String(row[places.timeZone] ?? '');
      let known = 'UTC';
      try {
        known = new Intl.DateTimeFormat('en-US', { timeZone: zone }).resolvedOptions().timeZone;
      } catch {
        // A zone nobody knows: the day is counted by the clock every zone is counted from.
      }
      return { name: String(row[places.name] ?? ''), zone: zone === '' ? 'UTC' : known };
    },

    async places(live: LivePinDoor): Promise<{ key: string; name: string }[]> {
      const { places } = live.door;
      const table = live.table(places.table);
      const { db } = await deps.data(live.connectionId);
      const rows = (await db.selectFrom(table.id).selectAll().orderBy(db.dynamic.ref(places.name)).limit(500).execute()) as Row[];
      return rows.map((row) => ({ key: rowKeyOf(table, row), name: String(row[places.name] ?? '') }));
    },

    /** Everybody of a place, by name. */
    async people(live: LivePinDoor, placeKey: string): Promise<PinPerson[]> {
      const { db, query } = await listed(live, placeKey);
      const rows = await query.orderBy(db.dynamic.ref(live.door.people.name) as never).limit(PIN_NAMES_MAX).execute();
      return rows.map((row) => personOf(live, row));
    },

    /** Somebody a tablet names, by their row or by the number they typed; null for nobody of this place. */
    async person(live: LivePinDoor, placeKey: string, typed: string, by: 'row' | 'number'): Promise<PinPerson | null> {
      if (by === 'row') {
        const row = await rowBy(live, live.door.people.table, typed);
        return row === null || !stands(live, row, placeKey) ? null : personOf(live, row);
      }
      const { number } = live.door.people;
      if (number === undefined || !/^\d{1,9}$/.test(typed)) return null;
      const { db, query } = await listed(live, placeKey);
      const rows = await query.where(db.dynamic.ref(number) as never, '=', (live.table(live.door.people.table).columns.get(number)!.logicalType === 'text' ? typed : Number(typed)) as never).limit(2).execute();
      // A number two people have is nobody's.
      return rows.length === 1 ? personOf(live, rows[0]!) : null;
    },

    /** Whose row it is, on a list or on none any more. Only for somebody whose PIN was right a moment ago: a tablet's word alone names nobody who left. */
    async former(live: LivePinDoor, rowKey: string): Promise<PinPerson | null> {
      const { people } = live.door;
      const row = await rowBy(live, people.table, rowKey);
      return row === null || row[people.who] === null || row[people.who] === undefined ? null : personOf(live, row);
    },

    isHere(live: LivePinDoor, row: Row): boolean {
      const { here } = live.door.people;
      return live.settings.here && here !== undefined && here.in.includes(String(row[here.column]));
    },

    /** Whose planned time begins or ends within the hour, and which of the two when, the nearest of each. */
    async near(live: LivePinDoor, rowKeys: readonly unknown[], now: number): Promise<Map<string, PinNear>> {
      const { next } = live.door;
      const near = new Map<string, PinNear>();
      if (next === undefined || rowKeys.length === 0) return near;
      const table = live.table(next.table);
      const { db, dialect } = await deps.data(live.connectionId);
      const { ref } = db.dynamic;
      const at = (name: string, ms: number) => cell(table, name, new Date(ms).toISOString(), dialect) as never;
      let query = db
        .selectFrom(table.id)
        .select([ref(next.row), ref(next.starts), ref(next.ends)] as never)
        .where(ref(next.row), 'in', [...rowKeys] as never)
        .where((eb) => eb.or([next.starts, next.ends].map((name) => eb.and([eb(ref(name), '>=', at(name, now - HOUR)), eb(ref(name), '<=', at(name, now + HOUR))]))));
      if (next.while !== undefined) query = query.where(ref(next.while.column), 'in', next.while.in as never);
      for (const row of (await query.execute()) as Row[]) {
        const who = String(row[next.row]);
        for (const [name, ends] of [[next.starts, false], [next.ends, true]] as const) {
          const when = readInstant(row[name])?.getTime();
          if (when === undefined || Math.abs(when - now) > HOUR) continue;
          const known = near.get(who);
          if (known === undefined || Math.abs(when - now) < Math.abs(known.at - now)) near.set(who, { at: when, ends });
        }
      }
      return near;
    },

    /** What is planned for these people that touches a span of time: when each begins and ends, by the person's row. */
    async planned(live: LivePinDoor, rowKeys: readonly string[], from: number, to: number): Promise<Map<string, { starts: number; ends: number }[]>> {
      const { next } = live.door;
      const out = new Map<string, { starts: number; ends: number }[]>();
      if (next === undefined) return out;
      const table = live.table(next.table);
      const people = live.table(live.door.people.table);
      const { db, dialect } = await deps.data(live.connectionId);
      const { ref } = db.dynamic;
      const at = (name: string, ms: number) => cell(table, name, new Date(ms).toISOString(), dialect) as never;
      const keys = rowKeys.flatMap((key) => Object.values(pkOfRowKey(people, key) ?? {}));
      for (let i = 0; i < keys.length; i += 400) {
        let query = db.selectFrom(table.id).select([ref(next.row), ref(next.starts), ref(next.ends)] as never).where(ref(next.row), 'in', keys.slice(i, i + 400) as never).where(ref(next.starts), '<=', at(next.starts, to)).where(ref(next.ends), '>=', at(next.ends, from));
        if (next.while !== undefined) query = query.where(ref(next.while.column), 'in', next.while.in as never);
        for (const row of (await query.execute()) as Row[]) {
          const [starts, ends] = [readInstant(row[next.starts])?.getTime(), readInstant(row[next.ends])?.getTime()];
          if (starts === undefined || ends === undefined) continue;
          const who = String(row[next.row]);
          out.set(who, [...(out.get(who) ?? []), { starts, ends }]);
        }
      }
      return out;
    },

    /** The next time planned for a person: the one that runs now, else the first to come. */
    async next(live: LivePinDoor, person: PinPerson, now: number, language: string): Promise<{ label: string; starts: string | null; ends: string | null; says: string | null } | null> {
      const { next } = live.door;
      if (next === undefined) return null;
      const table = live.table(next.table);
      const { db, dialect } = await deps.data(live.connectionId);
      const { ref } = db.dynamic;
      let query = db.selectFrom(table.id).selectAll().where(ref(next.row), '=', person.row[live.table(live.door.people.table).primaryKey[0]!] as never).where(ref(next.ends), '>', cell(table, next.ends, new Date(now).toISOString(), dialect) as never);
      if (next.while !== undefined) query = query.where(ref(next.while.column), 'in', next.while.in as never);
      const row = (await query.orderBy(ref(next.starts)).limit(1).executeTakeFirst()) as Row | undefined;
      if (row === undefined) return next.none === undefined ? null : { label: say(next.none, language), starts: null, ends: null, says: null };
      const starts = readInstant(row[next.starts]);
      const ends = readInstant(row[next.ends]);
      if (starts === null || ends === null) return null;
      const says = next.says === undefined || !openColumn(table, next.says, false) ? null : row[next.says];
      return { label: next.label === undefined ? '{value}' : say(next.label, language), starts: starts.toISOString(), ends: ends.toISOString(), says: typeof says === 'string' && says !== '' ? says.slice(0, 80) : null };
    },

    /** What a person reads of their own row once their PIN was right. */
    shows(live: LivePinDoor, person: PinPerson, language: string): (PinShown & { more: PinShown[] })[] {
      const table = live.table(live.door.people.table);
      const shown = (entry: { column: string; label: Parameters<typeof say>[0]; as?: 'minutes' | undefined }): PinShown[] => {
        const value = valueOf(table, person.row, entry.column, false, { currency: null, choice: () => undefined });
        if (value === null) return [];
        return [{ label: say(entry.label, language), value: entry.as === 'minutes' && value.kind === 'number' ? { kind: 'minutes' as const, value: Math.round(Number(value.value)) } : value }];
      };
      return (live.door.shows ?? []).flatMap((entry) => shown(entry).map((one) => ({ ...one, more: (entry.more ?? []).flatMap(shown) })));
    },

    /** The buttons: the likely ones first, never one missing. After `sortedUntil`, and for nobody known, none is likelier. */
    acts(live: LivePinDoor, person: PinPerson | null, now: number, language: string): PinAct[] {
      const { acts, sortedUntil } = live.door;
      const until = person === null || sortedUntil === undefined ? null : readInstant(person.row[sortedUntil]);
      const sorted = person !== null && (until === null || until.getTime() > now);
      return acts.flatMap((act): PinAct[] => {
        const said = { id: act.id, label: say(act.label, language), hint: act.hint === undefined ? null : say(act.hint, language), icon: act.icon ?? null, done: act.done === undefined ? null : say(act.done, language) };
        if (act.only !== undefined) {
          const since = person === null ? null : readInstant(person.row[act.only.column]);
          return since === null || since.getTime() > now ? [] : [{ ...said, first: false, extra: true }];
        }
        return [{ ...said, first: !sorted || act.first === undefined || act.first.in.includes(String(person.row[act.first.column])), extra: false }];
      });
    },
  };
}

/** One of a door's acts, by its id. */
export const actOf = (door: PinDoor, id: string | null) => door.acts.find((act) => act.id === id) ?? null;

/** Whether a row of the people's table is one the door lists (`people.where`). */
export const holdsWhere = (door: PinDoor, row: Row): boolean => (door.people.where ?? []).every((one) => (typeof one.eq === 'boolean' ? booleanOf(row[one.column]) === one.eq : one.eq === null ? row[one.column] == null : String(row[one.column]) === String(one.eq)));
