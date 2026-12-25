// SPDX-License-Identifier: MIT
/**
 * WHO A PERSON IS, WHEN THEIR DATA IS LOOKED UP BY AN ADDRESS.
 *
 * An app may keep two addresses for a person (`people.signIn`): the one they
 * sign in with, which they proved, and the one their letters go to, which
 * anybody may have typed and a family may share. Only the first is a key:
 *
 *  - THE ADDRESS THEY SIGN IN WITH opens what is theirs, wherever it is kept.
 *    In an app that keeps one address for a person, that one is it;
 *  - THE ADDRESS FOR LETTERS says where to write, and stands on one row. It
 *    finds nothing beyond that row, hands nothing out and erases nothing, in
 *    this app or another, and it never stands in the way of the person whose
 *    address it is: their search leaves the row, and what hangs on it, alone.
 *
 * So an address leads to a {@link Person}: the one whose address it is
 * ({@link personAt}), less the rows it stands on for letters only; or one of
 * the people of those rows, named by their row ({@link personOfRow}): that
 * row, what is linked to it, and what is kept under the address they sign in
 * with. Which of them a member of staff means is asked (`whom.ts`).
 *
 * Where no app in scope keeps two addresses there is nothing to tell apart,
 * and nothing is read here. Reads only.
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { rowKeyOf } from '../payments/payables.js';
import { keyColumnOf, type DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { addressIs, NO_SECRETS, PRESENT, rowsByKey, tableOf, type RowTarget } from './reading.js';
import { inScope, type AppScope } from './scope.js';
import { isErasedAddress } from './erase-values.js';
import { isAddress } from './values.js';

export interface WhoseDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
}

/** Whose data is looked up, downloaded or erased. */
export interface Person {
  /** The address that is theirs (normalised), or empty: they have none of their own. */
  address: string;
  /** Rows of theirs, named by key: found whatever address they hold. */
  rows: readonly RowTarget[];
  /** Rows the address stands on for letters only: somebody else's, left alone with what hangs on them. */
  except: readonly RowTarget[];
}

/** Somebody an address stands for: what the page shows of them, and what names them in the next request. */
export interface AddressHolder extends RowTarget {
  app: string;
  /** The list the row is on: the table's label. */
  label: string;
  name: string | null;
}

export interface AddressHolders {
  /** The rows whose own address it is. */
  own: AddressHolder[];
  /** The rows it stands on for letters only. */
  letters: AddressHolder[];
}

interface PeopleTable {
  connectionId: string;
  db: Kysely<SourceDatabase>;
  entry: DeclaredPeopleTable;
  table: ResolvedTable;
}

/** The people tables of the apps in scope; none at all while no app in scope keeps two addresses (nothing is read then), unless `all` are asked for. */
async function tablesOf(deps: WhoseDeps, scope: AppScope | undefined, all = false): Promise<PeopleTable[]> {
  const installed = (await manifestsRepo(deps.meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status) && inScope(scope, entry.row.id));
  const keepsTwo = (document: unknown): boolean => {
    const people = (document as { people?: unknown } | null)?.people;
    return Array.isArray(people) && people.some((entry) => typeof (entry as { signIn?: unknown } | null)?.signIn === 'string');
  };
  if (!all && !installed.some((entry) => keepsTwo(entry.document))) return [];
  const out: PeopleTable[] = [];
  for (const connectionId of [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort()) {
    const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true }).catch(() => null);
    if (view === null) continue;
    const keys = new Set(installed.filter((entry) => entry.row.connectionId === connectionId).map((entry) => entry.row.manifestKey));
    const { db } = await deps.manager.data(connectionId);
    for (const entry of await peopleTablesOf(deps.meta).all(connectionId, view.model)) {
      const table = keys.has(entry.appKey) ? tableOf(view, entry.table) : null;
      if (table !== null && table.primaryKey.length > 0) out.push({ connectionId, db, entry, table });
    }
  }
  return out;
}

/** The rows holding the address in one column. The database's own comparison may read an accent away: each is compared again here. */
async function rowsWith(one: PeopleTable, column: string | null | undefined, address: string): Promise<Row[]> {
  if (column === null || column === undefined || !one.table.columns.has(column)) return [];
  const rows = (await one.db.selectFrom(one.table.id as never).selectAll().where(addressIs(column, address)).execute()) as Row[];
  return rows.filter((row) => isAddress(row[column], address));
}

function holderOf(one: PeopleTable, row: Row): AddressHolder {
  const name = one.entry.name === null ? null : row[one.entry.name];
  return {
    connectionId: one.connectionId,
    table: one.table.id,
    key: rowKeyOf(one.table, row),
    app: one.entry.appKey,
    label: one.table.table.label ?? one.table.name,
    // A people table whose reading is logged shows no name here: the download, which logs it, does.
    name: one.table.table.readLog !== undefined || typeof name !== 'string' || name.trim() === '' ? null : name.trim(),
  };
}

const byName = (a: AddressHolder, b: AddressHolder): number => (a.name ?? '').localeCompare(b.name ?? '') || a.key.localeCompare(b.key);

/** Everybody this address (normalised) stands for, within the scope; nobody while no app in scope keeps two for a person. */
export async function holdersOf(deps: WhoseDeps, address: string, scope?: AppScope): Promise<AddressHolders> {
  const out: AddressHolders = { own: [], letters: [] };
  if (address === '') return out;
  for (const one of await tablesOf(deps, scope)) {
    const own = await rowsWith(one, keyColumnOf(one.entry), address);
    out.own.push(...own.map((row) => holderOf(one, row)));
    if (one.entry.signIn === undefined) continue;
    const theirs = new Set(own.map((row) => rowKeyOf(one.table, row)));
    out.letters.push(...(await rowsWith(one, one.entry.email, address)).filter((row) => !theirs.has(rowKeyOf(one.table, row))).map((row) => holderOf(one, row)));
  }
  out.own.sort(byName);
  out.letters.sort(byName);
  return out;
}

const targetOf = ({ connectionId, table, key }: RowTarget): RowTarget => ({ connectionId, table, key });

export const sameRow = (a: RowTarget, b: RowTarget): boolean => a.connectionId === b.connectionId && a.table === b.table && a.key === b.key;

/** The person whose address this is: everything of it, but for the rows it stands on for letters only (`theirs`: rows known to be this person's all the same). */
export async function personAt(deps: WhoseDeps, address: string, scope?: AppScope, theirs: readonly RowTarget[] = []): Promise<Person> {
  const { letters } = await holdersOf(deps, address, scope);
  return { address, rows: theirs.map(targetOf), except: letters.filter((one) => !theirs.some((row) => sameRow(row, one))).map(targetOf) };
}

/** The person of one row: the row, and what is kept under the address they sign in with, when the app keeps one. Never by the address for letters. */
export async function personOfRow(deps: WhoseDeps, target: RowTarget, scope?: AppScope): Promise<Person> {
  for (const one of await tablesOf(deps, scope)) {
    if (one.connectionId !== target.connectionId || one.table.id !== target.table || one.entry.signIn === undefined) continue;
    const signIn = (await rowsByKey(one.db, one.table, target.key))[0]?.[one.entry.signIn];
    if (typeof signIn === 'string' && signIn.trim() !== '') return personAt(deps, normaliseAddress(signIn), scope, [target]);
  }
  return { address: '', rows: [targetOf(target)], except: [] };
}

/** Those of these rows that somebody else was given since: the address they are known by is another one now. */
export async function rowsOfOthers(deps: WhoseDeps, rows: readonly RowTarget[], address: string, scope?: AppScope): Promise<RowTarget[]> {
  if (rows.length === 0) return [];
  const out: RowTarget[] = [];
  for (const one of await tablesOf(deps, scope, true)) {
    const column = keyColumnOf(one.entry);
    if (column === null || column === undefined) continue;
    for (const row of rows) {
      if (row.connectionId !== one.connectionId || row.table !== one.table.id) continue;
      const known = (await rowsByKey(one.db, one.table, row.key))[0]?.[column];
      if (typeof known === 'string' && known.trim() !== '' && !isErasedAddress(known) && !isAddress(known, address)) out.push(targetOf(row));
    }
  }
  return out;
}
