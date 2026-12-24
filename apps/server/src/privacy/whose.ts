// SPDX-License-Identifier: MIT
/**
 * WHOSE AN ADDRESS IS, where an app keeps two for a person: the one their
 * letters go to, which a family may share, and the one they sign in with
 * (`people.signIn`).
 *
 * Such an app says by the word that an address of its people may be several
 * people's. So before anything is searched by an address:
 *
 *  - held by one person there (in either column), it is theirs, and so is
 *    their other address when nobody else there holds it: both are searched,
 *    whichever was typed;
 *  - held by several, it is nobody's to search by. The people it may mean are
 *    named instead (`sharing`), and each is asked for by their own row. What
 *    is kept under such an address alone is nobody's until one is left.
 *
 * One person's data must never stand in another's copy, so what cannot be
 * told apart is asked, never guessed. An address that no such app holds is
 * searched as it always was.
 *
 * Reads only.
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { ConflictError } from '../errors.js';
import { rowKeyOf } from '../payments/payables.js';
import { addressColumnsOf, type DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { addressIs, NO_SECRETS, PRESENT, rowsByKey, tableOf, type RowTarget } from './reading.js';
import { inScope, type AppScope } from './scope.js';

export interface WhoseDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
}

/** One of the people an address may mean: what the page shows, and what names them in the next request. */
export interface SharingPerson extends RowTarget {
  app: string;
  name: string | null;
}

export interface Whose {
  /** The addresses to search by, the one asked for first: theirs alone. Empty when it is shared. */
  addresses: string[];
  /** Their rows that say so, on the tables that keep two. */
  rows: RowTarget[];
  /** The people it may mean, when there are several. */
  sharing: SharingPerson[];
}

/** The most people one address is read for. */
const SHARING_MAX = 200;

interface PeopleTable {
  connectionId: string;
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  entry: DeclaredPeopleTable;
  table: ResolvedTable;
}

/** The people tables of the apps in scope; none at all while no app in scope keeps two addresses (nothing is read then). */
async function tablesOf(deps: WhoseDeps, scope: AppScope | undefined): Promise<PeopleTable[]> {
  const installed = (await manifestsRepo(deps.meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status) && inScope(scope, entry.row.id));
  const keepsTwo = (document: unknown): boolean => {
    const people = (document as { people?: unknown } | null)?.people;
    return Array.isArray(people) && people.some((entry) => typeof (entry as { signIn?: unknown } | null)?.signIn === 'string');
  };
  if (!installed.some((entry) => keepsTwo(entry.document))) return [];
  const out: PeopleTable[] = [];
  for (const connectionId of [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort()) {
    const view = await loadSnapshotView(deps.meta, connectionId, { forPrivacy: true }).catch(() => null);
    if (view === null) continue;
    const keys = new Set(installed.filter((entry) => entry.row.connectionId === connectionId).map((entry) => entry.row.manifestKey));
    const { db } = await deps.manager.data(connectionId);
    for (const entry of await peopleTablesOf(deps.meta).all(connectionId, view.model)) {
      const table = keys.has(entry.appKey) && entry.kind === 'people' ? tableOf(view, entry.table) : null;
      if (table !== null && table.primaryKey.length > 0 && addressColumnsOf(entry).length > 0) out.push({ connectionId, db, view, entry, table });
    }
  }
  return out;
}

const rowsWith = async (one: PeopleTable, address: string): Promise<Row[]> =>
  (await one.db
    .selectFrom(one.table.id as never)
    .selectAll()
    .where(sql<boolean>`(${sql.join(addressColumnsOf(one.entry).map((column) => addressIs(column, address)), sql` or `)})`)
    .limit(SHARING_MAX)
    .execute()) as Row[];

/** The addresses of one row that no other row of its table holds. */
async function ownAddresses(one: PeopleTable, row: Row): Promise<string[]> {
  const key = rowKeyOf(one.table, row);
  const out: string[] = [];
  for (const column of addressColumnsOf(one.entry)) {
    const address = typeof row[column] === 'string' ? normaliseAddress(row[column]) : '';
    if (address === '' || out.includes(address)) continue;
    if ((await rowsWith(one, address)).every((other) => rowKeyOf(one.table, other) === key)) out.push(address);
  }
  return out;
}

const targetOf = (one: PeopleTable, row: Row): RowTarget => ({ connectionId: one.connectionId, table: one.table.id, key: rowKeyOf(one.table, row) });

/** Whose this address (normalised) is, within the scope (see the header). */
export async function whoseAddress(deps: WhoseDeps, address: string, scope?: AppScope): Promise<Whose> {
  if (address === '') return { addresses: [], rows: [], sharing: [] };
  const found: { one: PeopleTable; rows: Row[] }[] = [];
  for (const one of await tablesOf(deps, scope)) found.push({ one, rows: await rowsWith(one, address) });
  const twos = found.filter(({ one }) => one.entry.signIn !== undefined);
  if (twos.some(({ rows }) => rows.length > 1)) {
    // Every row it is on, of any app: a customer of the shop under a shared address may be any of them.
    const sharing = found.flatMap(({ one, rows }) =>
      rows.map((row): SharingPerson => {
        const name = one.entry.name === null ? null : row[one.entry.name];
        // A people table whose reading is logged shows no name here: the download, which logs it, does.
        return { ...targetOf(one, row), app: one.entry.appKey, name: one.table.table.readLog !== undefined || typeof name !== 'string' || name.trim() === '' ? null : name.trim() };
      }),
    );
    return { addresses: [], rows: [], sharing: sharing.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '') || a.key.localeCompare(b.key)) };
  }
  const addresses = [address];
  const rows: RowTarget[] = [];
  for (const { one, rows: theirs } of twos) {
    for (const row of theirs) {
      rows.push(targetOf(one, row));
      for (const own of await ownAddresses(one, row)) if (!addresses.includes(own)) addresses.push(own);
    }
  }
  return { addresses, rows, sharing: [] };
}

/**
 * The addresses that are this one person's alone, for a person named by their
 * row. None: they have none of their own, and are found by the row alone.
 */
export async function addressesOfRow(deps: WhoseDeps, target: RowTarget, scope?: AppScope): Promise<string[]> {
  for (const one of await tablesOf(deps, scope)) {
    if (one.connectionId !== target.connectionId || one.table.id !== target.table || one.entry.signIn === undefined) continue;
    const row = (await rowsByKey(one.db, one.table, target.key))[0];
    if (row !== undefined) return ownAddresses(one, row);
  }
  return [];
}

/** Whether this is a table whose app keeps two addresses for a person. */
export async function keepsTwoAddresses(deps: WhoseDeps, connectionId: string, tableId: string, scope?: AppScope): Promise<boolean> {
  return (await tablesOf(deps, scope)).some((one) => one.connectionId === connectionId && one.table.id === tableId && one.entry.signIn !== undefined);
}

/** Refuses what is asked for by an address several people have: one of them is named first. */
export function refuseShared(whose: Whose): void {
  if (whose.sharing.length > 0) throw new ConflictError('This address belongs to several people. Choose one of them.', 'CONFLICT', { reason: 'address-shared', people: whose.sharing.length });
}
