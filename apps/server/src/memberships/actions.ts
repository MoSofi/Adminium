// SPDX-License-Identifier: MIT
/**
 * WHAT A MEMBER DOES THEMSELF, under a session that proved their mailbox:
 * the route has found their membership by the claimed customer; this is the
 * engine's part. Each action asks the service, then settles the membership
 * from what the service now says, so meta and the app's row follow the
 * service and never a guess.
 *
 *   - cancel: at the end of the paid period, or of the minimum term when that
 *     is later. A service that ends a subscription only at once (a wallet) is
 *     told at once, so nothing more is ever charged: the days paid for (or
 *     the trial's) still run here. One bound to a later end is charged until
 *     the period that reaches it is paid, and the service told then, by the
 *     hourly run (`ends_on`). A paused subscription, or
 *     one with a pause booked, is ended at the service at once (it bills
 *     nothing more); its paid days, if any, still run. A no-card trial or a
 *     pay-link membership simply ends when its time does.
 *     Where the plan lets a member leave with some months' notice
 *     (`notice-end.ts`), the service is told the same, and the day is kept
 *     here (`notice_end`): the hourly run ends it then and gives back what is
 *     paid for after it.
 *   - undo the cancel, while the paid time runs, where the service can.
 *   - manage the card: the service's own page for the engine's own customer
 *     only, coming back to the app's member page on its own hosts.
 *   - change plan at the renewal (up or down): the service charges the new
 *     price from the next period; the old plan stays in force until that
 *     period is paid. A change at once is an upgrade only, in the same period
 *     and currency, when the admin turned upgrades at once on.
 *   - join from a no-card trial: a sign-up whose first charge is the trial's
 *     end, or now when that is under two days away.
 *   - withdraw within the legal period: ended now, the unused part refunded
 *     by the refund flow (a period's charge is a payment attempt).
 */
import { FIRST_CHARGE_MIN_LEAD_MS, isProviderError, PAYMENT_MODES, PORTAL_WARNINGS, type PaymentMode, type PortalEnsured, type PortalWarning, type ProviderError, type SubscriptionProvider } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, paymentAttemptsRepo, paymentSettingsRepo, type Membership, type MembershipPeriod, type MembershipSettings, type MetaDb } from '@adminium/meta';
import { z } from 'zod';

import { giveBack, giveNoticeBack, markNoticeTold, owedBack, type GiveBackDeps } from './give-back.js';
import { mirrorMember, mirrorPeriodState } from './mirror.js';
import { settleMembership, type SettleDeps } from './settle.js';
import { differenceOf, readPlan, upgradeLinkNow, voidAhead } from './link.js';
import { quantityTimes, type MembershipPlan } from './plans.js';
import { noticeIsOver } from './states.js';
import { beforeStart, withdrawUntil } from './terms.js';
import { addAmounts, coolingOffPeriod, sendEndingNotice } from './uk.js';
import { memberPageAllowed, type SubscriptionLookup } from '../payments/subscription-providers.js';

export const ACTION_REFUSALS = ['NOT_NOW', 'NOT_SUPPORTED', 'SERVICE_AWAY', 'SAME_PLAN', 'NOT_AN_UPGRADE', 'RIGHT_ENDED', 'PAUSES_USED', 'NOT_ADMITTED'] as const;
export type ActionRefusal = (typeof ACTION_REFUSALS)[number];
export type ActionAnswer = { ok: true; url?: string | null; pay?: { periodsTable: string; periodKey: string } } | { ok: false; code: ActionRefusal; message: string };

const refused = (code: ActionRefusal, message: string): ActionAnswer => ({ ok: false, code, message });

export interface ActionDeps extends SettleDeps {
  now?: () => number;
}

const PORTAL_DOC = (provider: string, mode: PaymentMode) => `membership-portal:${provider}:${mode}`;
/** The service's card page configuration, and what its default one lets a member do beyond it (absent in one kept before they were). */
const portalSchema = z.object({ ref: z.string().min(1).max(255).nullable(), warnings: z.array(z.enum(PORTAL_WARNINGS)).max(PORTAL_WARNINGS.length).optional() }).strict();

/**
 * The card page configuration made or re-checked at the service, kept with
 * the service's warnings about its default one, so Studio can say them.
 */
async function ensuredPortal(deps: Pick<ActionDeps, 'meta' | 'now'>, service: SubscriptionProvider, key: string, mode: PaymentMode): Promise<PortalEnsured | ProviderError> {
  const docs = paymentSettingsRepo(deps.meta);
  const kept = await docs.get(PORTAL_DOC(key, mode), portalSchema);
  const known = kept?.ref ?? null;
  const portal = await service.ensurePortal({ knownRef: known, idempotencyKey: `mpo:${key}:${mode}:${known ?? 'new'}` });
  if (isProviderError(portal)) return portal;
  const warnings = PORTAL_WARNINGS.filter((one) => portal.defaultWarnings.includes(one));
  const same = kept !== null && kept.warnings !== undefined && kept.warnings.length === warnings.length && warnings.every((one) => kept.warnings!.includes(one));
  if (portal.configurationRef !== known || !same) await docs.set(PORTAL_DOC(key, mode), portalSchema, { ref: portal.configurationRef, warnings }, (deps.now ?? Date.now)());
  return portal;
}

/**
 * Each service's card page made or re-checked in each mode it has a key for,
 * when memberships are switched on: its warnings reach Studio before any
 * member opens the page. A service that cannot be reached is asked again when
 * a member opens it.
 */
export async function checkPortals(deps: ActionDeps, keys: readonly string[]): Promise<void> {
  for (const key of keys) {
    for (const mode of PAYMENT_MODES) {
      try {
        const lookup = await deps.subscriptionFor(key, mode);
        if (lookup.ok) await ensuredPortal(deps, lookup.provider, key, mode);
      } catch {
        // Asked again when a member opens the card page.
      }
    }
  }
}

/** What each service's default card page lets a member do beyond the engine's, as last told; only those that warn. */
export async function portalWarningsOf(meta: MetaDb, keys: readonly string[]): Promise<{ provider: string; mode: PaymentMode; warnings: PortalWarning[] }[]> {
  const docs = paymentSettingsRepo(meta);
  const out: { provider: string; mode: PaymentMode; warnings: PortalWarning[] }[] = [];
  for (const provider of keys) {
    for (const mode of PAYMENT_MODES) {
      const warnings = (await docs.get(PORTAL_DOC(provider, mode), portalSchema))?.warnings ?? [];
      if (warnings.length > 0) out.push({ provider, mode, warnings });
    }
  }
  return out;
}

async function lookupOf(deps: ActionDeps, membership: Membership) {
  if (membership.way !== 'provider' || membership.provider === null || membership.subscriptionRef === null) return null;
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  return lookup.ok ? lookup : null;
}

async function serviceOf(deps: ActionDeps, membership: Membership) {
  return (await lookupOf(deps, membership))?.provider ?? null;
}

/**
 * The service's price for a plan, as the membership's service keeps it: made
 * once at the service, then the kept one. Null for a member with no service,
 * or while the service cannot be reached.
 */
export async function servicePriceRef(
  deps: Pick<SettleDeps, 'meta'> & { subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup>; now?: () => number },
  membership: Membership,
  entry: Pick<MembershipEntry, 'members'>,
  next: MembershipPlan,
): Promise<string | null> {
  if (membership.provider === null) return null;
  const service = await deps.subscriptionFor(membership.provider, membership.mode);
  if (!service.ok) return null;
  const repo = membershipsRepo(deps.meta);
  const terms = { connectionId: membership.connectionId, appKey: membership.appKey, provider: membership.provider, mode: membership.mode, productKey: `${membership.appKey}:${entry.members}`, planKey: next.key, amount: next.amount, currency: next.currency, period: next.interval, periodCount: next.intervalCount, maxCycles: next.maxPeriods };
  const kept = await repo.priceFor(terms);
  if (kept !== null) return kept.priceRef;
  const made = await service.provider.ensurePrice({ productKey: terms.productKey, planKey: next.key, name: next.name, amount: next.amount, currency: next.currency, interval: next.interval, intervalCount: next.intervalCount, maxCycles: next.maxPeriods, idempotencyKey: `mbp:${membership.id}:${next.key}:${next.amount}` });
  if (!made.ok) return null;
  return (await repo.keepPrice(terms, made, (deps.now ?? Date.now)())).priceRef;
}

/** The statuses a cancel still changes: a live membership not ending already. */
export const CANCELLABLE_STATUSES: readonly Membership['status'][] = ['scheduled', 'trialing', 'active', 'past_due', 'paused'];

/**
 * Cancel at the end of what was paid (or of the minimum term). One that has not begun and binds nobody ends on the day it would have, nothing charged.
 * `noticeEnd`: the day a notice ends it before that (`notice-end.ts`). The service is told the same either way: it charges nothing more, and the day is kept here.
 */
export async function cancelAtEnd(deps: ActionDeps, entry: MembershipEntry, membership: Membership, takesAt: number | null, noticeEnd: number | null = null): Promise<ActionAnswer> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  if (!CANCELLABLE_STATUSES.includes(membership.status) || membership.cancelAtPeriodEnd) return refused('NOT_NOW', 'This membership cannot be cancelled now.');
  if (noticeEnd !== null) await markNoticeTold(deps.meta, membership.id, noticeEnd, now);
  if (membership.way !== 'provider') {
    // A later end asked for before gives way to this cancel (`ends_on`).
    const moved = await repo.move(membership.id, membership.version, { cancelAtPeriodEnd: true, status: membership.status === 'trialing' ? 'trialing' : 'cancelling', renewsOn: null, endsOn: null, noticeEnd }, now);
    if (moved === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
    // Nothing more is billed: a renewal written ahead and an open difference are voided.
    if (membership.way === 'link') await voidAhead(deps, entry, moved, now);
    await mirrorMember(deps, entry, moved);
    return { ok: true };
  }
  const service = await serviceOf(deps, membership);
  if (service === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  // The day of the notice first: a server stopped between here and the service's answer leaves a day that says nothing yet, never a cancel without its day.
  const had = membership.noticeEnd;
  if (had !== noticeEnd) {
    const dated = await repo.move(membership.id, membership.version, { noticeEnd }, now);
    if (dated === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
    membership = dated;
  }
  const answer = await tellCancel(deps, entry, membership, service, takesAt, now);
  // It stands, whatever else moved the row meanwhile. A cancel that failed may have reached the service all the same (its answer lost): the day
  // is left for when the service says so, and the hourly run empties it where the membership goes on.
  const wanted = answer.ok ? noticeEnd : (had ?? noticeEnd);
  for (let tries = 0; tries < 5; tries += 1) {
    const fresh = await repo.get(membership.id);
    if (fresh === null || fresh.status === 'ended' || fresh.noticeEnd === wanted) break;
    const kept = await repo.move(fresh.id, fresh.version, { noticeEnd: wanted }, now);
    if (kept !== null) {
      await mirrorMember(deps, entry, kept);
      break;
    }
  }
  return answer;
}

/** The service's half of a cancel: told now, or held here until it can be told. */
async function tellCancel(deps: ActionDeps, entry: MembershipEntry, membership: Membership, service: SubscriptionProvider, takesAt: number | null, now: number): Promise<ActionAnswer> {
  const repo = membershipsRepo(deps.meta);
  // Not begun: a later end is one past its start, a minimum term it is bound to.
  const waiting = membership.status === 'scheduled';
  const reached = waiting ? membership.startsAt : membership.paidThrough;
  const later = takesAt !== null && reached !== null && takesAt > reached;
  // A subscription paused (or paused ahead of a booked pause) bills nothing more, and a service ends it only at once: the days paid, if any, are kept here as cancelling.
  const atOnce = (membership.status === 'paused' || membership.pauseFrom !== null) && !later;
  // Paused and bound past the pause: it comes back, is charged to the end of its term, and the service is told then.
  const pausedOn = (membership.status === 'paused' || membership.pauseFrom !== null) && later;
  let answer = pausedOn ? ({ ok: false, code: 'NOT_SUPPORTED' } as ProviderError) : await service.cancel(membership.subscriptionRef!, { at: atOnce ? 'now' : later ? takesAt : 'period_end' });
  // One behind at its service that takes no later end (a pause its card did not end) ends there at once too.
  if (isProviderError(answer) && (answer.code === 'NOT_SUPPORTED' || (answer.code === 'INVALID_REQUEST' && membership.status === 'past_due'))) {
    // A service that ends subscriptions only at once. Bound to a later end: kept here, and the hourly run tells it once the period that reaches it is paid.
    if (later) {
      const held = await repo.move(membership.id, membership.version, { endsOn: takesAt }, now);
      if (held === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
      await mirrorMember(deps, entry, held);
      return { ok: true };
    }
    // Told now: waiting for the end would let it charge again if this server were off that day. What was paid for still runs here.
    answer = await service.cancel(membership.subscriptionRef!, { at: 'now' });
  }
  if (isProviderError(answer)) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  // The pause is moot now, and a later end asked for before gives way to this one.
  // One not begun keeps the end it is bound to: nothing is paid yet that would say it.
  const endsOn = waiting && later ? takesAt : null;
  if ((atOnce && membership.pauseFrom !== null) || membership.endsOn !== endsOn) {
    const fresh = (await repo.get(membership.id)) ?? membership;
    await repo.move(fresh.id, fresh.version, { ...(atOnce ? { pauseFrom: null } : {}), endsOn }, now);
  }
  await settleMembership(deps, membership.id);
  return { ok: true };
}

/**
 * Whether a cancel of this membership can still be taken back here. Not one
 * whose subscription has ended at its service already (a wallet's, or a
 * paused one): only its paid days still run, and nothing starts it again.
 */
export function canTakeBack(membership: Pick<Membership, 'status' | 'way' | 'cancelAtPeriodEnd' | 'endsOn'>): boolean {
  return membership.status !== 'ended' && (membership.cancelAtPeriodEnd || membership.endsOn !== null || (membership.status === 'cancelling' && membership.way !== 'provider'));
}

/** Undo a cancel while the paid time runs. */
export async function undoCancel(deps: ActionDeps, entry: MembershipEntry, membership: Membership): Promise<ActionAnswer> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  if (!membership.cancelAtPeriodEnd && membership.status !== 'cancelling' && membership.endsOn === null) return refused('NOT_NOW', 'This membership is not ending.');
  if ((membership.paidThrough !== null && membership.paidThrough <= now) || noticeIsOver(membership, now)) return refused('NOT_NOW', 'This membership has ended.');
  // Cancelled before it began, and its day has come: nothing to take back.
  if (membership.status === 'cancelling' && membership.endsOn === null && membership.paidThrough === null && membership.startsAt !== null && membership.startsAt <= now) return refused('NOT_NOW', 'This membership has ended.');
  if (membership.way !== 'provider') {
    const moved = await repo.move(membership.id, membership.version, { cancelAtPeriodEnd: false, status: membership.status === 'cancelling' ? (beforeStart(membership, now) ? 'scheduled' : 'active') : membership.status, endsOn: null, noticeEnd: null, cancelledBy: null, cancelReceivedAt: null }, now);
    if (moved !== null) await mirrorMember(deps, entry, moved);
    return moved === null ? refused('NOT_NOW', 'This membership changed meanwhile. Look again.') : { ok: true };
  }
  const service = await serviceOf(deps, membership);
  if (service === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  const answer = await service.undoCancel(membership.subscriptionRef!);
  if (isProviderError(answer)) {
    // Ended at the service already (a paused one ends at once): only its paid days still run.
    if (answer.code === 'SUBSCRIPTION_ENDED') return refused('NOT_SUPPORTED', 'Join again once this membership has ended.');
    if (answer.code !== 'NOT_SUPPORTED') return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
    // Ended here only, not at the service yet: nothing to undo there.
    const state = await service.status(membership.subscriptionRef!);
    if (isProviderError(state) || state.status === 'ended' || state.cancelAtPeriodEnd) return refused('NOT_SUPPORTED', 'Join again once this membership has ended.');
    const moved = await repo.move(membership.id, membership.version, { cancelAtPeriodEnd: false, endsOn: null, noticeEnd: null, cancelledBy: null, cancelReceivedAt: null }, now);
    if (moved === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
  } else if (membership.endsOn !== null || membership.noticeEnd !== null || membership.cancelledBy !== null) {
    const fresh = (await repo.get(membership.id)) ?? membership;
    await repo.move(fresh.id, fresh.version, { endsOn: null, noticeEnd: null, cancelledBy: null, cancelReceivedAt: null }, now);
  }
  await settleMembership(deps, membership.id);
  return { ok: true };
}

/** The service's own card page for this member's customer, back to the app's member page. */
export async function manageCard(deps: ActionDeps, membership: Membership, input: { returnUrl: string; locale: string | null }): Promise<ActionAnswer> {
  if (membership.customerRef === null) return refused('NOT_SUPPORTED', 'Manage your card in your account at the payment service.');
  const lookup = await lookupOf(deps, membership);
  if (lookup === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  const service = lookup.provider;
  const portal = await ensuredPortal(deps, service, membership.provider!, membership.mode);
  if (isProviderError(portal)) return portal.code === 'NOT_SUPPORTED' ? refused('NOT_SUPPORTED', 'Manage your card in your account at the payment service.') : refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  const link = await service.manageLink(membership.customerRef, { returnUrl: input.returnUrl, locale: input.locale, configurationRef: portal.configurationRef });
  if (isProviderError(link)) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  if (link.url === null) return refused('NOT_SUPPORTED', 'Manage your card in your account at the payment service.');
  if (!memberPageAllowed(lookup, link.url, input.returnUrl)) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  return { ok: true, url: link.url };
}

/** Why a change of plan cannot be made as asked, or null: an upgrade at once is a dearer plan of the same period, with upgrades at once on. */
function changeRefusal(
  membership: Membership,
  input: { plan: MembershipPlan; current: MembershipPlan | null; settings: Pick<MembershipSettings, 'upgradesAtOnce'>; when: 'renewal' | 'now' },
): Extract<ActionAnswer, { ok: false }> | null {
  if (input.plan.key === membership.planKey && input.when === 'now') return { ok: false, code: 'SAME_PLAN', message: 'This is your plan already.' };
  if (!['active', 'trialing'].includes(membership.status) || membership.cancelAtPeriodEnd) return { ok: false, code: 'NOT_NOW', message: 'The plan cannot be changed now.' };
  if (input.plan.currency !== membership.currency || membership.quantity > input.plan.maxQuantity) return { ok: false, code: 'NOT_NOW', message: 'The plan cannot be changed now.' };
  if (input.when === 'now') {
    const same = input.current !== null && input.current.interval === input.plan.interval && input.current.intervalCount === input.plan.intervalCount;
    const dearer = Number(quantityTimes(input.plan.amount, membership.quantity)) > Number(quantityTimes(membership.priceAmount, membership.quantity));
    if (!input.settings.upgradesAtOnce || !same || !dearer) return { ok: false, code: 'NOT_AN_UPGRADE', message: 'This change takes effect at your next renewal.' };
  }
  return null;
}

const SERVICE_AWAY_NOW: Extract<ActionAnswer, { ok: false }> = { ok: false, code: 'SERVICE_AWAY', message: 'This cannot be done online now. Try again later.' };

/** What an upgrade at once would charge now, and what each period costs after it. */
export type UpgradePreview = { ok: true; amount: string; currency: string; until: number | null; then: string } | Extract<ActionAnswer, { ok: false }>;

/**
 * What an upgrade at once charges now, before the member confirms it: the
 * service's own figure where it can say (Stripe), else the engine's sum over
 * the paid period running now, as the change itself charges it (rounded down;
 * nothing inside a trial or with no paid period running). Changes nothing at
 * the service but the new plan's price, made once and kept, as the change
 * would make it.
 */
export async function previewUpgrade(
  deps: ActionDeps,
  membership: Membership,
  input: { plan: MembershipPlan; current: MembershipPlan | null; settings: Pick<MembershipSettings, 'upgradesAtOnce'>; priceRefOf: (plan: MembershipPlan) => Promise<string | null> },
): Promise<UpgradePreview> {
  const refusal = changeRefusal(membership, { ...input, when: 'now' });
  if (refusal !== null) return refusal;
  const now = (deps.now ?? Date.now)();
  const then = quantityTimes(input.plan.amount, membership.quantity);
  const lookup = await lookupOf(deps, membership);
  if (lookup !== null && lookup.provider.changesAtOnce === false) return { ok: false, code: 'NOT_AN_UPGRADE', message: 'This change takes effect at your next renewal.' };
  if (lookup !== null) {
    const priceRef = await input.priceRefOf(input.plan);
    if (priceRef === null) return SERVICE_AWAY_NOW;
    const told = await lookup.provider.previewChange(membership.subscriptionRef!, { priceRef, quantity: membership.quantity });
    if (!isProviderError(told)) return { ok: true, amount: told.amount, currency: told.currency, until: told.periodEnd, then };
    if (told.code !== 'NOT_SUPPORTED') return SERVICE_AWAY_NOW;
  } else if (membership.way === 'provider') {
    return SERVICE_AWAY_NOW;
  }
  const paying = (await membershipsRepo(deps.meta).periodsOf(membership.id)).find((period) => period.kind === 'period' && (period.state === 'paid' || period.state === 'disputed') && period.startsAt <= now && now < period.endsAt);
  if (paying === undefined || membership.status === 'trialing') return { ok: true, amount: zeroOf(then), currency: membership.currency, until: null, then };
  const amount = differenceOf({ oldAmount: membership.priceAmount, newAmount: input.plan.amount, quantity: membership.quantity, left: paying.endsAt - now, span: paying.endsAt - paying.startsAt });
  return { ok: true, amount, currency: membership.currency, until: paying.endsAt, then };
}

/** Nothing, written with an amount's decimals. */
function zeroOf(amount: string): string {
  const decimals = amount.split('.')[1]?.length ?? 0;
  return decimals === 0 ? '0' : `0.${'0'.repeat(decimals)}`;
}

/**
 * A plan change: at the renewal (up or down), or at once (an upgrade only, the
 * same period and currency, upgrades at once on). The service's price for the
 * new plan is the kept one, made once.
 */
export async function changePlan(
  deps: ActionDeps,
  entry: MembershipEntry,
  membership: Membership,
  input: { plan: MembershipPlan; current: MembershipPlan | null; settings: Pick<MembershipSettings, 'upgradesAtOnce'>; when: 'renewal' | 'now'; returnUrl: string; priceRefOf: (plan: MembershipPlan) => Promise<string | null> },
): Promise<ActionAnswer> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const refusal = changeRefusal(membership, input);
  if (refusal !== null) return refusal;
  if (membership.way === 'link' && input.when === 'now') {
    // A pay-link upgrade at once: its difference, due now; nothing owed waits for the renewal.
    const difference = await upgradeLinkNow(deps, entry, membership, input.plan, now);
    const moved = await repo.move(membership.id, membership.version, { nextPlanKey: input.plan.key }, now);
    if (moved === null) return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
    await mirrorMember(deps, entry, moved);
    return difference === null || difference.periodKey === null ? { ok: true } : { ok: true, pay: { periodsTable: entry.periods.table, periodKey: difference.periodKey } };
  }
  if (membership.way !== 'provider') {
    // A pay-link or no-card membership: the next period is billed by the engine on the plan booked.
    const moved = await repo.move(membership.id, membership.version, { nextPlanKey: input.plan.key === membership.planKey ? null : input.plan.key }, now);
    if (moved !== null) await mirrorMember(deps, entry, moved);
    return moved === null ? refused('NOT_NOW', 'This membership changed meanwhile. Look again.') : { ok: true };
  }
  const lookup = await lookupOf(deps, membership);
  const service = lookup?.provider ?? null;
  const priceRef = service === null ? null : await input.priceRefOf(input.plan);
  if (lookup === null || service === null || priceRef === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  const made = await service.changePrice(membership.subscriptionRef!, { priceRef, quantity: membership.quantity, when: input.when, returnUrl: input.returnUrl, idempotencyKey: `mch:${membership.id}:${input.plan.key}:${input.when}:${String(membership.version)}` });
  if (isProviderError(made)) return made.code === 'NOT_SUPPORTED' ? refused('NOT_AN_UPGRADE', 'This change takes effect at your next renewal.') : refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  const moved = await repo.move(membership.id, membership.version, { nextPlanKey: input.plan.key === membership.planKey ? null : input.plan.key }, now);
  if (moved !== null) await mirrorMember(deps, entry, moved);
  await settleMembership(deps, membership.id);
  // An approval page on a host the provider never declared: the change stands waiting, and the member is not sent there.
  if (made.approveUrl !== null && !memberPageAllowed(lookup, made.approveUrl, input.returnUrl)) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  return { ok: true, url: made.approveUrl };
}

/** When a no-card trial's paid membership starts: the trial's end, or now when that is under two days away. */
export function joinChargesAt(trialEndsAt: number | null, now: number): number | null {
  return trialEndsAt !== null && trialEndsAt - now >= FIRST_CHARGE_MIN_LEAD_MS ? trialEndsAt : null;
}

export { cancelTakesAt, WITHDRAWAL_DAYS } from './terms.js';

export { withdrawalRefund } from './give-back.js';

/**
 * Whether a member's right of withdrawal has ended at first access (plan 92 LA27, § 356(5) BGB): their plan sells
 * recorded content only, they asked to start before the withdrawal period ended, and a gated read already returned
 * what the membership opens. Live and mixed plans keep D29 to the end of the period.
 */
export function withdrawalEnded(membership: Pick<Membership, 'earlyStart' | 'firstAccessAt'>, plan: Pick<MembershipPlan, 'recorded'> | null): boolean {
  return plan?.recorded === true && membership.earlyStart && membership.firstAccessAt !== null;
}

/** Ends a membership now by a withdrawal, tells the app and, under the UK rules, the member (s.261 DMCCA), and closes the pay pages of what was still due. */
async function endWithdrawn(deps: ActionDeps, entry: MembershipEntry, membership: Membership, withdrawal: 'contract' | 'renewal', now: number, giveBacks: (ended: Membership & { withdrawal: 'contract' | 'renewal' }) => Promise<string>): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  let current = await repo.get(membership.id);
  for (let tries = 0; current !== null && current.status !== 'ended' && tries < 5; tries++) {
    // Ended now: no paid time runs past today, whatever is refunded.
    const moved = await repo.move(current.id, current.version, { status: 'ended', withdrawal, paidThrough: current.paidThrough === null ? null : Math.min(current.paidThrough, now), renewsOn: null, cancelAtPeriodEnd: false, pauseFrom: null, pauseUntil: null, priceMoveFrom: null, endsOn: null, noticeEnd: null }, now);
    if (moved === null) {
      current = await repo.get(membership.id);
      continue;
    }
    if (membership.way === 'link') {
      for (const period of await repo.periodsOf(membership.id)) {
        if (period.state === 'due' && (await repo.movePeriod(period.id, ['due'], { state: 'void' }, now)) && period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'void');
      }
    }
    // After the end is on record: a debit confirmed while this runs finds a withdrawn membership, and is given back too.
    const refunded = await giveBacks({ ...moved, withdrawal });
    await mirrorMember(deps, entry, moved, { withdrawn: true });
    await sendEndingNotice(deps, entry, undefined, moved, { endsAt: now, refunded }).catch(() => 'skip');
    return;
  }
}

/** What was paid by now, asked back; the sum, for the member's notice. A charge not on record yet is asked back once it is (`give-back.ts`). */
async function askBack(deps: WithdrawDeps, membership: Membership & { withdrawal: 'contract' | 'renewal' }, periods: readonly MembershipPeriod[], recorded: boolean, now: number): Promise<string> {
  let refunded = '0';
  for (const period of periods) {
    if (period.attemptId === null || period.state !== 'paid') continue;
    const amount = owedBack(membership, period, now, recorded);
    if (amount === null) continue;
    const attempt = await paymentAttemptsRepo(deps.meta).byId(period.attemptId);
    const done = attempt === null ? null : await giveBack(deps, membership, period, attempt, amount);
    if (done !== null && done.outcome !== 'owed') refunded = addAmounts(refunded, done.amount);
  }
  return refunded;
}

export type WithdrawDeps = ActionDeps & GiveBackDeps;

/** A renewal cooling-off used: ended now at the service and here, the renewed period's unused part given back. */
async function coolOff(deps: WithdrawDeps, entry: MembershipEntry, membership: Membership, period: MembershipPeriod, now: number): Promise<ActionAnswer> {
  if (membership.way === 'provider') {
    const service = await serviceOf(deps, membership);
    if (service === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
    const ended = await service.cancel(membership.subscriptionRef!, { at: 'now' });
    if (isProviderError(ended) && ended.code !== 'SUBSCRIPTION_ENDED') return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  }
  await endWithdrawn(deps, entry, membership, 'renewal', now, (gone) => askBack(deps, gone, [period], false, now));
  return { ok: true };
}

/**
 * Withdrawal within the legal period: ended now at the service and here,
 * and each paid period's charge, an upgrade's difference included, given
 * back (all of it, or the unused part when the member asked to start at
 * once) through the refund flow. A bank debit still on its way then is given
 * back once it is confirmed (`give-back.ts`).
 *
 * Under the UK rules a yearly renewal, or a trial's first charge, opens a
 * renewal cooling-off of 14 days (s.265 DMCCA): withdrawing then ends it now
 * and gives back the renewed period's unused part, day by day.
 */
export async function withdraw(deps: WithdrawDeps, entry: MembershipEntry, membership: Membership): Promise<ActionAnswer> {
  const now = (deps.now ?? Date.now)();
  const inPeriod = now <= withdrawUntil(membership);
  const cooling = membership.status === 'ended' || inPeriod ? null : await coolingOffPeriod(deps, entry, undefined, membership, now);
  if (membership.status === 'ended' || (!inPeriod && cooling === null)) return refused('NOT_NOW', 'The withdrawal period has passed.');
  if (cooling !== null) return coolOff(deps, entry, membership, cooling.period, now);
  // What the plan sells: recorded content gives no share back, and its right ends at first access with consent.
  const plan = entry.plans.content == null ? null : await readPlan(deps, entry, membership, membership.planKey);
  if (withdrawalEnded(membership, plan)) return refused('RIGHT_ENDED', 'The right of withdrawal ended when the content was first opened, as agreed at sign-up.');
  if (membership.way === 'provider') {
    const service = await serviceOf(deps, membership);
    if (service === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
    const ended = await service.cancel(membership.subscriptionRef!, { at: 'now' });
    if (isProviderError(ended) && ended.code !== 'SUBSCRIPTION_ENDED') return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  }
  await endWithdrawn(deps, entry, membership, 'contract', now, async (gone) => askBack(deps, gone, await membershipsRepo(deps.meta).periodsOf(membership.id), plan?.recorded === true, now));
  return { ok: true };
}

/**
 * The day of a notice (`notice-end.ts`): ended at the service and here, and
 * what is paid for after `end` given back, an upgrade's difference too. The
 * service was told at the cancel already, so nothing more was charged; one that
 * cannot be asked is asked again by the next run, and gives nothing meanwhile.
 * Called again after a stop in between, it goes on where it was.
 */
export async function endByNotice(deps: WithdrawDeps, entry: MembershipEntry, membership: Membership, end: number): Promise<ActionAnswer> {
  const now = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  if (membership.status === 'ended') return refused('NOT_NOW', 'This membership has ended.');
  if (membership.way === 'provider') {
    const service = await serviceOf(deps, membership);
    if (service === null) return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
    const ended = await service.cancel(membership.subscriptionRef!, { at: 'now' });
    if (isProviderError(ended) && ended.code !== 'SUBSCRIPTION_ENDED') return refused('SERVICE_AWAY', 'This cannot be done online now. Try again later.');
  }
  let current = await repo.get(membership.id);
  for (let tries = 0; current !== null && current.status !== 'ended' && tries < 5; tries += 1) {
    const moved = await repo.move(current.id, current.version, { status: 'ended', withdrawal: 'notice', noticeEnd: end, paidThrough: current.paidThrough === null ? null : Math.min(current.paidThrough, end), renewsOn: null, cancelAtPeriodEnd: false, pauseFrom: null, pauseUntil: null, priceMoveFrom: null, endsOn: null }, now);
    if (moved === null) {
      current = await repo.get(membership.id);
      continue;
    }
    if (membership.way === 'link') {
      for (const period of await repo.periodsOf(membership.id)) {
        if (period.state === 'due' && (await repo.movePeriod(period.id, ['due'], { state: 'void' }, now)) && period.periodKey !== null) await mirrorPeriodState(deps, entry, membership.connectionId, period.periodKey, 'void');
      }
    }
    const refunded = await giveNoticeBack(deps, moved);
    await mirrorMember(deps, entry, moved);
    // Told at the cancel already, with the same day; sent now where it was not (a letter whose end had passed).
    await sendEndingNotice(deps, entry, undefined, moved, { endsAt: end, refunded }).catch(() => 'skip');
    return { ok: true };
  }
  return refused('NOT_NOW', 'This membership changed meanwhile. Look again.');
}
