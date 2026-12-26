// SPDX-License-Identifier: MIT
/**
 * THE ROWS THAT ARE SOMEBODY ELSE'S, though the address looked up stands on
 * them: a child's row that names the parent's mailbox for letters
 * (`whose.ts`), a row of somebody of another name under the same address
 * (`people-list.ts`), and what is linked to such a row (the child's bills,
 * which name the mailbox too). A search or an erasure by the address leaves
 * them, and what Adminium keeps about them, as they are.
 */
import type { MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { DeclaredPeopleTable } from '../people/declared.js';
import { theirCopyRows } from './copy-rows.js';
import { rowsByKey, tableOf, type RowTarget } from './reading.js';

/** One such row, by its table's id and name: Adminium's stores name a table by either. */
export interface OthersRow extends RowTarget {
  tableName: string;
}

const spelled = (connectionId: string, table: string, key: string): string => `${connectionId}\u0000${table}\u0000${key}`;

/** The rows of others met so far, asked by row. */
export class Others {
  readonly #keys = new Set<string>();
  readonly rows: OthersRow[] = [];

  add(row: OthersRow): void {
    this.#keys.add(spelled(row.connectionId, row.table, row.key));
    this.#keys.add(spelled(row.connectionId, row.tableName, row.key));
    this.rows.push(row);
  }

  get none(): boolean {
    return this.rows.length === 0;
  }

  /** Whether this row (its table by id or by name) is somebody else's. */
  has(connectionId: unknown, table: unknown, key: unknown): boolean {
    return this.#keys.size > 0 && typeof connectionId === 'string' && typeof table === 'string' && this.#keys.has(spelled(connectionId, table, String(key)));
  }
}

/** The rows `except` names on this database, and those linked to them, put with the others. Answers the key values of the named rows, by table. */
export async function gatherOthers(others: Others, input: { meta: MetaDb; connectionId: string; db: Kysely<SourceDatabase>; view: SnapshotView; declared: readonly DeclaredPeopleTable[]; except: readonly RowTarget[] }): Promise<void> {
  const { connectionId, db, view } = input;
  const here = input.except.filter((one) => one.connectionId === connectionId);
  if (here.length === 0) return;
  const add = (table: ResolvedTable, key: string) => others.add({ connectionId, table: table.id, tableName: table.name, key });
  // A row two people may be on (`as`) is asked about by the person on it (`held-who.ts`), never as a whole.
  for (const one of here) {
    const table = one.as === undefined ? tableOf(view, one.table) : null;
    if (table !== null) add(table, one.key);
  }
  for (const entry of input.declared) {
    const owner = tableOf(view, entry.table);
    if (owner === null) continue;
    const named = here.filter((one) => one.table === owner.id);
    if (named.length === 0) continue;
    const ownRows: Row[] = [];
    for (const one of named) ownRows.push(...(await rowsByKey(db, owner, one.key)));
    const pks = owner.primaryKey.length === 1 ? ownRows.map((row) => row[owner.primaryKey[0]!]) : [];
    for (const { table, rows } of await theirCopyRows({ db, view, shared: { meta: input.meta, connectionId }, copies: entry.copies, posted: entry.posted, address: '', pks, ownRows, ownTable: owner, tableOf: (id) => tableOf(view, id), linksOnly: true })) {
      for (const row of rows) add(table, row.key);
    }
  }
}
