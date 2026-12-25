// SPDX-License-Identifier: MIT
/**
 * WHAT AN ERASED FIELD BECOMES. One rule for a person's own row, a copy of
 * them on another row, their outbox mail, and the images the audit log and
 * the removed-row history keep of those rows:
 *
 *  - NULL wherever the column takes it;
 *  - a yes/no that may not be empty reads "no" (false, or 0 where the
 *    database keeps it as a number), as "delete my details" writes it
 *    (`publicAccess[].forget`, `routes/public` `DELETE /public/account`);
 *  - text that may not be empty:
 *      - on a unique column, a value of its own, never `''` (a second
 *        erased person's `''` would collide): `erased-<12 hex>`, and on an
 *        address column `erased-<12 hex>@erased.invalid`, a reserved domain
 *        no mail is ever sent to (`outbox/sender.ts` `reservedAddress`);
 *      - on the column that names the person, "Erased person" in the
 *        install's language (D21; see `erasedNameOf`);
 *      - otherwise `''`;
 *  - JSON of theirs that may not be empty (a design's words) reads as an
 *    empty value of its own kind: `[]` where it held a list, else `{}`;
 *  - anything else that may not be empty (a number, a date, a choice, also
 *    one kept as text that a check holds to its list) is left as it is, and
 *    said so: the erasure counts it under `left`.
 *
 * A column the database works out itself (generated) is never written.
 */
import { randomBytes } from 'node:crypto';

import type { Dialect } from '@adminium/engine';

import type { ResolvedTable } from '../crud/identifiers.js';

/** The reserved domain an erased unique address is written on. */
export const ERASED_DOMAIN = 'erased.invalid';

/** An address on that domain: an erased account's, or an erased row's. Nobody types one in, and no account with one comes back. */
export const isErasedAddress = (email: string): boolean => email.trim().toLowerCase().endsWith(`@${ERASED_DOMAIN}`);

/** What a column is to the person: their address, their name, another field of theirs, or their details kept as JSON. */
export type ErasedRole = 'email' | 'name' | 'other' | 'json';

/** What the rule reads of a column. */
export interface ColumnFacts {
  nullable: boolean;
  logicalType: string;
  unique: boolean;
  maxLength: number | null;
  generated: boolean;
  /** Text that may only be one of a list: the database refuses any blank for it. */
  choice?: boolean;
}

const TEXT = new Set(['text', 'varchar']);

/** A column's facts, from the table's model (unique: on its own, in a unique constraint, or a unique index). */
export function columnFacts(table: ResolvedTable, name: string): ColumnFacts | null {
  const column = table.table.columns.find((one) => one.name === name);
  const resolved = table.columns.get(name);
  if (column === undefined || resolved === undefined) return null;
  const unique =
    column.isUnique === true ||
    (table.table.uniques ?? []).some((one) => one.columns.includes(name)) ||
    (table.table.indexes ?? []).some((one) => one.unique && !one.primary && one.columns.includes(name));
  return { nullable: resolved.nullable, logicalType: resolved.logicalType, unique, maxLength: column.maxLength ?? null, generated: column.isGenerated === true, choice: (column.enumRef ?? null) !== null };
}

/** A value of its own for a unique column: never the same twice. */
function uniqueToken(role: ErasedRole, maxLength: number | null): string {
  const id = randomBytes(6).toString('hex');
  const value = role === 'email' ? `erased-${id}@${ERASED_DOMAIN}` : `erased-${id}`;
  return maxLength !== null && value.length > maxLength ? value.slice(0, maxLength) : value;
}

/**
 * A stored JSON object or list, parsed when an engine hands it back as text
 * (SQLite, at times MySQL). Any other text is itself: Postgres hands a JSON
 * string back already read, and "12" is no number to be made of it.
 */
export function parsedJson(value: unknown): unknown {
  if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** Whether the rule can empty a column at all (see the header): never a generated one, nor a non-empty one it has no blank for. */
export function canBlank(facts: ColumnFacts, role: ErasedRole): boolean {
  if (facts.generated) return false;
  return facts.nullable || role === 'json' || facts.logicalType === 'boolean' || (TEXT.has(facts.logicalType) && facts.choice !== true);
}

/**
 * THE COLUMNS OF A ROW THE ERASURE EMPTIES, of `columns` (each with what it
 * is to the person): those it can write a blank to, and those already blank.
 * One answer for the row's write (`erase-rows.ts`), the files the erasure
 * deletes with a copy row, and the files the search lists for it: a file in
 * a column the erasure cannot empty stays, so it is never said to go.
 */
export function erasedColumns(table: ResolvedTable, row: Readonly<Record<string, unknown>>, columns: ReadonlyMap<string, ErasedRole>, erasedName: string): string[] {
  return [...columns].flatMap(([column, role]) => {
    const facts = columnFacts(table, column);
    return facts !== null && (alreadyBlank(row[column], facts, role, erasedName) || canBlank(facts, role)) ? [column] : [];
  });
}

/**
 * What one field becomes (see the header), or `{left: true}` when the column
 * cannot be emptied. `current` is the value it holds now: an empty JSON value
 * keeps its kind.
 */
export function blankValue(facts: ColumnFacts, role: ErasedRole, dialect: Dialect, erasedName: string, current?: unknown): { value: unknown } | { left: true } {
  if (!canBlank(facts, role)) return { left: true };
  if (facts.nullable) return { value: null };
  if (role === 'json') return { value: Array.isArray(parsedJson(current)) ? '[]' : '{}' };
  if (facts.logicalType === 'boolean') return { value: dialect === 'postgres' ? false : 0 };
  if (facts.unique) return { value: uniqueToken(role, facts.maxLength) };
  if (role === 'name') return { value: facts.maxLength !== null && erasedName.length > facts.maxLength ? erasedName.slice(0, facts.maxLength) : erasedName };
  return { value: '' };
}

/** What the erasure writes in a unique column, exactly: `erased-<12 hex>`, on an address column `@erased.invalid` after it. */
const ERASED_TOKEN = /^erased-[0-9a-f]{12}(?:@erased\.invalid)?$/;

/**
 * Whether a unique column's value is one the erasure wrote: the token
 * exactly, or (in a column too short for all of it) its first `maxLength`
 * characters, as `uniqueToken` cuts it. A real value that merely starts with
 * `erased-` (`erased-bob@example.com`) is somebody's, and is erased.
 */
export function isErasedToken(value: string, role: ErasedRole, maxLength: number | null): boolean {
  if (ERASED_TOKEN.test(value)) return true;
  const shape = role === 'email' ? `erased-${'x'.repeat(12)}@${ERASED_DOMAIN}` : `erased-${'x'.repeat(12)}`;
  if (maxLength === null || shape.length <= maxLength || value.length !== maxLength) return false;
  for (let at = 0; at < maxLength; at += 1) {
    const ch = value[at]!;
    if (at >= 7 && at < 19 ? !/[0-9a-f]/.test(ch) : ch !== shape[at]) return false;
  }
  return true;
}

/** Whether a stored value is already what the rule would write (nothing to do, nothing to count). */
export function alreadyBlank(value: unknown, facts: ColumnFacts, role: ErasedRole, erasedName: string): boolean {
  if (value === null || value === undefined) return true;
  if (facts.nullable) return false;
  if (role === 'json') {
    const held = parsedJson(value);
    return Array.isArray(held) ? held.length === 0 : typeof held === 'object' && held !== null && Object.keys(held).length === 0;
  }
  if (facts.logicalType === 'boolean') return value === false || value === 0 || value === '0';
  if (typeof value !== 'string') return false;
  if (facts.unique) return isErasedToken(value, role, facts.maxLength);
  return role === 'name' ? value === erasedName || value === '' : value === '';
}
