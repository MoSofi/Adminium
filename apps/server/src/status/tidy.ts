// SPDX-License-Identifier: MIT
/**
 * The nightly pass over status links. The door refuses a link that ran out on
 * its own; this forgets it. And it ends the links of rows that went without
 * Adminium hearing of it (a parent deleted in the database took them along),
 * before their keys are given to other rows.
 */
import { STATUS_LINK_DAYS_MAX } from '@adminium/manifest';
import { statusLinksRepo, type StatusLink } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import { fetchByPk } from '../crud/records.js';
import { pkOfRowKey } from '../payments/payables.js';
import type { StatusReadDeps } from './live.js';

export const STATUS_LINKS_TIDY_NAME = 'status-links-tidy';
export const STATUS_LINKS_TIDY_CRON = '40 3 * * *';
const BATCH = 200;

export async function tidyStatusLinks(deps: StatusReadDeps, log?: (error: unknown, connectionId: string) => void): Promise<number> {
  const repo = statusLinksRepo(deps.meta);
  let gone = await repo.tidy((deps.now ?? Date.now)() - STATUS_LINK_DAYS_MAX * 86_400_000);
  /** Databases that did not answer: their links wait for the next night. */
  const silent = new Set<string>();
  for (let after = ''; ; ) {
    const batch: StatusLink[] = await repo.after(after, BATCH);
    for (const link of batch) {
      if (silent.has(link.connectionId)) continue;
      try {
        const view = await deps.viewFor(link.connectionId);
        let table: ResolvedTable;
        try {
          if (view === null) continue;
          table = view.table(link.tableName);
        } catch {
          continue;
        }
        const pk = pkOfRowKey(table, link.rowKey);
        if (pk !== null && (await fetchByPk((await deps.data(link.connectionId)).db, table, pk)) === undefined) gone += await repo.endForRow(link.connectionId, link.tableName, link.rowKey);
      } catch (error) {
        silent.add(link.connectionId);
        log?.(error, link.connectionId);
      }
    }
    if (batch.length < BATCH) return gone;
    after = batch.at(-1)!.tokenHash;
  }
}
