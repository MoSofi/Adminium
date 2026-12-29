// SPDX-License-Identifier: MIT
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';

/**
 * The single-column foreign key `column` of `table` points along, from the
 * snapshot's relations (declared keys and accepted ones first), else the
 * column's own `references`. Null when the column is not one — a slot that
 * reads through it then has no value, and a required one fails the render
 * by name rather than being filled from a guess.
 */
export function outboundKey(view: SnapshotView, table: ResolvedTable, column: string): { tableId: string; column: string } | null {
  const best = view.model.relations
    .filter(
      (relation) =>
        relation.through === null &&
        relation.from.tableId === table.id &&
        relation.from.columns.length === 1 &&
        relation.from.columns[0] === column &&
        relation.to.columns.length === 1,
    )
    .sort((a, b) => b.confidence - a.confidence)[0];
  if (best !== undefined) return { tableId: best.to.tableId, column: best.to.columns[0] as string };
  return table.table.columns.find((candidate) => candidate.name === column)?.references ?? null;
}
