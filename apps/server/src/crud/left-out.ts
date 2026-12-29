// SPDX-License-Identifier: MIT
/**
 * What a column holds when a new row leaves it out, as far as it can be told
 * before the row is written: the default the database gives it — and whether
 * that is a value the writer was allowed to choose. A leaf: the rules, a
 * role's create limit and the public door all read it.
 */
import type { EffectiveColumn } from '../connections/effective-schema.js';
import type { ResolvedTable } from './identifiers.js';
import { booleanOf, sameValue } from './write-values.js';

/** Types whose bare default is a number, a boolean or a typed NULL, not text. */
const SCALAR_DEFAULT_TYPES: ReadonlySet<string> = new Set(['boolean', 'integer', 'bigint', 'decimal', 'float']);

/** A text default MySQL keeps as an expression: `_utf8mb4\'desk\'`. */
const MYSQL_TEXT_DEFAULT = /^\(?_[a-z0-9]+\\?'([^'\\]*)\\?'\)?$/i;

/**
 * The value a literal database default stores, as the write path reads one:
 * `'away'::character varying` and `'away'` are `away` (MySQL 8 hands the bare
 * word), `true` is true, `3` is `3`. `undefined` for no default, or for one
 * worked out when the row is made (a clock, an expression).
 */
export function literalDefault(
  value: EffectiveColumn['default'] | undefined,
  /** The column's type: a text default is its text, even `true` or `a::b`. */
  logicalType?: string,
): unknown {
  if (value === null || value === undefined || value.kind !== 'literal') return undefined;
  const text = value.text.trim();
  const quoted = /^'((?:[^']|'')*)'(?:::.*)?$/s.exec(text);
  if (quoted !== null) return (quoted[1] ?? '').replace(/''/g, "'");
  if (logicalType !== undefined && !SCALAR_DEFAULT_TYPES.has(logicalType)) return value.text;
  const bare = text.replace(/::.*$/s, '');
  if (/^null$/i.test(bare)) return null;
  if (/^(true|false)$/i.test(bare)) return bare.toLowerCase() === 'true';
  return bare;
}

/** A column's literal default as a stored row would hand it back: an unticked box is `false`, a count is a number. */
export function storedDefault(column: Pick<EffectiveColumn, 'default' | 'logicalType'>): unknown {
  const value = literalDefault(column.default, column.logicalType);
  if (value === undefined || value === null) return value;
  if (column.logicalType === 'boolean') return booleanOf(value) ?? value;
  return typeof value === 'string' && SCALAR_DEFAULT_TYPES.has(column.logicalType) && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value;
}

/** The literal defaults of a table's columns, by column. */
export function literalDefaultsOf(columns: readonly EffectiveColumn[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    const value = storedDefault(column);
    if (value !== undefined && value !== null) out[column.name] = value;
  }
  return out;
}

/** A column whose values are limited, left out of a new row, and the default it would hold (null: worked out by the database, so not known). */
export interface LeftOut {
  column: string;
  value: string | number | boolean | null;
}

/**
 * The columns whose values are limited (a role's `creatableValues`, a
 * public entry's `writableValues`) that a new row leaves out although the
 * default they then hold is none of them: leaving one out would be a way to
 * choose the value that may not be sent. Judged on the WHOLE new row —
 * `sent` answers for every column the writer, the entry or Adminium gives it.
 *
 * No default is no choice: the column stays empty. Nor is the state every row
 * of the table starts in. A default only the database can work out is not
 * known here, so it is none of the values.
 */
export function leftOutChoices(
  limited: Readonly<Record<string, readonly (string | number | boolean)[]>> | undefined,
  table: Pick<ResolvedTable, 'table'>,
  sent: (column: string) => boolean,
): LeftOut[] {
  const out: LeftOut[] = [];
  for (const [name, allowed] of Object.entries(limited ?? {})) {
    if (sent(name)) continue;
    const column = table.table?.columns.find((candidate) => candidate.name === name);
    if (column === undefined || (column.default ?? null) === null) continue;
    const value = column.default?.kind === 'expression' ? (MYSQL_TEXT_DEFAULT.exec(column.default.text.trim())?.[1] ?? undefined) : storedDefault(column);
    if (value === null) continue;
    if (value !== undefined && allowed.some((one) => sameValue(one, value))) continue;
    const states = table.table?.states;
    if (value !== undefined && states?.column === name && sameValue(states.initial, value)) continue;
    out.push({ column: name, value: (value ?? null) as LeftOut['value'] });
  }
  return out;
}

/** The first of {@link leftOutChoices}, or null. */
export const leftOutChoice = (...asked: Parameters<typeof leftOutChoices>): LeftOut | null => leftOutChoices(...asked)[0] ?? null;

/** Whether a row names a column at all: one sent empty is a choice the column's own rules judge. */
export const gives = (row: Readonly<Record<string, unknown>>) => (column: string): boolean => Object.prototype.hasOwnProperty.call(row, column) && row[column] !== undefined;
