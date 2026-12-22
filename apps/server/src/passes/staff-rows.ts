// SPDX-License-Identifier: MIT
/**
 * THE ROWS OF WHOEVER SIGNED A SCREEN IN.
 *
 * A tablet by a door is signed in as a staff member whose role reaches no
 * table at all: what it shows and lets in is its app's word, through a key of
 * its own. Which place it stands at is that staff member's: the rows that
 * belong to them, as each table's `belongs` says. Held as a role limited to
 * its own rows is, whatever other role the person has: an owner who signs a
 * tablet in shows the places they are listed at, not every one.
 */
import { connectionTenantConfig, type MetaDb } from '@adminium/meta';

import type { SnapshotView } from '../crud/identifiers.js';
import { rowLimitFor, type RowLimitContext, type RowTest } from '../crud/row-limit.js';
import { venueClock } from '../crud/venue-time.js';

/** What asks which rows of `tables` belong to this staff member: a read and a change, their own and nobody else's. */
export async function staffRows(meta: MetaDb, connectionId: string, view: SnapshotView, tables: readonly string[], userId: string): Promise<RowLimitContext> {
  const zone = (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC';
  const own = (action: 'read' | 'update') => [{ limited: tables.map((table) => ({ grant: `table:${connectionId}:${table}:${action}`, reach: { reach: 'own' as const } })), unlimited: new Set<string>() }];
  return {
    set: { superAdmin: false, rowLimits: { read: own('read'), update: own('update') }, reach: { userId, ledIds: [] } },
    connectionId,
    model: view.model,
    today: venueClock(new Date(), zone).day,
    zone,
  };
}

/** The test a row of the table passes when it is theirs. */
export async function staffRowsTest(meta: MetaDb, connectionId: string, view: SnapshotView, table: string, userId: string): Promise<RowTest> {
  // A limited grant is always a test; were there none, nothing is theirs.
  return rowLimitFor(await staffRows(meta, connectionId, view, [table], userId), table, 'read') ?? (() => { throw new Error('a screen is held to its staff member\'s rows'); });
}
