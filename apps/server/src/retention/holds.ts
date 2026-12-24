// SPDX-License-Identifier: MIT
/**
 * HOLDS: whose records the sweep must leave alone, and which rows those are.
 *
 * A hold names a person of an app. Their rows are in the source database, and
 * what the sweep deletes is in the meta store, so no query joins the two.
 * {@link refreshHoldKeys} reads each held person's row keys from the tables of
 * the app's record classes, by the column each class says links a row to its
 * person, and stores them as the hold's snapshot.
 *
 * A refresh that fails for any hold throws. The sweep then deletes nothing
 * that night: an out-of-date snapshot could be missing the very row the hold
 * exists to keep. With no active hold it reads no source at all, so a database
 * that is down cannot stop the sweep of an install that holds nobody.
 */
import type { RecordClass } from '@adminium/manifest';
import { appTablesRepo, holdsRepo, manifestsRepo, usersRepo, type CredentialCrypto, type Hold, type HoldKey, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { pkLabel } from '../crud/records.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { ConflictError } from '../errors.js';
import { addressColumnsOf } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { personHashes } from '../privacy/export.js';
import { parseRecordId, fetchByPk } from '../crud/records.js';

export interface HoldDeps {
  meta: MetaDb;
  crypto: CredentialCrypto;
  manager: Pick<ConnectionManager, 'data'>;
}

/**
 * The answer to a delete a hold stands in the way of. Neutral on purpose: only
 * someone who may open Record keeping is told that there is a hold, or why.
 */
export function recordKept(): ConflictError {
  return new ConflictError("This record can't be deleted right now.", 'CONFLICT', { reason: 'RECORD_KEPT' });
}

/**
 * The keyed hashes of the address of every held person (their row's, and their
 * account's): a person's download is kept while it matches one. Throws when one
 * cannot be read, and the caller then deletes no download this run.
 */
export async function heldExportHashes(deps: Omit<HoldDeps, 'crypto'> & { secret: string }): Promise<ReadonlySet<string>> {
  const active = await holdsRepo(deps.meta).active();
  const hashes = new Set<string>();
  const add = async (address: string): Promise<void> => {
    for (const one of await personHashes(deps.meta, deps.secret, address)) hashes.add(one.hash);
  };
  for (const hold of active) {
    const account = hold.userId === null ? null : await usersRepo(deps.meta).findById(hold.userId);
    if (account !== null) await add(account.email);
    const view = await loadSnapshotView(deps.meta, hold.connectionId, { forPrivacy: true });
    const table = view.linkTable(hold.personTable);
    if (table === null) continue;
    const declared = (await peopleTablesOf(deps.meta).all(hold.connectionId, view.model)).find((one) => one.table === table.id);
    const columns = declared === undefined ? [] : addressColumnsOf(declared);
    if (columns.length === 0) continue;
    const { db } = await deps.manager.data(hold.connectionId);
    const row = await fetchByPk(db as unknown as Kysely<SourceDatabase>, table, parseRecordId(table, hold.personKey));
    for (const column of columns) {
      const address = row?.[column];
      if (typeof address === 'string' && address.length > 0) await add(address);
    }
  }
  return hashes;
}

/** The record classes an installed app declares on a connection; none when it is gone. */
export async function recordClassesOf(meta: MetaDb, crypto: CredentialCrypto, connectionId: string, appKey: string): Promise<readonly RecordClass[]> {
  const installed = await manifestsRepo(meta, crypto).list('app');
  const entry = installed.find((one) => one.row.connectionId === connectionId && one.row.manifestKey === appKey);
  return (entry?.document as { recordClasses?: readonly RecordClass[] } | undefined)?.recordClasses ?? [];
}

/** Every row of the held person in the app's record classes, the person's own row included. */
async function keysOfHold(deps: HoldDeps, hold: Hold): Promise<HoldKey[]> {
  const keys: HoldKey[] = [{ connectionId: hold.connectionId, tableRef: hold.personTable, rowKey: hold.personKey }];
  const classes = await recordClassesOf(deps.meta, deps.crypto, hold.connectionId, hold.appKey);
  if (classes.length === 0) return keys;
  const view = await loadSnapshotView(deps.meta, hold.connectionId, { forPrivacy: true });
  const real = await appTablesRepo(deps.meta).realNames(hold.connectionId, hold.appKey);
  const { db } = await deps.manager.data(hold.connectionId);
  const source = db as unknown as Kysely<SourceDatabase>;
  for (const entry of classes) {
    for (const ref of entry.tables) {
      const name = real[ref];
      const column = entry.person?.[ref];
      if (name === undefined || column === undefined) continue;
      const table = view.linkTable(name);
      if (table === null || table.primaryKey.length === 0) continue;
      const rows = (await source
        .selectFrom(table.id as never)
        .select(table.primaryKey.map((key) => source.dynamic.ref(key)) as never)
        .where(source.dynamic.ref(column) as never, '=', hold.personKey as never)
        .execute()) as Record<string, unknown>[];
      for (const row of rows) keys.push({ connectionId: hold.connectionId, tableRef: table.id, rowKey: pkLabel(table, row) });
    }
  }
  return keys;
}

/** Refresh every active hold's keys. Throws on the first that cannot be read; the holds done before it stay refreshed. */
export async function refreshHoldKeys(deps: HoldDeps): Promise<number> {
  const repo = holdsRepo(deps.meta);
  const active = await repo.active();
  for (const hold of active) await repo.replaceKeys(hold.id, await keysOfHold(deps, hold));
  return active.length;
}
