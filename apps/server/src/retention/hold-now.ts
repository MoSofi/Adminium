// SPDX-License-Identifier: MIT
/**
 * WHOSE ROW IT IS, ASKED AS IT GOES. A hold on somebody covers everything of
 * theirs that the nightly deletion could touch: the rows a class would delete
 * or empty, and the rows, of whatever table, that would lose a link to one.
 *
 * The keys written down before the night (`holds.ts`) say which rows the meta
 * store's own sweeps leave alone. They are no answer here: they list the rows
 * of the classes' tables only, and a hold may be placed at ten past three. So
 * the holds are read again for every portion, under a lock that placing one
 * takes too ({@link holdsLock}): a hold is either seen by the portion, or
 * placed after it was done.
 *
 * A row is a held person's when one of its links names them. Where a row would
 * only lose a link, it is theirs as well when it links to a row of theirs. Better
 * one row too many kept until the hold is lifted than one lost.
 */
import { heldSubjectKey, holdsRepo, isRowHeld, type HeldKeys, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { NamedLock } from '../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';

type Db = Kysely<SourceDatabase>;

/** Held by each portion of the deletion, and by whoever places a hold. */
export const holdsLock = (connectionId: string): NamedLock => ({ name: `records-hold:${connectionId}`, busy: 'WRITE_CONFLICT' });

export interface HoldsNow {
  /** Whether anybody is on hold at all. */
  any: boolean;
  /** What to read of a table's rows before asking about them: their key and their links. */
  columns(table: ResolvedTable): string[];
  /** Of these rows, the labels of those that are a held person's. `linking`: also those that link to a row of theirs. */
  heldAmong(db: Db, table: ResolvedTable, rows: readonly Row[], linking: boolean): Promise<Set<string>>;
}

/** The links of a table: each column, and the table it names a row of. */
function linksOf(view: SnapshotView, table: ResolvedTable): { column: string; to: string }[] {
  return view.model.relations.flatMap((one) => (one.through === null && one.from.tableId === table.id && one.from.columns.length === 1 ? [{ column: one.from.columns[0]!, to: one.to.tableId }] : []));
}

/** The holds as they are at this moment. `owners`: for each table of the app's classes, the column that says whose a row is. */
export async function holdsNow(meta: MetaDb, view: SnapshotView, connectionId: string, before: HeldKeys, owners: ReadonlyMap<string, string>): Promise<HoldsNow> {
  const people = new Map<string, Set<string>>();
  for (const hold of await holdsRepo(meta).active()) {
    if (hold.connectionId !== connectionId) continue;
    const id = view.linkTable(hold.personTable)?.id ?? hold.personTable;
    people.set(id, (people.get(id) ?? new Set()).add(hold.personKey));
  }
  const links = new Map<string, { column: string; to: string }[]>();
  const linksFor = (table: ResolvedTable) => {
    let out = links.get(table.id);
    if (out === undefined) links.set(table.id, (out = linksOf(view, table)));
    return out;
  };
  const tableHeld = (tableId: string, key: string): boolean => people.get(tableId)?.has(key) === true || isRowHeld(before, connectionId, tableId, key);
  return {
    any: people.size > 0 || before.rows.size > 0 || before.subjects.size > 0,
    columns: (table) => [...new Set([...table.primaryKey, ...linksFor(table).map((link) => link.column)])],
    async heldAmong(db, table, rows, linking) {
      const out = new Set<string>();
      if (rows.length === 0 || (people.size === 0 && before.rows.size === 0 && before.subjects.size === 0)) return out;
      const owner = owners.get(table.id);
      const toRows = new Map<string, { column: string; values: Map<string, unknown> }>();
      for (const row of rows) {
        const label = table.primaryKey.length === 0 ? '' : pkLabel(table, row);
        if (tableHeld(table.id, label) || (owner !== undefined && row[owner] != null && before.subjects.has(heldSubjectKey(connectionId, String(row[owner]))))) {
          out.add(label);
          continue;
        }
        for (const link of linksFor(table)) {
          const value = row[link.column];
          if (value === null || value === undefined) continue;
          const key = String(value);
          if (people.get(link.to)?.has(key) === true || (linking && isRowHeld(before, connectionId, link.to, key))) out.add(label);
          else if (linking && owners.has(link.to) && people.size > 0) {
            const asked = toRows.get(`${link.to}\u0000${link.column}`) ?? { column: link.column, values: new Map<string, unknown>() };
            asked.values.set(key, value);
            toRows.set(`${link.to}\u0000${link.column}`, asked);
          }
        }
      }
      for (const [spot, { column, values }] of toRows) {
        const target = view.linkTable(spot.slice(0, spot.indexOf('\u0000')));
        if (target === null || target.primaryKey.length !== 1) continue;
        const [key, whose] = [target.primaryKey[0]!, owners.get(target.id)!];
        const persons = linksFor(target).find((link) => link.column === whose);
        const held = persons === undefined ? undefined : people.get(persons.to);
        if (held === undefined) continue;
        const theirs = (await db
          .selectFrom(target.id as never)
          .select(db.dynamic.ref(key) as never)
          .where(db.dynamic.ref(key) as never, 'in', [...values.values()] as never)
          .where(db.dynamic.ref(whose) as never, 'in', [...held] as never)
          .execute()) as Row[];
        const keys = new Set(theirs.map((row) => String(row[key])));
        for (const row of rows) if (row[column] != null && keys.has(String(row[column]))) out.add(table.primaryKey.length === 0 ? '' : pkLabel(table, row));
      }
      return out;
    },
  };
}
