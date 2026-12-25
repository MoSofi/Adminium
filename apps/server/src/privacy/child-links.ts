// SPDX-License-Identifier: MIT
/**
 * WHO FOLLOWS WHOM, as the apps' own link tables say it (`guardians`): read by
 * the search of a guardian's children (`children.ts`), and ended by the
 * erasure of a child (`erase.ts`), so nobody acts for somebody who is gone.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { bindWriteValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { addressColumnsOf, keyColumnOf } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { again } from './again.js';
import { NO_SECRETS, PRESENT, tableOf, type RowTarget } from './reading.js';
import { inScope, type AppScope } from './scope.js';

export interface Links {
  connectionId: string;
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  app: string;
  spec: Guardians;
  people: ResolvedTable;
  /** The columns that hold an address of a person, and the one they are known by (`people/declared.ts`). */
  emails: string[];
  known: string | null;
  name: string | null;
  links: ResolvedTable;
}

/** Every app that says who follows whom, within the scope, with its tables as they are here. */
export async function linksOf(meta: MetaDb, manager: Pick<ConnectionManager, 'data'>, scope: AppScope | undefined, only?: string): Promise<Links[]> {
  const out: Links[] = [];
  for (const entry of await manifestsRepo(meta, NO_SECRETS).list('app')) {
    const { connectionId } = entry.row;
    if (connectionId === null || (only !== undefined && only !== connectionId) || !PRESENT.has(entry.row.status) || !inScope(scope, entry.row.id)) continue;
    const access = (entry.document as { publicAccess?: { table: string; guardians?: Guardians }[] }).publicAccess ?? [];
    const declared = guardianLinkTables(access);
    if (declared.size === 0) continue;
    const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true }).catch(() => null);
    if (view === null) continue;
    const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.appKey === entry.row.manifestKey && record.state !== 'dropped');
    const real = (ref: string): ResolvedTable | null => {
      const record = records.find((one) => one.ref === ref);
      return record === undefined ? null : tableOf(view, realTableOf(record));
    };
    const { db } = await manager.data(connectionId);
    for (const [linkRef, { identity, guardians }] of declared) {
      const links = real(linkRef);
      const people = real(identity);
      const said = people === null ? undefined : (await peopleTablesOf(meta).all(connectionId, view.model)).find((one) => one.appKey === entry.row.manifestKey && one.kind === 'people' && tableOf(view, one.table)?.id === people.id);
      if (links === null || people === null || said === undefined || addressColumnsOf(said).length === 0 || people.primaryKey.length !== 1 || links.primaryKey.length !== 1) continue;
      out.push({ connectionId, db, view, app: entry.row.manifestKey, spec: guardians, people, emails: addressColumnsOf(said), known: keyColumnOf(said), name: typeof said.name === 'string' ? said.name : null, links });
    }
  }
  return out;
}

/** Ends every link to a child; answers how many it ended. */
export async function endLinksTo(deps: { meta: MetaDb; manager: Pick<ConnectionManager, 'data'>; now?: (() => number) | undefined }, child: RowTarget, scope: AppScope): Promise<number> {
  let ended = 0;
  for (const one of await linksOf(deps.meta, deps.manager, scope, child.connectionId)) {
    if (one.people.id !== child.table || one.spec.state.ended === undefined) continue;
    const at = one.spec.ended === undefined ? undefined : one.links.columns.get(one.spec.ended);
    const { dialect } = await deps.manager.data(one.connectionId);
    const done = await again(() => one.db
      .updateTable(one.links.id as never)
      .set({ [one.spec.state.column]: one.spec.state.ended, ...(at === undefined ? {} : { [at.name]: bindWriteValue(at, new Date((deps.now ?? Date.now)()).toISOString(), dialect) }) } as never)
      .where(sql.ref(one.spec.student), '=', child.key as never)
      .where(sql.ref(one.spec.state.column), '<>', one.spec.state.ended as never)
      .executeTakeFirst());
    ended += Number(done.numUpdatedRows ?? 0);
  }
  return ended;
}
