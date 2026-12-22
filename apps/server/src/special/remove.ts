// SPDX-License-Identifier: MIT
/**
 * ONE SPECIAL ROW REMOVED BY SOMEBODY WHO MAY (the data route's DELETE): for
 * good, with its files, and with what belongs to it. A consent goes with the
 * health answers it stands for, and the answers with their consent: neither
 * is ever left alone by the removal of the other.
 */
import { appTablesRepo, realTableOf } from '@adminium/meta';

import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { dropAnswers } from '../health/store.js';
import { healthOf, type HealthSetup } from '../health/word.js';
import type { SpecialPersonDeps } from './person.js';
import { removeSpecialRows, wipedForGood } from './rows.js';

export type SpecialRemover = (connectionId: string, table: ResolvedTable, row: Row) => Promise<boolean>;

export function createSpecialRemover(deps: SpecialPersonDeps): SpecialRemover {
  /** The health questions a table is part of, and whose row this is there; null for any other special table. */
  async function healthAt(connectionId: string, table: ResolvedTable, row: Row): Promise<{ setup: HealthSetup; person: string } | null> {
    const view = await loadSnapshotView(deps.meta, connectionId);
    const installs = await deps.installs();
    if (table.table.formsPart?.part === 'health') {
      const found = await healthOf(deps.meta, installs, view, String(row['app']));
      return found.state === 'here' && found.setup.answers.id === table.id ? { setup: found.setup, person: String(row['person_key']) } : null;
    }
    for (const record of await appTablesRepo(deps.meta).forConnection(connectionId)) {
      if (record.role !== 'app' || view.linkTable(realTableOf(record))?.id !== table.id) continue;
      const found = await healthOf(deps.meta, installs, view, record.appKey);
      if (found.state === 'here' && found.setup.consents.id === table.id) return { setup: found.setup, person: String(row[found.setup.word.consents.person]) };
    }
    return null;
  }

  return async (connectionId, table, row) => {
    const { db } = await deps.manager.data(connectionId);
    const health = await healthAt(connectionId, table, row);
    if (health !== null) return wipedForGood(db, () => db.transaction().execute((trx) => dropAnswers(trx as unknown as typeof db, health.setup, health.person)));
    return (await removeSpecialRows(deps, { connectionId, table, db }, [row])) > 0;
  };
}
