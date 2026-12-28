// SPDX-License-Identifier: MIT
/**
 * WHAT OF A PERSON'S STILL RUNS, told before they are erased.
 *
 * An erasure empties a person's details and ends nothing: a member erased is
 * a member still, without a name or an address, billed and invited into the
 * void. Whoever erases them has to know it first, so the preview names it.
 *
 * Read from what the app says of its record classes, never guessed from a
 * table's name:
 *
 *  - `keep.while` names what holds a person (a membership, a pack): a row of
 *    theirs holds them while its `open` column says so, or up to the day
 *    `until` names.
 *  - else a class whose time starts at a day of the row itself (`keep.from`:
 *    the day they leave) and whose table has states: a row with no such day
 *    yet, or one still to come, runs on, unless its state leads nowhere.
 *
 * Counted by table, for the preview alone: nothing here is written, and an
 * erasure is refused by none of it.
 */
import type { RecordClass } from '@adminium/manifest';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { dayAtVenue } from '../crud/states.js';
import { venueDay } from '../crud/venue-time.js';

/** Rows of theirs on one table that still run. */
export interface StillRunning {
  connectionId: string;
  table: string;
  app: string;
  label: string;
  count: number;
}

interface Asked {
  classes: readonly RecordClass[];
  /** A table of the app, by its ref; null when it is not here. */
  table: (ref: string) => ResolvedTable | null;
  /** The rows of a table that link to the person by this column. */
  rowsOf: (table: ResolvedTable, column: string) => Promise<Row[]>;
  now: number;
  /** The business's time zone. */
  zone: string;
}

/** The app's rows of theirs that still run, by table. */
export async function stillRunning(asked: Asked): Promise<{ table: ResolvedTable; count: number }[]> {
  // The business's day, and a moment's day there too.
  const today = venueDay(new Date(asked.now), asked.zone);
  const ahead = (table: ResolvedTable, column: string, row: Row): boolean => {
    const day = dayAtVenue(table.columns.get(column)?.logicalType, row[column], asked.zone);
    return day !== null && day >= today;
  };
  const counts = new Map<string, { table: ResolvedTable; count: number }>();
  const count = async (ref: string, column: string, runs: (row: Row, table: ResolvedTable) => boolean): Promise<void> => {
    const table = asked.table(ref);
    if (table === null || !table.columns.has(column) || counts.has(table.id)) return;
    const running = (await asked.rowsOf(table, column)).filter((row) => runs(row, table)).length;
    if (running > 0) counts.set(table.id, { table, count: running });
  };
  for (const source of asked.classes.flatMap((one) => one.keep.while ?? [])) {
    const { open, until } = source;
    // A day counted on from somewhere else is not worked out here: the row's own word says enough.
    if (open === undefined && typeof until !== 'string') continue;
    await count(source.table, source.person, (row, table) => (open === undefined || open.in.includes(String(row[open.column]))) && (typeof until !== 'string' || row[until] === null || row[until] === undefined || ahead(table, until, row)));
  }
  for (const one of asked.classes) {
    const [from] = one.keep.from;
    if (one.keep.from.length !== 1 || from === undefined) continue;
    for (const [ref, column] of Object.entries(one.person ?? {})) {
      await count(ref, column, (row, table) => {
        const states = table.table.states;
        if (states === undefined || !table.columns.has(from)) return false;
        // Where no move leads on, it is over, whatever day was written.
        if ((states.moves[String(row[states.column])] ?? []).length === 0) return false;
        return row[from] === null || row[from] === undefined || ahead(table, from, row);
      });
    }
  }
  return [...counts.values()];
}
