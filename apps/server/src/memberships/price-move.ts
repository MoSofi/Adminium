// SPDX-License-Identifier: MIT
/**
 * A MOVED PRICE BETWEEN THE DAY ITS SERVICE IS TOLD AND THE DAY IT IS CHARGED.
 *
 * A service is handed a member's new price some days before the renewal it
 * starts at: three, or as many as the service says it needs (a bank debit is
 * made days before the day it is taken, at the price known then). Meanwhile
 * the member still pays the old price, so that is what stays on record:
 *
 *   - `priceRef` and `priceId` name the price the service holds,
 *   - `priceAmount` stays what the running period cost,
 *   - `priceMoveFrom` stays the day the new price starts.
 *
 * The first period paid at the new price ends the move (`settle.ts`). A charge
 * that was made at the old price all the same keeps the old price for its
 * period, and the day moves on to where that one ends.
 *
 * Never early: the new price is handed over only once every renewal before the
 * promised day has its charge made, or a short period would take it too soon.
 */
import { isProviderError, PRICE_CHANGE_LEAD_DAYS, sameAmount, type PaymentMode, type SubscriptionPeriod, type SubscriptionProvider, type SubscriptionState } from '@adminium/add-on-contracts';
import { membershipsRepo, type Membership, type MembershipPrice, type MetaDb } from '@adminium/meta';

import type { SubscriptionLookup } from '../payments/subscription-providers.js';
import { quantityTimes } from './plans.js';
import { DAY_MS } from './states.js';

/** How far a charge may lie from the day counted for it: a debit due on a weekend or a holiday is taken on the next working day, and the one after on its old day again. */
const ROLLED_MS = 5 * DAY_MS;
/** Pages of one subscription's charges read, at most. */
const PAGES_MAX = 20;

/** How long before a renewal this service must hold a new price. */
export const swapLeadMs = (provider: Pick<SubscriptionProvider, 'priceChangeLeadDays'>): number => (provider.priceChangeLeadDays ?? PRICE_CHANGE_LEAD_DAYS) * DAY_MS;

/** The same, where a member's service says so itself: what a day told to the member must allow for. Nothing for one that says nothing, or cannot be asked. */
export async function statedLeadMs(deps: { subscriptionFor: (key: string, mode: PaymentMode) => Promise<SubscriptionLookup> }, membership: Pick<Membership, 'way' | 'provider' | 'mode'>): Promise<number> {
  if (membership.way !== 'provider' || membership.provider === null) return 0;
  const lookup = await deps.subscriptionFor(membership.provider, membership.mode);
  return lookup.ok && lookup.provider.priceChangeLeadDays !== undefined ? swapLeadMs(lookup.provider) : 0;
}

type Moving = Pick<Membership, 'way' | 'priceId' | 'priceAmount' | 'priceMoveFrom'>;

/** The new price a member's service holds already and has not charged yet, or null. */
export async function handedPrice(meta: MetaDb, membership: Moving): Promise<MembershipPrice | null> {
  if (membership.way !== 'provider' || membership.priceMoveFrom === null || membership.priceId === null) return null;
  const price = await membershipsRepo(meta).price(membership.priceId);
  return price === null || sameAmount(price.amount, membership.priceAmount) ? null : price;
}

/** The first renewal the service has made no charge for yet; null while it cannot be asked. */
export async function firstUncharged(service: SubscriptionProvider, subscriptionRef: string): Promise<number | null> {
  const state = await service.status(subscriptionRef);
  if (isProviderError(state) || state.currentPeriodEnd === null) return null;
  const renewal = state.currentPeriodEnd;
  let first = renewal;
  let cursor: string | null = null;
  for (let page = 0; page < PAGES_MAX; page++) {
    const answer = await service.periods(subscriptionRef, { since: null, cursor });
    if (isProviderError(answer)) return null;
    for (const one of answer.periods) if (one.kind === 'period' && one.state !== 'void' && one.start >= renewal - DAY_MS) first = Math.max(first, one.end);
    if (!answer.more || answer.cursor === null) return first;
    cursor = answer.cursor;
  }
  return null;
}

/**
 * Whether the price the service names is one of this member's own, while a move
 * is on: the new one (told a moment ago, or days), or still the old one (not
 * told yet, or the member has not approved the new one there). `price`: the new
 * one, where it was handed over. Null: neither, and a person looks.
 */
export async function readMove(meta: MetaDb, membership: Membership, state: Pick<SubscriptionState, 'priceRef' | 'unitAmount'>): Promise<{ price: MembershipPrice | null } | null> {
  if (membership.priceMoveFrom === null || membership.provider === null) return null;
  const price = await membershipsRepo(meta).priceByRef(membership.provider, membership.mode, state.priceRef);
  if (price === null || price.connectionId !== membership.connectionId || price.appKey !== membership.appKey || price.planKey !== membership.planKey) return null;
  if (state.unitAmount !== null && !sameAmount(state.unitAmount, price.amount)) return null;
  return { price: sameAmount(price.amount, membership.priceAmount) ? await handedPrice(meta, membership) : price };
}

/** Follows one move through the charges a settle reads. */
export function followMove(membership: Pick<Membership, 'priceAmount' | 'priceMoveFrom' | 'quantity'>, price: MembershipPrice) {
  const was = quantityTimes(membership.priceAmount, membership.quantity);
  const becomes = quantityTimes(price.amount, membership.quantity);
  let paidFrom: number | null = null;
  let chargedTo: number | null = null;
  return {
    /** Whether this charge is one at the new price. */
    isNew: (period: Pick<SubscriptionPeriod, 'kind' | 'amount'>): boolean => period.kind === 'period' && sameAmount(period.amount, becomes),
    read(period: Pick<SubscriptionPeriod, 'kind' | 'state' | 'amount' | 'start' | 'end'>, paidNow: boolean): void {
      if (period.kind !== 'period' || period.state === 'void') return;
      if (sameAmount(period.amount, was)) chargedTo = Math.max(chargedTo ?? 0, period.end);
      // Paid by this read, or by one that stopped before it could say so; never an older period that cost the same.
      else if (sameAmount(period.amount, becomes) && period.state === 'paid' && (paidNow || period.start >= (membership.priceMoveFrom ?? 0) - ROLLED_MS)) paidFrom = Math.max(paidFrom ?? 0, period.start);
    },
    /** What it makes of the membership as it stands now. */
    change(current: Pick<Membership, 'priceMoveFrom' | 'planKey'>): Partial<Pick<Membership, 'priceAmount' | 'priceId' | 'priceRef' | 'priceMoveFrom'>> {
      const from = current.priceMoveFrom;
      if (current.planKey !== price.planKey) return {};
      if (paidFrom !== null) {
        // A later move made meanwhile keeps its own day.
        const over = from !== null && paidFrom >= from - ROLLED_MS;
        return { priceAmount: price.amount, priceId: price.id, priceRef: price.priceRef, ...(over ? { priceMoveFrom: null } : {}) };
      }
      return from !== null && chargedTo !== null && chargedTo > from + ROLLED_MS ? { priceMoveFrom: chargedTo } : {};
    },
  };
}
