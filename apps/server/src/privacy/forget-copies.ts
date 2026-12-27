// SPDX-License-Identifier: MIT
/**
 * "DELETE MY DETAILS", ON THE ROWS LINKED TO THE PERSON: what `forget.copies`
 * adds to the public delete.
 *
 * The person proved their mailbox moments ago and is signed in on their own
 * row, so that row's key is the only thing that says what is theirs. A row is
 * found by the declared link to that key and by nothing else: never by an
 * address or a name, so a row that merely holds the same typed address, with
 * no link to them, is somebody else's to answer for and stays as it is.
 *
 * On such a row the declared copies kept through that link are emptied, as
 * the staff erasure empties them (`erase-rows.ts`, `erase-values.ts`). Never a
 * key, a link or a secret. A table the law keeps stays whole, but for a copy
 * declared `evenIfKept`, which goes whether or not the app says `forget.copies`.
 *
 * A copy reached through its row's parents (an order line, through their
 * order) is found the same way: by the chain of links from its row to their
 * key, checked against the database's foreign keys, and only its own columns.
 *
 * What an add-on was handed of them goes with it, where the app says a posting
 * carries its people ({@link handedOverRows}).
 *
 * The writes are direct, inside the transaction that empties the person's own
 * row: all of it happens or none does. Not a save: a save would judge the
 * booking again, move or lock on a state, stamp, mail and fire the app's rules.
 * A second run finds every column already blank and writes nothing.
 *
 * A file such a copy names goes as well, once the delete stands
 * ({@link rowsWithFiles}), as it does when staff erase the person.
 */
import type { Dialect } from '@adminium/engine';
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { DeclaredCopy } from '../people/declared.js';
import { fileColumnsOf } from '../files/column-judge.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { rowKeyOf } from '../payments/payables.js';
import { chainLeadsTo, chainOf, linkColumnsOf, theirCopyRows, type ChainStep } from './copy-rows.js';
import { blankRow, notWorkedOut, pkOf } from './erase-rows.js';
import type { ErasedRole } from './erase-values.js';
import type { ForgottenRow } from './forget-choice.js';
import { keptTablesOf, NO_SECRETS, PRESENT, tableOf, type AppOnDatabase } from './sources.js';

/** One table's copies kept through one link to the person, or through one chain of links (`chain`, whose first link is `via`). */
export interface OwnCopyTable {
  table: ResolvedTable;
  via: string;
  chain?: ChainStep[];
  columns: Map<string, ErasedRole>;
}

/** The rows of the table that are the person's: by its link, or by its chain. */
const theirsBy = (held: OwnCopyTable, personKey: unknown) => (held.chain === undefined ? sql<boolean>`${sql.ref(held.via)} = ${personKey as never}` : chainLeadsTo(held.chain, [personKey]));

const roleOf = (copy: DeclaredCopy): ErasedRole => (copy.json === true ? 'json' : copy.holds === 'email' ? 'email' : copy.holds === 'name' ? 'name' : 'other');

/** The tables of this database the law keeps, by id, as its apps declare them. */
export async function keptOn(meta: MetaDb, connectionId: string, view: SnapshotView): Promise<ReadonlySet<string>> {
  const installed = (await manifestsRepo(meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId === connectionId && PRESENT.has(entry.row.status));
  const apps: AppOnDatabase[] = installed.map((entry) => ({ appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }));
  return new Set((await keptTablesOf(meta, connectionId, apps, view)).keys());
}

/**
 * The declared copies of this people table that are reached by a link of their
 * own, on tables the law does not keep. With `every` false, only those marked
 * `evenIfKept`: what goes with the person even from an app without `forget.copies`.
 */
export async function ownCopyTables(meta: MetaDb, connectionId: string, view: SnapshotView, person: ResolvedTable, every = true): Promise<OwnCopyTable[]> {
  const kept = await keptOn(meta, connectionId, view);
  const declared = (await peopleTablesOf(meta).all(connectionId, view.model)).filter((entry) => tableOf(view, entry.table)?.id === person.id);
  const out = new Map<string, OwnCopyTable>();
  for (const entry of declared) {
    for (const copy of entry.copies) {
      // A copy on an add-on's table is reached through the app's own line: the add-on keeps it, and other people's lines may name it.
      if ((copy.via === null && copy.path === undefined) || copy.through !== undefined || (!every && copy.evenIfKept !== true)) continue;
      const table = tableOf(view, copy.table);
      if (table === null || table.primaryKey.length === 0 || (kept.has(table.id) && copy.evenIfKept !== true)) continue;
      // Only links that really point at the person's table: their own, or each of a chain's in turn.
      const chain = copy.path === undefined ? null : chainOf(view, copy.path, person.id, (id) => tableOf(view, id));
      const via = chain === null ? copy.via : chain[0]!.column;
      if (copy.path !== undefined && chain === null) continue;
      const linked = chain !== null || view.model.relations.some((relation) => relation.from.tableId === table.id && relation.to.tableId === person.id && relation.from.columns.length === 1 && relation.from.columns[0] === copy.via);
      if (!linked || via === null) continue;
      const column = table.columns.get(copy.column);
      if (column === undefined || column.isPrimaryKey || column.secret || linkColumnsOf(view, table.id).has(copy.column)) continue;
      const key = `${table.id}\u0000${chain === null ? via : copy.path!.map((step) => `${step.table}.${step.column}`).join('\u0000')}`;
      const held = out.get(key) ?? { table, via, ...(chain === null ? {} : { chain }), columns: new Map<string, ErasedRole>() };
      held.columns.set(copy.column, roleOf(copy));
      out.set(key, held);
    }
  }
  return [...out.values()];
}

/** Those rows as they stand, with the columns of each that go: what is emptied, and what their files are read from. */
export async function ownCopyRows(db: Kysely<SourceDatabase>, dialect: Dialect, tables: readonly OwnCopyTable[], personKey: unknown, erasedName: string, currency?: string | null): Promise<(ForgottenRow & { held: OwnCopyTable; values: Row })[]> {
  if (personKey === null || personKey === undefined) return [];
  const found: (ForgottenRow & { held: OwnCopyTable; values: Row })[] = [];
  for (const held of tables) {
    const { table, columns } = held;
    const rows = (await db.selectFrom(table.id as never).selectAll().where(theirsBy(held, personKey)).execute()) as Row[];
    for (const row of rows) {
      const { values } = blankRow(table, row, columns, dialect, erasedName, new Map(), currency);
      if (Object.keys(values).length > 0) found.push({ table, key: rowKeyOf(table, row), before: row, emptied: Object.keys(notWorkedOut(table, values, columns)), held, values });
    }
  }
  return found;
}

/** Empties those copies on the rows linked to this person, inside the caller's transaction. Answers the rows changed, for whatever keeps a copy elsewhere. */
export async function blankOwnCopies(db: Kysely<SourceDatabase>, dialect: Dialect, tables: readonly OwnCopyTable[], personKey: unknown, erasedName: string, currency?: string | null): Promise<ForgottenRow[]> {
  const changed: ForgottenRow[] = [];
  // A table at a time: two links of one table may both lead to a row, and the second reads it as the first left it.
  for (const table of tables) {
    for (const { held, values, ...row } of await ownCopyRows(db, dialect, [table], personKey, erasedName, currency)) {
      let update = db.updateTable(row.table.id as never).set(values as never);
      for (const [column, value] of Object.entries(pkOf(row.table, row.before))) update = update.where(sql.ref(column), '=', value as never);
      // Still theirs at the moment of the write.
      update = update.where(theirsBy(held, personKey));
      await update.execute();
      changed.push(row);
    }
  }
  return changed;
}

/** A row an add-on was handed of this person, as it stands: emptied, or deleted where the add-on says so (`whole`). */
export type HandedOverRow = ForgottenRow & { values: Row; whole: boolean };

/**
 * The rows an add-on made of what the app handed over of this person
 * (`people.copies` that name a posting): by the receipts of the rows linked to
 * them, and by the key of their own. Never by their address or number: what
 * they typed on their row last proves nothing about rows made before.
 */
export async function handedOverRows(input: { meta: MetaDb; connectionId: string; db: Kysely<SourceDatabase>; dialect: Dialect; view: SnapshotView; person: ResolvedTable; row: Row; erasedName: string; currency?: string | null }): Promise<HandedOverRow[]> {
  const { meta, connectionId, db, view, person } = input;
  const entries = (await peopleTablesOf(meta).all(connectionId, view.model)).filter((entry) => entry.posted !== undefined && tableOf(view, entry.table)?.id === person.id);
  if (entries.length === 0) return [];
  const kept = await keptOn(meta, connectionId, view);
  const out: HandedOverRow[] = [];
  for (const entry of entries) {
    const added = new Set(entry.posted!.flatMap((posted) => posted.tables.map((held) => held.table)));
    const found = await theirCopyRows({ db, view, shared: { meta, connectionId }, copies: entry.copies, posted: entry.posted, address: '', pks: [input.row[person.primaryKey[0]!]], ownRows: [input.row], ownTable: person, tableOf: (id) => tableOf(view, id) });
    for (const { table, rows, whole } of found) {
      if (!added.has(table.id) || kept.has(table.id)) continue;
      for (const theirs of rows) {
        const { values } = blankRow(table, theirs.row, theirs.columns, input.dialect, input.erasedName, new Map(), input.currency);
        if (whole !== true && Object.keys(values).length === 0) continue;
        out.push({ table, key: theirs.key, before: theirs.row, emptied: whole === true ? [...theirs.columns.keys()] : Object.keys(notWorkedOut(table, values, theirs.columns)), values, whole: whole === true });
      }
    }
  }
  return out;
}

/** Empties them, or deletes them, inside the caller's transaction. */
export async function clearHandedOver(db: Kysely<SourceDatabase>, rows: readonly HandedOverRow[]): Promise<ForgottenRow[]> {
  // What links to another goes first: a photo, then the handover it was taken at.
  for (const { table, before, values, whole } of [...rows].sort((a, b) => Number(b.whole) - Number(a.whole))) {
    const pk = Object.entries(pkOf(table, before));
    if (whole) {
      let remove = db.deleteFrom(table.id as never);
      for (const [column, value] of pk) remove = remove.where(sql.ref(column), '=', value as never);
      await remove.execute();
    } else {
      let update = db.updateTable(table.id as never).set(values as never);
      for (const [column, value] of pk) update = update.where(sql.ref(column), '=', value as never);
      await update.execute();
    }
  }
  return rows.map(({ table, key, before, emptied }) => ({ table, key, before, emptied }));
}

/**
 * Of rows that are emptied, those with a file in what goes, by the columns
 * that hold one. The write is a direct one, so nothing hears that the row
 * names the file no more: whoever empties the row lets go of it (`let-go.ts`).
 */
export function rowsWithFiles(rows: readonly ForgottenRow[]): ForgottenRow[] {
  return rows.flatMap(({ table, key, before, emptied }) => {
    const holding = new Set(fileColumnsOf(table).map((column) => column.name));
    const columns = emptied.filter((column) => holding.has(column));
    return columns.length === 0 ? [] : [{ table, key, before, emptied: columns }];
  });
}
