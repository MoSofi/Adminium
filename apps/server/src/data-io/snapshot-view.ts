// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Out-of-request SnapshotView loading: the export/import jobs and routes
 * need the same snapshot-allowlisted identifier resolution the data routes
 * use, but run outside `dataRoutes`' request-scoped cache. Same recipe:
 * latest snapshot + active overrides → effective model.
 */

import { optionListsRepo, overridesRepo, snapshotsRepo, type MetaDb } from '@adminium/meta';
import type { DatabaseModel } from '@adminium/engine';

import { addOnTablesFor } from '../apps/add-on-tables.js';
import { applyOverrides, withoutPrivateTables } from '../connections/effective-schema.js';
import { SnapshotView } from '../crud/identifiers.js';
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
  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  if (snapshot === null) {
    throw new NotFoundError('No schema snapshot — introspect the connection first.', { connectionId });
  }
  const active = await overridesRepo(meta).listForConnection(connectionId, { status: 'active' });
  const model = snapshot.schema as DatabaseModel;
  const whole = applyOverrides(model, active, { addOnTables: await addOnTablesFor(meta, connectionId, model), ...(opts.locale === undefined ? {} : { defaultLocale: opts.locale }) });
  const effective = opts.forPrivacy === true ? withoutPrivateTables(whole, { keepLogged: true }) : opts.forOthers === true ? withoutPrivateTables(whole) : whole;
  if (opts.lists !== true) return new SnapshotView(connectionId, effective);
  const values = new Map<string, readonly string[]>();
  for (const row of active) {
    const key = row.op === 'column.options' ? (row.value as { list?: unknown }).list : undefined;
    if (typeof key !== 'string' || values.has(key)) continue;
    const stored = await optionListsRepo(meta).findByKey(key);
    if (stored !== null) values.set(key, stored.items.map((item) => item.value));
  }
  return new SnapshotView(connectionId, effective, values);
}
