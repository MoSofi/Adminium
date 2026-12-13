// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE DESK DOOR'S OWN STATEMENTS: a row of the ticket table or of a table its
 * desk word names, read, made or changed by the door alone (`origin: 'desk'`).
 * The gate refuses every other writer of these tables; this file is where the
 * door writes them, in its caller's transaction, under its caller's locks.
 *
 * Every value is bound the engine's way: an instant in the column's own
 * spelling (SQLite compares instants as text), a flag as its column holds one,
 * JSON as text where the engine keeps it as text, a key that cannot name a row
 * of a whole-number table as no row at all.
 */
import type { DeskKeptKey, DeskSetupKey } from '@adminium/manifest';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { bindWriteValue } from '../crud/write-values.js';

type Db = Kysely<SourceDatabase>;

/** A table of a desk: the ticket table, or one its word names by its short name. */
export type DeskTableName = 'tickets' | DeskKeptKey | DeskSetupKey;

/** Where a desk's tables are, and the database (or the transaction) to ask. */
export interface DeskDoorPlace {
  connectionId: string;
  view: SnapshotView;
  tickets: ResolvedTable;
  rule: TableDeskRule;
  db: Db;
  dialect: Dialect;
}

export interface DeskDoorRows {
  table(name: DeskTableName): ResolvedTable;
  /** Whether the table has this column: an app may leave out what only a later verb reads. */
  has(name: DeskTableName, column: string): boolean;
  /** A row made; answers it as written, with its key. Columns the table lacks are left out. */
  insert(name: DeskTableName, values: Row): Promise<Row>;
  /** A row changed by its key. */
  update(name: DeskTableName, id: string, values: Row): Promise<void>;
  byId(name: DeskTableName, id: string): Promise<Row | null>;
  /** Rows where each column equals its value, in key order, at most `limit`; with `after`, those past that key (a page). */
  where(name: DeskTableName, equal: Row, limit?: number, after?: unknown): Promise<Row[]>;
  /** Every row where each column equals its value, read a page at a time in key order: no cap. */
  every(name: DeskTableName, equal: Row): Promise<Row[]>;
  /** Rows taken off where each column equals its value (a tag off a ticket); nothing when a value can name no row. */
  remove(name: DeskTableName, equal: Row): Promise<void>;
  /** A value bound for one column, as an insert or an update writes it. */
  bound(name: DeskTableName, column: string, value: unknown): unknown;
  /** An instant bound for one column. */
  instant(name: DeskTableName, column: string, at: number | null): unknown;
}

/** How many rows {@link DeskDoorRows.every} reads at a time. */
const PAGE = 1000;

export function deskDoorRows(place: DeskDoorPlace): DeskDoorRows {
  const { db, dialect } = place;
  const table = (name: DeskTableName): ResolvedTable => (name === 'tickets' ? place.tickets : place.view.table(place.rule.tables[name]));
  const ref = (column: string) => db.dynamic.ref(column);

  function bound(of: ResolvedTable, column: string, value: unknown): unknown {
    const resolved = of.columns.get(column);
    if (resolved === undefined) return undefined;
    if (value === undefined || value === null) return null;
    if (typeof value === 'boolean') return dialect !== 'sqlite' && resolved.logicalType === 'boolean' ? value : value ? 1 : 0;
    // An object goes in as its text: SQLite and an app's text column keep JSON as text, and Postgres and MySQL read it as JSON.
    if (typeof value === 'object' && !(value instanceof Date)) return JSON.stringify(value);
    // SQLite would keep a number sent to a text column as `1.0`.
    if (typeof value === 'number' && resolved.textish) return String(value);
    return bindWriteValue(resolved, value, dialect);
  }

  /** A key as its column takes it; undefined when it can name no row (`x` for a whole-number key). */
  function keyFor(of: ResolvedTable, column: string, value: unknown): unknown {
    const resolved = of.columns.get(column);
    if (resolved === undefined || value === null || value === undefined) return value;
    if (['integer', 'bigint'].includes(resolved.logicalType)) return /^-?\d{1,18}$/.test(String(value)) ? Number(value) : undefined;
    if (resolved.textish) return String(value);
    return bindWriteValue(resolved, value, dialect);
  }

  function values(of: ResolvedTable, given: Row): Row {
    const out: Row = {};
    for (const [column, value] of Object.entries(given)) {
      const written = bound(of, column, value);
      if (written !== undefined) out[column] = written;
    }
    return out;
  }

  async function where(name: DeskTableName, equal: Row, limit = 500, after?: unknown): Promise<Row[]> {
    const of = table(name);
    let query = db.selectFrom(of.id as never).selectAll();
    for (const [column, value] of Object.entries(equal)) {
      if (!of.columns.has(column)) return [];
      const key = keyFor(of, column, value);
      if (key === undefined) return [];
      query = value === null ? query.where(ref(column), 'is', null) : query.where(ref(column), '=', key as never);
    }
    if (after !== undefined && after !== null) query = query.where(ref('id'), '>', after as never);
    return (await query.orderBy(ref('id')).limit(limit).execute()) as Row[];
  }

  return {
    table,
    has: (name, column) => table(name).columns.has(column),
    async insert(name, given) {
      const of = table(name);
      const written = values(of, given);
      if (dialect !== 'mysql') return (await db.insertInto(of.id as never).values(written as never).returningAll().executeTakeFirstOrThrow()) as Row;
      const result = await db.insertInto(of.id as never).values(written as never).executeTakeFirstOrThrow();
      const id = written['id'] ?? (result.insertId === undefined ? undefined : Number(result.insertId));
      return { ...written, id };
    },
    async update(name, id, given) {
      const of = table(name);
      const key = keyFor(of, 'id', id);
      const written = values(of, given);
      if (key === undefined || Object.keys(written).length === 0) return;
      await db.updateTable(of.id as never).set(written as never).where(ref('id'), '=', key as never).execute();
    },
    async byId(name, id) {
      const of = table(name);
      const key = keyFor(of, 'id', id);
      if (key === undefined) return null;
      const found = (await db.selectFrom(of.id as never).selectAll().where(ref('id'), '=', key as never).limit(1).executeTakeFirst()) as Row | undefined;
      return found ?? null;
    },
    where,
    async every(name, equal) {
      const out: Row[] = [];
      let after: unknown = undefined;
      for (;;) {
        const page = await where(name, equal, PAGE, after);
        out.push(...page);
        if (page.length < PAGE) return out;
        after = page[page.length - 1]!['id'];
      }
    },
    async remove(name, equal) {
      const of = table(name);
      // Never a whole table: a statement with nothing to match takes nothing.
      if (Object.keys(equal).length === 0) return;
      let query = db.deleteFrom(of.id as never);
      for (const [column, value] of Object.entries(equal)) {
        if (!of.columns.has(column)) return;
        const key = keyFor(of, column, value);
        if (key === undefined || key === null) return;
        query = query.where(ref(column), '=', key as never);
      }
      await query.execute();
    },
    bound: (name, column, value) => bound(table(name), column, value),
    instant: (name, column, at) => (at === null ? null : bound(table(name), column, new Date(at).toISOString())),
  };
}

/** A stored flag as a boolean, as each engine hands one back. */
export const flagOf = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't' || value === 1n;
/** A stored value as text, or null when empty. */
export const textOf = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
/** A stored whole number, or the fallback. */
export function wholeOf(value: unknown, fallback: number): number {
  const number = typeof value === 'number' ? value : typeof value === 'bigint' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}
