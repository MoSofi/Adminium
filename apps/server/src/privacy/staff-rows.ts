// SPDX-License-Identifier: MIT
/**
 * A STAFF PERSON'S ROWS, FOUND BY THE ACCOUNT THEY ARE: every row of an
 * installed app whose `identity` column names it (the erasure and the download
 * of a staff person read them; `staff-person.ts` says what is done to them).
 *
 * A row is theirs when the table's first `identity` column names them; a row
 * naming them in another one (they cover somebody else's leave) is that other
 * person's, and is left. Their own fields are what the app marks personal,
 * the address its staff accounts read, and the name: never a key, a link or
 * an account. A table the law keeps (`keep: {law}`, or a record class with
 * `law`) stays whole, and is counted under what stays.
 */
import { appTablesRepo, manifestsRepo, type MetaDb } from '@adminium/meta';
import { KEPT_BY_LAW_REASONS, type KeptByLawReason, type RecordClass } from '@adminium/manifest';
import { sql } from 'kysely';

import type { ConnectionManager } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { rowKeyOf } from '../payments/payables.js';
import { linkColumnsOf } from './copy-rows.js';
import { blankRow, pkOf, type ErasedSource, type PersonRows } from './erase-rows.js';
import type { ErasedRole } from './erase-values.js';
import { erasedNameOf, keptTablesOf, NO_SECRETS, PRESENT, tableOf, type AppOnDatabase } from './sources.js';
import type { StaysItem } from './what-stays.js';

/** What a download asked for by account carries in place of an address, and what the erasure's hash is kept under. */
export const STAFF_SUBJECT = 'staff:';


/** The columns a person's name is kept in, when the app says nothing else. */
const NAME_COLUMNS = new Set(['name', 'full_name', 'display_name', 'preferred_name', 'first_name', 'last_name']);


export interface IdentityTable {
  connectionId: string;
  appKey: string;
  ref: string;
  table: ResolvedTable;
  /** The column saying whose the row is: the table's first `identity`. */
  identity: string;
  view: SnapshotView;
  /** The table the app's staff accounts are people of: a read log's subject names its rows. */
  people: boolean;
}

/** Every table of an installed app that says which account a row is, on every database. */
export async function identityTables(meta: MetaDb): Promise<{ tables: IdentityTable[]; kept: Map<string, { reason: KeptByLawReason; app: string }>; staffAddress: Map<string, string> }> {
  const installed = (await manifestsRepo(meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status));
  const tables: IdentityTable[] = [];
  const kept = new Map<string, { reason: KeptByLawReason; app: string }>();
  /** Per table id: the column the app's staff accounts read an address from. */
  const staffAddress = new Map<string, string>();
  for (const connectionId of [...new Set(installed.map((entry) => entry.row.connectionId as string))].sort()) {
    let view: SnapshotView;
    try {
      view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    } catch {
      continue;
    }
    const here = installed.filter((entry) => entry.row.connectionId === connectionId);
    const apps: AppOnDatabase[] = here.map((entry) => ({ appKey: entry.row.manifestKey, document: entry.document as AppOnDatabase['document'] }));
    for (const [id, why] of await keptTablesOf(meta, connectionId, apps, view)) kept.set(`${connectionId}\u0000${id}`, why);
    for (const entry of here) {
      const names = await appTablesRepo(meta).realNames(connectionId, entry.row.manifestKey);
      const document = entry.document as { recordClasses?: RecordClass[]; staffAccounts?: { table?: string; address?: string } } | null;
      // A record class the law keeps holds its tables whole, as a `keep: {law}` table is.
      for (const one of document?.recordClasses ?? []) {
        if (one.law === undefined || !(KEPT_BY_LAW_REASONS as readonly string[]).includes(one.law)) continue;
        for (const ref of one.tables) {
          const real = names[ref];
          const table = real === undefined ? null : tableOf(view, real);
          if (table !== null && !kept.has(`${connectionId}\u0000${table.id}`)) kept.set(`${connectionId}\u0000${table.id}`, { reason: one.law, app: entry.row.manifestKey });
        }
      }
      const accounts = document?.staffAccounts;
      const accountsReal = accounts?.table === undefined ? undefined : names[accounts.table];
      const peopleTable = accountsReal === undefined ? null : tableOf(view, accountsReal);
      if (accounts?.address !== undefined && peopleTable !== null) staffAddress.set(`${connectionId}\u0000${peopleTable.id}`, accounts.address);
      for (const [ref, real] of Object.entries(names)) {
        const table = tableOf(view, real);
        const identity = (table?.table.belongs ?? []).find((way) => 'column' in way && way.identity === true);
        if (table === null || identity === undefined || !('column' in identity) || !table.columns.has(identity.column) || table.primaryKey.length === 0) continue;
        tables.push({ connectionId, appKey: entry.row.manifestKey, ref, table, identity: identity.column, view, people: table.id === peopleTable?.id });
      }
    }
  }
  return { tables, kept, staffAddress };
}

/** Their own fields on a row: what the app marks personal, the address its staff accounts read, and the name. Never a key, a link or an account. */
function theirColumns(one: IdentityTable, address: string | undefined): Map<string, ErasedRole> {
  const out = new Map<string, ErasedRole>();
  const links = linkColumnsOf(one.view, one.table.id);
  const accounts = new Set((one.table.table.belongs ?? []).flatMap((way) => ('column' in way ? [way.column] : [])));
  for (const column of one.table.columns.values()) {
    const effective = one.table.table.columns.find((candidate) => candidate.name === column.name);
    if (column.isPrimaryKey || column.secret || links.has(column.name) || accounts.has(column.name) || effective?.staff === true) continue;
    if (column.name === address) out.set(column.name, 'email');
    else if (column.masked) out.set(column.name, NAME_COLUMNS.has(column.name) ? 'name' : 'other');
  }
  return out;
}

/**
 * Everything of a staff person in the apps' own databases, found by their
 * account: their rows, with what each gets, and the rows the law keeps of
 * theirs (nothing is written).
 */
export async function findPersonRowsByUser(meta: MetaDb, manager: Pick<ConnectionManager, 'data'>, userId: string, opts: { withKept?: boolean } = {}): Promise<{ rows: PersonRows; kept: StaysItem[]; subjects: { connectionId: string; key: string }[] }> {
  const erasedName = await erasedNameOf(meta);
  const { tables, kept, staffAddress } = await identityTables(meta);
  const rows: PersonRows = { address: '', databases: [], left: [] };
  const stays: StaysItem[] = [];
  /** Their rows on the app's people table: what a read log's subject names them by. */
  const subjects: { connectionId: string; key: string }[] = [];
  for (const one of tables) {
    const { db, dialect } = await manager.data(one.connectionId);
    const found = (await db
      .selectFrom(one.table.id as never)
      .selectAll()
      .where(sql<boolean>`${sql.ref(one.identity)} = ${userId}`)
      .execute()) as Row[];
    if (found.length === 0) continue;
    if (one.people) for (const row of found) subjects.push({ connectionId: one.connectionId, key: rowKeyOf(one.table, row) });
    const law = kept.get(`${one.connectionId}\u0000${one.table.id}`);
    const label = one.table.table.label ?? one.table.name;
    // A download holds them too, as they are.
    if (law !== undefined && opts.withKept !== true) {
      stays.push({ kind: 'app-rows', reason: law.reason, count: found.length, keptDays: null, forever: false, connectionId: one.connectionId, table: one.table.id, app: one.appKey, label });
      continue;
    }
    const columns = law === undefined ? theirColumns(one, staffAddress.get(`${one.connectionId}\u0000${one.table.id}`)) : new Map<string, ErasedRole>();
    const left = new Map<string, number>();
    const source: ErasedSource = { id: `staff-${one.appKey}-${one.ref}`, kind: 'people', connectionId: one.connectionId, table: one.table, app: one.appKey, ref: one.ref, label, rows: [] };
    for (const row of found) source.rows.push({ key: rowKeyOf(one.table, row), pk: pkOf(one.table, row), before: row, roles: columns, ...blankRow(one.table, row, columns, dialect, erasedName, left) });
    for (const [column, count] of left) rows.left.push({ connectionId: one.connectionId, table: one.table.id, column, rows: count });
    let database = rows.databases.find((held) => held.connectionId === one.connectionId);
    if (database === undefined) rows.databases.push((database = { connectionId: one.connectionId, db, dialect, view: one.view, sources: [] }));
    database.sources.push(source);
  }
  return { rows, kept: stays, subjects };
}
