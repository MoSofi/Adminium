// SPDX-License-Identifier: MIT
/**
 * How the search and the erasure of a person's data read a stored row: an
 * address compared as it is kept, a row as the download writes it, and which
 * installs still hold their tables. No store is asked here, so the search
 * (`sources.ts`) and the stores it asks (`held-tables.ts`) both read it.
 */
import { sql } from 'kysely';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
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
