// SPDX-License-Identifier: MIT
/**
 * The demo subscription provider: a pretend recurring-billing service, test
 * mode only.
 *
 * Built like the demo payment provider (`payment-demo.ts`), and for the same
 * reason: the factory is called fresh for every operation, so the state lives
 * "at the provider". `createDemoSubscriptionBackend` is the pretend service;
 * `createDemoSubscriptionProvider` is the real transport that speaks HTTP to
 * it at `DEMO_PAYMENT_ORIGIN`, under `/billing`. It is the recurring half of
 * the same demo service: the same key (`demo`), the same keys and the same
 * signed webhooks.
 *
 * It bills, fails, retries, gives up, prorates, and changes prices over a
 * clock of its own (`now`, injected by tests). Nothing it does is ever live.
 *
 * ─── TWO STYLES ────────────────────────────────────────────────────────────
 *
 * The two real providers differ in what they can do, and the engine must
 * handle both, so the demo plays either:
 *
 * - `card` (the default) behaves as Stripe Billing: customers, cancel at the
 *   period's end or on a date and its undo, a price swap at renewal with no
 *   charge, an at-once change charged as a difference and applied once it is
 *   paid, a preview of it, a resume that charges a fresh period, a card page,
 *   and prices with no cycle count (Adminium sets the end date).
 * - `wallet` behaves as PayPal Subscriptions: no customer, the sign-up IS the
 *   subscription (`pending` until approved), cancel only at once
 *   (`NOT_SUPPORTED` otherwise), no undo, no at-once change, a change at
 *   renewal that waits for the member's approval, no resume (a new sign-up
 *   instead), no card page, a fixed number of periods it ends by itself, and
 *   it gives up after two failed charges.
 *
 * ─── WHAT A TEST OR A DEMO PAGE CAN DO ─────────────────────────────────────
 *
 * The backend's own methods play the member and the provider's back office:
 * pay on the hosted page, change the card that future charges use, bill the
 * next period now (the test panel's "Move to the next renewal": the next
 * period is billed early, from where the running one ends, so paid-through
 * moves a period on each time and every reader keeps the real clock),
 * retry, pay what is owed, cancel or pause from the provider's own account,
 * approve a change, dispute, refund in the dashboard. The card page is this
 * server's own demo page too (`/pay/demo/manage/<session>`), where staff see
 * and switch the test card.
 */

import { decimalToMinor, isoExponent, minorToDecimal, subtractAmounts, compareAmounts, addAmounts } from './payment-money.js';
import {
  DEMO_KEY_PATTERN,
  DEMO_PAYMENT_KEY,
  DEMO_PAYMENT_ORIGIN,
  DEMO_SIGNATURE_HEADER,
  DEMO_SIGNATURE_TOLERANCE_MS,
  demoId,
  signDemoWebhook,
} from './payment-demo.js';
import {
  providerError,
  type CredentialCheck,
  type PaidWith,
  type PaymentDispute,
  type PaymentHttpClient,
  type PaymentHttpResponse,
  type PaymentProviderContext,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type RefundStatus,
  type WebhookDelivery,
} from './payment-provider.js';
import {
  FIRST_CHARGE_MIN_LEAD_MS,
  SUBSCRIPTION_INTERVALS,
  type ChangeInput,
  type ChangeMade,
  type ChangePreview,
  type CustomerEnsured,
  type CustomerInput,
  type FirstChargeReason,
  type ManageLink,
  type ManageLinkInput,
  type PendingChange,
  type PeriodsQuery,
  type PortalInput,
  type PeriodKind,
  type PeriodState,
  type PortalEnsured,
  type PortalWarning,
  type PriceEnsured,
  type PriceInput,
  type SignupInput,
  type SignupStarted,
  type SignupState,
  type SignupStatus,
  type SubscriptionEvent,
  type SubscriptionEventKind,
  type SubscriptionInterval,
  type SubscriptionMissedEvents,
  type SubscriptionPauser,
  type SubscriptionPeriod,
  type SubscriptionPeriods,
  type SubscriptionProvider,
  type SubscriptionState,
  type SubscriptionStatus,
} from './subscription-provider.js';

/** How the demo behaves: as Stripe Billing (`card`) or as PayPal Subscriptions (`wallet`). */
export const DEMO_SUBSCRIPTION_STYLES = ['card', 'wallet'] as const;
export type DemoSubscriptionStyle = (typeof DEMO_SUBSCRIPTION_STYLES)[number];

/** What a member can do on the demo's hosted sign-up page. */
export const DEMO_SIGNUP_CARDS = ['succeeds', 'fails', 'needs-a-step', 'settles-late'] as const;
export type DemoSignupCard = (typeof DEMO_SIGNUP_CARDS)[number];

/** How the card on a subscription answers its next charge. */
export const DEMO_RENEWAL_CARDS = ['succeeds', 'fails', 'settles-late'] as const;
export type DemoRenewalCard = (typeof DEMO_RENEWAL_CARDS)[number];

export interface DemoSubscriptionBackendOptions {
  /** The clock. Defaults to `Date.now`. */
  now?: () => number;
  style?: DemoSubscriptionStyle;
  /** Where the hosted sign-up page lives. Defaults to the demo origin. */
  pageUrl?: (signup: { id: string; membershipId: string; successUrl: string }) => string;
  /** Where the card page lives. Defaults to the demo page of the server the member comes back to. */
  manageUrl?: (session: { id: string; returnUrl: string }) => string;
  /** How long an unfinished sign-up lives. Default 24 hours, as a Stripe Checkout session. */
  signupLifetimeMs?: number;
  /** How long after a failed charge the provider retries. Default one day. */
  retryEveryMs?: number;
  /** How many failed charges in a row before the provider gives up. Default 4 (`card`) or 2 (`wallet`, the threshold Adminium sets). */
  maxFailures?: number;
  /** How long a bank debit or a refund takes to settle. Default 60 s. */
  settleAfterMs?: number;
  /** How long an at-once change waits for its payment, or a revise for its approval. Default 23 hours. */
  changeLifetimeMs?: number;
  /** What the account's default card page allows beyond the demo's own configuration. */
  portalWarnings?: readonly PortalWarning[];
  accountId?: string;
}

interface DemoPrice {
  id: string;
  productRef: string;
  terms: string;
  /** The plan's name, as the member sees it; empty when none was sent. */
  name: string;
  amount: string;
  currency: string;
  interval: SubscriptionInterval;
  intervalCount: number;
  maxCycles: number | null;
}

interface DemoSignup {
  id: string;
  membershipId: string;
  priceRef: string;
  quantity: number;
  customerRef: string | null;
  firstChargeAt: number | null;
  firstChargeFor: FirstChargeReason;
  joiningFee: string | null;
  successUrl: string;
  status: SignupStatus;
  expiresAt: number;
  stepPending: boolean;
  subscriptionRef: string | null;
}

interface DemoSubscription {
  id: string;
  membershipId: string;
  customerRef: string | null;
  priceRef: string;
  quantity: number;
  status: SubscriptionStatus;
  periodStart: number | null;
  periodEnd: number | null;
  firstChargeAt: number | null;
  joiningFee: string | null;
  cancelAtPeriodEnd: boolean;
  cancelAt: number | null;
  pausedBy: SubscriptionPauser | null;
  failedAttempts: number;
  nextRetryAt: number | null;
  card: DemoRenewalCard;
  pending: (PendingChange & { differenceRef: string | null }) | null;
  endedAt: number | null;
  paidCycles: number;
}

interface DemoInvoice {
  id: string;
  subscriptionRef: string;
  kind: PeriodKind;
  state: PeriodState;
  amount: string;
  currency: string;
  joiningFee: string | null;
  start: number;
  end: number;
  chargeRef: string | null;
  paidWith: PaidWith | null;
  paidAt: number | null;
  failureMessage: string | null;
  settleAt: number | null;
  first: boolean;
}

interface DemoRefund {
  id: string;
  chargeRef: string;
  amount: string;
  currency: string;
  status: RefundStatus;
  failureMessage: string | null;
  settleAt: number;
}

interface DemoPortalSession {
  id: string;
  customerRef: string;
  returnUrl: string;
}

interface DemoEvent {
  id: string;
  type: string;
  kind: SubscriptionEventKind;
  signupRef: string | null;
  subscriptionRef: string | null;
  membershipId: string | null;
  periodRef: string | null;
  chargeRef: string | null;
  refundRef: string | null;
  declined: boolean;
  dispute?: PaymentDispute;
  occurredAt: number;
}

/** What tests and the demo pages can do to the pretend service. */
export interface DemoSubscriptionBackend {
  /** The in-process client the transport is given. */
  readonly http: PaymentHttpClient;
  readonly style: DemoSubscriptionStyle;
  /** The member pays on the hosted page. */
  completeSignup(signupRef: string, card: DemoSignupCard): Promise<void>;
  /** The member finishes the extra step a `needs-a-step` card asked for. */
  finishStep(signupRef: string): Promise<void>;
  /** How the card answers the subscription's next charges. */
  setCard(subscriptionRef: string, card: DemoRenewalCard): void;
  /**
   * Bills the next period now. A delayed first charge is taken now; otherwise
   * the next period is billed early, from where the running one ends, so
   * renewals in a row stay end to end. A subscription set to end at the
   * period's end ends now instead. Answers the new period's ref, or null when
   * nothing was billed (it ended, or is paused).
   */
  renewNow(subscriptionRef: string): Promise<string | null>;
  /** The provider's next retry happens now. */
  retryNow(subscriptionRef: string): Promise<void>;
  /** The provider's retries run out now: a past-due subscription lapses, as after its last failed retry. */
  giveUp(subscriptionRef: string): Promise<void>;
  /** The member pays the failed period from the provider's page, and the subscription is active again. */
  payOutstanding(subscriptionRef: string): Promise<void>;
  /** A bank debit (or a refund) settles now. */
  settleNow(id: string): Promise<void>;
  /** The member cancels in their own account at the provider: at once on `wallet`, at the period's end on `card`. */
  cancelAtProvider(subscriptionRef: string): Promise<void>;
  /** The provider pauses on its own rule. */
  pauseAtProvider(subscriptionRef: string): Promise<void>;
  /** The member approves a change on the provider's page (`wallet`). */
  approveChange(subscriptionRef: string): Promise<void>;
  /** The member's bank opens a dispute on a charge, named by its ref or by the period it paid; `status` closes it (`won`, `lost`). */
  dispute(ref: string, status?: 'open' | 'won' | 'lost'): Promise<void>;
  /** A refund made in the provider's own dashboard, of a charge named by its ref or by the period it paid. Answers its id. */
  refundAtProvider(ref: string, amount: string): Promise<string>;
  /** A refund that had succeeded fails afterwards. */
  failRefund(refundId: string): Promise<void>;
  /** The signed webhook for an event, signed at `at` (default: the real clock, so it verifies). */
  deliveryFor(eventId: string, webhookSecret: string, at?: number): Promise<WebhookDelivery>;
  /** The events so far, oldest first. */
  events(): readonly { id: string; type: string; kind: SubscriptionEventKind; subscriptionRef: string | null; signupRef: string | null; periodRef: string | null }[];
  /**
   * The sign-up made for a membership, for the hosted page: `back` is where
   * the page sends the member after. `amount` is one period's price; `name`
   * the plan's name, or null when none was sent; `firstChargeAt` the end of
   * a free trial or the day it starts (`firstChargeFor`), or null; `dueToday`
   * what the page takes now (the joining fee alone while a trial runs, nothing
   * on `card` before a start, else the first period and the fee).
   */
  signupForMembership(membershipId: string): DemoSignupView | null;
  /** A card page session, for the demo card page: the member's running subscription and its test card. */
  manageSession(sessionId: string): { membershipId: string; subscriptionRef: string | null; card: DemoRenewalCard | null; back: string } | null;
}

export interface DemoSignupView {
  id: string;
  status: SignupStatus;
  name: string | null;
  amount: string;
  currency: string;
  interval: SubscriptionInterval;
  intervalCount: number;
  firstChargeAt: number | null;
  /** What the wait is for: a free trial, or a membership that starts then. */
  firstChargeFor: FirstChargeReason;
  joiningFee: string | null;
  dueToday: string;
  stepPending: boolean;
  back: string;
}

function json(status: number, body: unknown): PaymentHttpResponse {
  const text = JSON.stringify(body);
  return {
    status,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
    text: () => Promise.resolve(text),
  };
}

const refusal = (status: number, error: string, message: string) => json(status, { error, message });

const DAY_MS = 24 * 60 * 60 * 1000;

/** The end of a period that starts at `at`: months and years clamp to the month's last day, as Stripe's do. */
export function addInterval(at: number, interval: SubscriptionInterval, count: number): number {
  if (interval === 'day') return at + count * DAY_MS;
  if (interval === 'week') return at + count * 7 * DAY_MS;
  const start = new Date(at);
  const months = interval === 'year' ? count * 12 : count;
  const target = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(start.getUTCDate(), lastDay));
  target.setUTCHours(start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds());
  return target.getTime();
}

function minorOf(amount: string, currency: string): bigint {
  return BigInt(decimalToMinor(amount, isoExponent(currency) ?? 2) ?? '0');
}

function majorOf(minor: bigint, currency: string): string {
  return minorToDecimal(minor.toString(), isoExponent(currency) ?? 2) ?? '0';
}

/**
 * What an at-once change charges: the new price less the old, over the part
 * of the period left, in whole minor units rounded down.
 */
export function prorateDifference(input: {
  oldUnit: string;
  oldQuantity: number;
  newUnit: string;
  newQuantity: number;
  currency: string;
  periodStart: number;
  periodEnd: number;
  at: number;
}): string {
  const total = BigInt(Math.max(1, input.periodEnd - input.periodStart));
  const left = BigInt(Math.max(0, Math.min(input.periodEnd - input.at, input.periodEnd - input.periodStart)));
  const before = minorOf(input.oldUnit, input.currency) * BigInt(input.oldQuantity);
  const after = minorOf(input.newUnit, input.currency) * BigInt(input.newQuantity);
  const difference = ((after - before) * left) / total;
  return majorOf(difference < 0n ? 0n : difference, input.currency);
}

/** The pretend service. State lives in this object; one per engine process (or test). */
export function createDemoSubscriptionBackend(options: DemoSubscriptionBackendOptions = {}): DemoSubscriptionBackend {
  const now = options.now ?? (() => Date.now());
  const style = options.style ?? 'card';
  const signupLifetime = options.signupLifetimeMs ?? DAY_MS;
  const retryEvery = options.retryEveryMs ?? DAY_MS;
  const maxFailures = options.maxFailures ?? (style === 'wallet' ? 2 : 4);
  const settleAfter = options.settleAfterMs ?? 60_000;
  const changeLifetime = options.changeLifetimeMs ?? 23 * 60 * 60 * 1000;
  const portalWarnings = [...(options.portalWarnings ?? [])];
  const accountId = options.accountId ?? 'demo_account';
  const pageUrl = options.pageUrl ?? ((signup) => `${DEMO_PAYMENT_ORIGIN}/join/${encodeURIComponent(signup.id)}`);
  const portalConfiguration = style === 'card' ? demoId('bpc') : null;
  const manageUrl =
    options.manageUrl ??
    ((session) => {
      try {
        const back = new URL(session.returnUrl);
        if (back.protocol === 'https:' || back.protocol === 'http:') return `${back.origin}/pay/demo/manage/${encodeURIComponent(session.id)}`;
      } catch {
        // No address to come back to: the demo origin, which nobody opens.
      }
      return `${DEMO_PAYMENT_ORIGIN}/portal/${encodeURIComponent(session.id)}`;
    });

  const customers = new Map<string, { id: string; membershipId: string }>();
  const products = new Map<string, string>();
  const prices = new Map<string, DemoPrice>();
  const priceByTerms = new Map<string, string>();
  const signups = new Map<string, DemoSignup>();
  const subscriptions = new Map<string, DemoSubscription>();
  const invoices = new Map<string, DemoInvoice>();
  const refunds = new Map<string, DemoRefund>();
  const portalSessions = new Map<string, DemoPortalSession>();
  /** Every idempotency key, with the body it was first used with and what it answered. */
  const keys = new Map<string, { body: string; answer: string }>();
  let events: DemoEvent[] = [];

  function emit(type: string, kind: SubscriptionEventKind, refs: Partial<Omit<DemoEvent, 'id' | 'type' | 'kind' | 'occurredAt'>>): void {
    events.push({
      id: demoId('evt'),
      type,
      kind,
      signupRef: refs.signupRef ?? null,
      subscriptionRef: refs.subscriptionRef ?? null,
      membershipId: refs.membershipId ?? null,
      periodRef: refs.periodRef ?? null,
      chargeRef: refs.chargeRef ?? null,
      refundRef: refs.refundRef ?? null,
      declined: refs.declined ?? false,
      ...(refs.dispute === undefined ? {} : { dispute: refs.dispute }),
      occurredAt: now(),
    });
    // A long-running demo keeps a month of events, and at most ten thousand.
    const keepAfter = now() - 30 * DAY_MS;
    if (events.length > 10_000 || (events[0]?.occurredAt ?? keepAfter) < keepAfter) {
      events = events.filter((one) => one.occurredAt >= keepAfter).slice(-10_000);
    }
  }

  const subEvent = (sub: DemoSubscription) => ({ subscriptionRef: sub.id, membershipId: sub.membershipId });

  function priceOf(sub: { priceRef: string }): DemoPrice {
    return prices.get(sub.priceRef)!;
  }

  function unitTotal(price: DemoPrice, quantity: number): string {
    return majorOf(minorOf(price.amount, price.currency) * BigInt(quantity), price.currency);
  }

  /** Takes an invoice's money with the subscription's card. */
  function charge(sub: DemoSubscription, invoice: DemoInvoice, card: DemoRenewalCard = sub.card): void {
    const refs = { ...subEvent(sub), periodRef: invoice.id };
    if (card === 'fails') {
      invoice.state = 'failed';
      invoice.failureMessage = 'The demo card was declined.';
      emit('period.failed', 'period', { ...refs, declined: invoice.first });
      return;
    }
    invoice.chargeRef ??= demoId('ch');
    invoice.failureMessage = null;
    invoice.paidWith =
      card === 'settles-late' ? { method: 'bank_debit', label: 'Demo bank debit', delayed: true } : { method: 'card', label: 'Demo card ••4242', delayed: false };
    if (card === 'settles-late') {
      invoice.state = 'processing';
      invoice.settleAt = now() + settleAfter;
      emit('period.processing', 'period', { ...refs, chargeRef: invoice.chargeRef });
      return;
    }
    invoice.state = 'paid';
    invoice.paidAt = now();
    emit('period.paid', 'period', { ...refs, chargeRef: invoice.chargeRef });
  }

  function invoice(sub: DemoSubscription, kind: PeriodKind, start: number, end: number, amount: string, joiningFee: string | null): DemoInvoice {
    const made: DemoInvoice = {
      id: demoId('in'),
      subscriptionRef: sub.id,
      kind,
      state: 'open',
      amount,
      currency: priceOf(sub).currency,
      joiningFee,
      start,
      end,
      chargeRef: null,
      paidWith: null,
      paidAt: null,
      failureMessage: null,
      settleAt: null,
      first: [...invoices.values()].every((one) => one.subscriptionRef !== sub.id),
    };
    invoices.set(made.id, made);
    return made;
  }

  function failed(sub: DemoSubscription): void {
    sub.failedAttempts += 1;
    if (sub.failedAttempts >= maxFailures) {
      sub.status = 'lapsed';
      sub.nextRetryAt = null;
    } else {
      sub.status = 'past_due';
      sub.nextRetryAt = now() + retryEvery;
    }
    emit('subscription.updated', 'subscription', subEvent(sub));
  }

  function ended(sub: DemoSubscription, at: number): void {
    sub.status = 'ended';
    sub.endedAt = at;
    sub.cancelAtPeriodEnd = false;
    sub.cancelAt = null;
    sub.nextRetryAt = null;
    for (const one of invoices.values()) {
      if (one.subscriptionRef === sub.id && (one.state === 'open' || one.state === 'failed')) one.state = 'void';
    }
    if (sub.pending !== null) sub.pending = null;
    emit('subscription.deleted', 'subscription', subEvent(sub));
  }

  /** Bills a whole period from `start`, applying any price change waiting for the renewal. */
  function billPeriod(sub: DemoSubscription, start: number): DemoInvoice {
    const price = priceOf(sub);
    const end = addInterval(start, price.interval, price.intervalCount);
    sub.periodStart = start;
    sub.periodEnd = end;
    const fee = sub.paidCycles === 0 && sub.joiningFee !== null ? sub.joiningFee : null;
    const exponent = isoExponent(price.currency) ?? 2;
    const base = unitTotal(price, sub.quantity);
    const amount = fee === null ? base : (addAmounts(base, fee, exponent) ?? base);
    const made = invoice(sub, 'period', start, end, amount, fee);
    charge(sub, made);
    if (made.state === 'failed') failed(sub);
    else {
      sub.status = 'active';
      sub.failedAttempts = 0;
      sub.nextRetryAt = null;
      sub.paidCycles += 1;
      sub.joiningFee = null;
    }
    return made;
  }

  /**
   * The running period is over: the subscription ends at `endedAt` when it
   * was set to (cancelled, its end date reached, its fixed periods paid),
   * else the next period is billed from where this one ends.
   */
  function periodOver(sub: DemoSubscription, endedAt: number): 'ended' | 'billed' {
    const end = sub.periodEnd!;
    // A wallet ends a fixed number of periods by itself; a card price has no count, and ends on the date Adminium set.
    const cycles = style === 'wallet' ? priceOf(sub).maxCycles : null;
    if (sub.cancelAtPeriodEnd || (sub.cancelAt !== null && sub.cancelAt <= end) || (cycles !== null && sub.paidCycles >= cycles)) {
      ended(sub, endedAt);
      return 'ended';
    }
    // An unapproved revise never applies: the member stays on their plan.
    billPeriod(sub, end);
    return 'billed';
  }

  function latestFailed(sub: DemoSubscription): DemoInvoice | null {
    const mine = [...invoices.values()].filter((one) => one.subscriptionRef === sub.id && one.state === 'failed' && one.kind === 'period');
    return mine.at(-1) ?? null;
  }

  function paidRecovered(sub: DemoSubscription, owed: DemoInvoice): void {
    if (owed.state === 'failed') return;
    if (sub.status === 'paused') {
      sub.periodStart = owed.start;
      sub.periodEnd = owed.end;
      sub.pausedBy = null;
    }
    sub.joiningFee = null;
    sub.status = 'active';
    sub.failedAttempts = 0;
    sub.nextRetryAt = null;
    sub.paidCycles += 1;
    emit('subscription.updated', 'subscription', subEvent(sub));
  }

  function applyPending(sub: DemoSubscription): void {
    if (sub.pending === null) return;
    sub.priceRef = sub.pending.priceRef;
    sub.quantity = sub.pending.quantity;
    sub.pending = null;
    emit('change.applied', 'change', subEvent(sub));
  }

  /** Moves one subscription forward to `now`. */
  function age(sub: DemoSubscription): void {
    const at = now();
    for (let guard = 0; guard < 1000; guard += 1) {
      for (const one of invoices.values()) {
        if (one.subscriptionRef !== sub.id || one.state !== 'processing' || one.settleAt === null || at < one.settleAt) continue;
        one.state = 'paid';
        one.paidAt = one.settleAt;
        emit('period.paid', 'period', { ...subEvent(sub), periodRef: one.id, chargeRef: one.chargeRef });
        if (sub.pending?.differenceRef === one.id) applyPending(sub);
      }
      if (sub.cancelAt !== null && at >= sub.cancelAt && sub.status !== 'ended') {
        ended(sub, sub.cancelAt);
        return;
      }
      if (sub.pending !== null && sub.pending.expiresAt !== null && at >= sub.pending.expiresAt) {
        const difference = sub.pending.differenceRef === null ? undefined : invoices.get(sub.pending.differenceRef);
        if (difference !== undefined && difference.state !== 'paid') difference.state = 'void';
        sub.pending = null;
        emit('change.expired', 'change', subEvent(sub));
      }
      if (sub.status === 'delayed' && sub.firstChargeAt !== null && at >= sub.firstChargeAt) {
        const start = sub.firstChargeAt;
        // Cancelled while it waited: it ends then, and nothing is charged.
        if (sub.cancelAtPeriodEnd) {
          ended(sub, start);
          return;
        }
        sub.firstChargeAt = null;
        billPeriod(sub, start);
        continue;
      }
      if ((sub.status === 'active' || sub.status === 'past_due') && sub.periodEnd !== null && at >= sub.periodEnd) {
        if (periodOver(sub, sub.periodEnd) === 'ended') return;
        continue;
      }
      if (sub.status === 'past_due' && sub.nextRetryAt !== null && at >= sub.nextRetryAt) {
        const owed = latestFailed(sub);
        if (owed === null) {
          sub.nextRetryAt = null;
          continue;
        }
        charge(sub, owed);
        if (owed.state === 'failed') failed(sub);
        else paidRecovered(sub, owed);
        continue;
      }
      return;
    }
  }

  function ageSignup(signup: DemoSignup): void {
    if (signup.status === 'open' && now() >= signup.expiresAt) {
      signup.status = 'expired';
      const sub = subscriptions.get(signup.id);
      if (sub !== undefined && sub.status === 'pending') ended(sub, now());
      emit('signup.expired', 'signup', { signupRef: signup.id, membershipId: signup.membershipId });
    }
  }

  function ageRefund(refund: DemoRefund): void {
    if (refund.status === 'pending' && now() >= refund.settleAt) {
      refund.status = 'succeeded';
      emit('refund.succeeded', 'refund', { chargeRef: refund.chargeRef, refundRef: refund.id });
    }
  }

  function tick(): void {
    for (const one of signups.values()) ageSignup(one);
    for (const one of subscriptions.values()) age(one);
    for (const one of refunds.values()) ageRefund(one);
  }

  function signupBody(signup: DemoSignup): unknown {
    return {
      id: signup.id,
      status: signup.status,
      membershipId: signup.membershipId,
      subscriptionRef: signup.subscriptionRef,
      customerRef: signup.customerRef,
      expiresAt: signup.expiresAt,
      url: pageUrl({ id: signup.id, membershipId: signup.membershipId, successUrl: signup.successUrl }),
    };
  }

  function subscriptionBody(sub: DemoSubscription): unknown {
    const price = priceOf(sub);
    return {
      id: sub.id,
      status: sub.status,
      membershipId: sub.membershipId,
      customerRef: sub.customerRef,
      priceRef: sub.priceRef,
      quantity: sub.quantity,
      unitAmount: price.amount,
      currency: price.currency,
      cancelAt: sub.cancelAt,
      foreign: false,
      delayedMethod: sub.card === 'settles-late',
      currentPeriodStart: sub.periodStart,
      currentPeriodEnd: sub.periodEnd,
      firstChargeAt: sub.status === 'delayed' ? sub.firstChargeAt : null,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      pausedBy: sub.status === 'paused' ? sub.pausedBy : null,
      failedAttempts: sub.failedAttempts,
      discounted: false,
      pendingChange:
        sub.pending === null
          ? null
          : { priceRef: sub.pending.priceRef, quantity: sub.pending.quantity, waitsFor: sub.pending.waitsFor, expiresAt: sub.pending.expiresAt },
      endedAt: sub.endedAt,
    };
  }

  function invoiceBody(one: DemoInvoice): SubscriptionPeriod {
    return {
      periodRef: one.id,
      kind: one.kind,
      state: one.state,
      amount: one.amount,
      currency: one.currency,
      joiningFee: one.joiningFee,
      start: one.start,
      end: one.end,
      chargeRef: one.chargeRef,
      paidWith: one.paidWith,
      paidAt: one.paidAt,
      failureMessage: one.failureMessage,
    };
  }

  function refundBody(refund: DemoRefund): unknown {
    return {
      id: refund.id,
      paymentRef: refund.chargeRef,
      status: refund.status,
      amount: refund.amount,
      currency: refund.currency,
      failureMessage: refund.failureMessage,
    };
  }

  function refundedSoFar(chargeRef: string, currency: string): bigint {
    let total = 0n;
    for (const refund of refunds.values()) {
      if (refund.chargeRef !== chargeRef || refund.status === 'failed' || refund.status === 'cancelled') continue;
      total += minorOf(refund.amount, currency);
    }
    return total;
  }

  function makeSubscription(id: string, signup: DemoSignup, status: SubscriptionStatus): DemoSubscription {
    const sub: DemoSubscription = {
      id,
      membershipId: signup.membershipId,
      customerRef: signup.customerRef,
      priceRef: signup.priceRef,
      quantity: signup.quantity,
      status,
      periodStart: null,
      periodEnd: null,
      firstChargeAt: signup.firstChargeAt,
      joiningFee: signup.joiningFee,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      pausedBy: null,
      failedAttempts: 0,
      nextRetryAt: null,
      card: 'succeeds',
      pending: null,
      endedAt: null,
      paidCycles: 0,
    };
    subscriptions.set(id, sub);
    return sub;
  }

  /** A body sent again with a key already used: the same answer, or a refusal when the body differs. */
  function remembered(key: string | null, body: unknown): PaymentHttpResponse | null {
    if (key === null) return refusal(400, 'INVALID_REQUEST', 'An idempotency key is required.');
    const known = keys.get(key);
    if (known === undefined) return null;
    if (known.body !== JSON.stringify(body)) return refusal(400, 'INVALID_REQUEST', 'That idempotency key was used with another request.');
    return json(200, JSON.parse(known.answer));
  }

  function remember(key: string, body: unknown, answer: unknown): PaymentHttpResponse {
    keys.set(key, { body: JSON.stringify(body), answer: JSON.stringify(answer) });
    return json(200, answer);
  }

  const isWholeIn = (value: unknown, low: number, high: number): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;

  function changeRoute(sub: DemoSubscription, body: Record<string, unknown>): PaymentHttpResponse {
    const price = prices.get(String(body['priceRef']));
    if (price === undefined) return refusal(404, 'NOT_FOUND', 'No such price.');
    const quantity = body['quantity'];
    if (!isWholeIn(quantity, 1, 10_000)) return refusal(400, 'INVALID_REQUEST', 'The quantity must be a whole number from 1.');
    const old = priceOf(sub);
    if (price.currency !== old.currency) return refusal(400, 'INVALID_REQUEST', 'A subscription keeps its currency.');
    if (sub.status === 'ended') return refusal(409, 'SUBSCRIPTION_ENDED', 'The subscription has ended.');
    if (sub.status !== 'active' && sub.status !== 'delayed' && sub.status !== 'past_due') {
      return refusal(409, 'INVALID_REQUEST', `A ${sub.status} subscription cannot change its price.`);
    }
    const when = body['when'];
    if (when === 'renewal') {
      if (style === 'wallet') {
        sub.pending = { priceRef: price.id, quantity, waitsFor: 'approval', expiresAt: now() + changeLifetime, differenceRef: null };
        emit('subscription.updated', 'subscription', subEvent(sub));
        return json(200, {
          subscription: subscriptionBody(sub),
          approveUrl: `${DEMO_PAYMENT_ORIGIN}/approve/${encodeURIComponent(sub.id)}`,
          differenceRef: null,
        });
      }
      sub.priceRef = price.id;
      sub.quantity = quantity;
      sub.pending = null;
      emit('subscription.updated', 'subscription', subEvent(sub));
      return json(200, { subscription: subscriptionBody(sub), approveUrl: null, differenceRef: null });
    }
    if (when !== 'now') return refusal(400, 'INVALID_REQUEST', 'A change is made now or at the renewal.');
    if (style === 'wallet') return refusal(409, 'NOT_SUPPORTED', 'This service changes a plan only at the renewal.');
    if (price.interval !== old.interval || price.intervalCount !== old.intervalCount) {
      return refusal(400, 'INVALID_REQUEST', 'A change of period waits for the renewal.');
    }
    if (sub.status !== 'active' || sub.periodStart === null || sub.periodEnd === null) {
      return refusal(409, 'INVALID_REQUEST', 'Only a paid, running subscription changes at once.');
    }
    const amount = prorateDifference({
      oldUnit: old.amount,
      oldQuantity: sub.quantity,
      newUnit: price.amount,
      newQuantity: quantity,
      currency: price.currency,
      periodStart: sub.periodStart,
      periodEnd: sub.periodEnd,
      at: now(),
    });
    if (compareAmounts(amount, '0') !== 1) return refusal(400, 'INVALID_REQUEST', 'An at-once change must cost more.');
    const voided = sub.pending?.differenceRef === undefined || sub.pending.differenceRef === null ? undefined : invoices.get(sub.pending.differenceRef);
    if (voided !== undefined && voided.state !== 'paid') voided.state = 'void';
    const difference = invoice(sub, 'difference', now(), sub.periodEnd, amount, null);
    sub.pending = { priceRef: price.id, quantity, waitsFor: 'payment', expiresAt: now() + changeLifetime, differenceRef: difference.id };
    charge(sub, difference);
    if (difference.state === 'paid') applyPending(sub);
    return json(200, { subscription: subscriptionBody(sub), approveUrl: null, differenceRef: difference.id });
  }

  const http: PaymentHttpClient = async (address, init) => {
    const parsed = new URL(address);
    if (parsed.origin !== DEMO_PAYMENT_ORIGIN) return refusal(404, 'NOT_FOUND', 'No such host.');
    const auth = (init?.headers?.['authorization'] ?? init?.headers?.['Authorization'] ?? '').replace(/^Bearer /, '');
    if (!DEMO_KEY_PATTERN.test(auth)) return refusal(401, 'CREDENTIALS_REFUSED', 'That is not a demo test key.');
    const method = (init?.method ?? 'GET').toUpperCase();
    const whole = parsed.pathname.split('/').filter(Boolean);
    if (whole[0] !== 'billing') return refusal(404, 'NOT_FOUND', 'No such route.');
    const path = whole.slice(1);
    let body: Record<string, unknown> = {};
    if (init?.body !== undefined && init.body !== '') {
      try {
        body = JSON.parse(init.body) as Record<string, unknown>;
      } catch {
        return refusal(400, 'INVALID_REQUEST', 'The body is not JSON.');
      }
    }
    const key = init?.headers?.['idempotency-key'] ?? init?.headers?.['Idempotency-Key'] ?? null;
    tick();

    if (method === 'GET' && path[0] === 'account') return json(200, { accountId, missing: [] });

    if (method === 'POST' && path[0] === 'customers' && path.length === 1) {
      const again = remembered(key, body);
      if (again !== null) return again;
      if (style === 'wallet') return remember(key!, body, { id: null });
      const known = typeof body['knownRef'] === 'string' ? customers.get(body['knownRef']) : undefined;
      if (known !== undefined) return remember(key!, body, { id: known.id });
      const customer = { id: demoId('cus'), membershipId: String(body['membershipId']) };
      customers.set(customer.id, customer);
      return remember(key!, body, { id: customer.id });
    }

    if (method === 'POST' && path[0] === 'prices' && path.length === 1) {
      const again = remembered(key, body);
      if (again !== null) return again;
      const interval = body['interval'] as SubscriptionInterval;
      if (!SUBSCRIPTION_INTERVALS.includes(interval)) return refusal(400, 'INVALID_REQUEST', 'No such interval.');
      if (!isWholeIn(body['intervalCount'], 1, interval === 'day' ? 1095 : interval === 'week' ? 156 : interval === 'month' ? 36 : 3)) {
        return refusal(400, 'INVALID_REQUEST', 'A period is at most three years.');
      }
      const maxCycles = body['maxCycles'] ?? null;
      if (maxCycles !== null && !isWholeIn(maxCycles, 1, 999)) return refusal(400, 'INVALID_REQUEST', 'A fixed number of periods is from 1 to 999.');
      const terms = JSON.stringify([body['productKey'], body['planKey'], body['amount'], body['currency'], interval, body['intervalCount'], maxCycles]);
      const productKey = String(body['productKey']);
      let productRef = products.get(productKey);
      if (productRef === undefined) {
        productRef = demoId('prod');
        products.set(productKey, productRef);
      }
      const existing = priceByTerms.get(terms);
      const cyclesEnforced = maxCycles === null || style === 'wallet';
      if (existing !== undefined) {
        // The same terms are the same price: a plan renamed keeps it, under its new name.
        if (typeof body['name'] === 'string' && body['name'] !== '') prices.get(existing)!.name = body['name'];
        return remember(key!, body, { productRef, priceRef: existing, cyclesEnforced });
      }
      const name = typeof body['name'] === 'string' ? body['name'] : '';
      const price: DemoPrice = {
        id: demoId('price'),
        productRef,
        terms,
        name,
        amount: String(body['amount']),
        currency: String(body['currency']),
        interval,
        intervalCount: body['intervalCount'] as number,
        maxCycles: maxCycles as number | null,
      };
      prices.set(price.id, price);
      priceByTerms.set(terms, price.id);
      return remember(key!, body, { productRef, priceRef: price.id, cyclesEnforced });
    }

    if (method === 'POST' && path[0] === 'signups' && path.length === 1) {
      const again = remembered(key, body);
      if (again !== null) return again;
      const price = prices.get(String(body['priceRef']));
      if (price === undefined) return refusal(404, 'NOT_FOUND', 'No such price.');
      if (!isWholeIn(body['quantity'], 1, 10_000)) return refusal(400, 'INVALID_REQUEST', 'The quantity must be a whole number from 1.');
      const customerRef = (body['customerRef'] as string | null) ?? null;
      if (style === 'card' && (customerRef === null || !customers.has(customerRef))) return refusal(404, 'NOT_FOUND', 'No such customer.');
      const firstChargeAt = (body['firstChargeAt'] as number | null) ?? null;
      if (firstChargeAt !== null && firstChargeAt - now() < FIRST_CHARGE_MIN_LEAD_MS) {
        return refusal(400, 'TOO_SOON', 'A delayed first charge must be at least 48 hours ahead.');
      }
      const joiningFee = (body['joiningFee'] as string | null) ?? null;
      if (joiningFee !== null && decimalToMinor(joiningFee, isoExponent(price.currency) ?? 2) === null) {
        return refusal(400, 'AMOUNT_UNREPRESENTABLE', `${joiningFee} cannot be held exactly in ${price.currency}'s units.`);
      }
      const signup: DemoSignup = {
        id: demoId(style === 'wallet' ? 'I' : 'cs'),
        membershipId: String(body['membershipId']),
        priceRef: price.id,
        quantity: body['quantity'] as number,
        customerRef: style === 'wallet' ? null : customerRef,
        firstChargeAt,
        firstChargeFor: body['firstChargeFor'] === 'start' ? 'start' : 'trial',
        joiningFee,
        successUrl: String(body['successUrl']),
        status: 'open',
        expiresAt: now() + signupLifetime,
        stepPending: false,
        subscriptionRef: null,
      };
      signups.set(signup.id, signup);
      // On the wallet style the sign-up IS the subscription, awaiting approval.
      if (style === 'wallet') makeSubscription(signup.id, signup, 'pending');
      return remember(key!, body, signupBody(signup));
    }

    if (path[0] === 'signups' && path[1] !== undefined) {
      const signup = signups.get(path[1]);
      if (signup === undefined) return refusal(404, 'NOT_FOUND', 'No such sign-up.');
      if (method === 'GET' && path.length === 2) return json(200, signupBody(signup));
      if (method === 'POST' && path[2] === 'end') {
        if (signup.status === 'completed') return refusal(409, 'ALREADY_COMPLETED', 'The sign-up has already completed.');
        if (signup.status === 'open') {
          signup.status = 'expired';
          const sub = subscriptions.get(signup.id);
          if (sub !== undefined && sub.status === 'pending') ended(sub, now());
          emit('signup.expired', 'signup', { signupRef: signup.id, membershipId: signup.membershipId });
        }
        return json(200, signupBody(signup));
      }
    }

    if (path[0] === 'subscriptions' && path[1] !== undefined) {
      const sub = subscriptions.get(path[1]);
      if (sub === undefined) return refusal(404, 'NOT_FOUND', 'No such subscription.');
      const action = path[2];
      if (method === 'GET' && action === undefined) return json(200, subscriptionBody(sub));
      if (method === 'GET' && action === 'periods') {
        const since = parsed.searchParams.get('since');
        const mine = [...invoices.values()].filter((one) => one.subscriptionRef === sub.id && (since === null || one.start >= Number(since)));
        const after = parsed.searchParams.get('after');
        const start = after === null ? 0 : mine.findIndex((one) => one.id === after) + 1;
        const page = mine.slice(start, start + 100);
        return json(200, { periods: page.map(invoiceBody), cursor: page.at(-1)?.id ?? after, more: mine.length > start + page.length });
      }
      if (method !== 'POST') return refusal(404, 'NOT_FOUND', 'No such route.');
      if (action === 'preview') {
        if (style === 'wallet') return refusal(409, 'NOT_SUPPORTED', 'This service cannot say what a change costs.');
        const price = prices.get(String(body['priceRef']));
        if (price === undefined) return refusal(404, 'NOT_FOUND', 'No such price.');
        if (sub.status === 'ended') return refusal(409, 'SUBSCRIPTION_ENDED', 'The subscription has ended.');
        if (sub.periodStart === null || sub.periodEnd === null) return refusal(409, 'INVALID_REQUEST', 'The subscription has no running period.');
        const quantity = isWholeIn(body['quantity'], 1, 10_000) ? body['quantity'] : sub.quantity;
        const amount = prorateDifference({
          oldUnit: priceOf(sub).amount,
          oldQuantity: sub.quantity,
          newUnit: price.amount,
          newQuantity: quantity,
          currency: price.currency,
          periodStart: sub.periodStart,
          periodEnd: sub.periodEnd,
          at: now(),
        });
        return json(200, { amount, currency: price.currency, periodEnd: sub.periodEnd });
      }
      if (action === 'resume' || action === 'change') {
        const again = remembered(key, body);
        if (again !== null) return again;
      }
      if (sub.status === 'ended') return refusal(409, 'SUBSCRIPTION_ENDED', 'The subscription has ended.');
      if (action === 'cancel') {
        const at = body['at'];
        if (at === 'now') {
          ended(sub, now());
          return json(200, subscriptionBody(sub));
        }
        if (at !== 'period_end' && !(typeof at === 'number' && Number.isInteger(at))) return refusal(400, 'INVALID_REQUEST', 'A cancel is now, at the period end, or on a date.');
        if (style === 'wallet') return refusal(409, 'NOT_SUPPORTED', 'This service cancels only at once.');
        if (sub.status === 'pending' || sub.status === 'paused') return refusal(409, 'INVALID_REQUEST', `A ${sub.status} subscription is cancelled at once.`);
        if (at === 'period_end') sub.cancelAtPeriodEnd = true;
        else {
          if (at <= now()) return refusal(400, 'INVALID_REQUEST', 'An end date is in the future.');
          sub.cancelAt = at;
        }
        emit('subscription.updated', 'subscription', subEvent(sub));
        return json(200, subscriptionBody(sub));
      }
      if (action === 'undo-cancel') {
        if (style === 'wallet') return refusal(409, 'NOT_SUPPORTED', 'This service cannot take back a cancel.');
        sub.cancelAtPeriodEnd = false;
        sub.cancelAt = null;
        emit('subscription.updated', 'subscription', subEvent(sub));
        return json(200, subscriptionBody(sub));
      }
      if (action === 'pause') {
        if (sub.status === 'paused') return json(200, subscriptionBody(sub));
        if (sub.status === 'pending') return refusal(409, 'INVALID_REQUEST', 'A sign-up still open cannot be paused.');
        sub.status = 'paused';
        sub.pausedBy = 'request';
        sub.nextRetryAt = null;
        emit('subscription.paused', 'subscription', subEvent(sub));
        return json(200, subscriptionBody(sub));
      }
      if (action === 'resume') {
        if (sub.status !== 'paused') return refusal(409, 'INVALID_REQUEST', 'Only a paused subscription resumes.');
        if (body['at'] === 'renewal') {
          // A pause booked ahead taken back: billing goes on at the period end it had, nothing charged now.
          if (sub.periodEnd === null || sub.periodEnd <= now()) return refusal(409, 'INVALID_REQUEST', 'The paid period has ended: a resume starts a fresh one.');
          sub.status = 'active';
          sub.pausedBy = null;
          emit('subscription.resumed', 'subscription', subEvent(sub));
          return remember(key!, body, subscriptionBody(sub));
        }
        if (style === 'wallet') return refusal(409, 'NOT_SUPPORTED', 'This service resumes by a new sign-up.');
        // A resume starts a fresh period now, and stays paused unless it is paid.
        const price = priceOf(sub);
        const start = now();
        const fresh = invoice(sub, 'period', start, addInterval(start, price.interval, price.intervalCount), unitTotal(price, sub.quantity), null);
        charge(sub, fresh);
        if (fresh.state !== 'failed') {
          sub.status = 'active';
          sub.pausedBy = null;
          sub.periodStart = fresh.start;
          sub.periodEnd = fresh.end;
          sub.failedAttempts = 0;
          sub.paidCycles += 1;
          emit('subscription.resumed', 'subscription', subEvent(sub));
        }
        return remember(key!, body, subscriptionBody(sub));
      }
      if (action === 'change') {
        const answer = changeRoute(sub, body);
        if (answer.status !== 200) return answer;
        return remember(key!, body, JSON.parse(await answer.text()));
      }
      return refusal(404, 'NOT_FOUND', 'No such route.');
    }

    if (method === 'POST' && path[0] === 'refunds' && path.length === 1) {
      const again = remembered(key, body);
      if (again !== null) return again;
      const chargeRef = String(body['paymentRef']);
      const paid = [...invoices.values()].find((one) => one.chargeRef === chargeRef);
      if (paid === undefined) return refusal(404, 'NOT_FOUND', 'No such payment.');
      if (paid.state !== 'paid') return refusal(409, 'REFUND_REFUSED', 'This payment has not succeeded.');
      const currency = String(body['currency']);
      if (currency !== paid.currency) return refusal(409, 'REFUND_REFUSED', 'A refund is made in the currency that was taken.');
      const amount = String(body['amount']);
      const exponent = isoExponent(currency) ?? 2;
      const left = subtractAmounts(paid.amount, majorOf(refundedSoFar(chargeRef, currency), currency), exponent);
      const fits = left !== null && compareAmounts(amount, left) !== 1 && compareAmounts(amount, '0') === 1;
      if (!fits) return refusal(409, 'REFUND_REFUSED', 'That is more than can still be refunded.');
      const refund: DemoRefund = { id: demoId('re'), chargeRef, amount, currency, status: 'pending', failureMessage: null, settleAt: now() + settleAfter };
      refunds.set(refund.id, refund);
      emit('refund.created', 'refund', { chargeRef, refundRef: refund.id });
      return remember(key!, body, refundBody(refund));
    }
    if (method === 'GET' && path[0] === 'refunds' && path[1] !== undefined) {
      const refund = refunds.get(path[1]);
      if (refund === undefined) return refusal(404, 'NOT_FOUND', 'No such refund.');
      return json(200, refundBody(refund));
    }

    if (method === 'POST' && path[0] === 'portal' && path.length === 1) {
      // One configuration for the account: a known one is re-checked, never made twice.
      return json(200, { configurationRef: portalConfiguration, defaultWarnings: style === 'card' ? portalWarnings : [] });
    }
    if (method === 'POST' && path[0] === 'portal' && path[1] === 'sessions') {
      if (style === 'wallet') return json(200, { url: null });
      const customerRef = String(body['customerRef']);
      if (!customers.has(customerRef)) return refusal(404, 'NOT_FOUND', 'No such customer.');
      if (body['configurationRef'] !== portalConfiguration) return refusal(400, 'INVALID_REQUEST', 'No such portal configuration.');
      const session: DemoPortalSession = { id: demoId('bps'), customerRef, returnUrl: typeof body['returnUrl'] === 'string' ? body['returnUrl'] : '' };
      portalSessions.set(session.id, session);
      // A long-running demo keeps the last thousand card pages.
      if (portalSessions.size > 1000) portalSessions.delete(portalSessions.keys().next().value!);
      return json(200, { url: manageUrl(session) });
    }

    if (method === 'GET' && path[0] === 'events') {
      // Every event of this half by when it was made, delivered or not: a webhook that arrived is deduped by its id.
      const after = parsed.searchParams.get('after');
      const start = after === null ? 0 : events.findIndex((one) => one.id === after) + 1;
      const page = events.slice(start, start + 100);
      return json(200, { events: page.map(deliveryBody), cursor: page.at(-1)?.id ?? after, more: events.length > start + page.length });
    }

    return refusal(404, 'NOT_FOUND', 'No such route.');
  };

  function mustSignup(id: string): DemoSignup {
    const signup = signups.get(id);
    if (signup === undefined) throw new Error(`No demo sign-up ${id}.`);
    ageSignup(signup);
    return signup;
  }

  function mustSubscription(id: string): DemoSubscription {
    const sub = subscriptions.get(id);
    if (sub === undefined) throw new Error(`No demo subscription ${id}.`);
    age(sub);
    return sub;
  }

  /** A charge, named by its own ref or by the period it paid. */
  function chargeOf(ref: string): DemoInvoice | undefined {
    const period = invoices.get(ref);
    if (period !== undefined && period.chargeRef !== null) return period;
    return [...invoices.values()].find((one) => one.chargeRef === ref);
  }

  function complete(signup: DemoSignup, card: DemoRenewalCard): void {
    signup.status = 'completed';
    signup.subscriptionRef = style === 'wallet' ? signup.id : demoId('sub');
    const sub = subscriptions.get(signup.subscriptionRef) ?? makeSubscription(signup.subscriptionRef, signup, 'pending');
    sub.card = card;
    emit('signup.completed', 'signup', { signupRef: signup.id, subscriptionRef: sub.id, membershipId: sub.membershipId });
    if (signup.firstChargeAt !== null) {
      sub.status = 'delayed';
      emit('subscription.created', 'subscription', subEvent(sub));
      // A joining fee is charged at sign-up, on its own, even when the first period waits. Before a start it goes
      // with the first charge where the service can hold it back: a wallet takes it with the approval (PayPal's setup fee).
      if (sub.joiningFee !== null && (signup.firstChargeFor === 'trial' || style === 'wallet')) {
        const fee = invoice(sub, 'fee', now(), now(), sub.joiningFee, sub.joiningFee);
        charge(sub, fee, card);
        sub.joiningFee = null;
      }
      return;
    }
    emit('subscription.created', 'subscription', subEvent(sub));
    billPeriod(sub, now());
  }

  return {
    http,
    style,
    async completeSignup(signupRef, card) {
      const signup = mustSignup(signupRef);
      if (signup.status !== 'open') throw new Error(`Demo sign-up ${signupRef} is ${signup.status}.`);
      if (card === 'fails') {
        // The page refuses the card and stays open, as a hosted page does.
        emit('signup.declined', 'signup', { signupRef, membershipId: signup.membershipId, declined: true });
        return;
      }
      if (card === 'needs-a-step') {
        signup.stepPending = true;
        return;
      }
      complete(signup, card);
    },
    async finishStep(signupRef) {
      const signup = mustSignup(signupRef);
      if (!signup.stepPending || signup.status !== 'open') throw new Error(`Demo sign-up ${signupRef} needs no step.`);
      signup.stepPending = false;
      complete(signup, 'succeeds');
    },
    setCard(subscriptionRef, card) {
      mustSubscription(subscriptionRef).card = card;
    },
    async renewNow(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      const before = new Set(invoices.keys());
      if (sub.status === 'delayed' && sub.firstChargeAt !== null) {
        // The wait for the first charge ends now.
        sub.firstChargeAt = now();
        age(sub);
      } else if ((sub.status === 'active' || sub.status === 'past_due') && sub.periodStart !== null && sub.periodEnd !== null) {
        // The next period, billed early from where the running one ends: the clock itself never moves.
        periodOver(sub, now());
      } else {
        return null;
      }
      return [...invoices.keys()].find((id) => !before.has(id)) ?? null;
    },
    async retryNow(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      if (sub.status !== 'past_due') throw new Error(`Demo subscription ${subscriptionRef} is ${sub.status}.`);
      sub.nextRetryAt = now();
      age(sub);
    },
    async giveUp(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      if (sub.status !== 'past_due') throw new Error(`Demo subscription ${subscriptionRef} is ${sub.status}.`);
      sub.failedAttempts = Math.max(sub.failedAttempts, maxFailures - 1);
      failed(sub);
    },
    async payOutstanding(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      const owed = latestFailed(sub);
      if (owed === null) throw new Error(`Demo subscription ${subscriptionRef} owes nothing.`);
      charge(sub, owed, 'succeeds');
      paidRecovered(sub, owed);
    },
    async settleNow(id) {
      const one = invoices.get(id);
      if (one !== undefined && one.state === 'processing') {
        one.settleAt = now();
        age(mustSubscription(one.subscriptionRef));
        return;
      }
      const refund = refunds.get(id);
      if (refund !== undefined && refund.status === 'pending') {
        refund.settleAt = now();
        ageRefund(refund);
        return;
      }
      throw new Error(`Nothing of id ${id} is waiting to settle.`);
    },
    async cancelAtProvider(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      if (sub.status === 'ended') return;
      if (style === 'wallet' || sub.status === 'pending' || sub.status === 'paused') {
        ended(sub, now());
        return;
      }
      sub.cancelAtPeriodEnd = true;
      emit('subscription.updated', 'subscription', subEvent(sub));
    },
    async pauseAtProvider(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      if (sub.status === 'ended' || sub.status === 'paused') return;
      sub.status = 'paused';
      sub.pausedBy = 'rule';
      sub.nextRetryAt = null;
      emit('subscription.paused', 'subscription', subEvent(sub));
    },
    async approveChange(subscriptionRef) {
      const sub = mustSubscription(subscriptionRef);
      if (sub.pending?.waitsFor !== 'approval') throw new Error(`Demo subscription ${subscriptionRef} has no change to approve.`);
      applyPending(sub);
    },
    async dispute(ref, status = 'open') {
      const paid = chargeOf(ref);
      if (paid === undefined) throw new Error(`No demo charge ${ref}.`);
      const chargeRef = paid.chargeRef!;
      const sub = subscriptions.get(paid.subscriptionRef)!;
      emit(status === 'open' ? 'charge.dispute.created' : 'charge.dispute.closed', 'dispute', {
        ...subEvent(sub),
        periodRef: paid.id,
        chargeRef,
        dispute: { status, amount: paid.amount, currency: paid.currency, openedAt: paid.paidAt },
      });
    },
    async refundAtProvider(ref, amount) {
      const paid = chargeOf(ref);
      if (paid === undefined) throw new Error(`No demo charge ${ref}.`);
      const chargeRef = paid.chargeRef!;
      const refund: DemoRefund = { id: demoId('re'), chargeRef, amount, currency: paid.currency, status: 'succeeded', failureMessage: null, settleAt: now() };
      refunds.set(refund.id, refund);
      emit('refund.succeeded', 'refund', { chargeRef, refundRef: refund.id });
      return refund.id;
    },
    async failRefund(refundId) {
      const refund = refunds.get(refundId);
      if (refund === undefined) throw new Error(`No demo refund ${refundId}.`);
      ageRefund(refund);
      refund.status = 'failed';
      refund.failureMessage = 'The card was closed.';
      emit('refund.failed', 'refund', { chargeRef: refund.chargeRef, refundRef: refund.id });
    },
    async deliveryFor(eventId, webhookSecret, at = Date.now()) {
      const event = events.find((one) => one.id === eventId);
      if (event === undefined) throw new Error(`No demo event ${eventId}.`);
      const rawBody = JSON.stringify(deliveryBody(event));
      return { rawBody, headers: { [DEMO_SIGNATURE_HEADER]: await signDemoWebhook(rawBody, webhookSecret, at) } };
    },
    events() {
      return events.map((one) => ({
        id: one.id,
        type: one.type,
        kind: one.kind,
        subscriptionRef: one.subscriptionRef,
        signupRef: one.signupRef,
        periodRef: one.periodRef,
      }));
    },
    signupForMembership(membershipId) {
      const signup = [...signups.values()].reverse().find((one) => one.membershipId === membershipId);
      if (signup === undefined) return null;
      ageSignup(signup);
      const price = prices.get(signup.priceRef)!;
      const amount = unitTotal(price, signup.quantity);
      const exponent = isoExponent(price.currency) ?? 2;
      const fee = signup.joiningFee;
      // A trial takes the joining fee alone today, a later start nothing (a wallet takes the fee); otherwise the first period is taken now, with the fee added.
      const feeNow = signup.firstChargeFor === 'trial' || style === 'wallet' ? fee : null;
      const dueToday = signup.firstChargeAt !== null ? (feeNow ?? majorOf(0n, price.currency)) : fee === null ? amount : (addAmounts(amount, fee, exponent) ?? amount);
      return {
        id: signup.id,
        status: signup.status,
        name: price.name === '' ? null : price.name,
        amount,
        currency: price.currency,
        interval: price.interval,
        intervalCount: price.intervalCount,
        firstChargeAt: signup.firstChargeAt,
        firstChargeFor: signup.firstChargeFor,
        joiningFee: fee,
        dueToday,
        stepPending: signup.stepPending,
        back: signup.successUrl,
      };
    },
    manageSession(sessionId) {
      const session = portalSessions.get(sessionId);
      const customer = session === undefined ? undefined : customers.get(session.customerRef);
      if (session === undefined || customer === undefined) return null;
      const mine = [...subscriptions.values()].filter((one) => one.customerRef === session.customerRef);
      for (const one of mine) age(one);
      const running = mine.filter((one) => one.status !== 'ended').at(-1) ?? mine.at(-1) ?? null;
      return { membershipId: customer.membershipId, subscriptionRef: running?.id ?? null, card: running?.card ?? null, back: session.returnUrl };
    },
  };
}

/**
 * The webhook body of one event. It also carries the payment half's fields
 * (`kind`, `checkoutRef`, `paymentRef`, `refundRef`), because a real provider
 * sends both halves' events to the one webhook: the payment half reads a
 * period event as `other`, and a refund or dispute as being about the charge.
 */
function deliveryBody(event: DemoEvent): Record<string, unknown> {
  return {
    id: event.id,
    type: event.type,
    kind: event.kind === 'refund' || event.kind === 'dispute' ? event.kind : 'other',
    checkoutRef: null,
    paymentRef: event.chargeRef,
    refundRef: event.refundRef,
    subscriptionKind: event.kind,
    signupRef: event.signupRef,
    subscriptionRef: event.subscriptionRef,
    membershipId: event.membershipId,
    periodRef: event.periodRef,
    chargeRef: event.chargeRef,
    declined: event.declined,
    ...(event.dispute === undefined ? {} : { dispute: event.dispute }),
    occurredAt: event.occurredAt,
    livemode: false,
  };
}

// ─── The transport ──────────────────────────────────────────────────────────

const ERROR_CODES = new Set([
  'AMOUNT_UNREPRESENTABLE',
  'CREDENTIALS_REFUSED',
  'NOT_FOUND',
  'REFUND_REFUSED',
  'ALREADY_COMPLETED',
  'INVALID_REQUEST',
  'NOT_SUPPORTED',
  'PRICE_IMMUTABLE',
  'SUBSCRIPTION_ENDED',
  'TOO_SOON',
]);

async function call(
  context: PaymentProviderContext,
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<Record<string, unknown> | ProviderError> {
  if (context.mode !== 'test') return providerError('MODE_MISMATCH', 'The demo provider works in test mode only.');
  const key = context.credentials['secretKey'] ?? '';
  const headers: Record<string, string> = { authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  if (idempotencyKey !== undefined) headers['idempotency-key'] = idempotencyKey;
  let response: PaymentHttpResponse;
  try {
    response = await context.http(`${DEMO_PAYMENT_ORIGIN}/billing${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    return providerError('UNAVAILABLE', 'The demo provider could not be reached.', true);
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(await response.text()) as Record<string, unknown>;
  } catch {
    return providerError('UNAVAILABLE', 'The demo provider answered with something that is not JSON.', true);
  }
  if (response.status >= 200 && response.status < 300) return parsed;
  const code = String(parsed['error'] ?? '');
  const message = String(parsed['message'] ?? 'The demo provider refused the request.');
  if (ERROR_CODES.has(code)) return providerError(code as ProviderError['code'], message);
  return providerError('UNAVAILABLE', message, response.status >= 500);
}

function isError(value: unknown): value is ProviderError {
  return (value as { ok?: unknown }).ok === false;
}

const nullableString = (value: unknown): string | null => (typeof value === 'string' ? value : null);
const nullableNumber = (value: unknown): number | null => (typeof value === 'number' ? value : null);

function signupOf(body: Record<string, unknown>): SignupState {
  return {
    ok: true,
    signupRef: String(body['id']),
    status: body['status'] as SignupStatus,
    membershipId: nullableString(body['membershipId']),
    subscriptionRef: nullableString(body['subscriptionRef']),
    customerRef: nullableString(body['customerRef']),
    livemode: false,
  };
}

function subscriptionOf(body: Record<string, unknown>): SubscriptionState {
  return {
    ok: true,
    subscriptionRef: String(body['id']),
    status: body['status'] as SubscriptionStatus,
    membershipId: nullableString(body['membershipId']),
    customerRef: nullableString(body['customerRef']),
    priceRef: String(body['priceRef']),
    quantity: Number(body['quantity']),
    unitAmount: nullableString(body['unitAmount']),
    currency: String(body['currency']),
    currentPeriodStart: nullableNumber(body['currentPeriodStart']),
    currentPeriodEnd: nullableNumber(body['currentPeriodEnd']),
    firstChargeAt: nullableNumber(body['firstChargeAt']),
    cancelAtPeriodEnd: body['cancelAtPeriodEnd'] === true,
    cancelAt: nullableNumber(body['cancelAt']),
    pausedBy: (body['pausedBy'] as SubscriptionPauser | null) ?? null,
    failedAttempts: Number(body['failedAttempts']),
    discounted: body['discounted'] === true,
    foreign: body['foreign'] === true,
    delayedMethod: body['delayedMethod'] === true,
    pendingChange: (body['pendingChange'] as PendingChange | null) ?? null,
    endedAt: nullableNumber(body['endedAt']),
    livemode: false,
  };
}

function refundOf(body: Record<string, unknown>): RefundState {
  return {
    ok: true,
    ref: String(body['id']),
    paymentRef: String(body['paymentRef']),
    status: body['status'] as RefundStatus,
    amount: String(body['amount']),
    currency: String(body['currency']),
    failureMessage: nullableString(body['failureMessage']),
  };
}

function eventOf(body: Record<string, unknown>): SubscriptionEvent {
  const dispute = body['dispute'] as PaymentDispute | undefined;
  return {
    ok: true,
    eventId: String(body['id']),
    type: String(body['type']),
    kind: (body['subscriptionKind'] ?? body['kind']) as SubscriptionEventKind,
    signupRef: nullableString(body['signupRef']),
    subscriptionRef: nullableString(body['subscriptionRef']),
    membershipId: nullableString(body['membershipId']),
    periodRef: nullableString(body['periodRef']),
    chargeRef: nullableString(body['chargeRef']),
    refundRef: nullableString(body['refundRef']),
    declined: body['declined'] === true,
    ...(dispute === undefined ? {} : { dispute }),
    livemode: body['livemode'] === true,
    occurredAt: Number(body['occurredAt']),
  };
}

/** Compares two strings in time that does not depend on where they differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function checkAmount(amount: string, currency: string): ProviderError | null {
  const exponent = isoExponent(currency);
  if (exponent === null) return providerError('CURRENCY_UNSUPPORTED', `The demo provider does not take ${currency}.`);
  if (decimalToMinor(amount, exponent) === null) {
    return providerError('AMOUNT_UNREPRESENTABLE', `${amount} ${currency} cannot be held exactly in ${currency}'s units.`);
  }
  return null;
}

/** The demo's recurring server half: the same factory shape a real provider exports. */
export function createDemoSubscriptionProvider(context: PaymentProviderContext): SubscriptionProvider {
  const subscription = async (path: string, body?: Record<string, unknown>, key?: string) => {
    const answer = await call(context, body === undefined ? 'GET' : 'POST', path, body, key);
    return isError(answer) ? answer : subscriptionOf(answer);
  };
  const ref = (value: string) => encodeURIComponent(value);
  return {
    key: DEMO_PAYMENT_KEY,
    mode: context.mode,
    resumesAtOnce: true,
    async checkCredentials(): Promise<CredentialCheck | ProviderError> {
      const body = await call(context, 'GET', '/account');
      if (isError(body)) return body;
      return { ok: true, accountId: String(body['accountId']), livemode: false, missing: [] };
    },
    async ensureCustomer(input: CustomerInput): Promise<CustomerEnsured | ProviderError> {
      const body = await call(
        context,
        'POST',
        '/customers',
        { membershipId: input.membershipId, email: input.email, locale: input.locale, knownRef: input.knownRef },
        input.idempotencyKey,
      );
      if (isError(body)) return body;
      return { ok: true, customerRef: nullableString(body['id']), livemode: false };
    },
    async ensurePrice(input: PriceInput): Promise<PriceEnsured | ProviderError> {
      const wrong = checkAmount(input.amount, input.currency);
      if (wrong !== null) return wrong;
      const { idempotencyKey, ...terms } = input;
      const body = await call(context, 'POST', '/prices', { ...terms }, idempotencyKey);
      if (isError(body)) return body;
      return { ok: true, productRef: String(body['productRef']), priceRef: String(body['priceRef']), cyclesEnforced: body['cyclesEnforced'] === true, livemode: false };
    },
    async startSignup(input: SignupInput): Promise<SignupStarted | ProviderError> {
      // The demo answers the same sign-up for the same key itself: the one asked for before is not its business.
      const { idempotencyKey, knownRef: _known, ...rest } = input;
      const body = await call(context, 'POST', '/signups', { ...rest }, idempotencyKey);
      if (isError(body)) return body;
      return { ok: true, signupRef: String(body['id']), url: String(body['url']), expiresAt: nullableNumber(body['expiresAt']) };
    },
    async signupStatus(signupRef: string): Promise<SignupState | ProviderError> {
      const body = await call(context, 'GET', `/signups/${ref(signupRef)}`);
      return isError(body) ? body : signupOf(body);
    },
    async endSignup(signupRef: string): Promise<SignupState | ProviderError> {
      const body = await call(context, 'POST', `/signups/${ref(signupRef)}/end`, {});
      return isError(body) ? body : signupOf(body);
    },
    status: (subscriptionRef) => subscription(`/subscriptions/${ref(subscriptionRef)}`),
    async periods(subscriptionRef: string, query: PeriodsQuery): Promise<SubscriptionPeriods | ProviderError> {
      const search = new URLSearchParams();
      if (query.since !== null) search.set('since', String(query.since));
      if (query.cursor !== null) search.set('after', query.cursor);
      const text = search.toString();
      const body = await call(context, 'GET', `/subscriptions/${ref(subscriptionRef)}/periods${text === '' ? '' : `?${text}`}`);
      if (isError(body)) return body;
      return {
        ok: true,
        periods: body['periods'] as SubscriptionPeriod[],
        cursor: nullableString(body['cursor']),
        more: body['more'] === true,
        livemode: false,
      };
    },
    cancel: (subscriptionRef, input) => subscription(`/subscriptions/${ref(subscriptionRef)}/cancel`, { at: input.at }),
    undoCancel: (subscriptionRef) => subscription(`/subscriptions/${ref(subscriptionRef)}/undo-cancel`, {}),
    pause: (subscriptionRef) => subscription(`/subscriptions/${ref(subscriptionRef)}/pause`, {}),
    resume: (subscriptionRef, input) => subscription(`/subscriptions/${ref(subscriptionRef)}/resume`, { at: input.at ?? 'now' }, input.idempotencyKey),
    async changePrice(subscriptionRef: string, input: ChangeInput): Promise<ChangeMade | ProviderError> {
      const { idempotencyKey, ...rest } = input;
      const body = await call(context, 'POST', `/subscriptions/${ref(subscriptionRef)}/change`, { ...rest }, idempotencyKey);
      if (isError(body)) return body;
      return {
        ok: true,
        subscription: subscriptionOf(body['subscription'] as Record<string, unknown>),
        approveUrl: nullableString(body['approveUrl']),
        differenceRef: nullableString(body['differenceRef']),
      };
    },
    async previewChange(subscriptionRef, input): Promise<ChangePreview | ProviderError> {
      const body = await call(context, 'POST', `/subscriptions/${ref(subscriptionRef)}/preview`, { ...input });
      if (isError(body)) return body;
      return { ok: true, amount: String(body['amount']), currency: String(body['currency']), periodEnd: Number(body['periodEnd']) };
    },
    async refund(input: RefundInput): Promise<RefundState | ProviderError> {
      const body = await call(
        context,
        'POST',
        '/refunds',
        { paymentRef: input.paymentRef, amount: input.amount, currency: input.currency, reason: input.reason },
        input.idempotencyKey,
      );
      return isError(body) ? body : refundOf(body);
    },
    async refundStatus(refundRef: string): Promise<RefundState | ProviderError> {
      const body = await call(context, 'GET', `/refunds/${ref(refundRef)}`);
      return isError(body) ? body : refundOf(body);
    },
    async ensurePortal(input: PortalInput): Promise<PortalEnsured | ProviderError> {
      const body = await call(context, 'POST', '/portal', { knownRef: input.knownRef }, input.idempotencyKey);
      if (isError(body)) return body;
      return {
        ok: true,
        configurationRef: nullableString(body['configurationRef']),
        defaultWarnings: body['defaultWarnings'] as PortalWarning[],
      };
    },
    async manageLink(customerRef: string, input: ManageLinkInput): Promise<ManageLink | ProviderError> {
      const body = await call(context, 'POST', '/portal/sessions', {
        customerRef,
        returnUrl: input.returnUrl,
        locale: input.locale,
        configurationRef: input.configurationRef,
      });
      if (isError(body)) return body;
      return { ok: true, url: nullableString(body['url']) };
    },
    async readEvent(delivery: WebhookDelivery): Promise<SubscriptionEvent | ProviderError> {
      if (context.mode !== 'test') return providerError('MODE_MISMATCH', 'The demo provider works in test mode only.');
      const secret = context.credentials['webhookSecret'];
      if (secret === undefined || secret === '') return providerError('SIGNATURE_INVALID', 'No webhook secret is set.');
      const header = delivery.headers[DEMO_SIGNATURE_HEADER] ?? '';
      const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
      if (match === null) return providerError('SIGNATURE_INVALID', 'The signature header is missing or malformed.');
      const t = Number(match[1]);
      if (Math.abs(Date.now() - t * 1000) > DEMO_SIGNATURE_TOLERANCE_MS) return providerError('SIGNATURE_INVALID', 'The signature is too old.');
      const expected = await signDemoWebhook(delivery.rawBody, secret, t * 1000);
      if (!sameText(expected, header)) return providerError('SIGNATURE_INVALID', 'The signature does not match.');
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(delivery.rawBody) as Record<string, unknown>;
      } catch {
        return providerError('INVALID_REQUEST', 'The event is not JSON.');
      }
      // A one-off payment's event reaches this half too: it is about nothing here.
      if (body['subscriptionKind'] === undefined) {
        return {
          ok: true,
          eventId: String(body['id']),
          type: String(body['type']),
          kind: 'other',
          signupRef: null,
          subscriptionRef: null,
          membershipId: null,
          periodRef: null,
          chargeRef: null,
          refundRef: null,
          declined: false,
          livemode: body['livemode'] === true,
          occurredAt: Number(body['occurredAt']),
        };
      }
      return eventOf(body);
    },
    async listMissedEvents(cursor: string | null): Promise<SubscriptionMissedEvents | ProviderError> {
      const query = cursor === null ? '' : `?after=${encodeURIComponent(cursor)}`;
      const body = await call(context, 'GET', `/events${query}`);
      if (isError(body)) return body;
      const events = (body['events'] as Record<string, unknown>[]).map(eventOf);
      return { ok: true, events, cursor: nullableString(body['cursor']), more: body['more'] === true };
    },
  };
}
