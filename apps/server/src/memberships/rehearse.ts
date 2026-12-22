// SPDX-License-Identifier: MIT
/**
 * THE TEST PANEL: staff walk a test membership through what time and
 * the service would do to it, while every reader keeps the real clock.
 *
 *   - next renewal: the demo service bills the next period now; a pay-link
 *     member's renewal is written due now; a no-card trial ends now;
 *   - the renewal fails, the service gives up on it (a past-due one lapses,
 *     as after its last retry), the member pays what failed, the member
 *     cancels at the service, a dispute on the last charge: the demo service
 *     does it. Paying what failed puts a working test card on, so later
 *     charges pass.
 *     The demo runs in this process and sends no webhook: a dispute is
 *     handed to the payment half here, as its webhook would hand it.
 *
 * Only a test membership, and only through the demo service: a live
 * membership, or a test one at a real service (whose own test clock is its
 * own business), is refused.
 */
import { DEMO_PAYMENT_KEY, type DemoSubscriptionBackend } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, type Membership, type MembershipSettings } from '@adminium/meta';

import { disputeEvent } from '../payments/refunds.js';
import type { ActionAnswer, ActionDeps } from './actions.js';
import { noTally, stepOne } from './daily.js';
import { renewLink, startLink } from './link.js';
import { mirrorMember } from './mirror.js';
import { settleMembership } from './settle.js';
import { DAY_MS } from './states.js';

export const REHEARSE_STEPS = ['next-renewal', 'renewal-fails', 'service-gives-up', 'pay-outstanding', 'member-cancels', 'dispute'] as const;
export type RehearseStep = (typeof REHEARSE_STEPS)[number];

const refused = (code: Extract<ActionAnswer, { ok: false }>['code'], message: string): ActionAnswer => ({ ok: false, code, message });

/** Which steps a membership can be walked through now. */
export function rehearseStepsOf(membership: Pick<Membership, 'mode' | 'way' | 'provider' | 'subscriptionRef' | 'status'>): RehearseStep[] {
  if (membership.mode !== 'test' || membership.status === 'ended') return [];
  if (membership.way === 'provider') {
    if (membership.provider !== DEMO_PAYMENT_KEY || membership.subscriptionRef === null) return [];
    // The service gives up only on a renewal that failed.
    return REHEARSE_STEPS.filter((step) => step !== 'service-gives-up' || membership.status === 'past_due');
  }
  if (membership.way === 'link') return membership.status === 'active' || membership.status === 'scheduled' ? ['next-renewal'] : [];
  return membership.status === 'trialing' ? ['next-renewal'] : [];
}

export async function rehearse(deps: ActionDeps & { demo: DemoSubscriptionBackend | null }, settings: MembershipSettings, entry: MembershipEntry, membership: Membership, step: RehearseStep): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  if (membership.mode !== 'test') return refused('NOT_NOW', 'Only a test membership is rehearsed: this one is live.');
  if (!rehearseStepsOf(membership).includes(step)) return refused('NOT_SUPPORTED', 'This membership cannot be walked through that step.');
  if (membership.way === 'provider') {
    const demo = deps.demo;
    const ref = membership.subscriptionRef!;
    if (demo === null) return refused('SERVICE_AWAY', 'The demo payment service is off on this server.');
    if (step === 'next-renewal' || step === 'renewal-fails') {
      demo.setCard(ref, step === 'next-renewal' ? 'succeeds' : 'fails');
      await demo.renewNow(ref);
    } else if (step === 'service-gives-up') await demo.giveUp(ref);
    else if (step === 'pay-outstanding') {
      // A working test card: the failed renewal is paid with it, and so is every charge after.
      demo.setCard(ref, 'succeeds');
      await demo.payOutstanding(ref);
    } else if (step === 'member-cancels') await demo.cancelAtProvider(ref);
    else {
      const charged = (await membershipsRepo(deps.meta).periodsOf(membership.id)).filter((period) => period.state === 'paid' && period.providerRef !== null && period.attemptId !== null).sort((a, b) => b.startsAt - a.startsAt)[0];
      const attempt = charged === undefined ? null : await paymentAttemptsRepo(deps.meta).byId(charged.attemptId!);
      if (charged === undefined || attempt === null) return refused('NOT_NOW', 'Nothing has been charged yet.');
      await demo.dispute(charged.providerRef!);
      await disputeEvent({ meta: deps.meta, enqueue: deps.enqueue, now: () => at }, attempt, { type: 'charge.dispute.created', occurredAt: at, dispute: { status: 'open', amount: charged.amount, currency: charged.currency, openedAt: at } });
    }
    await settleMembership(deps, membership.id);
    return { ok: true };
  }
  if (membership.way === 'link' && membership.status === 'scheduled') {
    // Its first day comes now: the joining fee and the first period are due.
    const starting = await membershipsRepo(deps.meta).move(membership.id, membership.version, { startsAt: at }, at);
    if (starting === null || !(await startLink(deps, entry, starting, at))) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
    return { ok: true };
  }
  if (membership.way === 'link') {
    // The renewal written due now, as if its days before the end had come: the clock itself is never moved.
    const days = membership.paidThrough === null ? 1 : Math.ceil((membership.paidThrough - at) / DAY_MS) + 1;
    const written = await renewLink(deps, entry, membership, Math.max(1, days), at);
    return written === 'written' || written === 'last' ? { ok: true } : refused('NOT_NOW', 'Its renewal is written already.');
  }
  // A no-card trial: it ends now, as its last day would end it.
  const ending = await membershipsRepo(deps.meta).move(membership.id, membership.version, { trialEndsAt: at }, at);
  if (ending === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
  await mirrorMember(deps, entry, ending);
  await stepOne(deps, settings, entry, ending, at, noTally());
  return { ok: true };
}
