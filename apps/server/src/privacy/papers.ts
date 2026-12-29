// SPDX-License-Identifier: MIT
/**
 * WHOSE A PAPER IS, FOR A PERSON'S DATA: asked as the customer pages ask it
 * (`documents/holders.ts`), whom a document was drawn for. Its row may be
 * somebody else's by now, and then neither is their download to hold it, nor
 * is the first one's to miss it.
 *
 * The documents of every table that leads to one of their people rows are
 * looked at, also of rows that are not theirs any more.
 */
import { documentProfilesRepo, HOLDERS_KEPT, originalDuesRepo, type DocumentClaim, type DocumentProfile, type MetaDb } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import type { SnapshotView } from '../crud/identifiers.js';
import { unfreeze } from '../documents/frozen.js';
import { createDocumentHolders, waysTo, type Reading } from '../documents/holders.js';

/** What the register says of one document, as far as it is asked here. */
export interface PaperRow {
  id: string;
  profileId: string | null;
  connectionId: string | null;
  entity: { table: string; pk: Record<string, unknown> } | null;
  claim: DocumentClaim | null;
  createdAt: number;
}

export interface Papers {
  /** The tables, by their id, whose rows lead to a people row of theirs. */
  tables: readonly string[];
  /** Whether a document was drawn for them, for somebody else, or nobody can say. `log`: the log is asked where the document itself doesn't say. `another`: it prints a name they don't have. */
  whose(paper: PaperRow, options: { log: boolean; another: boolean }): Promise<'theirs' | 'others' | 'unknown'>;
  /** The same of an original still to be made: whose its row was when it was issued. */
  owedTo(dueId: string): Promise<'theirs' | 'others' | 'unknown'>;
}

export async function papersOf(
  deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; viewOf: (connectionId: string) => Promise<SnapshotView | null> },
  people: readonly { connectionId: string; table: string; key: string }[],
): Promise<Papers> {
  const views = new Map<string, Promise<SnapshotView | null>>();
  const viewFor = (connectionId: string): Promise<SnapshotView | null> => {
    const known = views.get(connectionId) ?? deps.viewOf(connectionId);
    views.set(connectionId, known);
    return known;
  };
  const holders = createDocumentHolders({ meta: deps.meta, manager: deps.manager, views: { viewFor } });
  const rowsOn = new Map<string, { table: string; key: string }[]>();
  for (const { connectionId, table, key } of people) rowsOn.set(connectionId, [...(rowsOn.get(connectionId) ?? []), { table, key }]);
  const tables = new Set<string>();
  for (const [connectionId, rows] of rowsOn) {
    const view = await viewFor(connectionId);
    if (view === null) continue;
    const theirs = new Set(rows.map((row) => row.table));
    for (const table of view.model.tables) if (!theirs.has(table.id) && waysTo(view, table.id, theirs).length > 0) tables.add(table.id);
  }
  const readings = new Map<string, Promise<readonly Reading[]>>();
  const profiles = new Map<string, Promise<DocumentProfile | null>>();
  const whose: Papers['whose'] = async (paper, { log, another }) => {
    const rows = paper.connectionId === null ? undefined : rowsOn.get(paper.connectionId);
    if (rows === undefined || paper.entity === null) return 'unknown';
    let profile: DocumentProfile | null = null;
    if (paper.profileId !== null) {
      const known = profiles.get(paper.profileId) ?? documentProfilesRepo(deps.meta).findById(paper.profileId);
      profiles.set(paper.profileId, known);
      profile = await known;
    }
    return await holders.drawnForPerson(profile, { ...paper, connectionId: paper.connectionId!, entity: paper.entity }, rows, { readings, log, another });
  };
  return {
    tables: [...tables],
    whose,
    owedTo: async (dueId) => {
      const due = await originalDuesRepo(deps.meta).findById(dueId);
      const kept = due?.frozen == null ? null : unfreeze(due.frozen)?.holders;
      if (due === null || kept === null || kept === undefined) return 'unknown';
      return await whose({ ...due, claim: { column: HOLDERS_KEPT, value: '', holders: kept } }, { log: false, another: false });
    },
  };
}
