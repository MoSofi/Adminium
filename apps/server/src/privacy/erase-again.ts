// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN ERASURE THAT REACHED A SUPPORT DESK RUNS ONCE MORE, A QUARTER OF AN HOUR
 * LATER. A desk writes all the time: a mail from the address taken in while
 * the erase ran, a reply in flight, a held mail that arrived a moment late.
 * The second run takes whatever of theirs such a write left, with the same
 * reach as the first (the same apps, for the same asker). It is silent (no
 * one is told) and leaves its own entry in the audit log, beside the hash.
 *
 * The asker's right is asked again when it runs, as the route asked it: a
 * person whose privacy right was taken away since, or narrowed off an app,
 * erases nothing more there; and an address that has become a staff
 * account's since is erased only for someone who manages privacy for the
 * whole server. A refused run says so in the audit log, and is not retried.
 *
 * Queued only by the erase route, never the generic `POST /jobs`: its payload
 * names a person, sealed as the export's is.
 */
import { auditRepo, type EnqueueJobInput, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { openAddress, sealAddress } from '../consent/keys.js';
import { AppError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { EraseResult, EraseScope } from './erase.js';
import { privacyScopeOf, refuseStaffAddress, type AppScope } from './scope.js';

export const PRIVACY_ERASE_AGAIN_JOB = 'privacy.erase.again';
/** How long after the first run the second one starts. */
export const PRIVACY_ERASE_AGAIN_MS = 15 * 60 * 1000;

const payloadSchema = z
  .object({
    /** The address, sealed under the install's secret. */
    address: z.string().min(1),
    /** The installs the first run was narrowed to; null for the whole workspace. */
    apps: z.array(z.string().min(1)).nullable(),
    /** Who asked for the first run. */
    by: z.string().min(1),
  })
  .strict();

/** Whether an erasure's counts say it reached a desk: the desk step counts its tickets, none or some, wherever one is in scope. */
export const reachedADesk = (counts: Readonly<Record<string, number>>): boolean => 'desk-tickets' in counts;

/** Queues the second run of an erasure. */
export async function queueEraseAgain(
  deps: { secret: string; enqueue: (input: EnqueueJobInput) => Promise<{ id: string }>; now?: () => number },
  address: string,
  scope: EraseScope,
): Promise<void> {
  const at = (deps.now ?? Date.now)();
  await deps.enqueue({
    kind: PRIVACY_ERASE_AGAIN_JOB,
    payload: { address: sealAddress(deps.secret, address), apps: scope.apps === null ? null : [...scope.apps], by: scope.by },
    runAt: at + PRIVACY_ERASE_AGAIN_MS,
    maxAttempts: 3,
  });
}

export function registerEraseAgainJob(
  registry: JobRegistry,
  deps: { meta: MetaDb; secret: string; erase: (address: string, scope: EraseScope) => Promise<EraseResult>; now?: () => number },
): void {
  registry.registerJobHandler(
    PRIVACY_ERASE_AGAIN_JOB,
    payloadSchema,
    async (payload) => {
      const address = openAddress(deps.secret, payload.address);
      const at = deps.now ?? Date.now;
      const refused = async (reason: 'no-right' | 'staff-address'): Promise<{ refused: string }> => {
        await auditRepo(deps.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: 'privacy.erase.again', changes: { after: { by: payload.by, refused: reason } } }, at());
        return { refused: reason };
      };
      // The asker's reach now: the first run's apps, as far as they still reach them.
      const scope = await privacyScopeOf(deps.meta, payload.by);
      if (scope === null) return refused('no-right');
      let apps: AppScope;
      if (payload.apps === null) {
        if (scope.apps !== null) return refused('no-right');
        apps = null;
      } else {
        const still = payload.apps.filter((app) => scope.apps === null || scope.apps.has(app));
        if (still.length === 0) return refused('no-right');
        apps = new Set(still);
      }
      try {
        await refuseStaffAddress(deps.meta, scope, address);
      } catch (error) {
        if (error instanceof AppError && error.code === 'STAFF_ADDRESS') return refused('staff-address');
        throw error;
      }
      const result = await deps.erase(address, { apps, by: payload.by });
      // What the second run found, by count: what the first left behind, if anything.
      const counts = Object.fromEntries(Object.entries(result.counts).filter(([, count]) => count > 0));
      await auditRepo(deps.meta).append(
        { actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: 'privacy.erase.again', changes: { after: { address: result.address, by: payload.by, counts } } },
        (deps.now ?? Date.now)(),
      );
      return { counts };
    },
    { internal: true },
  );
}
