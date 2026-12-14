// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHICH SERVICE MEMBERSHIPS ARE PAID THROUGH. A live sign-up goes to the
 * payment add-on switched live whose package also offers the recurring half;
 * a rehearsal's (test mode, sample rows, staff alone) to a test-ready one, or
 * the demo. None: memberships cannot be paid online, and the public side says
 * so with `false` for every way that needs a service.
 */
import type { PaymentMode } from '@adminium/add-on-contracts';
import { paymentSettingsRepo } from '@adminium/meta';

import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import type { TrialPolicy } from '../trial/policy.js';
import { paymentAddOnKeys, readyInMode, type ReadyDeps } from '../payments/ready.js';
import { emptyServiceState, serviceDocName, serviceStateSchema } from '../payments/services.js';

export interface MembershipServiceDeps extends ReadyDeps {
  subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>;
  /** Whether this install offers the demo payment service. */
  demo: boolean;
  /** The operator's switches: with payment services off (a hosted trial), no membership is paid online. */
  policy?: Pick<TrialPolicy, 'allows'>;
}

/** The service a membership of this mode is paid through, or null. */
export async function membershipServiceIn(deps: MembershipServiceDeps, mode: PaymentMode): Promise<string | null> {
  if (deps.policy !== undefined && !deps.policy.allows('paymentProviders').allowed) return null;
  const docs = paymentSettingsRepo(deps.meta);
  const keys =
    mode === 'live'
      ? (
          await Promise.all(
            (await paymentAddOnKeys(deps)).map(async (key) => {
              const state = (await docs.get(serviceDocName(key), serviceStateSchema)) ?? emptyServiceState();
              return state.liveOn && !state.stopped && state.live.check?.ok === true ? key : null;
            }),
          )
        ).filter((key): key is string => key !== null)
      : [...(await readyInMode(deps, 'test')), ...(deps.demo ? ['demo'] : [])];
  for (const key of keys) {
    if ((await deps.subscriptionFor(key, mode)).ok) return key;
  }
  return null;
}
