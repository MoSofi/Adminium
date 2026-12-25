// SPDX-License-Identifier: MIT
/**
 * How the search and the erasure of a person's data read a stored row: an
 * address compared as it is kept, a row as the download writes it, and which
 * installs still hold their tables. No store is asked here, so the search
 * (`sources.ts`) and the stores it asks (`held-tables.ts`) both read it.
 */
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { parseRecordId } from '../crud/records.js';
import { rowKeyOf } from '../payments/payables.js';
import { parsedJson } from './erase-values.js';
import { plainValue } from './values.js';

/** A manifest reader that never touches a credential (finding and erasing read stored manifests only). */
export const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error('finding a person never stores a credential');
  },
  decrypt: (): string => {
    throw new Error('finding a person never reads a credential');
  },
};

/** Apps whose tables are still there. */
export const PRESENT = new Set(['installed', 'disabled']);

/** `lower(trim(column)) = address`: the address as stored, in either case, spaces around it or not. */
export const addressIs = (column: string, address: string) => sql<boolean>`lower(trim(${sql.ref(column)})) = ${address}`;

/**
 * A row as the download writes it: every column but the secret ones. `json`
 * names the columns that keep JSON, written as the value they hold whatever
 * the engine handed back (SQLite keeps it as text).
 */
export function exported(table: ResolvedTable, row: Row, only?: ReadonlySet<string>, json?: ReadonlySet<string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(row)) {
    const column = table.columns.get(name);
    if (column?.secret === true) continue;
    if (only !== undefined && !only.has(name) && !table.primaryKey.includes(name)) continue;
    out[name] = plainValue(json?.has(name) === true ? parsedJson(value) : value);
  }
  return out;
}

/** A table of the view, or null when it is gone (or private: the view has none). */
export function tableOf(view: SnapshotView, name: string): ResolvedTable | null {
  try {
    return view.table(name);
  } catch {
    return null;
  }
}

/** One row that says who somebody is, named by its key. */
export interface RowTarget {
  connectionId: string;
  table: string;
  key: string;
  /** On a row that names two people (`holders`: who paid for a card, who it is for), which of them: the entry's `forgotten` mark. */
  as?: string | undefined;
}

/** A row's name alone, whatever else is known of it. */
export const targetOf = ({ connectionId, table, key, as }: RowTarget): RowTarget => ({ connectionId, table, key, ...(as === undefined ? {} : { as }) });

export const sameRow = (a: RowTarget, b: RowTarget): boolean => a.connectionId === b.connectionId && a.table === b.table && a.key === b.key && a.as === b.as;

/** One exact number, and the country its local spellings are read in. */
export interface PhoneTarget {
  e164: string;
  country: string | null;
}

/** What the keyed hash of somebody with no address is made from: their one row (`children.ts`). */
export const ROW_SUBJECT = 'row:';
export const rowSubject = (one: RowTarget): string => `${ROW_SUBJECT}${JSON.stringify([one.connectionId, one.table, one.key, ...(one.as === undefined ? [] : [one.as])])}`;

/** The row of a table with this key, as `rowKeyOf` spells it. */
export async function rowsByKey(db: Kysely<SourceDatabase>, table: ResolvedTable, key: string): Promise<Row[]> {
  let pk: Row;
  try {
    pk = parseRecordId(table, key);
  } catch {
    return [];
  }
  const rows = (await db
    .selectFrom(table.id as never)
    .selectAll()
    .where(sql<boolean>`(${sql.join(table.primaryKey.map((column) => sql<boolean>`${sql.ref(column)} = ${pk[column] as never}`), sql` and `)})`)
    .limit(1)
    .execute()) as Row[];
  return rows.filter((row) => rowKeyOf(table, row) === key);
}
