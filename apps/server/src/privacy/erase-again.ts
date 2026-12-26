// SPDX-License-Identifier: MIT
/**
 * AN ERASURE GOES ON BY ITSELF, A QUARTER OF AN HOUR LATER, from the list it
 * wrote down before its first change (`erase-plan.ts`):
 *
 *  - one that was cut short, until nothing is left of it;
 *  - one that reached a support desk, once more. A desk writes all the time: a
 *    mail from the address taken in while the erase ran, a reply in flight, a
 *    held mail that arrived a moment late.
 *
 * With the same reach as the first (the same apps, for the same asker). It is
 * silent (no one is told) and leaves its own entry in the audit log, beside
 * the hash.
 *
 * The asker's right is asked again when it runs, as the route asked it: a
 * person whose privacy right was taken away since, or narrowed off an app,
 * erases nothing more there; and an address that has become a staff
 * account's since is erased only for someone who manages privacy for the
 * whole server. A refused run says so in the audit log, and is not retried.
 * What a person asked for themselves, through a mail, asks nobody's right.
 *
 * Queued only by the erasure itself, never the generic `POST /jobs`.
 */
import { auditRepo, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { openAddress } from '../consent/keys.js';
import { AppError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import type { EraseResult, EraseScope } from './erase.js';
import { dropPlan, openPlan, planPayloadSchema, PRIVACY_ERASE_AGAIN_JOB, type OpenPlan } from './erase-plan.js';
import { privacyScopeOf, refuseStaffAddress, type AppScope } from './scope.js';

/** As a server before 0.4.17 queued it: the address alone. */
const earlierPayload = z
  .object({ address: z.string().min(1), apps: z.array(z.string().min(1)).nullable(), by: z.string().min(1) })
  .strict();
const payloadSchema = z.union([planPayloadSchema, earlierPayload]);

export function registerEraseAgainJob(
  registry: JobRegistry,
  deps: { meta: MetaDb; secret: string; erase: (address: string, scope: EraseScope) => Promise<EraseResult>; goOn: (open: OpenPlan) => Promise<EraseResult>; now?: () => number },
): void {
  registry.registerJobHandler(
    PRIVACY_ERASE_AGAIN_JOB,
    payloadSchema,
    async (payload, ctx) => {
      const open = 'plan' in payload ? openPlan(deps.secret, ctx.jobId, payload) : null;
      const address = 'plan' in payload ? open!.plan.address : openAddress(deps.secret, payload.address);
      const at = deps.now ?? Date.now;
      const refused = async (reason: 'no-right' | 'staff-address'): Promise<{ refused: string }> => {
        // Nothing was left of it, or somebody who may goes on with it.
        if (open !== null && 'plan' in payload && payload.done) await dropPlan(deps.meta, open.id, at());
        await auditRepo(deps.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: 'privacy.erase.again', changes: { after: { by: payload.by, refused: reason } } }, at());
        return { refused: reason };
      };
      let apps: AppScope = payload.apps === null ? null : new Set(payload.apps);
      if (payload.by !== '') {
        // The asker's reach now: the first run's apps, as far as they still reach them.
        const scope = await privacyScopeOf(deps.meta, payload.by);
        if (scope === null) return refused('no-right');
        if (payload.apps === null) {
          if (scope.apps !== null) return refused('no-right');
        } else {
          const still = payload.apps.filter((app) => scope.apps === null || scope.apps.has(app));
          if (still.length === 0) return refused('no-right');
          apps = new Set(still);
        }
        try {
          if (address !== '') await refuseStaffAddress(deps.meta, scope, address);
        } catch (error) {
          if (error instanceof AppError && error.code === 'STAFF_ADDRESS') return refused('staff-address');
          throw error;
        }
      }
      const result = open === null ? await deps.erase(address, { apps, by: payload.by }) : await deps.goOn({ ...open, apps });
      // What the second run found, by count: what the first left behind, if anything.
      const counts = Object.fromEntries(Object.entries(result.counts).filter(([, count]) => count > 0));
      const after = { address: result.address, by: payload.by, counts, ...(result.kept.length > 0 ? { kept: result.kept } : {}), ...(result.since.length > 0 ? { since: result.since.length } : {}) };
      await auditRepo(deps.meta).append(
        { actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: 'privacy.erase.again', changes: { after } },
        (deps.now ?? Date.now)(),
      );
      // Files the store would not give up, or a row written this moment: tried again, as any job is.
      if (!result.done) throw new Error('Something of theirs is still left.');
      return { counts };
    },
    { internal: true },
  );
}
