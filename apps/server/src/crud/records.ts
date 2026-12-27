// SPDX-License-Identifier: MIT
/**
 * Single-record helpers for the CRUD routes: `:recordId` parsing (JSON
 * tuple for composite PKs), PK-filtered fetches, and the inbound-FK
 * reference counts behind the cascade preflight.
 */

import type { Kysely } from 'kysely';

import { NotFoundError, ValidationFailedError } from '../errors.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';
import { rowLimitFor, type RowLimitContext } from './row-limit.js';

/** Coerce a path-segment string to the column's JS type for binding. */
function coerce(value: unknown, logicalType: string): unknown {
  if (typeof value !== 'string') return value;
  if (logicalType === 'integer' || logicalType === 'bigint') {
    const n = Number(value);
    if (!Number.isNaN(n)) return n;
  }
  if (logicalType === 'boolean') {
    if (value === 'true') return true;
    if (value === 'false') return false;
  }
  return value;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The largest number each of Postgres' whole-number types holds: one past it is refused with an error, not answered with no row. */
const PG_MOST: Readonly<Record<string, bigint>> = { smallint: 32_767n, int2: 32_767n, integer: 2_147_483_647n, int4: 2_147_483_647n, bigint: 9_223_372_036_854_775_807n, int8: 9_223_372_036_854_775_807n };

/**
 * Whether a parsed key can name a row at all. An id of the wrong shape is a
 * row that is not there: bound as it is, Postgres would answer with a type
 * error, and the caller would see a server fault; MySQL reads `1abc` as 1.
 */
export function keyFits(table: ResolvedTable, pk: Row): boolean {
  return Object.entries(pk).every(([name, value]) => {
    const type = table.columns.get(name)?.logicalType;
    if (type === 'integer' || type === 'bigint') {
      // A part of a key of several columns may be a number written out: how Postgres hands over a `bigint`.
      if (!(typeof value === 'bigint' || (typeof value === 'number' && Number.isSafeInteger(value)) || (typeof value === 'string' && /^-?\d+$/.test(value)))) return false;
      const most = table.typedKeys === 'postgres' ? PG_MOST[table.table.columns.find((column) => column.name === name)?.dbType.toLowerCase() ?? ''] : undefined;
      return most === undefined || (BigInt(value) <= most && BigInt(value) >= -most - 1n);
    }
    if (type === 'uuid') return typeof value === 'string' && UUID.test(value);
    return true;
  });
}

/**
 * The key a path segment names ({@link readRecordId}). Where the database
 * holds a key to its type, one that could name no row is answered as a row
 * that is not there.
 */
export function parseRecordId(table: ResolvedTable, raw: string): Row {
  const pk = readRecordId(table, raw);
  if (table.typedKeys !== undefined && !keyFits(table, pk)) throw new NotFoundError('Record not found.', { pk });
  return pk;
}

/**
 * Parse `:recordId` into a full PK map. Single-column PKs take the raw
 * segment; composite PKs take a JSON-encoded object (`{"order_id":1,…}`)
 * or tuple aligned with the snapshot's PK column order.
 */
function readRecordId(table: ResolvedTable, raw: string): Row {
  if (table.primaryKey.length === 0) {
    throw new ValidationFailedError('Table has no primary key — record routes are unavailable.', {
      table: table.id,
    });
  }
  if (table.primaryKey.length === 1) {
    const pkName = table.primaryKey[0] as string;
    const column = table.columns.get(pkName);
    return { [pkName]: coerce(raw, column?.logicalType ?? 'text') };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ValidationFailedError('Composite PK record ids are JSON-encoded.', { table: table.id });
  }
  const pk: Row = {};
  if (Array.isArray(parsed)) {
    if (parsed.length !== table.primaryKey.length) {
      throw new ValidationFailedError('PK tuple arity mismatch.', { expected: table.primaryKey });
    }
    table.primaryKey.forEach((name, i) => {
      pk[name] = parsed[i];
    });
    return pk;
  }
  if (typeof parsed === 'object' && parsed !== null) {
    for (const name of table.primaryKey) {
      const value = (parsed as Row)[name];
      if (value === undefined) {
        throw new ValidationFailedError(`PK component ${JSON.stringify(name)} missing.`, {
          expected: table.primaryKey,
        });
      }
      pk[name] = value;
    }
    return pk;
  }
  throw new ValidationFailedError('Composite PK record ids are JSON objects or tuples.', {
    table: table.id,
  });
}

/** Stable string form of a PK map (audit labels, bulk results). */
export function pkLabel(table: ResolvedTable, pk: Row): string {
  if (table.primaryKey.length === 1) return String(pk[table.primaryKey[0] as string]);
  return JSON.stringify(table.primaryKey.map((name) => pk[name]));
}

type Db = Kysely<SourceDatabase>;

export async function fetchByPk(db: Db, table: ResolvedTable, pk: Row): Promise<Row | undefined> {
  let qb = db.selectFrom(table.id).selectAll();
  for (const [column, value] of Object.entries(pk)) {
    qb = qb.where((eb) => eb(db.dynamic.ref(column), '=', value));
  }
  const row = await qb.executeTakeFirst();
  return row as Row | undefined;
}

export async function fetchManyByPk(db: Db, table: ResolvedTable, pks: Row[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (const pk of pks) {
    const row = await fetchByPk(db, table, pk);
    if (row !== undefined) rows.push(row);
  }
  return rows;
}

export interface ReferenceCount {
  relationId: string;
  table: string;
  /** What the referencing table is called (its plural, where it has one); absent when nobody named it. */
  label?: string;
  column: string;
  count: number;
}

/**
 * Inbound-FK counts for the cascade preflight
 * (`GET /data/:conn/:table/:id/references`, `DELETE ?dryRun=true`).
 */
export async function referenceCounts(
  db: Db,
  view: SnapshotView,
  table: ResolvedTable,
  pk: Row,
  /**
   * Whose question it is: a table they may not read is left out (a count
   * tells of its rows as surely as a list does), and one they read in part
   * (`rows`, `crud/row-limit.ts`) is counted over the rows they reach.
   * Absent, for a question nobody is answered: every table, counted whole.
   */
  reader?: { rows: RowLimitContext | null; canRead: (tableId: string) => Promise<boolean> } | undefined,
): Promise<ReferenceCount[]> {
  const out: ReferenceCount[] = [];
  for (const relation of view.inboundRelations(table)) {
    if (reader !== undefined && !(await reader.canRead(relation.fromTable))) continue;
    // Only count single-column FKs whose target is part of this PK (v1).
    const toColumn = relation.toColumns[0];
    const fromColumn = relation.fromColumns[0];
    if (toColumn === undefined || fromColumn === undefined) continue;
    const value = pk[toColumn] ?? (await fetchByPk(db, table, pk))?.[toColumn];
    if (value === undefined) continue;
    // Both identifiers come from the snapshot's relation graph, never the client.
    // Named as the app or the operator named the table: a panel's tab read "ordering_order_items".
    const from = view.model.tables.find((candidate) => candidate.id === relation.fromTable);
    const test = reader === undefined || reader.rows === null ? null : rowLimitFor(reader.rows, relation.fromTable, 'read');
    let counted = db
      .selectFrom(relation.fromTable)
      .select((eb) => eb.fn.countAll().as('count'))
      .where((eb) => eb(db.dynamic.ref(fromColumn), '=', value));
    if (test !== null) counted = counted.where(test(db, from?.name ?? relation.fromTable));
    const row = await counted.executeTakeFirst();
    const label = from?.labelPlural ?? from?.label;
    out.push({
      relationId: relation.relationId,
      table: relation.fromTable,
      ...(label === undefined ? {} : { label }),
      column: fromColumn,
      count: Number((row as { count?: unknown } | undefined)?.count ?? 0),
    });
  }
  return out;
}
