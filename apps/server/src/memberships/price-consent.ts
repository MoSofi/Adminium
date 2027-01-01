// SPDX-License-Identifier: MIT
/**
 * A DEARER PRICE, AS THE MEMBER'S COUNTRY ASKS IT TO BE MOVED.
 *
 * ── THE MEMBER'S YES (Germany) ─────────────────────────────────────────────
 * German courts read a member's silence as no consent to a dearer price.
 * With price consent on (per member table: on, off, or — unset — when the
 * business's country is Germany), a payment manager's "move to the plan's
 * price" offers it instead: the member is mailed the new price, from the
 * first renewal at least 30 days away, and that it changes only if they
 * agree. Nothing moves until they accept it signed in (`acceptPrice`); then
 * it is charged from the first renewal on or after the one offered. Whoever
 * never accepts keeps their price (the business may end the membership by
 * its own notice after the minimum term). A cheaper price needs no yes.
 * Each offer and its acceptance are kept (`adminium_membership_price_offers`).
 *
 * ── THE SECOND NOTICE (United States) ──────────────────────────────────────
 * California (and other states) ask for a notice of a new price 7 to 30
 * days before it is charged, with how to cancel. The engine cannot tell a
 * member's state, so with US notices on (on, off, or — unset — when the
 * business's country is the United States) every member of the table gets
 * it, once per moved price, from 14 days before it is charged.
 *
 * Product research, not legal advice.
 */
import { addInterval } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { membershipsRepo, type Membership, type MembershipPriceOffer, type MembershipSettings, type MetaDb } from '@adminium/meta';

import { priceNoticeLines, priceOfferLines, translatorForLocale } from '../email/builtins.js';
import { MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY, MEMBERSHIP_PRICE_OFFER_TEMPLATE_KEY } from '../email/send.js';
import { businessCountry } from '../privacy/business.js';
import type { ActionAnswer, ActionDeps } from './actions.js';
import { readPlan } from './link.js';
import { mirrorMember } from './mirror.js';
import { dayText } from './moments.js';
import { quantityTimes, type MembershipPlan } from './plans.js';
import { handedPrice, statedLeadMs } from './price-move.js';
import { DAY_MS } from './states.js';
import { appOf, memberAddress, moneyText, sendOnce, type UkNoticeDeps } from './uk.js';

/** How far ahead of a moved price the US second notice goes first, and how close it may still go. */
export const US_NOTICE_FIRST_DAYS = 14;
export const US_NOTICE_LAST_DAYS = 7;

/** Whether a dearer price waits for the member's yes on this member table: its own setting, else the business's country. */
export async function priceConsentOn(meta: MetaDb, settings: Pick<MembershipSettings, 'priceConsent'> | null | undefined): Promise<boolean> {
  if (settings?.priceConsent === 'on') return true;
  if (settings?.priceConsent === 'off') return false;
  return (await businessCountry(meta).catch(() => null)) === 'DE';
}

/** Whether the US second price notice goes out on this member table: its own setting, else the business's country. */
export async function usNoticesOn(meta: MetaDb, settings: Pick<MembershipSettings, 'usNotices'> | null | undefined): Promise<boolean> {
  if (settings?.usNotices === 'on') return true;
  if (settings?.usNotices === 'off') return false;
  return (await businessCountry(meta).catch(() => null)) === 'US';
}

/** The first renewal on or after `from` and after `at`: when an accepted price is first charged. `lead`: how long before it the service must know. */
export function acceptedFrom(membership: Pick<Membership, 'paidThrough' | 'renewsOn'>, plan: Pick<MembershipPlan, 'interval' | 'intervalCount'>, from: number, at: number, lead = 0): number | null {
  let renewal = membership.renewsOn ?? membership.paidThrough;
  if (renewal === null) return null;
  for (let steps = 0; (renewal < from || renewal <= at + lead) && steps < 400; steps++) renewal = addInterval(renewal, plan.interval, plan.intervalCount);
  return renewal;
}

/**
 * A dearer price offered to the member: kept, and mailed once. The price
 * itself does not move. An offer still open is overtaken by this one.
 */
export async function offerPrice(deps: ActionDeps & Pick<UkNoticeDeps, 'contact'>, entry: MembershipEntry, membership: Membership, plan: MembershipPlan, from: number, by: string | null): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const open = await repo.latestOffer(membership.id);
  if (open !== null && open.acceptedAt === null && open.amount === plan.amount) return { ok: false, code: 'SAME_PLAN', message: 'The member has been offered this price already.' };
  const offer = await repo.offerPrice({ membershipId: membership.id, amount: plan.amount, previous: membership.priceAmount, currency: membership.currency, movesFrom: from, offeredBy: by }, at);
  await sendPriceOffer(deps, entry, membership, offer);
  return { ok: true };
}

/** The offer's mail: the price now and after, from when, and that it changes only with a yes. */
export async function sendPriceOffer(deps: ActionDeps & Pick<UkNoticeDeps, 'contact'>, entry: MembershipEntry, membership: Membership, offer: MembershipPriceOffer): Promise<'sent' | 'skip'> {
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  return await sendOnce(deps, membership, 'price-offer', offer.offeredAt, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const money = (sum: string) => moneyText(quantityTimes(sum, membership.quantity), offer.currency, locale);
    return {
      templateKey: MEMBERSHIP_PRICE_OFFER_TEMPLATE_KEY,
      vars: { appName: app.appName, ...priceOfferLines(t, { amount: money(offer.amount), previous: money(offer.previous), from: dayText(offer.movesFrom, locale, app.zone), page: app.page, reply: app.replyTo !== null, phone: app.phone }) },
    };
  }, to, app.replyTo);
}

/** The offer a member may still answer: the newest one not taken back, not accepted yet. */
export async function openOffer(meta: MetaDb, membership: Pick<Membership, 'id' | 'status' | 'cancelAtPeriodEnd'>): Promise<MembershipPriceOffer | null> {
  if (membership.status === 'ended' || membership.cancelAtPeriodEnd) return null;
  const offer = await membershipsRepo(meta).latestOffer(membership.id);
  return offer === null || offer.acceptedAt !== null ? null : offer;
}

/**
 * The member's yes, signed in: the offered price is charged from the first
 * renewal on or after the one offered (the next one after now, when that
 * has passed). Refused when the plan's price is no longer the one offered.
 */
export async function acceptPrice(deps: ActionDeps, entry: MembershipEntry, membership: Membership): Promise<ActionAnswer> {
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const offer = await openOffer(deps.meta, membership);
  if (offer === null || !['active', 'past_due', 'paused', 'trialing'].includes(membership.status)) return { ok: false, code: 'NOT_NOW', message: 'There is no new price to accept.' };
  const plan = await readPlan(deps, entry, membership, membership.planKey);
  if (plan === null || plan.amount !== offer.amount || plan.currency !== offer.currency) return { ok: false, code: 'NOT_NOW', message: 'This price has changed meanwhile. The business will write to you again.' };
  const from = acceptedFrom(membership, plan, offer.movesFrom, at, await statedLeadMs(deps, membership));
  if (from === null) return { ok: false, code: 'NOT_NOW', message: 'There is no new price to accept.' };
  if (!(await repo.acceptOffer(offer.id, at))) return { ok: false, code: 'NOT_NOW', message: 'There is no new price to accept.' };
  const moved = await repo.move(membership.id, membership.version, { priceMoveFrom: from }, at);
  if (moved === null) return { ok: false, code: 'NOT_NOW', message: 'This membership changed meanwhile. Look again.' };
  await mirrorMember(deps, entry, moved);
  return { ok: true };
}

/**
 * The US second notice of a moved price (one dearer than what the member
 * pays), from 14 days to 7 days before it is charged. Once per moved price.
 */
export async function sendUsPriceNotice(deps: UkNoticeDeps, entry: MembershipEntry, settings: Pick<MembershipSettings, 'usNotices'> | null, membership: Membership, now: number): Promise<'sent' | 'skip'> {
  const from = membership.priceMoveFrom;
  if (from === null || membership.status === 'ended' || membership.cancelAtPeriodEnd) return 'skip';
  if (now < from - US_NOTICE_FIRST_DAYS * DAY_MS || now > from - US_NOTICE_LAST_DAYS * DAY_MS) return 'skip';
  if (!(await usNoticesOn(deps.meta, settings))) return 'skip';
  const repo = membershipsRepo(deps.meta);
  if (await repo.noticeSent(membership.id, 'us-price', from)) return 'skip';
  const plan = await readPlan(deps, entry, membership, membership.planKey).catch(() => null);
  const amount = (await handedPrice(deps.meta, membership))?.amount ?? (plan?.currency === membership.currency ? plan.amount : undefined);
  if (amount === undefined || Number(amount) <= Number(membership.priceAmount)) return 'skip';
  const to = await memberAddress(deps, entry, membership);
  if (to === null) return 'skip';
  const app = await appOf(deps, entry, membership);
  return await sendOnce(deps, membership, 'us-price', from, async (locale) => {
    const { t } = await translatorForLocale(deps.meta, locale);
    const money = (sum: string) => moneyText(quantityTimes(sum, membership.quantity), membership.currency, locale);
    return {
      templateKey: MEMBERSHIP_PRICE_NOTICE_TEMPLATE_KEY,
      vars: { appName: app.appName, ...priceNoticeLines(t, { amount: money(amount), previous: money(membership.priceAmount), from: dayText(from, locale, app.zone), cancelBy: dayText(from - 1, locale, app.zone), page: app.page, reply: app.replyTo !== null, phone: app.phone }) },
    };
  }, to, app.replyTo);
}
