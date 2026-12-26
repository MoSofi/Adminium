// SPDX-License-Identifier: MIT
/**
 * THE ANNOUNCED FIGURES A SAVE MOVED ON ROWS NOBODY WROTE, until they are told
 * (`settled-told.ts`): one entry a row, however many steps of the save moved
 * it, and none for a row the save's postings tell of already.
 */
import type { ResolvedTable } from './identifiers.js';
import type { PostedOutcome } from './ledger-write.js';
import type { Row } from './mask.js';

/** A figure a write's settle moved on another row (`rules.announce`): told after the commit, as a change nobody made by hand. */
export interface SettledMove {
  table: ResolvedTable;
  pk: Row;
  /** The announced columns as they stood before the settle. */
  was: Row;
  changed: string[];
  /** For an announced figure that was nothing yet: what it comes to while no row is below the record. */
  unfed?: Row | undefined;
  /** A row this same save made: it was told as a new row, and only who waits for the figure hears it moved. */
  made?: true | undefined;
  /** It was told as the save left it, so an open screen shows the figure already. */
  shown?: true | undefined;
}

/** A row of a save, by its table and its key; `row`: as it was told. */
export interface SavedRow {
  table: ResolvedTable;
  pk: Row;
  row?: Row | undefined;
}
export const savedRowId = ({ table, pk }: SavedRow): string => `${table.id}\u0000${JSON.stringify(Object.keys(pk).sort().map((column) => String(pk[column])))}`;

/** One move a row: from the figures as the first settle found them, over everything a save moved. */
export function mergedMoves(moves: readonly SettledMove[]): SettledMove[] {
  const rows = new Map<string, SettledMove>();
  for (const move of moves) {
    const seen = rows.get(savedRowId(move));
    if (seen === undefined) rows.set(savedRowId(move), { ...move, was: { ...move.was }, changed: [...move.changed] });
    else {
      seen.was = { ...move.was, ...seen.was };
      seen.changed = [...new Set([...seen.changed, ...move.changed])];
    }
  }
  return [...rows.values()];
}

/**
 * A row whose figures the settles moved AND a posting of the save moved or
 * wrote is told by the posting (`ledgers/announce.ts`), once: its row as it
 * was takes the figures as the settles found them. The moves left to tell.
 */
export function toldByPostings(moves: readonly SettledMove[], postings: readonly PostedOutcome[]): SettledMove[] {
  return mergedMoves(moves).filter((move) => {
    const id = savedRowId(move);
    const was = move.made === true ? { ...move.was, ...move.unfed } : move.was;
    for (const call of postings) {
      const moved = (call.announced ?? []).find((one) => savedRowId(one) === id);
      if (moved !== undefined) {
        moved.was = { ...moved.was, ...was };
        return false;
      }
      const wrote = call.written.find((one) => one.before !== null && savedRowId({ table: one.table, pk: Object.fromEntries(Object.keys(move.pk).map((column) => [column, one.row[column]])) }) === id);
      if (wrote !== undefined) {
        wrote.before = { ...wrote.before, ...was };
        // Told whoever listens to the ledger's own rows or not: a figure of it moved.
        call.announced = [...(call.announced ?? []), { table: move.table, pk: move.pk, was, changed: move.changed }];
        return false;
      }
    }
    return true;
  });
}
