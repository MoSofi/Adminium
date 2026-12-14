// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Sample rows removed: a test membership whose member row went with them is
 * ended here too, at its service and in meta, so it holds no slot and points
 * at no row. A live membership is never touched: only test memberships are
 * written as sample rows.
 */
import { membershipsRepo } from '@adminium/meta';

import type { ActionDeps } from './actions.js';
import { entryOf } from './settle.js';
import { cancelNow } from './staff.js';

/** The removed rows, as sample data names them: a table by its id and key columns, a row by its key. */
export type RemovedRows = readonly { table: { id: string; primaryKey: readonly string[] }; pk: Record<string, unknown> }[];

/** Ends each test membership of a removed member row. Answers how many it ended. */
export async function endRemovedTestMembers(deps: ActionDeps, connectionId: string, rows: RemovedRows): Promise<number> {
  const repo = membershipsRepo(deps.meta);
  const settings = await repo.settingsOfConnection(connectionId);
  if (settings.length === 0) return 0;
  let ended = 0;
  for (const { table, pk } of rows) {
    if (table.primaryKey.length !== 1) continue;
    const kept = settings.find((one) => one.membersTable === table.id);
    if (kept === undefined) continue;
    const entry = await entryOf(kept);
    if (entry === null) continue;
    const memberKey = String(pk[table.primaryKey[0]!]);
    for (const membership of await repo.forMember({ connectionId, appKey: kept.appKey, membersTable: kept.membersTable }, memberKey)) {
      if (membership.mode !== 'test' || membership.status === 'ended') continue;
      // Nothing is refunded: test money only, and the row it would be written to is gone.
      const answer = await cancelNow({ ...deps, refund: async () => false }, entry, membership, null);
      if (answer.ok) ended += 1;
    }
  }
  return ended;
}
