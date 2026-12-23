// SPDX-License-Identifier: MIT
/**
 * The gated read a `via` entry is held through: the key's own read of the
 * table the row names, with its filters as of now. The entry it names by its
 * ref, else the one entry of that table on the key that reads and holds; the
 * install check keeps it to one. Null where there is none, and then nothing
 * is held through it.
 */
import type { SnapshotView } from '../crud/identifiers.js';
import type { HoldsTarget } from './holds.js';
import { mandatoryAt } from './relative-filters.js';
import type { CompiledScope } from './scope.js';

export function gatedReadOf(scope: CompiledScope, view: SnapshotView, now: number): (table: string, ref?: string) => HoldsTarget | null {
  return (tableId, ref) => {
    const named = ref === undefined ? undefined : scope.byRef.get(ref);
    const found = ref === undefined ? [...scope.byRef.values()].filter((one) => one.table === tableId && one.holds !== undefined && one.actions.has('read')) : named === undefined ? [] : [named];
    if (found.length !== 1) return null;
    const gated = found[0]!;
    // A named entry reads that table with holds too, or it holds nothing.
    if (gated.table !== tableId || gated.holds === undefined || !gated.actions.has('read')) return null;
    return { holds: gated.holds, where: mandatoryAt(gated.where, view.table(tableId), scope.timezone, new Date(now)) };
  };
}
