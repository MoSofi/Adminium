// SPDX-License-Identifier: MIT
/**
 * THE ANNOUNCED FIGURES A SAVE MOVED ON ROWS NOBODY WROTE, until they are told
 * (`settled-told.ts`): one entry a row, however many steps of the save moved
 * it, and none for a row the save's postings tell of already.
 */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from './identifiers.js';
import type { PostedOutcome } from './ledger-write.js';
import type { Row } from './mask.js';
import { fetchByPk } from './records.js';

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
  /** The whole row as the save left it, read in its own transaction. */
  now?: Row | undefined;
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
      seen.now = move.now ?? seen.now;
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
        moved.now ??= move.now;
        return false;
      }
      const wrote = call.written.find((one) => one.before !== null && savedRowId({ table: one.table, pk: Object.fromEntries(Object.keys(move.pk).map((column) => [column, one.row[column]])) }) === id);
      if (wrote !== undefined) {
        wrote.before = { ...wrote.before, ...was };
        // Told whoever listens to the ledger's own rows or not: a figure of it moved.
        call.announced = [...(call.announced ?? []), { table: move.table, pk: move.pk, was, changed: move.changed, now: move.now }];
        return false;
      }
    }
    return true;
  });
}

/** How many rows one read names. */
const AT_ONCE = 400;

/** The rows named, each as it now stands, by {@link savedRowId}: those of one table read together, by the key they are named by. */
export async function movedRowsNow(db: Kysely<SourceDatabase>, named: readonly SavedRow[]): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  const asked = new Map(named.map((one) => [savedRowId(one), one]));
  const tables = new Map<string, { id: string; keyColumn: string; key: unknown }[]>();
  for (const [id, { table, pk }] of asked) {
    const [keyColumn, ...more] = Object.keys(pk);
    if (keyColumn === undefined || more.length > 0) continue;
    const name = `${table.id}\u0000${keyColumn}`;
    tables.set(name, [...(tables.get(name) ?? []), { id, keyColumn, key: pk[keyColumn] }]);
  }
  for (const [name, rows] of tables) {
    if (rows.length < 2) continue;
    const { keyColumn } = rows[0]!;
    for (let from = 0; from < rows.length; from += AT_ONCE) {
      const some = rows.slice(from, from + AT_ONCE);
      const read = (await db.selectFrom(name.split('\u0000')[0]!).selectAll().where((eb) => eb(db.dynamic.ref(keyColumn), 'in', some.map((one) => one.key) as never)).execute()) as Row[];
      const found = new Map(read.map((row) => [String(row[keyColumn]), row]));
      for (const one of some) {
        const row = found.get(String(one.key));
        if (row !== undefined) out.set(one.id, row);
      }
    }
  }
  // One alone, or one whose key reads back spelled otherwise, is read by itself.
  for (const [id, { table, pk }] of asked) {
    const row = out.get(id) ?? (await fetchByPk(db, table, pk));
    if (row !== undefined) out.set(id, row);
  }
  return out;
}
