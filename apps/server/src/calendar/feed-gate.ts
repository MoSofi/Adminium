// SPDX-License-Identifier: MIT
/**
 * WHICH ROWS A PERSON'S CALENDAR FEED MAY STILL SHOW: the ones they could read
 * in the app now. The feed finds its rows by the links the app names, and a
 * link stays when a membership ends or a fee is overdue. So once any list of
 * the feed's table on the app's customer key is open only to holders
 * (`holds`), a row is in the feed only while one of that table's lists would
 * show it to this person: their holds, the list's own filters, and the claim,
 * worked out by the code the public API answers with (`public-api/holds.ts`).
 *
 * A table no list of which asks `holds` is left as the app wrote it. A list
 * whose rows cannot be told from the person alone (read through a parent, by a
 * family, for a staff screen, with a code, by an address) opens nothing here.
 */
import type { MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { rowKeyOf } from '../payments/payables.js';
import { claimPredicateFor, combinePredicates, type PublicSessionContext } from '../public-api/claim.js';
import { holdingOf, type HoldsTarget } from '../public-api/holds.js';
import { mandatoryAt } from '../public-api/relative-filters.js';
import type { ResolvedKey } from '../public-api/resolve.js';
import type { CompiledResource } from '../public-api/scope.js';
import { withOpenDoors } from '../rbac/app-parts.js';

export interface FeedGateInput {
  meta: MetaDb;
  /** The app's customer key as it stands, or null when it has none. */
  key: ResolvedKey | null;
  view: SnapshotView;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /** The sign-in table, and the person's row in it. */
  people: ResolvedTable;
  person: Row;
  /** The table the feed's rows are in. */
  rows: ResolvedTable;
  now: number;
}

/** `open`: no list of the table is held; `none`: nothing of it is theirs to read now; `only`: the rows the filter keeps. */
export type FeedGate = { kind: 'open' } | { kind: 'none' } | { kind: 'only'; filter: RecordFilter };

const reads = (resource: CompiledResource, table: string): boolean => resource.table === table && resource.kind === 'records' && resource.actions.has('read');

/** A list whose rows the person alone does not decide. */
const unjudged = (resource: CompiledResource): boolean =>
  (resource.visibleWith ?? null) !== null || resource.family === true || resource.ofStaff === true || (resource.unlockBy ?? null) !== null || resource.heldBy !== undefined;

export async function feedGateOf(input: FeedGateInput): Promise<FeedGate> {
  const { key, view, rows, now } = input;
  // With no customer key left, nobody reads the app's rows: nor does a feed.
  if (key === null) return { kind: 'none' };
  // Asked of every list the key was made with: a part of the app switched off takes its lists away, never the gate.
  if (![...key.scope.byRef.values()].some((one) => reads(one, rows.id) && one.holds !== undefined)) return { kind: 'open' };
  const scope = (await withOpenDoors(input.meta, key)).scope;
  const identity = scope.claim === null || scope.claim === undefined ? undefined : scope.byRef.get(scope.claim.ref);
  if (identity?.claim?.column === undefined || identity.table !== input.people.id) return { kind: 'none' };
  const session: PublicSessionContext = {
    id: 'calendar-feed',
    keyId: key.keyId,
    grant: { ref: identity.ref, column: identity.claim.column, value: input.person[identity.claim.column] },
    level: 'verified',
  };
  const customerKey = rowKeyOf(input.people, input.person);
  const all = [...scope.byRef.values()];
  const at = (resource: CompiledResource, table: ResolvedTable) => mandatoryAt(resource.where, table, scope.timezone, new Date(now));
  // A list held through another (`via`): the one it names, else the one held list of that table.
  const target = (tableId: string, ref?: string): HoldsTarget | null => {
    const found = ref === undefined ? all.filter((one) => reads(one, tableId) && one.holds !== undefined) : all.filter((one) => one.ref === ref && reads(one, tableId) && one.holds !== undefined);
    return found.length === 1 ? { holds: found[0]!.holds!, where: at(found[0]!, view.table(tableId)) } : null;
  };
  const shown: RecordFilter[] = [];
  for (const resource of all) {
    if (!reads(resource, rows.id) || unjudged(resource)) continue;
    const claim = claimPredicateFor(resource, session);
    if (!claim.reachable) continue;
    let held: RecordFilter | null = null;
    if (resource.holds !== undefined) {
      const answer = await holdingOf(resource.holds, { meta: input.meta, db: input.db as never, view, dialect: input.dialect, connectionId: key.connectionId, appKey: key.managedBy, customerKey, rehearsing: false, now, timezone: scope.timezone, target });
      if (answer.kind === 'none') continue;
      held = answer.kind === 'only' ? answer.filter : null;
    }
    const filter = combinePredicates(combinePredicates(at(resource, rows), claim.predicate), held);
    if (filter === null) return { kind: 'open' };
    shown.push(filter);
  }
  if (shown.length === 0) return { kind: 'none' };
  return { kind: 'only', filter: shown.length === 1 ? shown[0]! : { or: shown } };
}
