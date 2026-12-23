// SPDX-License-Identifier: MIT
/**
 * The nightly pass over status links. The door refuses a link that ran out on
 * its own; this forgets it. One whose page is only switched off is kept, and
 * so is one whose row is somebody else's by now: it opens nothing, and staff
 * read on the record that it stopped until there is a new one. And it ends the links of rows that went without
 * Adminium hearing of it (a parent deleted in the database took them along),
 * before their keys are given to other rows.
 */
import { STATUS_LINK_DAYS_MAX } from '@adminium/manifest';
import { statusLinksRepo, type StatusLink } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import { fetchByPk } from '../crud/records.js';
import { pkOfRowKey } from '../payments/payables.js';
import { statusLinkState, statusLinkStands } from './links.js';
import type { StatusReadDeps } from './live.js';
import { statusPageFor, type LiveStatusPage } from './pages.js';

export const STATUS_LINKS_TIDY_NAME = 'status-links-tidy';
export const STATUS_LINKS_TIDY_CRON = '40 3 * * *';
const BATCH = 200;

export async function tidyStatusLinks(deps: StatusReadDeps, log?: (error: unknown, connectionId: string) => void): Promise<number> {
  const repo = statusLinksRepo(deps.meta);
  let gone = await repo.tidy((deps.now ?? Date.now)() - STATUS_LINK_DAYS_MAX * 86_400_000);
  /** Databases that did not answer: their links wait for the next night. */
  const silent = new Set<string>();
  const now = (deps.now ?? Date.now)();
  const pages = new Map<string, LiveStatusPage | null>();
  const pageOf = async (link: StatusLink): Promise<LiveStatusPage | null> => {
    const key = JSON.stringify([link.installId, link.page]);
    if (!pages.has(key)) pages.set(key, await statusPageFor(deps, link));
    return pages.get(key)!;
  };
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
        if (pk === null) continue;
        const row = await fetchByPk((await deps.data(link.connectionId)).db, table, pk);
        if (row === undefined) {
          gone += await repo.endForRow(link.connectionId, link.tableName, link.rowKey);
          continue;
        }
        const live = await pageOf(link);
        if (live === null || (await statusLinkStands(deps.meta, live, row, link, now)) || statusLinkState(live, row, link, now) === 'moved') continue;
        gone += await repo.endHash(link.tokenHash);
      } catch (error) {
        silent.add(link.connectionId);
        log?.(error, link.connectionId);
      }
    }
    if (batch.length < BATCH) return gone;
    after = batch.at(-1)!.tokenHash;
  }
}
