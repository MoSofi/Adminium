// SPDX-License-Identifier: MIT
/**
 * WHAT A POSTING READS — before an add-on's code is asked anything.
 *
 * The code that plans a posting's rows never touches the database. Adminium
 * reads for it, exactly what its action declares and nothing else: the lines
 * of the row whose point fired, the inputs the host's rule maps for each
 * line, the add-on's one settings row, and the action's own reads in order —
 * each a plain select of the add-on's own table by up to three keys. The
 * rows of the reads a lock names give the names a save takes before it
 * writes.
 *
 * Every function here only reads, on whatever handle it is given: the pool
 * before a transaction, the transaction inside one. Values are handed the
 * same on every engine: a decimal as text, a json column as text, a date as
 * text, a moment as the instant in UTC (`2026-05-01T06:00:00.000Z`), a yes/no
 * as a boolean.
 */
import { readColumnsOf, rowInput, type LedgerAction as ManifestAction, type LedgerRead } from '@adminium/manifest';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedLedger } from '../ledgers/registry.js';
import type { ResolvedColumn, ResolvedTable } from './identifiers.js';
import type { DeclaredPosting } from './ledger-points.js';
import type { Row } from './mask.js';
import { readDay, readInstant } from './moments.js';
import { venueDay } from './venue-time.js';
import { booleanOf, normalizeWriteValue } from './write-values.js';

type Db = Kysely<SourceDatabase>;
export type Scalar = string | number | boolean;
export type ScalarRow = Record<string, Scalar | null>;
export type LineInputs = Record<string, Scalar | { table: string; row: string } | null>;

/** The most lines one source row hands over. */
export const LEDGER_LINES_MAX = 500;
/** The most rows one read returns when it says no limit of its own, and all the reads of one call together. */
export const LEDGER_READ_ROWS = 1000;
export const LEDGER_READ_ROWS_ALL = 6000;

/** More than a posting may read or hand over: the save is refused `too-large`, whichever limit it was. */
export class LedgerTooLarge extends Error {
  override readonly name = 'LedgerTooLarge';
  constructor(readonly what: string) {
    super(`a posting reads at most so many rows, and "${what}" has more`);
  }
}

const MOMENT_TYPES: ReadonlySet<string | undefined> = new Set(['timestamp', 'timestamptz']);
/** A day with a time after it, however it says its zone. */
const WITH_TIME = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/;

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

/** JSON with every object's keys sorted: Postgres and MySQL keep a json object's keys in their own order, SQLite as written. */
function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
    .join(',')}}`;
}

/** A stored value as an add-on is handed one: the same on every engine. */
export function scalarOf(column: Pick<ResolvedColumn, 'logicalType'> | undefined, value: unknown): Scalar | null {
  if (value === null || value === undefined) return null;
  const type = column?.logicalType;
  if (type === 'json') {
    // As text, whatever the driver gave: the parsed value printed again with its keys in order, so the three engines agree to the byte.
    if (typeof value !== 'string') return stableJson(value);
    try {
      return stableJson(JSON.parse(value));
    } catch {
      return value;
    }
  }
  if (type === 'boolean') return booleanOf(value);
  if (value instanceof Date) return type === 'date' ? value.toISOString().slice(0, 10) : value.toISOString();
  // A moment kept as text (SQLite) says no zone: it is this server's wall clock, as Postgres's and MySQL's drivers read theirs.
  if (MOMENT_TYPES.has(type) && typeof value === 'string' && WITH_TIME.test(value)) return readInstant(value)?.toISOString() ?? value;
  // A date kept as text with a time after it (SQLite) is its day.
  if (type === 'date' && typeof value === 'string') return value.slice(0, 10);
  // Money is never a float on its way to a planner.
  if (type === 'decimal' || typeof value === 'bigint') return String(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return String(value);
}

/** A row of a table, every column as an add-on is handed it. `declared`: what the add-on's manifest says a column is, where this engine may not. */
export function rowOut(table: ResolvedTable, row: Row, declared?: ReadonlyMap<string, 'json' | 'decimal' | 'boolean' | 'date'>): ScalarRow {
  const out: ScalarRow = {};
  for (const [name, value] of Object.entries(row)) {
    const hint = declared?.get(name);
    out[name] = scalarOf(hint === undefined ? table.columns.get(name) : { logicalType: hint }, value);
  }
  return out;
}

/** The lines under a source row: the child's rows whose `via` names it, oldest key first. Plain — never a locking read. */
export async function linesOf(db: Db, child: ResolvedTable, via: string, parentKey: unknown): Promise<Row[]> {
  let query = db.selectFrom(child.id as never).selectAll().where(sql.ref(via), '=', parentKey as never);
  for (const column of child.primaryKey) query = query.orderBy(sql.ref(column));
  const rows = (await query.limit(LEDGER_LINES_MAX + 1).execute()) as Row[];
  if (rows.length > LEDGER_LINES_MAX) throw new LedgerTooLarge('lines');
  return rows;
}

/** The add-on's one settings row, or `{}` when it declares no settings table (or the row is not there). */
export async function ledgerSettings(ledger: Pick<ResolvedLedger, 'settings'> & Partial<Pick<ResolvedLedger, 'typesOf'>>, db: Db): Promise<ScalarRow> {
  const table = ledger.settings;
  if (table === null) return {};
  let query = db.selectFrom(table.id as never).selectAll();
  for (const column of table.primaryKey) query = query.orderBy(sql.ref(column));
  const row = (await query.limit(1).executeTakeFirst()) as Row | undefined;
  return row === undefined ? {} : rowOut(table, row, ledger.typesOf?.(table.id));
}

type InputType = ManifestAction['inputs'][string];
const optional = (type: InputType): boolean => type.endsWith('?');

/** A moment spelled as text with its zone (`Z` or an offset). */
const ZONED = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/i;

/**
 * A stored value as a `date` input takes it: its calendar day. A moment is the
 * day it falls on AT THE VENUE — worked out here, for no time zone reaches an
 * add-on's code: handed the instant, it could only read UTC's day, and a class
 * at half past midnight in Berlin was paid under the day before. A day is
 * itself in every zone, and a text that names neither is handed as it is.
 */
function dayInput(column: Pick<ResolvedColumn, 'logicalType'> | undefined, stored: unknown, timezone: string): Scalar | null {
  if (empty(stored)) return null;
  const type = column?.logicalType;
  if (type === 'date') return readDay(stored);
  if (stored instanceof Date || MOMENT_TYPES.has(type) || (typeof stored === 'string' && ZONED.test(stored.trim()))) {
    const instant = readInstant(stored);
    if (instant !== null) return venueDay(instant, timezone);
  }
  return String(scalarOf(column, stored));
}

/**
 * A stored value as a `timestamp` input takes it: the instant, as text in UTC
 * (`2026-05-01T06:00:00.000Z`) on every engine. A window or a tap is a moment,
 * and a day would lose it. Anything that is no moment is handed empty.
 */
function momentInput(column: Pick<ResolvedColumn, 'logicalType'> | undefined, stored: unknown): string | null {
  if (empty(stored)) return null;
  if (!(stored instanceof Date) && !MOMENT_TYPES.has(column?.logicalType) && !(typeof stored === 'string' && ZONED.test(stored.trim()))) return null;
  return readInstant(stored)?.toISOString() ?? null;
}

/** A mapped value as the input's type takes it: a decimal and a text as text, a number as a number. (A day: `dayInput`.) */
function asInput(type: InputType, value: Scalar | null): Scalar | null {
  if (value === null || value === '') return null;
  const base = type.replace('?', '');
  if (base === 'decimal' || base === 'text' || base === 'tableRef') return String(value);
  if (base === 'number') {
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : null;
  }
  if (base === 'bool') return booleanOf(value);
  return value;
}

export interface MappedLine {
  inputs: LineInputs;
  multipliers: Record<string, number>;
  /** The inputs the action needs that this line leaves empty, each with the column that should hold it (when a column is mapped). */
  missing: { input: string; column: string | null }[];
}

/**
 * The inputs of one line, as the host's rule maps them: a column of the row,
 * the row itself, a column of the `via` parent, a column of the add-on's
 * settings row, or a fixed value. An input that takes a ROW of any table
 * (`rowRef`) is the row itself, or the row a link column points at: the
 * link's table by its stored name, and the key the column holds. One that may
 * be empty (`rowRef?`) is empty only where the link is: a column that holds
 * something and is no link is named in `missing` all the same. An optional
 * input left empty is handed empty; a needed one left empty is named in `missing`, and the caller
 * refuses the save on that column. An input that takes a day is handed the
 * day at the venue (`timezone`), whatever the column keeps; one that takes a
 * moment is handed the instant.
 */
export function mapInputs(input: {
  posting: Pick<DeclaredPosting, 'map' | 'multipliers'>;
  action: Pick<ManifestAction, 'inputs'>;
  /** The line (or the source row itself, for a rule with no `via`), its table, and that table's stored name. */
  table: ResolvedTable;
  tableRef: string;
  row: Row;
  /** The `via` parent and its table, for a `{parent}` mapping. */
  parent?: { table: ResolvedTable; row: Row } | null;
  settings: ScalarRow;
  /** The settings row's table, for what its columns are. */
  settingsTable?: ResolvedTable | null | undefined;
  /** The venue's time zone, as `plannerClock` reads it; UTC when none is known. */
  timezone?: string | undefined;
  /** The stored name of the table a link column of `table` points at; null for a column that is no link. Absent: no column is read as a row. */
  linkRef?: (table: ResolvedTable, column: string) => string | null;
}): MappedLine {
  const { posting, table, row } = input;
  const keyOf = (): string => table.primaryKey.map((column) => String(row[column])).join('/');
  const read = (mapping: DeclaredPosting['map'][string]): { value: Scalar | { table: string; row: string } | null; column: string | null; pointsAt?: string | null } => {
    if (typeof mapping === 'string') return { value: scalarOf(table.columns.get(mapping), row[mapping]), column: mapping, pointsAt: input.linkRef?.(table, mapping) ?? null };
    if ('row' in mapping) return { value: { table: input.tableRef, row: keyOf() }, column: null };
    if ('parent' in mapping) {
      if (input.parent == null) return { value: null, column: null };
      return { value: scalarOf(input.parent.table.columns.get(mapping.parent), input.parent.row[mapping.parent]), column: null, pointsAt: input.linkRef?.(input.parent.table, mapping.parent) ?? null };
    }
    if ('setting' in mapping) return { value: input.settings[mapping.setting] ?? null, column: null };
    return { value: mapping.value, column: null };
  };
  /** The stored value a mapping names, and the column it comes from: what a day is read of. */
  const stored = (mapping: DeclaredPosting['map'][string]): { of: ResolvedColumn | undefined; value: unknown } => {
    if (typeof mapping === 'string') return { of: table.columns.get(mapping), value: row[mapping] };
    if ('parent' in mapping) return { of: input.parent?.table.columns.get(mapping.parent), value: input.parent?.row[mapping.parent] };
    if ('setting' in mapping) return { of: input.settingsTable?.columns.get(mapping.setting), value: input.settings[mapping.setting] };
    return { of: undefined, value: 'row' in mapping ? keyOf() : mapping.value };
  };
  const inputs: LineInputs = {};
  const missing: MappedLine['missing'] = [];
  for (const [name, type] of Object.entries(input.action.inputs)) {
    const mapping = posting.map[name];
    const found = mapping === undefined ? { value: null, column: null } : read(mapping);
    let value: LineInputs[string];
    if (rowInput(type)) {
      // The row itself; or the row a link points at, named by the link's table and the key the column holds.
      if (found.value !== null && typeof found.value === 'object') value = found.value;
      else value = found.value !== null && typeof found.pointsAt === 'string' ? { table: found.pointsAt, row: String(found.value) } : null;
    } else if (type === 'date?') {
      const day = mapping === undefined ? null : stored(mapping);
      value = day === null ? null : dayInput(day.of, day.value, input.timezone ?? 'UTC');
    } else if (type === 'timestamp?') {
      const moment = mapping === undefined ? null : stored(mapping);
      value = moment === null ? null : momentInput(moment.of, moment.value);
    } else if (found.value !== null && typeof found.value === 'object') {
      // The row itself, mapped to a plain input: its key.
      value = asInput(type, found.value.row);
    } else {
      value = asInput(type, found.value);
    }
    inputs[name] = value;
    const unread = rowInput(type) && value === null && found.value !== null;
    if ((value === null && !optional(type)) || unread) missing.push({ input: name, column: found.column });
  }
  const multipliers: Record<string, number> = {};
  for (const [name, mapping] of Object.entries(posting.multipliers ?? {})) {
    const found = read(mapping).value;
    const n = found === null || typeof found === 'object' ? Number.NaN : Number(found);
    // A line with no pack size is one of the thing it is.
    multipliers[name] = Number.isFinite(n) ? n : 1;
  }
  return { inputs, multipliers, missing };
}

export interface ReadContext {
  ledger: Pick<ResolvedLedger, 'table'> & Partial<Pick<ResolvedLedger, 'typesOf' | 'writes' | 'cappedBy'>>;
  action: Pick<ManifestAction, 'reads'> & Partial<Pick<ManifestAction, 'locks' | 'decides' | 'unavailable'>>;
  /** The lines of this call, each with its mapped inputs and its key. */
  lines: readonly { line: string; inputs: LineInputs }[];
  source: { table: string; row: string };
  /** The ids of this round's receipts, for a read keyed by `receipt.id`. */
  receiptIds?: readonly (string | number)[];
  settings: ScalarRow;
  /** What a price question recorded, for a read keyed by `uses.*`. */
  uses?: readonly { offer: string | null; code: string | null; voucher: string | null }[];
}

/** The values one `from` names, over every line of the call and every row read so far. */
function sourceValues(from: string, context: ReadContext, done: Readonly<Record<string, ScalarRow[]>>): unknown[] {
  const [head, name, part] = from.split('.') as [string, string, string | undefined];
  if (head === 'input') {
    return context.lines.map((line) => {
      const value = line.inputs[name];
      if (value !== null && typeof value === 'object') return part === 'table' ? value.table : part === 'row' ? value.row : null;
      return part === undefined ? (value ?? null) : null;
    });
  }
  if (head === 'source') return name === 'table' ? [context.source.table] : name === 'row' ? [context.source.row] : context.lines.map((line) => line.line);
  if (head === 'receipt') return [...(context.receiptIds ?? [])];
  if (head === 'setting') return [context.settings[name] ?? null];
  if (head === 'uses') return (context.uses ?? []).map((use) => use[name as 'offer' | 'code' | 'voucher']);
  // A column of an earlier read.
  return (done[head] ?? []).map((row) => row[name] ?? null);
}

/**
 * A value a read's condition asks for, as the statement carries it. A yes or
 * a no is written into the statement as `true` / `false`, which every engine
 * reads the same — SQLite as 1 and 0 — where a bound boolean is refused by
 * SQLite's driver outright.
 */
const asked = (value: unknown): unknown => (typeof value === 'boolean' ? sql.lit(value) : value);

/** A value looked for in a column, as the column keeps it: a moment handed over as an instant is found where no zone is kept too. */
const keptAs = (column: ResolvedColumn | undefined, value: unknown): unknown => (column === undefined ? value : normalizeWriteValue(column, value));

/**
 * The action's reads, in the order it declares them, each a plain select of
 * one of the add-on's own tables: `where <key> in (…)` for each key (a key
 * with several sources reads them together), the read's own conditions, by
 * the table's key, one row more than its limit. A key with no value to look
 * for answers no row without asking the database.
 */
export async function runReads(db: Db, context: ReadContext): Promise<Record<string, ScalarRow[]>> {
  const out: Record<string, ScalarRow[]> = {};
  let total = 0;
  for (const read of context.action.reads as readonly LedgerRead[]) {
    const table = context.ledger.table(read.table);
    if (table === null) throw new Error(`the ledger reads "${read.table}", which is not one of its tables here`);
    const limit = read.limit ?? LEDGER_READ_ROWS;
    // Only what the read asks for, and what is gone by here; every column where it asks for none.
    const asks = readColumnsOf(read, context.action, { changedBy: context.ledger.writes?.get(table.id)?.update?.by, capped: context.ledger.cappedBy?.(table.id) });
    const from = db.selectFrom(table.id as never);
    let query = asks === null ? from.selectAll() : from.select([...new Set([...table.primaryKey, ...asks])].map((column) => sql.ref(column).as(column)) as never);
    let nothing = false;
    // Text is the same only letter for letter. MySQL's own rules take an accent or a capital for the same: whoever else they found is left out.
    const same: ((row: Row) => boolean)[] = [];
    for (const by of read.by) {
      const values = [...new Set((Array.isArray(by.from) ? by.from : [by.from]).flatMap((from) => sourceValues(from, context, out)).filter((value) => !empty(value)))];
      if (values.length === 0) nothing = true;
      else {
        const column = table.columns.get(by.column);
        const kept = values.map((value) => keptAs(column, value));
        query = query.where(sql.ref(by.column), 'in', kept as never);
        if (column?.logicalType === 'text' || column?.logicalType === 'varchar') same.push((row) => kept.some((value) => String(value) === String(row[by.column])));
      }
    }
    for (const where of read.where ?? []) {
      query = where.eq !== undefined ? query.where(sql.ref(where.column), '=', asked(where.eq) as never) : query.where(sql.ref(where.column), 'in', (where.in ?? []).map(asked) as never);
    }
    for (const column of table.primaryKey) query = query.orderBy(sql.ref(column));
    const found = nothing ? [] : ((await query.limit(limit + 1).execute()) as Row[]);
    if (found.length > limit) throw new LedgerTooLarge(read.as);
    const rows = found.filter((row) => same.every((one) => one(row)));
    total += rows.length;
    if (total > LEDGER_READ_ROWS_ALL) throw new LedgerTooLarge('reads');
    const declared = context.ledger.typesOf?.(table.id);
    out[read.as] = rows.map((row) => rowOut(table, row, declared));
  }
  return out;
}

/**
 * The tables a stock word's question can have looked at, of those its action
 * locks: the exact figure behind the word is a column of these. A
 * question gives the row asked about and a quantity of one, leaves every
 * other input empty and has no receipt, so a read that goes by one of those
 * (the shelf a line names, what an earlier round wrote) brings nothing.
 */
export function tablesAsked(action: Pick<ManifestAction, 'inputs' | 'reads' | 'locks'>, input: string): Set<string> {
  const brings = new Set<string>();
  const given = (from: string): boolean => {
    const [head, name] = from.split('.') as [string, string];
    if (head === 'input') return name === input || ['number', 'decimal'].includes(action.inputs[name] ?? '');
    if (head === 'receipt') return false;
    return action.reads.some((read) => read.as === head) ? brings.has(head) : true;
  };
  for (const read of action.reads) if (read.by.every((by) => (Array.isArray(by.from) ? by.from : [by.from]).some(given))) brings.add(read.as);
  // The read a lock goes by, or any other of the same table: the figure can come from either.
  const asked = action.locks.filter((lock) => brings.has(lock.read) || action.reads.some((read) => read.table === lock.table && brings.has(read.as)));
  // One that looks at none of them says nothing of where its figure is from: then it takes them all, as ever.
  return new Set((asked.length > 0 ? asked : action.locks).map((lock) => lock.table));
}

/**
 * The names a save takes before it writes: one for every row a lock of the
 * action stands for — the add-on's item, its card — so two saves that touch
 * the same one wait for each other, and two that do not never do. Sorted, so
 * every save takes them in the same order.
 */
export function lockNames(connectionId: string, ledger: Pick<ResolvedLedger, 'addOn'>, action: Pick<ManifestAction, 'locks'>, reads: Readonly<Record<string, ScalarRow[]>>): string[] {
  const names = new Set<string>();
  for (const lock of action.locks) {
    for (const row of reads[lock.read] ?? []) {
      const value = row[lock.column];
      if (!empty(value)) names.add(`${connectionId}|led|${ledger.addOn}|${lock.table}|${String(value)}`);
    }
  }
  return [...names].sort();
}
