// SPDX-License-Identifier: MIT
/**
 * WHAT STAFF DO TO ONE MEMBERSHIP, beyond what a member does themself
 * (`actions.ts`, which staff use as well: cancel at the end, undo it, change
 * at renewal). The route has found the membership and checked the right:
 *
 *   - the front desk (`memberships:@:manage`): pause, resume, a desk payment
 *     for a period due;
 *   - the payment managers (`payments.manage`): cancel now, with the refund
 *     of the unused part pre-filled; move to the plan's new price; end a
 *     no-card trial early;
 *   - the refund right: refund a period, through the refund flow by its payment.
 *
 * A pause starts at paid-through, so the member keeps the days they paid
 * for, and nothing is charged meanwhile; resume starts a fresh period that
 * day, paid at once (a provider's resume charges; a pay-link member gets the
 * period due). A pause booked and not begun is taken back instead: the old
 * renewal day stands and nothing is charged. A price move takes effect at the first renewal at least 30
 * days away, so the member is told a month ahead and may leave first.
 */
import { addInterval, isProviderError, sameAmount } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, refundsRepo, type Membership, type MembershipPeriod, type MembershipSettings } from '@adminium/meta';

import type { ConnectionManager } from '../connections/manager.js';
import type { PayableSources } from '../payments/payables.js';
import type { StillToGive } from '../payments/refunds.js';
import { serviceAway, serviceLookup, servicePrice, SOLD_IN_ANOTHER, type ActionAnswer, type ActionDeps } from './actions.js';
import { again } from '../privacy/again.js';
import { differenceOf, periodPaid, readPlan, voidAhead, writeDue } from './link.js';
import { mirrorMember } from './mirror.js';
import { pauseLeft } from './pause-rows.js';
import type { MembershipPlan } from './plans.js';
import { firstUncharged, handedPrice, statedLeadMs, swapLeadMs } from './price-move.js';
import { settleMembership } from './settle.js';
import { DAY_MS, takesLook } from './states.js';
import { TRIAL_END_NOTICE_MS } from './trials.js';
import { offerPrice, priceConsentOn } from './price-consent.js';
import { memberPageOf, sendEndingNotice, type UkNoticeDeps } from './uk.js';
import { giveBackAtEnd, giveBackKey, isOwed, wasPaid, type GiveBackDeps, type GivenBack } from './give-back.js';

/** The least notice of a dearer price. */
export const PRICE_NOTICE_MS = 30 * DAY_MS;

const refused = (code: Extract<ActionAnswer, { ok: false }>['code'], message: string): ActionAnswer => ({ ok: false, code, message });
const CHANGED = 'This membership changed meanwhile. Look again.';
const TOO_MUCH = 'That refund is more than was paid for this period.';
const AWAY = 'The payment service cannot be reached now. Try again later.';

async function serviceOf(deps: ActionDeps, membership: Membership) {
  if (membership.way !== 'provider' || membership.provider === null || membership.subscriptionRef === null) return null;
  return (await serviceLookup(deps, membership))?.provider ?? null;
}

async function moved(deps: ActionDeps, entry: MembershipEntry, membership: Membership, change: Parameters<ReturnType<typeof membershipsRepo>['move']>[2], at: number): Promise<Membership | null> {
  const after = await membershipsRepo(deps.meta).move(membership.id, membership.version, change, at);
  if (after !== null) await mirrorMember(deps, entry, after);
  return after;
}

/** Pause from paid-through: no charge at the renewal, the paid days kept. `own`: a member's own pause (`pauses.ts`), with the day it ends. */
export async function pauseMembership(deps: ActionDeps, entry: MembershipEntry, membership: Membership, own: { pauseUntil: number; termMovedBy: number } | null = null): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  if (membership.status !== 'active' || membership.cancelAtPeriodEnd || membership.pauseFrom !== null || membership.paidThrough === null) return refused('NOT_NOW', 'Only a running membership can be paused.');
  if (membership.way === 'trial') return refused('NOT_SUPPORTED', 'A trial cannot be paused.');
  if (membership.way === 'provider') {
    const service = await serviceOf(deps, membership);
    if (service === null) return serviceAway(null, AWAY);
    const answer = await service.pause(membership.subscriptionRef!);
    if (isProviderError(answer)) return answer.code === 'NOT_SUPPORTED' ? refused('NOT_SUPPORTED', 'This payment service cannot pause a membership.') : serviceAway(answer, AWAY);
  } else {
    // A renewal written ahead is not charged.
    await voidAhead(deps, entry, membership, at);
  }
  const after = await moved(deps, entry, membership, { pauseFrom: membership.paidThrough, renewsOn: null, ...own }, at);
  if (after === null) return refused('NOT_NOW', CHANGED);
  if (membership.way === 'provider') await settleMembership(deps, membership.id).catch(() => undefined);
  return { ok: true };
}

/**
 * Resume a pause, booked or begun. One booked and not begun is simply taken
 * back: the membership renews on its old day and nothing is charged now
 * (the service is asked to resume at the renewal). One begun starts a
 * fresh period now: the provider charges it, a pay-link member gets it due,
 * with no paid time until it is paid. A provider whose charge for it fails
 * keeps the subscription paused, and staff are told so. `startsAt`: the day a
 * pay-link member's fresh period is for, where the pause ended earlier than
 * this moment.
 */
export async function resumeMembership(deps: ActionDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan | null, opts: { startsAt?: number } = {}): Promise<ActionAnswer> {
  const answer = await resumeIt(deps, entry, membership, plan, opts);
  // A pause the member had made is over with it, whoever ended it.
  if (answer.ok) await pauseLeft(deps, entry, membership, (deps.now ?? Date.now)());
  return answer;
}

async function resumeIt(deps: ActionDeps, entry: MembershipEntry, membership: Membership, plan: MembershipPlan | null, opts: { startsAt?: number }): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  const begun = membership.status === 'paused';
  if (!begun && membership.pauseFrom === null) return refused('NOT_NOW', 'This membership is not paused.');
  // Booked from a later renewal: no service was told yet.
  const ahead = !begun && membership.paidThrough !== null && membership.pauseFrom! > membership.paidThrough;
  if (membership.way === 'provider' && !begun && !ahead) {
    const service = await serviceOf(deps, membership);
    if (service === null) return serviceAway(null, AWAY);
    const answer = await service.resume(membership.subscriptionRef!, { idempotencyKey: `mbu:${membership.id}:${String(membership.version)}`, at: 'renewal' });
    // The paid period ended at the service meanwhile: the pause has begun there, and resuming charges a fresh period.
    if (isProviderError(answer)) {
      if (answer.code !== 'INVALID_REQUEST') return serviceAway(answer, AWAY);
      // Never paused there (it could not be reached when the pause was booked): nothing to take back but here.
      const stands = await service.status(membership.subscriptionRef!);
      if (isProviderError(stands) || stands.status !== 'active') return refused('NOT_NOW', 'The pause has begun: resume the membership instead.');
    }
    const after = await moved(deps, entry, membership, { pauseFrom: null, pauseUntil: null, renewsOn: membership.paidThrough }, at);
    if (after === null) return refused('NOT_NOW', CHANGED);
    await settleMembership(deps, membership.id).catch(() => undefined);
    return { ok: true };
  }
  if (membership.way === 'provider' && !ahead) {
    const service = await serviceOf(deps, membership);
    if (service === null) return serviceAway(null, AWAY);
    // A declined try writes its failed period, so a try again with another card is a new ask, not the old answer replayed.
    const tried = (await membershipsRepo(deps.meta).periodsOf(membership.id)).length;
    const answer = await service.resume(membership.subscriptionRef!, { idempotencyKey: `mbr:${membership.id}:${String(membership.version)}:${String(tried)}` });
    if (isProviderError(answer)) return answer.code === 'NOT_SUPPORTED' ? refused('NOT_SUPPORTED', 'This payment service resumes by a new sign-up: the member joins again.') : serviceAway(answer, AWAY);
    if (answer.status === 'paused') {
      // The fresh period's charge failed, and the service keeps the subscription paused: the failed period is written down.
      await settleMembership(deps, membership.id).catch(() => undefined);
      return refused('NOT_NOW', begun ? 'The card was declined: the membership stays paused.' : 'The card was declined: the pause stays booked.');
    }
    const after = await moved(deps, entry, membership, { pauseFrom: null, pauseUntil: null }, at);
    if (after === null) return refused('NOT_NOW', CHANGED);
    await settleMembership(deps, membership.id).catch(() => undefined);
    return { ok: true };
  }
  if (!begun) {
    const after = await moved(deps, entry, membership, { pauseFrom: null, pauseUntil: null, renewsOn: membership.paidThrough }, at);
    return after === null ? refused('NOT_NOW', CHANGED) : { ok: true };
  }
  if (plan === null) return refused('NOT_NOW', "The member's plan cannot be read now.");
  // A pay-link member: a fresh period from now, due now, under the rule in force.
  const starts = opts.startsAt ?? at;
  const after = await moved(deps, entry, membership, { status: 'past_due', pauseFrom: null, pauseUntil: null, paidThrough: starts, renewsOn: starts, rule: null, graceEndsAt: null }, at);
  if (after === null) return refused('NOT_NOW', CHANGED);
  const period = await writeDue(deps, entry, after, { kind: 'period', amount: amountOf(after), startsAt: starts, endsAt: addInterval(starts, plan.interval, plan.intervalCount) }, at);
  return period?.periodKey == null ? { ok: true } : { ok: true, pay: { periodsTable: entry.periods.table, periodKey: period.periodKey } };
}

const amountOf = (membership: Pick<Membership, 'priceAmount' | 'quantity'>): string => {
  const [whole = '0', fraction = ''] = membership.priceAmount.split('.');
  const minor = BigInt(whole + fraction) * BigInt(membership.quantity);
  const text = minor.toString().padStart(fraction.length + 1, '0');
  return fraction.length === 0 ? text : `${text.slice(0, -fraction.length)}.${text.slice(-fraction.length)}`;
};

/** The unused part of the paid period running now: what cancel now offers back, rounded down. */
export function unusedPart(period: Pick<MembershipPeriod, 'amount' | 'startsAt' | 'endsAt'>, at: number): string {
  return differenceOf({ oldAmount: '0', newAmount: period.amount, quantity: 1, left: Math.max(0, period.endsAt - at), span: Math.max(1, period.endsAt - period.startsAt) });
}

/** The paid period running now, whose unused part cancel now gives back. */
export async function runningPeriod(deps: Pick<ActionDeps, 'meta'>, membership: Membership, at: number): Promise<MembershipPeriod | null> {
  const periods = await membershipsRepo(deps.meta).periodsOf(membership.id);
  return periods.find((period) => period.kind === 'period' && wasPaid(period) && period.startsAt <= at && period.endsAt > at) ?? null;
}

export type RefundFn = (attemptId: string, amount: string, key: string, still?: StillToGive) => Promise<boolean>;

/**
 * What became of the refund staff gave as they ended a membership. `amount`: what is on its way, with `refunded`. `owed`:
 * the service gave nothing back, and why, in its own words. `bank`: the payment is disputed, and the sum waits for the
 * bank. `withdrew`: the member withdrew at the same moment, and that decided what goes back.
 */
export interface EndRefund {
  refunded?: boolean;
  amount?: string;
  owed?: { amount: string; reason: string | null };
  bank?: string;
  withdrew?: true;
}

const isSum = (amount: string | null): amount is string => amount !== null && Number(amount) > 0;

/** What staff's refund came to, as they are answered. */
const refundSaid = (back: GivenBack | null): EndRefund => {
  if (back === null) return {};
  if (back.bank !== undefined) return { refunded: false, bank: back.bank };
  if (isOwed(back)) return { refunded: false, owed: { amount: back.amount, reason: back.reason } };
  return Number(back.amount) > 0 ? { refunded: true, amount: back.amount } : { refunded: false };
};

/** What the member's own withdrawal gave back of a period, where it came first. */
async function withdrawalSaid(meta: ActionDeps['meta'], ended: Membership, period: Pick<MembershipPeriod, 'id'> | null): Promise<EndRefund> {
  const made = period === null || ended.withdrawal === null ? null : await refundsRepo(meta).byKey(giveBackKey({ withdrawal: ended.withdrawal }, period));
  return { withdrew: true, ...(made === null || made.state === 'failed' || made.state === 'cancelled' ? {} : { refunded: true, amount: made.amount }) };
}

/**
 * Ends it now: the service's subscription, the periods due, access; the
 * unused part refunded when staff leave it ticked. A refund the service does
 * not make is owed: said in the answer and in the member's notice, marked on
 * its payment, and told to the payment managers (`give-back.ts`).
 *
 * The sum and the moment are written down before the service is asked, so
 * whatever stops this after the end, the hourly run gives it, less every
 * refund made since that moment. `by`: a person ends it now, or it is finished
 * by itself, and then what was owed for a while is not sent unless the service
 * says that nobody gave it back. A member who withdraws at the same moment comes first:
 * then the withdrawal decides what goes back, and nothing is given on top.
 */
export async function cancelNow(deps: ActionDeps & { refund: RefundFn } & Partial<Pick<GiveBackDeps, 'appName' | 'hub'>>, entry: MembershipEntry, membership: Membership, refund: string | null, by: 'person' | 'itself' = 'person'): Promise<ActionAnswer & EndRefund> {
  const at = (deps.now ?? Date.now)();
  if (membership.status === 'ended') return refused('NOT_NOW', 'This membership has ended.');
  const running = refund === null ? null : await runningPeriod(deps, membership, at);
  if (refund !== null && (running === null || running.attemptId === null || Number(refund) > Number(running.amount) || Number(refund) < 0)) return refused('NOT_NOW', TOO_MUCH);
  const repo = membershipsRepo(deps.meta);
  const gives = isSum(refund) && running !== null ? { period: running, amount: refund } : null;
  // One left by an end that never came is not this one's.
  for (const period of await repo.periodsOf(membership.id)) if (period.endRefund !== null && period.id !== gives?.period.id) await repo.setEndRefund(period.id, null, at);
  if (gives !== null && !(await repo.setEndRefund(gives.period.id, gives.amount, at))) return refused('NOT_NOW', CHANGED);
  if (membership.way === 'provider') {
    const service = await serviceOf(deps, membership);
    const ended = service === null ? null : await service.cancel(membership.subscriptionRef!, { at: 'now' });
    if (ended === null || (isProviderError(ended) && ended.code !== 'SUBSCRIPTION_ENDED')) {
      if (gives !== null) await repo.setEndRefund(gives.period.id, null, at);
      return serviceAway(ended, AWAY);
    }
  }
  // Before it ends: a write here that is refused leaves the membership as it was, and ending it again voids what is left.
  await again(() => voidAhead(deps, entry, membership, at, true));
  let ended: Membership | null = null;
  let current: Membership | null = membership;
  for (let tries = 0; ended === null && current !== null && tries < 5; tries++) {
    ended = current.status === 'ended' ? current : await repo.move(current.id, current.version, { status: 'ended', paidThrough: current.paidThrough === null ? null : Math.min(current.paidThrough, at), renewsOn: null, cancelAtPeriodEnd: false, pauseFrom: null, priceMoveFrom: null }, at);
    if (ended === null) current = await repo.get(membership.id);
  }
  if (ended === null) return refused('NOT_NOW', CHANGED);
  const attempt = gives === null ? null : await paymentAttemptsRepo(deps.meta).byId(gives.period.attemptId!);
  // The money before the app's own row: a write that fails keeps nobody from it.
  const back = gives === null || attempt === null || ended.withdrawal !== null ? null : await giveBackAtEnd(deps, ended, gives.period, attempt, gives.amount, by === 'person' ? at : undefined);
  const now = (await repo.get(membership.id)) ?? ended;
  if (now.withdrawal !== null) return { ok: true, ...(await withdrawalSaid(deps.meta, now, running)) };
  const said = refundSaid(back);
  // Under the UK rules the member is told it ended, and any refund (s.261 DMCCA): staff act on what the member asked.
  await sendEndingNotice(deps, entry, undefined, ended, { endsAt: ended.endedAt ?? at, refunded: said.amount ?? null, owed: said.owed?.amount ?? null, bank: said.bank ?? null }).catch(() => 'skip');
  // Tried again after a lost race: it has ended and the money has gone back, so nobody can ask for this a second time.
  const last = ended;
  await again(() => mirrorMember(deps, entry, last));
  return { ok: true, ...said };
}

/**
 * A refund given for a membership that has ended already, by the day it did: a
 * serious reason accepted afterwards. What staff gave as they ended it, or
 * the member's own withdrawal, stands; then nothing is given on top. `promised`:
 * the member was told this sum for that day already, so what is missing of it is
 * owed, and a person's where staff's own went out for less.
 */
export async function refundAfterEnd(deps: ActionDeps & { refund: RefundFn } & Partial<Pick<GiveBackDeps, 'appName' | 'hub'>>, membership: Membership, refund: string | null, promised = false): Promise<ActionAnswer & EndRefund> {
  if (!isSum(refund)) return { ok: true };
  const at = (deps.now ?? Date.now)();
  const running = await runningPeriod(deps, membership, membership.endedAt ?? at);
  if (membership.withdrawal !== null) return { ok: true, ...(await withdrawalSaid(deps.meta, membership, running)) };
  const attempt = running?.attemptId == null ? null : await paymentAttemptsRepo(deps.meta).byId(running.attemptId);
  if (running === null || attempt === null || Number(refund) > Number(running.amount)) return refused('NOT_NOW', TOO_MUCH);
  const repo = membershipsRepo(deps.meta);
  const gave = promised ? running.endRefund : null;
  // A promise written down already is carried out by itself, after a run that was cut short: it was decided then.
  const decided = gave === null || Number(gave) < Number(refund);
  if (decided) await repo.addEndRefund(running.id, refund, at, gave);
  const back = await giveBackAtEnd(deps, membership, running, attempt, (await repo.period(running.id))?.endRefund ?? refund, decided ? at : undefined);
  const now = (await repo.get(membership.id)) ?? membership;
  return { ok: true, ...(now.withdrawal !== null ? await withdrawalSaid(deps.meta, now, running) : refundSaid(back)) };
}

/** The first renewal at least 30 days away (or `notice`): when a price moved now is first charged. */
export function priceMovesAt(membership: Pick<Membership, 'paidThrough' | 'renewsOn'>, plan: Pick<MembershipPlan, 'interval' | 'intervalCount'>, at: number, notice = PRICE_NOTICE_MS): number | null {
  let renewal = membership.renewsOn ?? membership.paidThrough;
  if (renewal === null) return null;
  for (let steps = 0; renewal < at + notice && steps < 400; steps++) renewal = addInterval(renewal, plan.interval, plan.intervalCount);
  return renewal;
}

/**
 * Moves a member to the plan's price now: charged from the first renewal 30
 * or more days away; a cheaper price at the next one. Where a dearer price
 * needs the member's yes (`price-consent.ts`), it is offered instead, and
 * moves only once they accept. Answers `offered` when it was offered.
 */
export async function movePrice(
  deps: ActionDeps & Pick<UkNoticeDeps, 'contact'>,
  entry: MembershipEntry,
  membership: Membership,
  plan: MembershipPlan,
  options: { settings?: Pick<MembershipSettings, 'priceConsent'> | null; by?: string | null } = {},
): Promise<ActionAnswer & { offered?: boolean }> {
  const at = (deps.now ?? Date.now)();
  if (!['active', 'past_due', 'paused', 'trialing'].includes(membership.status) || membership.cancelAtPeriodEnd) return refused('NOT_NOW', 'This membership is ending.');
  if (plan.key !== membership.planKey) return refused('NOT_NOW', "This is not the member's plan.");
  if (plan.currency !== membership.currency) return refused('OTHER_CURRENCY', SOLD_IN_ANOTHER);
  // One on its way to being charged counts as the member's: it is at the service already.
  const handed = await handedPrice(deps.meta, membership);
  const stands = handed?.amount ?? membership.priceAmount;
  if (Number(plan.amount) === Number(stands)) return refused('SAME_PLAN', 'The member pays this price already.');
  const dearer = Number(plan.amount) > Number(stands);
  // A cheaper one at the next renewal its service can still be told of in time; in place of one handed over, on that one's day.
  const next = priceMovesAt(membership, plan, at, dearer ? PRICE_NOTICE_MS : handed !== null ? 0 : await statedLeadMs(deps, membership));
  const from = next === null || dearer || handed === null ? next : Math.max(next, membership.priceMoveFrom ?? 0);
  if (from === null) return refused('NOT_NOW', 'This membership has no renewal to move.');
  const settings = options.settings === undefined ? await membershipsRepo(deps.meta).settingsFor(membership) : options.settings;
  if (dearer && (await priceConsentOn(deps.meta, settings))) {
    const offered = await offerPrice(deps, entry, membership, plan, from, options.by ?? null);
    return offered.ok ? { ok: true, offered: true } : offered;
  }
  // A move made by staff overtakes an offer still waiting for an answer.
  await membershipsRepo(deps.meta).closeOffers(membership.id, at);
  const after = await moved(deps, entry, membership, { priceMoveFrom: from }, at);
  return after === null ? refused('NOT_NOW', CHANGED) : { ok: true };
}

/** One no-card trial ended earlier, with three days of notice at least. */
export async function endTrialEarly(deps: ActionDeps, entry: MembershipEntry, membership: Membership, endsAt: number): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  if (membership.way !== 'trial' || membership.status !== 'trialing' || membership.trialEndsAt === null) return refused('NOT_NOW', 'Only a trial without a card can be ended early.');
  if (endsAt < at + TRIAL_END_NOTICE_MS) return refused('NOT_NOW', 'The trial ends three days from now at the earliest.');
  if (endsAt >= membership.trialEndsAt) return refused('NOT_NOW', 'The trial ends sooner already.');
  const after = await moved(deps, entry, membership, { trialEndsAt: endsAt }, at);
  return after === null ? refused('NOT_NOW', CHANGED) : { ok: true };
}

/**
 * A period due, paid at the desk: the app's own payment row, written
 * by the route through the manual payment's write, then the period paid here
 * with no online attempt.
 */
export async function deskPaid(deps: ActionDeps, entry: MembershipEntry, membership: Membership, periodId: string): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  const period = (await membershipsRepo(deps.meta).periodsOf(membership.id)).find((one) => one.id === periodId);
  if (period === undefined || period.state !== 'due') return refused('NOT_NOW', 'This period is not due.');
  return (await periodPaid(deps, entry, membership, period, null, at)) === 'moved' ? { ok: true } : refused('NOT_NOW', 'This period is not due.');
}

/**
 * How long before its day a moved price is due at the member's service, or
 * null when there is nothing to hand over: it is there already (a cheaper one
 * since takes its place at once; a dearer one never does without its own move),
 * or the member changes plan at the renewal, which ends the move.
 */
export async function swapDueMs(deps: ActionDeps, entry: MembershipEntry, membership: Membership): Promise<number | null> {
  if (membership.way !== 'provider' || membership.provider === null || membership.priceMoveFrom === null || membership.nextPlanKey !== null) return null;
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!lookup.ok) return null;
  const handed = await handedPrice(deps.meta, membership);
  if (handed !== null) {
    const plan = await readPlan(deps, entry, membership, membership.planKey);
    if (plan === null || plan.currency !== membership.currency || Number(plan.amount) >= Number(handed.amount)) return null;
    // At once: the dearer one may be charged any day now.
    return Number.POSITIVE_INFINITY;
  }
  return swapLeadMs(lookup.provider);
}

/**
 * The provider's half of a price move: the plan's price now, made at the
 * service if new, swapped in for the renewals it has made no charge for yet,
 * without proration. Not while one of those comes before the promised day.
 * What is on record follows once the new price is charged (`price-move.ts`).
 * A service away leaves it for the next run.
 */
export async function swapPrice(deps: ActionDeps, entry: MembershipEntry, membership: Membership, at: number): Promise<'swapped' | 'waiting'> {
  if (membership.way !== 'provider' || membership.priceMoveFrom === null || membership.subscriptionRef === null || membership.provider === null) return 'waiting';
  const plan = await readPlan(deps, entry, membership, membership.planKey);
  if (plan === null) return 'waiting';
  const handed = await handedPrice(deps.meta, membership);
  if (plan.currency !== membership.currency) {
    // The app's currency was changed since the move was booked: what the plan costs now is no sum in the member's. What the service was told already stands.
    if (handed === null) await moved(deps, entry, membership, { priceMoveFrom: null, ...(takesLook(membership, 'currency') ? { needsLook: true, needsLookReason: 'currency' } : {}) }, at);
    return 'waiting';
  }
  // The plan costs again what the member pays, and the service was told of nothing else: there is no move.
  if (handed === null && sameAmount(plan.amount, membership.priceAmount)) {
    await moved(deps, entry, membership, { priceMoveFrom: null }, at);
    return 'waiting';
  }
  const service = await serviceOf(deps, membership);
  if (service === null) return 'waiting';
  const first = await firstUncharged(service, membership.subscriptionRef);
  if (first === null || first < membership.priceMoveFrom - DAY_MS) return 'waiting';
  const price = await servicePrice(deps, membership, entry, plan);
  if (price === null) return 'waiting';
  const swapped = await service.changePrice(membership.subscriptionRef, { priceRef: price.priceRef, quantity: membership.quantity, when: 'renewal', returnUrl: await memberPageOf(deps, entry, membership), idempotencyKey: `mbm:${membership.id}:${price.priceRef}:${String(membership.priceMoveFrom)}` });
  if (isProviderError(swapped)) return 'waiting';
  const after = await moved(deps, entry, membership, { priceRef: price.priceRef, priceId: price.id, ...(sameAmount(price.amount, membership.priceAmount) ? { priceMoveFrom: null } : {}) }, at);
  if (after === null) return 'waiting';
  // A charge made at the old price before this one arrived moves the day on.
  await settleMembership(deps, membership.id).catch(() => undefined);
  return 'swapped';
}

/** The rows of an app's plans table, by their key, at most a page: what a change of plan picks from. */
export async function plansInDatabase(deps: { manager: Pick<ConnectionManager, 'data'>; sources: Pick<PayableSources, 'table'> }, connectionId: string, table: string): Promise<{ key: string; row: Record<string, unknown> }[]> {
  const found = await deps.sources.table(connectionId, table);
  const pk = found?.table.primaryKey;
  if (found === null || pk === undefined || pk.length !== 1) return [];
  const { db } = await deps.manager.data(connectionId);
  const rows = (await db.selectFrom(found.table.id as never).selectAll().limit(100).execute()) as Record<string, unknown>[];
  return rows.map((row) => ({ key: String(row[pk[0]!]), row }));
}
