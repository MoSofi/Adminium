// SPDX-License-Identifier: AGPL-3.0-only
/** The leave rules, joined to what they read from the meta store. Built once, by `compose.ts`. */
import { appTablesRepo, rolesRepo, usersRepo, type MetaDb } from '@adminium/meta';

import { roleSlugFor } from '../apps/manifest-roles.js';
import { createLeaveDoor } from './door.js';
import { LEAVE_RUN_KINDS } from './periods/kinds.js';
import { createPeriods } from './periods/run.js';
import type { PeriodDeps } from './periods/types.js';
import { createLeaveSave } from './save.js';
import type { LeaveAccounts, LeaveDeps, LeaveRuntime } from './types.js';

/** The app whose table this is: its role keys and its outbox are its own. */
export async function appKeyOfTable(meta: MetaDb, connectionId: string, tableId: string): Promise<string | null> {
  const name = tableId.slice(tableId.lastIndexOf('.') + 1);
  const records = await appTablesRepo(meta).forConnection(connectionId);
  return records.find((record) => record.role === 'app' && record.state !== 'dropped' && record.tableName === name)?.appKey ?? null;
}

/** Who can sign in now, and who holds the app's `hr` role. */
export async function leaveAccounts(meta: MetaDb, connectionId: string, tableId: string): Promise<LeaveAccounts> {
  const active = new Set((await usersRepo(meta).list({ status: 'active' })).map((user) => user.id));
  const appKey = await appKeyOfTable(meta, connectionId, tableId);
  const role = appKey === null ? null : await rolesRepo(meta).findBySlug(roleSlugFor(appKey, 'hr'));
  const hr = new Set(role === null ? [] : await rolesRepo(meta).usersInRole(role.id));
  return { active, hr };
}

export function createLeaveRuntime(input: { meta: MetaDb } & Pick<LeaveDeps, 'isSamplePerson' | 'queueIn' | 'now' | 'invalidate'> & Pick<PeriodDeps, 'settleOn'>): LeaveRuntime {
  const { meta, settleOn, ...rest } = input;
  const deps: LeaveDeps = { ...rest, accounts: (connectionId, tableId) => leaveAccounts(meta, connectionId, tableId), appKeyOf: (connectionId, tableId) => appKeyOfTable(meta, connectionId, tableId) };
  return { ...createLeaveSave(deps), door: createLeaveDoor(deps), periods: createPeriods({ ...deps, settleOn }, LEAVE_RUN_KINDS) };
}
