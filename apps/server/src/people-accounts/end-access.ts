// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LEAVING RUN. An account whose end date has passed already reads as
 * suspended everywhere (`mapUser`). This does what reading cannot: closes what
 * is open, takes their keys and roles, and ends the link to their person row.
 *
 * Its state is the row. The date stays on the account until every step has
 * finished, so a run that failed part way is picked up by the next, and each
 * step is safe to repeat. One person failing never stops the others.
 *
 * A date never locks out a console account: the routes that give a console
 * role empty it, and if one is here anyway it is emptied here too, with nothing
 * stopped.
 */
import { z } from 'zod';

import { auditRepo, rolesRepo, usersRepo, type EnqueueJobInput, type MetaDb, type User } from '@adminium/meta';

import type { JobRegistry } from '../jobs/registry.js';
import { stopAccount, type StopAuditEntry } from '../rbac/stop-account.js';

export const PEOPLE_ACCESS_END_JOB = 'people.access-end';
export const PEOPLE_ACCESS_END_SCHEDULE = 'people-access-end';
export const PEOPLE_ACCESS_END_CRON = '*/15 * * * *';
const BATCH = 200;

export interface EndAccessDeps {
  meta: MetaDb;
  closeConnections(userId: string): void;
  /** Asked before anything changes; what comes back ends the calendar connections their rows held. */
  connectionsLeavingWith?: ((person: { id: string; email: string }) => Promise<() => Promise<void>>) | undefined;
  /** What is handed back once they are stopped (`rbac/stop-account.ts`). */
  afterStop?: ((userId: string, at: number) => Promise<void>) | undefined;
  /** Empties the person's row and ends their links. Throws to have the next run try again. */
  endPersonLinks(user: User, at: number): Promise<void>;
  log: { warn(fields: object, message: string): void };
}

export interface AccessEndTally {
  ended: number;
  kept: number;
  failed: number;
}

function audit(on: MetaDb, entry: StopAuditEntry, at: number): Promise<unknown> {
  return auditRepo(on).append({ ...entry, actorKind: 'system', actorId: null, actorLabel: 'Adminium', ip: null, userAgent: null, requestId: null }, at);
}

async function endOne(deps: EndAccessDeps, user: User, at: number): Promise<'ended' | 'kept'> {
  const { meta } = deps;
  const roles = rolesRepo(meta);
  const held = await roles.rolesForUser(user.id);
  if (held.some((role) => role.appKey === null)) {
    await usersRepo(meta).setAccessEnd(user.id, null, at);
    await audit(meta, { category: 'rbac', action: 'user.access_end.clear', changes: { before: { userId: user.id, accessEndsAt: user.accessEndsAt }, after: { reason: 'console-role' } } }, at);
    return 'kept';
  }
  const endConnections = await deps.connectionsLeavingWith?.(user);
  // Suspended first and roles after: an account left active with no role would pass the screens-only wall.
  await stopAccount({ meta, closeConnections: deps.closeConnections, audit: async (entry, on) => void (await audit(on, entry, at)), afterStop: deps.afterStop }, user, 'suspend', at);
  await endConnections?.();
  for (const role of held) await roles.removeFromUser(user.id, role.id);
  await deps.endPersonLinks(user, at);
  await usersRepo(meta).setAccessEnd(user.id, null, at);
  await audit(meta, { category: 'rbac', action: 'user.access_end', changes: { before: { userId: user.id, accessEndsAt: user.accessEndsAt, roleIds: held.map((role) => role.id) }, after: { status: 'suspended' } } }, at);
  return 'ended';
}

export async function runAccessEnd(deps: EndAccessDeps, at: number = Date.now()): Promise<AccessEndTally> {
  const tally: AccessEndTally = { ended: 0, kept: 0, failed: 0 };
  const users = usersRepo(deps.meta);
  let after: string | undefined;
  for (;;) {
    const page = await users.endedAccounts(at, BATCH, after);
    for (const user of page) {
      try {
        tally[await endOne(deps, user, at)] += 1;
      } catch (error) {
        tally.failed += 1;
        deps.log.warn({ err: error, userId: user.id }, 'an ended account could not be fully stopped; the next run tries again');
      }
    }
    if (page.length < BATCH) return tally;
    after = page[page.length - 1]?.id;
  }
}

export function registerAccessEndJob(registry: JobRegistry, deps: EndAccessDeps): void {
  registry.registerJobHandler(PEOPLE_ACCESS_END_JOB, z.object({}).strict(), async () => ({ ...(await runAccessEnd(deps)) }), { internal: true });
}

export const accessEndJob = (): EnqueueJobInput => ({ kind: PEOPLE_ACCESS_END_JOB, payload: {}, dedupeKey: PEOPLE_ACCESS_END_JOB, maxAttempts: 1 });
