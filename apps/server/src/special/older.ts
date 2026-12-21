// SPDX-License-Identifier: MIT
/**
 * WHAT WAS KEPT OF A TABLE BEFORE IT WAS SPECIAL. A table may be given the
 * mark by an update of its app, over rows that were written, changed and
 * removed as any other's were: their images are in the audit log, their
 * removed copies and binned files on this server. The pass over special
 * tables takes those away: the log keeps who changed what row and when, and
 * loses what it held.
 */
import { auditEntityKeyPart, filesRepo } from '@adminium/meta';

import type { SpecialFilesDeps } from './rows.js';

export async function forgetOlderCopies(deps: SpecialFilesDeps): Promise<number> {
  const { db } = deps.meta;
  const marks = await db.selectFrom('adminium_schema_overrides').select(['connectionId', 'tableName']).where('op', '=', 'table.special' as never).where('status', '=', 'active').execute();
  let taken = 0;
  for (const { connectionId, tableName } of marks) {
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
