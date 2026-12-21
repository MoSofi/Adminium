// SPDX-License-Identifier: MIT
/**
 * A PERSON'S SPECIAL ROWS, found by the person and never by an address: what
 * an erasure takes, and what a download may say of them.
 *
 * Such a row is somebody's by its `subject`. A child has no address of their
 * own, and what was said for them carries their guardian's sign-in, so it is
 * found by the child's own row: erased with the child, and left when the
 * guardian is erased.
 *
 * An erasure takes the rows and their files for good. A download holds none
 * of them: it is a file, made by a member of staff, that waits on this server
 * and then on somebody's computer, and a consent withdrawn tomorrow would not
 * reach it. It says how many there are and that the person reads them where
 * they gave them.
 */

import { sql, type Kysely } from 'kysely';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { onSpecialRows, removeSpecialRows, type SpecialFilesDeps } from './rows.js';

export interface SpecialPersonDeps extends SpecialFilesDeps {
  manager: Pick<ConnectionManager, 'data'>;
  installs: () => Promise<AddOnInstalls>;
}

/** One of the person's own rows, by its table's id. */
export interface PersonAt {
  connectionId: string;
  table: string;
  key: string;
}

export interface SpecialHeld {
  connectionId: string;
  table: string;
  label: string;
  count: number;
}

/** Each special table of a database that keeps something about these people, with the rows' keys. */
async function* rowsAbout(deps: SpecialPersonDeps, people: readonly PersonAt[]): AsyncGenerator<{ connectionId: string; table: ResolvedTable; db: Kysely<SourceDatabase>; rows: Row[] }> {
  for (const connectionId of [...new Set(people.map((one) => one.connectionId))]) {
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(deps.meta, connectionId);
    } catch {
      continue;
    }
    const special = view.model.tables.filter((table) => table.special !== undefined);
    if (special.length === 0) continue;
    const { db } = await deps.manager.data(connectionId);
    const installs = await deps.installs();
    const mine = people.filter((one) => one.connectionId === connectionId);
    for (const one of special) {
      const table = view.table(one.id);
      const subject = one.special!.subject;
      const link = view.model.relations.find((relation) => relation.through === null && relation.from.tableId === one.id && relation.from.columns.length === 1 && relation.from.columns[0] === subject);
      const rows: Row[] = [];
      for (const person of mine) {
        let query = db.selectFrom(one.id as never).selectAll();
        if (link !== undefined && link.to.tableId === person.table) query = query.where(sql.ref(subject), '=', person.key as never);
        // An add-on's: the person by their table's stored name, beside the key.
        else if (link === undefined && table.columns.has('person_table')) query = query.where(sql.ref(subject), '=', person.key as never).where(sql.ref('person_table'), '=', installs.refOf(connectionId, person.table));
        else continue;
        rows.push(...((await onSpecialRows(table, () => query.execute())) as Row[]));
      }
      if (rows.length > 0) yield { connectionId, table, db, rows };
    }
  }
}

/** Erases what every special table keeps about these people, files included. Answers how many rows went, per table. */
export async function eraseSpecialOf(deps: SpecialPersonDeps, people: readonly PersonAt[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for await (const { connectionId, table, db, rows } of rowsAbout(deps, people)) {
    const gone = await removeSpecialRows(deps, { connectionId, table, db }, rows);
    if (gone > 0) out[table.id] = (out[table.id] ?? 0) + gone;
  }
  return out;
}

/** What is kept about these people, counted: for a preview of an erasure, and the line a download holds in its place. */
export async function specialHeldOf(deps: SpecialPersonDeps, people: readonly PersonAt[]): Promise<SpecialHeld[]> {
  const out: SpecialHeld[] = [];
  for await (const { connectionId, table, rows } of rowsAbout(deps, people)) out.push({ connectionId, table: table.id, label: table.table.label ?? table.name, count: rows.length });
  return out;
}

