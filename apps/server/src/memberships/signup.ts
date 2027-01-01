// SPDX-License-Identifier: MIT
/**
 * STARTING A MEMBERSHIP, for a person who proved their mailbox on an app's
 * page. The route has checked the session, the proof and the plan's entry;
 * this is the engine's part, in this order:
 *
 *   1. the way is open (the settings' ways, trials on or off, a card needed
 *      or not), the quantity fits the plan;
 *   2. a trial only once per person and app, by a keyed hash of the address
 *      they proved (lower case, `+tag` and Gmail's dots dropped), kept past
 *      an erase. Where somebody may pay for another, by the member's own row
 *      too: a guardian's trial is not their child's, nor a child's theirs;
 *      A person who may not ask for one, and did not ask to start inside the
 *      withdrawal period, starts on the day after it where the app keeps a
 *      start (`member.startsAt`): `scheduled`, first charged then;
 *   3. the live slot, taken before any call to a service: one live
 *      membership per customer and plan. A start while the same sign-up is
 *      still open is that sign-up again (its page answered once more, by its
 *      idempotency key); any other live one refuses;
 *   4. the member row, `pending`, written through the door and told to
 *      nobody;
 *   5. by way: `provider` → the service's customer, the price (kept, never
 *      edited) and the sign-up, whose page the member goes to; `trial`
 *      without a card → `trialing` at once, no service; `link` → the first
 *      period, due, which the route sends to the app's pay page (one that
 *      starts later is `scheduled` at once: nothing is due before its day).
 *
 * A start that fails after the slot was taken ends its membership, so the
 * slot is free for the next try. A trial with a card whose first charge would
 * be under two days away charges now: the service refuses one closer.
 */
import { createHmac, hkdfSync } from 'node:crypto';

import { addInterval, FIRST_CHARGE_MIN_LEAD_MS, isProviderError, type PaymentMode } from '@adminium/add-on-contracts';
import type { MembershipEntry } from '@adminium/manifest';
import { connectionTenantConfig, membershipsRepo, type Membership, type MembershipSettings, type MembershipWay } from '@adminium/meta';

import { settleMembership, type SettleDeps } from './settle.js';
import { startAfterWithdrawal } from './terms.js';
import { mirrorMember, mirrorNewMember, mirrorNewPeriod, mirrorPeriodState } from './mirror.js';
import { amountPlus, quantityTimes, type MembershipPlan } from './plans.js';
import { payerOf } from './who.js';
import { memberPageAllowed } from '../payments/subscription-providers.js';

export interface SignupDeps extends SettleDeps {
  /** The server's secret: trial addresses are hashed with a key made from it. */
  secret: string;
}

export interface StartRequest {
  connectionId: string;
  appKey: string;
  entry: MembershipEntry;
  settings: MembershipSettings;
  /** The claimed customer's row key. */
  customerKey: string;
  /** The row key of who pays, where that is not the customer: the guardian who is signed in. */
  payerKey?: string | null;
  /** The address the session proved: the payer's, where somebody else pays. */
  email: string;
  locale: string | null;
  plan: MembershipPlan;
  way: MembershipWay;
  quantity: number;
  legal: { version: string | null; acceptedAt: number | null; earlyStart: boolean } | null;
  /** Live, or test inside a rehearsal: a test membership counts at the gate only in that session. */
  mode: PaymentMode;
  /** The person rehearsing, for a test membership: its rows in the app are their sample rows. */
  rehearsedBy?: string | null;
  /** The service memberships are paid through here, in that mode; null when none is on. */
  service: string | null;
  /** Where the service's page sends the member back: Adminium's own addresses, never the member's. */
  successUrl: string;
  cancelUrl: string;
  /** A keyed hash of the address a live start came from: its sign-up's declines count against it. */
  startAddress?: string | null;
}

export const START_REFUSALS = ['WAY_OFF', 'QUANTITY', 'TRIAL_USED', 'ALREADY_A_MEMBER', 'SERVICE_AWAY'] as const;
export type StartRefusal = (typeof START_REFUSALS)[number];

export type StartAnswer =
  | { ok: true; next: 'page'; membershipId: string; url: string }
  | { ok: true; next: 'trialing'; membershipId: string }
  | { ok: true; next: 'scheduled'; membershipId: string; startsAt: number }
  | { ok: true; next: 'pay'; membershipId: string; periodsTable: string; periodKey: string }
  | { ok: false; code: StartRefusal; message: string };

const refused = (code: StartRefusal, message: string): StartAnswer => ({ ok: false, code, message });

/** An address as one person: lower case, its `+tag` dropped, and Gmail's dots, which Gmail ignores. */
export function normalisedAddress(email: string): string {
  const [local = '', domain = ''] = email.trim().toLowerCase().split('@');
  const bare = local.split('+')[0] ?? '';
  const gmail = domain === 'gmail.com' || domain === 'googlemail.com';
  return `${gmail ? bare.replaceAll('.', '') : bare}@${gmail ? 'gmail.com' : domain}`;
}

/** The keyed hash a trial is remembered by: it cannot be read back, and survives the person's erase. */
export function trialHashOf(secret: string, membersTable: string, email: string): string {
  const key = Buffer.from(hkdfSync('sha256', secret, 'adminium', 'memberships:trial-address', 32));
  return createHmac('sha256', key).update(`${membersTable}\n${normalisedAddress(email)}`, 'utf8').digest('base64url');
}

/** The hash of a member's own row, for one with no address: the person a trial was given to, whoever paid. */
export function trialHashOfMember(secret: string, membersTable: string, customerKey: string): string {
  const key = Buffer.from(hkdfSync('sha256', secret, 'adminium', 'memberships:trial-member', 32));
  return createHmac('sha256', key).update(`${membersTable}\n${customerKey}`, 'utf8').digest('base64url');
}

/** How many free trials one payer takes for others, ever: a family's children, and not the same mailbox behind any number of them. */
export const TRIALS_FOR_OTHERS = 5;

/** What the trials a payer took for others are counted by: their address, one mark for each. */
const payerTrialHash = (secret: string, membersTable: string, email: string, nth: number): string => trialHashOfMember(secret, membersTable, JSON.stringify(['payer', normalisedAddress(email), nth]));

/** What a trial is remembered by: the proved address of who pays for themself, and the member's row where the app keeps a payer. */
function trialHashes(secret: string, input: Pick<StartRequest, 'entry' | 'email' | 'customerKey' | 'payerKey'>): string[] {
  return [
    ...(input.payerKey == null ? [trialHashOf(secret, input.entry.members, input.email)] : []),
    ...(input.entry.member.payer === undefined ? [] : [trialHashOfMember(secret, input.entry.members, input.customerKey)]),
  ];
}

/** Whether the way is open for the plan, by the settings: a refusal's words, or null. */
export function wayRefusal(settings: Pick<MembershipSettings, 'enabled' | 'ways' | 'trialsOn' | 'trialsNeedCard'>, plan: Pick<MembershipPlan, 'trialDays' | 'active'>, way: MembershipWay): string | null {
  if (!settings.enabled || !plan.active) return 'This plan cannot be joined now.';
  if (way === 'trial') {
    if (!settings.trialsOn || plan.trialDays === 0) return 'This plan has no free trial.';
    if (settings.trialsNeedCard) return 'A trial of this plan starts with a card.';
    return null;
  }
  if (!settings.ways.includes(way)) return 'This plan cannot be joined that way.';
  return null;
}

/** A no-card trial's period: written due as every period is, then paid at once, since it costs nothing. */
async function writeTrialPeriod(deps: SignupDeps, entry: MembershipEntry, membership: Membership, endsAt: number, at: number): Promise<void> {
  const repo = membershipsRepo(deps.meta);
  const made = await repo.addPeriod({ membershipId: membership.id, kind: 'trial', attemptId: null, providerRef: null, periodKey: null, amount: '0', currency: membership.currency, startsAt: at, endsAt, state: 'due' }, at);
  const periodKey = await mirrorNewPeriod(deps, entry, membership, made);
  await repo.movePeriod(made.id, ['due'], { periodKey, state: 'paid' }, at);
  await mirrorPeriodState(deps, entry, membership.connectionId, periodKey, 'paid', 'due');
}

/** Starts a membership, or answers why not. A service that cannot be reached is a refusal: nothing is left half made. */
export async function startMembership(deps: SignupDeps, input: StartRequest, opts: { again?: boolean } = {}): Promise<StartAnswer> {
  const now = deps.now ?? (() => Date.now());
  const repo = membershipsRepo(deps.meta);
  const { plan, entry, settings } = input;

  // 1. The way and the quantity.
  const shut = wayRefusal(settings, plan, input.way);
  if (shut !== null) return refused('WAY_OFF', shut);
  if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > plan.maxQuantity) return refused('QUANTITY', `From 1 to ${String(plan.maxQuantity)} places.`);
  if ((input.way === 'provider' || input.way === 'link') && input.service === null) return refused('SERVICE_AWAY', 'Memberships cannot be paid online now.');

  // 2. One trial per person and app.
  const hashes = trialHashes(deps.secret, input);
  const hadTrial = async (): Promise<boolean> => {
    for (const hash of hashes) if (await repo.hadTrial(input.connectionId, input.appKey, hash)) return true;
    // Taken for somebody else: the last of the payer's marks is there once they have had as many as they may.
    return input.payerKey != null && (await repo.hadTrial(input.connectionId, input.appKey, payerTrialHash(deps.secret, entry.members, input.email, TRIALS_FOR_OTHERS)));
  };
  /** Remembers it. False when the payer's last mark went to another trial of theirs a moment ago. */
  const noteTrial = async (now_: number): Promise<boolean> => {
    for (let nth = 1; input.payerKey != null; nth += 1) {
      if (nth > TRIALS_FOR_OTHERS) return false;
      if (await repo.noteTrial(input.connectionId, input.appKey, payerTrialHash(deps.secret, entry.members, input.email, nth), now_)) break;
    }
    for (const hash of hashes) await repo.noteTrial(input.connectionId, input.appKey, hash, now_);
    return true;
  };
  const trialWanted = settings.trialsOn && plan.trialDays > 0 && input.way !== 'link';
  const trialOwed = trialWanted && !(await hadTrial());
  if (input.way === 'trial' && !trialOwed) return refused('TRIAL_USED', 'You have had a free trial here already.');

  // 3. The slot, before any service is asked.
  const at = now();
  const trialEndsAt = trialOwed ? at + plan.trialDays * 86_400_000 : null;
  // The start: at once, unless the app keeps a later one and the person did not ask for it at once. A free trial runs from now: nothing is paid in it.
  const zone = (await connectionTenantConfig(deps.meta, input.connectionId).catch(() => null))?.timezone ?? 'UTC';
  const startsAt = entry.member.startsAt !== undefined && trialEndsAt === null && input.legal?.earlyStart !== true ? startAfterWithdrawal(at, zone) : null;
  const service = input.way === 'trial' ? null : input.service;
  const mode = input.mode;
  const started = await repo.start(
    {
      connectionId: input.connectionId,
      appKey: input.appKey,
      membersTable: entry.members,
      customerKey: input.customerKey,
      way: input.way,
      provider: service,
      mode,
      planKey: plan.key,
      priceAmount: plan.amount,
      currency: plan.currency,
      quantity: input.quantity,
      status: 'pending',
      startAddress: mode === 'live' ? (input.startAddress ?? null) : null,
      slotPerPlan: true,
      trialEndsAt: input.way === 'trial' ? trialEndsAt : null,
      trialWithCard: input.way === 'provider' && trialEndsAt !== null,
      legalVersion: input.legal?.version ?? null,
      legalAcceptedAt: input.legal?.acceptedAt ?? null,
      earlyStart: input.legal?.earlyStart ?? false,
      startsAt,
      payerKey: input.payerKey ?? null,
      joiningFee: input.way === 'link' && startsAt !== null ? plan.joiningFee : null,
    },
    at,
  );
  if (!started.ok) {
    const holder = started.holder;
    /*
     * Somebody else's: a child has one place on a plan, and another parent
     * holds it or is on its page now. That page is theirs. Their address and
     * their customer at the service are behind it, and what is paid on it is a
     * contract of theirs. So it is neither handed to this one nor closed under them.
     */
    if (holder !== null && payerOf(holder) !== (input.payerKey ?? input.customerKey)) return refused('ALREADY_A_MEMBER', 'This membership is being taken out already, or is held.');
    // The same person, another answer to "start at once": the page still open asks for the old one, so it is closed and asked for anew.
    const other = holder === null ? 'same' : await otherStart(deps, entry, holder, startsAt !== null);
    if (other === 'closed' && opts.again !== true) return await startMembership(deps, input, { again: true });
    if (other === 'theirs') return refused('ALREADY_A_MEMBER', 'You hold this membership already.');
    // Never the old page for the new answer: it would start, and charge, on another day than the one just agreed.
    if (other !== 'same') return refused('SERVICE_AWAY', 'Memberships cannot be paid online now.');
    // The same sign-up, still open: its page once more, asked for as it was the first time (its first charge and places as kept), so the service knows it.
    if (holder !== null && holder.status === 'pending' && holder.way === 'provider' && input.way === 'provider' && holder.provider === service && holder.mode === mode && holder.signupRef !== null && (holder.signupExpiresAt === null || holder.signupExpiresAt > at)) {
      const again = await signupPage(deps, { ...input, quantity: holder.quantity }, holder, holder.startsAt === null ? { kept: holder.trialEndsAt } : { startsAt: holder.startsAt });
      if (again !== null) return { ok: true, next: 'page', membershipId: holder.id, url: again };
    }
    return refused('ALREADY_A_MEMBER', 'You hold this membership already.');
  }
  let membership = started.membership;

  try {
    // 4. The member row.
    const memberKey = await mirrorNewMember(deps, entry, membership, input.email, mode === 'test' ? (input.rehearsedBy ?? null) : null);
    membership = (await repo.move(membership.id, membership.version, { memberKey }, at)) ?? membership;

    // 5. By way.
    if (input.way === 'trial') {
      if (!(await noteTrial(at))) throw new TrialsUsed();
      const trialing = await repo.move(membership.id, membership.version, { status: 'trialing', trialEndsAt }, at);
      if (trialing !== null) await mirrorMember(deps, entry, trialing);
      // Credits in a no-card trial, where the admin switched them on and the app takes a trial period: one, paid and
      // worth nothing, over the trial's days, which the app gives credits for as for any period.
      if (trialing !== null && settings.trialCredits && entry.periods.trials === true && trialEndsAt !== null) await writeTrialPeriod(deps, entry, trialing, trialEndsAt, at);
      return { ok: true, next: 'trialing', membershipId: membership.id };
    }
    if (input.way === 'link' && startsAt !== null) {
      const scheduled = await repo.move(membership.id, membership.version, { status: 'scheduled' }, at);
      if (scheduled !== null) await mirrorMember(deps, entry, scheduled);
      return { ok: true, next: 'scheduled', membershipId: membership.id, startsAt };
    }
    if (input.way === 'link') {
      // A joining fee goes with the first charge: one payment, as a card member's first invoice carries it.
      const periodAmount = quantityTimes(plan.amount, input.quantity);
      const amount = plan.joiningFee === null ? periodAmount : amountPlus(periodAmount, plan.joiningFee);
      const period = await repo.addPeriod({ membershipId: membership.id, kind: 'period', attemptId: null, providerRef: null, periodKey: null, amount, currency: plan.currency, startsAt: at, endsAt: addInterval(at, plan.interval, plan.intervalCount), state: 'due' }, at);
      const periodKey = await mirrorNewPeriod(deps, entry, membership, period);
      await repo.movePeriod(period.id, ['due'], { periodKey }, at);
      return { ok: true, next: 'pay', membershipId: membership.id, periodsTable: entry.periods.table, periodKey };
    }
    const url = await signupPage(deps, input, membership, startsAt === null ? { trialEndsAt } : { startsAt });
    if (url === null) throw new SignupAway();
    if (trialEndsAt !== null && !(await noteTrial(at))) throw new TrialsUsed();
    return { ok: true, next: 'page', membershipId: membership.id, url };
  } catch (error) {
    // Nothing half made stays live: the slot is let go for the next try.
    const current = await repo.get(membership.id);
    if (current !== null && current.status !== 'ended') {
      const ended = await repo.move(current.id, current.version, { status: 'ended' }, now());
      if (ended?.memberKey != null) await mirrorMember(deps, entry, ended).catch(() => 'missing');
    }
    if (error instanceof SignupAway) return refused('SERVICE_AWAY', 'Memberships cannot be paid online now.');
    if (error instanceof TrialsUsed) return refused('TRIAL_USED', 'You have had a free trial here already.');
    throw error;
  }
}

class SignupAway extends Error {}
class TrialsUsed extends Error {}

/**
 * An open sign-up at a service made for another start than the one wanted
 * now. `closed`: ended at the service and here, out of the way; one the
 * service cannot end (a wallet's) is ended here, and is stopped and paid back
 * if anybody finishes it (`stray.ts`). `theirs`: the member finished it
 * meanwhile, in another tab: settled, and kept. `away`: neither could be told.
 * `same`: no such sign-up.
 */
async function otherStart(deps: SignupDeps, entry: MembershipEntry, holder: Membership, later: boolean): Promise<'same' | 'closed' | 'theirs' | 'away'> {
  if (entry.member.startsAt === undefined || holder.status !== 'pending' || holder.way !== 'provider' || holder.provider === null || holder.signupRef === null || holder.subscriptionRef !== null) return 'same';
  if ((holder.startsAt !== null) === later) return 'same';
  const lookup = await deps.subscriptionFor(holder.provider, holder.mode);
  if (!lookup.ok) return 'away';
  const open = await lookup.provider.signupStatus(holder.signupRef);
  if (isProviderError(open)) return 'away';
  if (open.status === 'completed') {
    await settleMembership(deps, holder.id).catch(() => null);
    return 'theirs';
  }
  if (open.status === 'open') {
    const ended = await lookup.provider.endSignup(holder.signupRef);
    if (isProviderError(ended) ? ended.code !== 'NOT_SUPPORTED' : ended.status === 'completed') return 'away';
  }
  const gone = await membershipsRepo(deps.meta).move(holder.id, holder.version, { status: 'ended' }, (deps.now ?? Date.now)());
  if (gone === null) return 'away';
  if (gone.memberKey !== null) await mirrorMember(deps, entry, gone).catch(() => 'missing');
  return 'closed';
}

/**
 * Joining from a no-card trial: a sign-up at the service whose first charge
 * is the trial's end (now, under two days away). The membership stays a
 * trial, current until it ends or the sign-up is paid; its settle binds it.
 * Joining is a fresh choice: a cancel at the trial's end asked before is
 * taken back, and where the app's currency was changed during the trial, what
 * they join at is a price in the new one.
 */
export async function joinFromTrial(deps: SignupDeps, input: Omit<StartRequest, 'way' | 'quantity' | 'legal'>, membership: Membership): Promise<StartAnswer> {
  if (membership.way !== 'trial' || membership.status !== 'trialing' || input.service === null) return refused('WAY_OFF', 'This trial cannot be joined online now.');
  const request: StartRequest = { ...input, way: 'provider', quantity: membership.quantity, legal: null };
  const url = await signupPage(deps, request, membership, { trialEndsAt: membership.trialEndsAt });
  if (url === null) return refused('SERVICE_AWAY', 'Memberships cannot be paid online now.');
  const current = (await membershipsRepo(deps.meta).get(membership.id)) ?? membership;
  if (current.way !== 'provider') await membershipsRepo(deps.meta).move(current.id, current.version, { way: 'provider', provider: input.service, trialWithCard: true, cancelAtPeriodEnd: false, ...(current.currency === input.plan.currency ? {} : { currency: input.plan.currency, priceAmount: input.plan.amount }) }, (deps.now ?? Date.now)());
  return { ok: true, next: 'page', membershipId: membership.id, url };
}

/**
 * The service's sign-up page for a membership: its customer, its price and
 * its sign-up, each made once. Null when the service refuses. The first
 * charge is worked out from the trial's end (`trialEndsAt`), or is the one
 * the open sign-up was made with (`kept`): the same sign-up asked for again
 * must be asked for in the same words, or the service refuses it. One that
 * starts later (`startsAt`) is first charged on that day, and is no trial.
 */
async function signupPage(deps: SignupDeps, input: StartRequest, membership: Membership, charge: { trialEndsAt: number | null } | { kept: number | null } | { startsAt: number }): Promise<string | null> {
  if (input.service === null) return null;
  const at = (deps.now ?? Date.now)();
  const repo = membershipsRepo(deps.meta);
  const lookup = await deps.subscriptionFor(input.service, input.mode);
  if (!lookup.ok) return null;
  const service = lookup.provider;
  // The customer made once: a start again (or a join) reuses the one kept.
  const customer = membership.customerRef !== null ? { customerRef: membership.customerRef } : await service.ensureCustomer({ membershipId: membership.id, email: input.email, locale: input.locale, knownRef: null, idempotencyKey: `mbc:${membership.id}` });
  if (isProviderError(customer)) return null;
  const terms = {
    connectionId: input.connectionId,
    appKey: input.appKey,
    provider: input.service,
    mode: input.mode,
    productKey: `${input.appKey}:${input.entry.members}`,
    planKey: input.plan.key,
    amount: input.plan.amount,
    currency: input.plan.currency,
    period: input.plan.interval,
    periodCount: input.plan.intervalCount,
    maxCycles: input.plan.maxPeriods,
  };
  let price = await repo.priceFor(terms);
  if (price === null) {
    const made = await service.ensurePrice({ productKey: terms.productKey, planKey: terms.planKey, name: input.plan.name, amount: terms.amount, currency: terms.currency, interval: terms.period, intervalCount: terms.periodCount, maxCycles: terms.maxCycles, idempotencyKey: `mbp:${membershipTermsKey(terms)}` });
    if (isProviderError(made)) return null;
    price = await repo.keepPrice(terms, made, at);
  }
  // A trial whose end is under two days away charges now: the service refuses a first charge closer than that.
  const starts = 'startsAt' in charge;
  const firstChargeAt = 'startsAt' in charge ? charge.startsAt : 'kept' in charge ? charge.kept : charge.trialEndsAt !== null && charge.trialEndsAt - at >= FIRST_CHARGE_MIN_LEAD_MS ? charge.trialEndsAt : null;
  const signup = await service.startSignup({
    priceRef: price.priceRef,
    quantity: input.quantity,
    customerRef: customer.customerRef,
    customerEmail: input.email,
    locale: input.locale,
    firstChargeAt,
    ...(starts ? { firstChargeFor: 'start' as const } : {}),
    joiningFee: input.plan.joiningFee,
    successUrl: input.successUrl,
    cancelUrl: input.cancelUrl,
    membershipId: membership.id,
    idempotencyKey: `mbs:${membership.id}`,
    // The page asked for before, under the same key: a service that cannot tell by the key answers it again from this.
    knownRef: membership.signupRef,
  });
  if (isProviderError(signup)) return null;
  // A page on a host the provider never declared is never where a member is sent.
  if (!memberPageAllowed(lookup, signup.url, input.successUrl)) {
    await service.endSignup(signup.signupRef).catch(() => undefined);
    return null;
  }
  const current = (await repo.get(membership.id)) ?? membership;
  if (current.signupRef !== signup.signupRef || current.customerRef !== customer.customerRef || current.priceRef !== price.priceRef) {
    await repo.move(current.id, current.version, { signupRef: signup.signupRef, signupExpiresAt: signup.expiresAt, customerRef: customer.customerRef, priceRef: price.priceRef, priceId: price.id, ...(starts ? {} : { trialEndsAt: firstChargeAt }) }, at);
  }
  return signup.url;
}

/** A price's idempotency key: the same terms are the same price, at the service as here. */
function membershipTermsKey(terms: { productKey: string; planKey: string; amount: string; currency: string; period: string; periodCount: number; maxCycles: number | null }): string {
  return createHmac('sha256', 'membership-price').update(JSON.stringify([terms.productKey, terms.planKey, terms.amount, terms.currency, terms.period, terms.periodCount, terms.maxCycles])).digest('base64url').slice(0, 40);
}

