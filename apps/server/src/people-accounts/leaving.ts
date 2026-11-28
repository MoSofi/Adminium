// SPDX-License-Identifier: AGPL-3.0-only
/**
 * When a leaver's access ends, set from the leave run: the app's people door
 * is found by the connection and table the run is on, and the end is set by
 * `setAccessEnd`, the one place that works it out and refuses what it must.
 */
import { manifestsRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { rowKeyOf } from '../payments/payables.js';
import { peopleDoorOf } from './guard.js';
import { personTableOf, setAccessEnd, type PeopleDeps } from './service.js';

export interface LeaverAccessInput {
  connectionId: string;
  /** The app's table of people, by its real name. */
  peopleTable: string;
  employeeId: string;
  /** Their last day where they are; null takes the end away. */
  lastDay: string | null;
  /** Who runs it: never their own account. */
  actorId: string;
  at: number;
}

/**
 * Sets or clears the end of a person's access. `db` is the caller's own
 * connection to the app's database, so a run inside a transaction reads the
 * person's row on it. Null when the app keeps no staff accounts on this table.
 */
export async function leaverAccess(deps: PeopleDeps, db: Kysely<SourceDatabase>, input: LeaverAccessInput): Promise<{ userId: string | null; accessEndsAt: number | null } | null> {
  const installs = await manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value }).list('app');
  for (const install of installs) {
    if (install.row.connectionId !== input.connectionId) continue;
    const door = peopleDoorOf(install);
    if (door === null) continue;
    const found = await personTableOf(deps, door);
    if (found === null || found.table.id !== input.peopleTable) continue;
    const person = { ...found, db };
    const key = found.table.primaryKey[0];
    if (key === undefined) return null;
    return setAccessEnd(deps, { door, person, actorId: input.actorId, rowKey: rowKeyOf(found.table, { [key]: input.employeeId }), lastDay: input.lastDay }, input.at);
  }
  return null;
}
