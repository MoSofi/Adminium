// SPDX-License-Identifier: MIT
/**
 * The rows a write's refusal speaks of, when they are not the row written.
 *
 * A move of one row can move a linked row too (a stay's room change marks
 * the old room for cleaning and the new one occupied), and the linked row's
 * own rules may refuse that move. The refusal then speaks of the linked
 * row — its state, its lock, its limits — and whoever is told it is judged
 * against that table's read, not the table they wrote (`refusal-scrub.ts`).
 * The innermost mark wins: a refusal already marked keeps its table.
 *
 * And a refusal about the row written can repeat a figure read from ANOTHER
 * row: a payment is refused by its invoice's balance, a ticket by its event's
 * size, a line by its order's state, a move by its shift's start. Such a
 * figure is marked with the rows it was read from ({@link figureFrom}), and
 * is told only to somebody who may read each of them.
 *
 * Both are marks on the error, never in its details: they leave with nobody.
 */
const TABLE = Symbol('adminium.refusalTable');
const FIGURES = Symbol('adminium.refusalFigures');

/** A row, or a table whose rows were counted, that a refusal was read from. */
export interface RefusalSource {
  /** The table's name or id. */
  table: string;
  /** The one row, by a column that names it, or several by a list of values: each has to be within the caller's reach too. Absent: rows of the table together. */
  row?: { column: string; value: unknown } | undefined;
  /** The columns the figure was worked out from, where the refusal does not name them itself. */
  columns?: readonly string[] | undefined;
}

/** The same error, marked as a refusal about `table` (a table name or id) and its row, unless it is marked already. */
export function refusedOn<T>(error: T, table: string, row?: RefusalSource['row']): T {
  if (typeof error === 'object' && error !== null && !Object.prototype.hasOwnProperty.call(error, TABLE)) {
    Object.defineProperty(error, TABLE, { value: { table, row } satisfies RefusalSource, enumerable: false });
  }
  return error;
}

/** The row a refusal was marked as being about, or undefined when it is about the row written. */
export function refusalAbout(error: unknown): RefusalSource | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  return (error as { [TABLE]?: RefusalSource })[TABLE];
}

/** The table a refusal was marked as being about, or undefined when it is about the table written. */
export function refusalTableOf(error: unknown): string | undefined {
  return refusalAbout(error)?.table;
}

/** The same error, marked with the rows its figure was read from, unless it is marked already. */
export function figureFrom<T>(error: T, sources: readonly RefusalSource[]): T {
  if (typeof error === 'object' && error !== null && !Object.prototype.hasOwnProperty.call(error, FIGURES)) {
    Object.defineProperty(error, FIGURES, { value: sources, enumerable: false });
  }
  return error;
}

/** The rows a refusal's figure was read from, or undefined when nobody said. */
export function figureSourcesOf(error: unknown): readonly RefusalSource[] | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  return (error as { [FIGURES]?: readonly RefusalSource[] })[FIGURES];
}
