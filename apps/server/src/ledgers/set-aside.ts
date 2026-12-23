// SPDX-License-Identifier: MIT
/**
 * What `old-receipts.ts` and `old-links.ts` share: which tables hold receipts,
 * and the name a row's table column is given when the row is set aside.
 */
import type { Dialect } from '@adminium/engine';
import { sql, type RawBuilder } from 'kysely';

import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';

/** Stands between a table's name and the number of the row that named it; in no table's stored name. */
const MARK = '~';

export type Where = (eb: { and: (parts: unknown[]) => unknown; or: (parts: unknown[]) => unknown; (left: unknown, op: string, right: unknown): unknown }) => unknown;

const numberOf = (dialect: Dialect, table: ResolvedTable): RawBuilder<unknown> => sql`cast(${sql.ref(table.primaryKey[0]!)} as ${sql.raw(dialect === 'sqlite' ? 'text' : dialect === 'mysql' ? 'char' : 'varchar')})`;

/** A column's text with the row's own number behind it (`shop:orders~812`), cut to what the column takes. */
export function asideOf(dialect: Dialect, table: ResolvedTable, name: string): RawBuilder<unknown> {
  const id = numberOf(dialect, table);
  const width = table.table.columns.find((column) => column.name === name)?.maxLength ?? null;
  // SQLite says no width, and keeps to none.
  const cut = width === null ? sql.ref(name) : sql`substr(${sql.ref(name)}, 1, ${sql.lit(width - MARK.length)} - length(${id}))`;
  return dialect === 'mysql' ? sql`concat(${cut}, ${sql.lit(MARK)}, ${id})` : sql`${cut} || ${sql.lit(MARK)} || ${id}`;
}

/** Two texts compared as they are written: MySQL compares none of two collations otherwise (a number's text has the connection's). */
export function sameText(dialect: Dialect, a: RawBuilder<unknown>, b: RawBuilder<unknown>): RawBuilder<unknown> {
  return dialect === 'mysql' ? sql`cast(${a} as binary) = cast(${b} as binary)` : sql`${a} = ${b}`;
}

/** Whether a column's text has its ending already: a row with two names is set aside once for each. */
export function isAside(dialect: Dialect, table: ResolvedTable, name: string): RawBuilder<unknown> {
  const id = numberOf(dialect, table);
  const ending = dialect === 'mysql' ? sql`concat(${sql.lit(MARK)}, ${id})` : sql`${sql.lit(MARK)} || ${id}`;
  const long = sql.raw(dialect === 'mysql' ? 'char_length' : 'length');
  return sameText(dialect, sql`substr(${sql.ref(name)}, ${long}(${sql.ref(name)}) - ${long}(${id}))`, ending);
}

const TABLES = new WeakMap<object, ResolvedTable[]>();
/** The receipt tables of a database, whether or not their add-on is here, on, or connected to the app. */
export function receiptTablesOf(view: SnapshotView): ResolvedTable[] {
  let found = TABLES.get(view.model);
  if (found === undefined) {
    found = view.model.tables
      .filter((table) => {
        const named = (name: string) => table.columns.find((column) => column.name === name);
        return named('source_table')?.tableRef === true && named('line_table')?.tableRef === true && ['source_row', 'source_line', 'posting', 'phase', 'at'].every((name) => named(name) !== undefined);
      })
      .flatMap((table) => {
        try {
          const resolved = view.table(table.id);
          return resolved.primaryKey.length === 1 ? [resolved] : [];
        } catch {
          return [];
        }
      });
    TABLES.set(view.model, found);
  }
  return found;
}
