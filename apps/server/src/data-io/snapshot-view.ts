// SPDX-License-Identifier: MIT
/**
 * Out-of-request SnapshotView loading: the export/import jobs and routes
 * need the same snapshot-allowlisted identifier resolution the data routes
 * use, but run outside `dataRoutes`' request-scoped cache. Same recipe:
 * latest snapshot + active overrides → effective model, kept in memory by
 * their version (`connections/kept-schema.ts`).
 */

import type { MetaDb } from '@adminium/meta';

import { keptView } from '../connections/kept-schema.js';
import type { SnapshotView } from '../crud/identifiers.js';
import { NotFoundError } from '../errors.js';

/**
 * `lists`: also carry the values of each option list a rule names, so a
 * create checked against this view refuses a value its list does not hold —
 * as a person's create does. Custom lists only: a rule naming a built-in list
 * or one that is gone accepts anything, as it does on the data routes.
 *
 * `forOthers`: the view of whatever reads rows for somebody other than the
 * person signed in — a rule, an owner's code. Private tables are not in it
 * (`withoutPrivateTables`), so nothing of that kind can name one. `forPrivacy`:
 * the same for the privacy action, which still reads a read-logged table.
 * `locale`: the reader's (`de_DE`), so a label kept in several languages reads
 * in theirs, as the schema route gives it; absent, US English.
 */
export async function loadSnapshotView(meta: MetaDb, connectionId: string, opts: { lists?: boolean; forOthers?: boolean; forPrivacy?: boolean; locale?: string } = {}): Promise<SnapshotView> {
  const view = await keptView(meta, connectionId, {
    ...(opts.lists === true ? { lists: 'custom' as const } : {}),
    ...(opts.forPrivacy === true ? { without: 'private-keep-logged' as const } : opts.forOthers === true ? { without: 'private' as const } : {}),
    ...(opts.locale === undefined ? {} : { locale: opts.locale }),
  });
  if (view === null) {
    throw new NotFoundError('No schema snapshot — introspect the connection first.', { connectionId });
  }
  return view;
}
