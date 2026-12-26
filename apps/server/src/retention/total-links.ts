// SPDX-License-Identifier: MIT
/**
 * AN INDEX ON EACH LINK A TOTAL GOES OVER.
 *
 * A total is added up again after every change below it, by the rows that
 * point at one parent. Without an index on the link the database reads the
 * whole table for each, and a save of many rows cannot settle them together
 * (`crud/settle-many.ts`).
 *
 * A table an app is given now has the index from the start (`totalLinksWithoutIndex`
 * in the manifest package). This makes it on the ones that are there already,
 * as a job after an install or an update and once a night, never as a step of
 * the update: nobody waits for it, and a database that refuses holds nothing
 * up. How each engine makes it, and which tables it leaves alone, is said in
 * `link-indexes.ts`. What is left without one is said in the log.
 *
 * Where only somebody's open transaction was in the way (a backup that runs at
 * that hour every night), it is tried again an hour later, until it is there.
 */
import type { MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { z } from 'zod';

import { runIntrospection } from '../connections/introspect.js';
import type { ConnectionManager } from '../connections/manager.js';
import { totalLinksOf } from '../crud/column-rules.js';
import type { SnapshotView } from '../crud/identifiers.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { Inbound } from './let-go.js';
import { indexLinks } from './link-indexes.js';
import { paceUntil } from './pace.js';

export const TOTAL_LINKS_JOB = 'totals.index-links';
export const TOTAL_LINKS_SCHEDULE = 'total-links';
/** Before the nightly deletion, which reads by links too. */
export const TOTAL_LINKS_CRON = '40 2 * * *';

/** How long one run goes on starting new indexes. */
const RUN_MS = 30 * 60_000;
/** When a link an open transaction stood in the way of is tried again. */
export const TOTAL_LINKS_AGAIN_MS = 60 * 60_000;

export interface TotalLinksDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  log?: { info: (object: unknown, message: string) => void; warn: (object: unknown, message: string) => void } | undefined;
}

export interface TotalLinksDone {
  /** The links indexed now, as `<table>.<column>`. */
  made: string[];
  /** The links still without one. */
  left: string[];
  /** Those among them to be tried again at another hour. */
  later: string[];
}

/** Indexes the links of one connection's totals that have no index, and says which stay without. */
export async function indexTotalLinks(deps: TotalLinksDeps, connectionId: string): Promise<TotalLinksDone> {
  const view = await deps.viewFor(connectionId);
  if (view === null) return { made: [], left: [], later: [] };
  const links = totalLinksOf(view.model).filter((link) => !link.indexed);
  if (links.length === 0) return { made: [], left: [], later: [] };
  const inbound = links.flatMap((link): Inbound[] => {
    const table = view.linkTable(link.table);
    return table === null ? [] : [{ table, column: link.column, nullable: true }];
  });
  const { db, dialect } = await deps.manager.data(connectionId);
  const { made, later } = await indexLinks(deps, db, dialect as Dialect, view, connectionId, inbound, paceUntil(Date.now() + RUN_MS));
  // The next save goes by the schema as it is read here.
  if (made.length > 0) {
    await runIntrospection({ manager: deps.manager, meta: deps.meta, connectionId });
    deps.log?.info({ connectionId, links: made }, 'totals: the links they go over were given an index');
  }
  const left = links.filter((link) => !made.includes(`${link.table}.${link.column}`));
  if (left.length > 0) {
    deps.log?.warn(
      { connectionId, links: left.map((link) => ({ link: `${link.table}.${link.column}`, totals: link.totals })) },
      'totals go over links that have no index: each change below them reads the whole table, and a save of many rows settles them one at a time',
    );
  }
  return { made, left: left.map((link) => `${link.table}.${link.column}`), later };
}

/** Asks for one connection's links to be looked at; one look at a time. */
export const totalLinksJob = (connectionId: string) => ({ kind: TOTAL_LINKS_JOB, payload: { connectionId }, dedupeKey: `${TOTAL_LINKS_JOB}:${connectionId}`, maxAttempts: 1 });

/** Asks for another look an hour from now, once for each hour: the look that asks still holds its own key. */
const again = (connectionId: string) => {
  const runAt = Date.now() + TOTAL_LINKS_AGAIN_MS;
  return { ...totalLinksJob(connectionId), dedupeKey: `${TOTAL_LINKS_JOB}:${connectionId}:${String(Math.floor(runAt / TOTAL_LINKS_AGAIN_MS))}`, runAt };
};

export function registerTotalLinksHandler(registry: JobRegistry, deps: TotalLinksDeps & { enqueue: (job: ReturnType<typeof again>) => Promise<unknown> }): void {
  registry.registerJobHandler(
    TOTAL_LINKS_JOB,
    z.object({ connectionId: z.string().min(1).max(64) }).strict(),
    async ({ connectionId }) => {
      const done = await indexTotalLinks(deps, connectionId);
      if (done.later.length > 0) await deps.enqueue(again(connectionId));
      return { ...done };
    },
    { internal: true },
  );
}
