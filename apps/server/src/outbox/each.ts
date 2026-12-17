// SPDX-License-Identifier: AGPL-3.0-only
/**
 * ONE MESSAGE TO EACH OF MANY (`outbox.producers[].each`): the people a
 * producer's message goes to, read from the row it is about through one to
 * three link tables — a class's members, a year's classes and their members,
 * each member's active guardians. Every hop keeps only its rows that meet its
 * conditions, read now; the keys the last one gives are the recipients, each
 * once. Past `EACH_MOST` people nobody is told (a message to a whole school by
 * mistake is worse than none), and the caller logs why.
 */
import { EACH_MOST } from '@adminium/manifest';
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';

import type { SourceDatabase } from '../connections/manager.js';
import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { momentBound } from '../public-api/relative-filters.js';

type Scalar = string | number | boolean;
export type EachCondition =
  | { column: string; in: readonly Scalar[] }
  | { column: string; empty: boolean }
  | { column: string; notAfter: 'now' | 'today'; orEmpty?: true | undefined }
  | { column: string; notBefore: 'now' | 'today'; orEmpty?: true | undefined };
export interface EachHop {
  table: string;
  from: string;
  to: string;
  where?: readonly EachCondition[] | undefined;
}
export interface Each {
  from: string;
  through: readonly EachHop[];
}

/** An `in` as `compileFilter` takes one: a long list is split. */
const CHUNK = 200;

function among(column: string, values: readonly unknown[]): RecordFilter {
  if (values.length <= CHUNK) return { column, op: 'in', value: [...values] };
  const parts: RecordFilter[] = [];
  for (let i = 0; i < values.length; i += CHUNK) parts.push({ column, op: 'in', value: values.slice(i, i + CHUNK) });
  return { or: parts };
}

/**
 * The recipients' keys, or `too-many` past the cap. `row` is the row the
 * message is about; a hop table gone from the snapshot reaches nobody.
 */
export async function eachRecipients(input: { db: Kysely<SourceDatabase>; view: SnapshotView; dialect: Dialect; each: Each; row: Readonly<Record<string, unknown>>; timezone: string; now: number }): Promise<unknown[] | 'too-many'> {
  const start = input.row[input.each.from];
  if (start === null || start === undefined) return [];
  return walkHops({ ...input, start: [start], through: input.each.through, most: EACH_MOST });
}

/**
 * The values `through` gives from `start`: each hop's `to` of its rows whose
 * `from` holds a value carried and that meet its conditions now, each value
 * once. `too-many` past `most` at any hop; a hop table gone reaches nothing.
 */
export async function walkHops(input: { db: Kysely<SourceDatabase>; view: SnapshotView; dialect: Dialect; start: readonly unknown[]; through: readonly EachHop[]; timezone: string; now: number; most: number }): Promise<unknown[] | 'too-many'> {
  let values: unknown[] = input.start.filter((value) => value !== null && value !== undefined);
  if (values.length === 0) return [];
  const now = new Date(input.now);
  for (const hop of input.through) {
    let table: ResolvedTable;
    try {
      table = input.view.table(hop.table);
    } catch {
      return [];
    }
    const conditions: RecordFilter[] = [among(hop.from, values)];
    for (const condition of hop.where ?? []) {
      if ('in' in condition) conditions.push({ column: condition.column, op: 'in', value: [...condition.in] });
      else if ('empty' in condition) conditions.push({ column: condition.column, op: condition.empty ? 'is_null' : 'not_null' });
      else if ('notAfter' in condition) conditions.push(momentBound(table, condition.column, 'notAfter', condition.notAfter, input.timezone, now, condition.orEmpty === true));
      else conditions.push(momentBound(table, condition.column, 'notBefore', condition.notBefore, input.timezone, now, condition.orEmpty === true));
    }
    const db = input.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
    const rows = (await db
      .selectFrom(hop.table)
      .select(sql.ref(hop.to).as('v') as never)
      .where((eb) => compileFilter(eb as never, { view: input.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: input.dialect }, { and: conditions }) as never)
      .limit(input.most + 1)
      .execute()) as { v?: unknown }[];
    const seen = new Set<string>();
    values = [];
    for (const row of rows) {
      if (row.v === null || row.v === undefined || seen.has(String(row.v))) continue;
      seen.add(String(row.v));
      values.push(row.v);
    }
    if (values.length > input.most) return 'too-many';
    if (values.length === 0) return [];
  }
  return values;
}
