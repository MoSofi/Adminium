// SPDX-License-Identifier: MIT
/**
 * WHAT IS LEFT OVER, taken away by the pass over special tables.
 *
 * KEPT OF A TABLE BEFORE IT WAS SPECIAL ({@link forgetOlderCopies}). A table
 * may be given the mark by an update of its app, over rows that were
 * written, changed and removed as any other's were: their images are in the
 * audit log, their removed copies and binned files on this server. The log
 * keeps who changed which row and when, and loses what it held.
 *
 * KEPT OF AN APP THAT LEFT ({@link emptyAbandoned}). An app or an add-on taken
 * off here may leave its tables behind, with everything in them. Of a special
 * one nothing stays: with nobody to ask for it back, to read it or to take it
 * away when its time is up, there is no reason left to have it.
 */
import { appTablesRepo, auditEntityKeyPart, filesRepo, realTableOf } from '@adminium/meta';

import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { ConnectionManager } from '../connections/manager.js';
import type { Row } from '../crud/mask.js';
import { onSpecialRows, removeSpecialRows, type SpecialFilesDeps } from './rows.js';

const specialMarks = (deps: SpecialFilesDeps) =>
  deps.meta.db.selectFrom('adminium_schema_overrides').select(['connectionId', 'tableName']).where('op', '=', 'table.special' as never).where('status', '=', 'active').execute();

/** Whether any database here has a special table. */
export async function anySpecial(meta: SpecialFilesDeps['meta']): Promise<boolean> {
  return (await meta.db.selectFrom('adminium_schema_overrides').select('id').where('op', '=', 'table.special' as never).where('status', '=', 'active').limit(1).executeTakeFirst()) !== undefined;
}

export async function forgetOlderCopies(deps: SpecialFilesDeps): Promise<number> {
  const { db } = deps.meta;
  let taken = 0;
  for (const { connectionId, tableName } of await specialMarks(deps)) {
    const entityTable = auditEntityKeyPart(tableName);
    // The rows' own changes alone: what the doors write themselves holds no value.
    const images = await db.updateTable('adminium_audit_log').set({ changes: null }).where('connectionId', '=', connectionId).where('entityTable', '=', entityTable).where('action', 'like', 'record.%').where('changes', 'is not', null).executeTakeFirst();
    const removed = await db.deleteFrom('adminium_removed_rows').where('connectionId', '=', connectionId).where('entityTable', '=', entityTable).executeTakeFirst();
    taken += Number(images.numUpdatedRows) + Number(removed.numDeletedRows);
    const binned = await db.selectFrom('adminium_files').select('id').where('entityConnectionId', '=', connectionId).where('entityTable', '=', entityTable).where('deletedAt', 'is not', null).limit(500).execute();
    for (const { id } of binned) {
      const file = await filesRepo(deps.meta).findById(id);
      if (file === null) continue;
      try {
        await deps.storage.remove(file);
        await filesRepo(deps.meta).purge(file.id);
        taken += 1;
      } catch {
        // Tried again by the next pass.
      }
    }
  }
  return taken;
}

/** The states of a record whose app or add-on let its table go. */
const LET_GO: ReadonlySet<string> = new Set(['released', 'dropped']);

export async function emptyAbandoned(deps: SpecialFilesDeps & { manager: Pick<ConnectionManager, 'data'> }): Promise<number> {
  let gone = 0;
  for (const { connectionId, tableName } of await specialMarks(deps)) {
    try {
      const view = await loadSnapshotView(deps.meta, connectionId);
      const table = view.linkTable(tableName);
      if (table === null) continue;
      const holders = (await appTablesRepo(deps.meta).forConnection(connectionId)).filter((record) => view.linkTable(realTableOf(record))?.id === table.id);
      // Only where every app that had it said that it let it go: a record that is missing says nothing.
      if (holders.length === 0 || holders.some((record) => !LET_GO.has(record.state))) continue;
      const { db } = await deps.manager.data(connectionId);
      for (;;) {
        const rows = (await onSpecialRows(table, () => db.selectFrom(table.id as never).selectAll().limit(200).execute())) as Row[];
        const removed = rows.length === 0 ? 0 : await removeSpecialRows(deps, { connectionId, table, db }, rows);
        gone += removed;
        // A page whose files would not go: left for the next pass, which always ends.
        if (rows.length < 200 || removed === 0) break;
      }
    } catch (error) {
      deps.log?.warn({ err: { message: error instanceof Error ? error.name : 'error' }, connectionId, table: tableName }, 'special: a table an app left behind could not be emptied; tried again within the hour');
    }
  }
  return gone;
}
