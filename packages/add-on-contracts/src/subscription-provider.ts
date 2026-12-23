// SPDX-License-Identifier: MIT
/**
 * `subscription-provider@1` — one payment service's recurring charges.
 *
 * ─── WHAT IT IS FOR ────────────────────────────────────────────────────────
 *
 * A member signs up on the provider's own hosted page and the provider
 * charges them each period: it retries, asks for 3DS, keeps the mandate and
 * lets the member change their card. Adminium holds no money and charges no
 * saved card on its own schedule. It asks this half to make the customer and
 * the price, start and end a sign-up, read a subscription and its paid
 * periods, cancel, pause, change the price, refund a period, open the
 * provider's card page, and read the provider's events.
 *
 * ─── THE SHAPE ─────────────────────────────────────────────────────────────
 *
 * The same as `payment-provider@1`, and from the same bundle: the server half
 * exports a FACTORY, `createSubscriptionProvider({ http, credentials, mode })`,
 * called for every operation with the egress-bound client and the credential
 * decrypted at that moment. The same keys serve both halves.
 *
 * Every answer is DATA, parsed by the engine with
 * {@link SUBSCRIPTION_ANSWER_SCHEMAS} before it believes it. A refusal is a
 * `ProviderError` with the shared codes; the ones this half adds are
 * `NOT_SUPPORTED` (this provider has no such call: PayPal has no cancel at the
 * period's end), `PRICE_IMMUTABLE`, `SUBSCRIPTION_ENDED` and `TOO_SOON`.
 *
 * ─── RULES EVERY PROVIDER FOLLOWS (the conformance suite checks them) ──────
 *
 * - Amounts cross as decimal strings in major units, as in
 *   `payment-provider@1`. A period amount is what the provider TOOK.
 * - To the provider goes only the membership's opaque id (as its client
 *   reference and metadata), the proved email, the locale, and the plan's
 *   name and price. Never a person's name or address.
 * - Every call that may create or move something carries an idempotency key
 *   Adminium mints and stores: the same key gives the same customer, price,
 *   sign-up, change or refund.
 * - Every read says `livemode`. Adminium binds a subscription to a membership
 *   by the sign-up ref and re-checks the client reference, price, quantity,
 *   currency, mode and discount on every read; a mismatch is never current.
 * - A webhook proves only that the provider sent it. `readEvent` returns the
 *   event's identity, never a status to trust: the engine re-reads with
 *   `status()` and `periods()`.
 * - A price is never edited: a new amount is a new price.
 * - No secret, and no hosted page URL, appears in a `providerMessage`.
 * - The provider half never reads or writes a database.
 */

import { z } from 'zod';

import {
  credentialCheckSchema,
  currencyCodeSchema,
  decimalAmountSchema,
  paidWithSchema,
  refundStateSchema,
  type CredentialCheck,
  type PaidWith,
  type PaymentDispute,
  type PaymentMode,
  type PaymentProviderContext,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type RefundedTotal,
  type WebhookDelivery,
} from './payment-provider.js';

export const SUBSCRIPTION_PROVIDER_CONTRACT = 'subscription-provider';
export const SUBSCRIPTION_PROVIDER_VERSION = 1;

/** The name of the factory a server half must export. */
export const SUBSCRIPTION_PROVIDER_FACTORY = 'createSubscriptionProvider';

/**
 * The name of an OPTIONAL export of the server half: the webhook event types
 * this half listens for, in the provider's own spelling, to add to the same
 * webhook the payment half uses. Studio lists them beside the payment half's
 * and checks the webhook carries them.
 */
export const SUBSCRIPTION_WEBHOOK_EVENTS_EXPORT = 'subscriptionWebhookEvents';

/** How long a period lasts, counted in `periodCount` of these. */
export const SUBSCRIPTION_INTERVALS = ['day', 'week', 'month', 'year'] as const;
export type SubscriptionInterval = (typeof SUBSCRIPTION_INTERVALS)[number];

/**
 * How a subscription stands at the provider, in words every provider maps to.
 *
 * - `pending`: the member has not finished signing up (Stripe `incomplete`,
 *   PayPal `APPROVAL_PENDING` or `APPROVED`).
 * - `delayed`: running, with the first charge still ahead (Stripe
 *   `trialing`; PayPal `ACTIVE` with `start_time` ahead and no cycle done).
 * - `active`: paid, nothing failed on the latest period.
 * - `past_due`: the provider reported a failed charge and is retrying.
 * - `lapsed`: the provider gave up retrying; paying the period brings it back
 *   (Stripe `unpaid`, PayPal `SUSPENDED` after failures).
 * - `paused`: no charges are made; `pausedBy` says whose pause it is.
 * - `ended`: no more charges will ever be made (cancelled, expired, a sign-up
 *   that never completed). The engine tells "ends at the period's end" from
 *   "ended now" by date.
 */
export const SUBSCRIPTION_STATUSES = ['pending', 'delayed', 'active', 'past_due', 'lapsed', 'paused', 'ended'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/**
 * Why it is paused: `request`, a pause someone asked for (through `pause()` or
 * in the provider's dashboard: the provider cannot tell the two apart, and the
 * engine knows which pauses it asked for); `rule`, the provider's own rule
 * (Stripe pauses a trial that ends with no card).
 */
export const SUBSCRIPTION_PAUSERS = ['request', 'rule'] as const;
export type SubscriptionPauser = (typeof SUBSCRIPTION_PAUSERS)[number];

/** How a hosted sign-up stands. */
export const SIGNUP_STATUSES = ['open', 'completed', 'expired'] as const;
export type SignupStatus = (typeof SIGNUP_STATUSES)[number];

/**
 * What a charge is: a whole `period`; the `difference` an upgrade charged at
 * once (Stripe `billing_reason: subscription_update`); or a joining `fee`
 * charged on its own at sign-up, before a delayed first period (it pays for no
 * time: its start and end are the moment it was charged). A joining fee
 * charged with the first period rides on that period (`joiningFee`).
 */
export const PERIOD_KINDS = ['period', 'difference', 'fee'] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

/**
 * How a period's charge stands: `open` (made, not yet paid), `processing`
 * (money on its way: a bank debit), `paid`, `failed` (the latest attempt
 * failed; the provider may retry), `void` (will never be paid).
 */
export const PERIOD_STATES = ['open', 'processing', 'paid', 'failed', 'void'] as const;
export type PeriodState = (typeof PERIOD_STATES)[number];

/** What a verified event is about, so the engine knows which record to look up. */
export const SUBSCRIPTION_EVENT_KINDS = ['signup', 'subscription', 'period', 'change', 'refund', 'dispute', 'other'] as const;
export type SubscriptionEventKind = (typeof SUBSCRIPTION_EVENT_KINDS)[number];

/** What the provider's default card page lets a member do beyond the engine's own configuration (Studio warns). */
export const PORTAL_WARNINGS = ['cancel', 'plan_changes', 'login_page'] as const;
export type PortalWarning = (typeof PORTAL_WARNINGS)[number];

/** Why a first charge is delayed: a free trial, or a membership that starts on a later day. */
export const FIRST_CHARGE_REASONS = ['trial', 'start'] as const;
export type FirstChargeReason = (typeof FIRST_CHARGE_REASONS)[number];

/** The smallest notice the provider takes for a delayed first charge: Stripe refuses a `trial_end` within 48 hours. */
export const FIRST_CHARGE_MIN_LEAD_MS = 48 * 60 * 60 * 1000;

/** How many days before a renewal a new price reaches the provider when it says nothing of its own; also the least it may say. */
export const PRICE_CHANGE_LEAD_DAYS = 3;
/** The most it may say: a dearer price is told 30 days ahead, and is never handed over before that. */
export const PRICE_CHANGE_LEAD_DAYS_MAX = 28;

const ref = z.string().min(1).max(255);
const epochMs = z.number().int().nonnegative();
const url = z.string().url().max(2048);

// ─── Customer and price ─────────────────────────────────────────────────────

export interface CustomerInput {
  /** Adminium's membership id: the customer's metadata, never a name. */
  readonly membershipId: string;
  /** The proved address. */
  readonly email: string;
  readonly locale: string | null;
  /** The ref Adminium stored the last time, if any: the provider re-reads it rather than make a second. */
  readonly knownRef: string | null;
  readonly idempotencyKey: string;
}

export interface CustomerEnsured {
  readonly ok: true;
  /** The provider's customer, or null for a provider with no customers of its own (PayPal). */
  readonly customerRef: string | null;
  readonly livemode: boolean;
}

export const customerEnsuredSchema = z
  .object({ ok: z.literal(true), customerRef: ref.nullable(), livemode: z.boolean() })
  .strict();

export interface PriceInput {
  /** Shared by every plan of one member table: PayPal keeps them all under one product, so a plan can be revised to another. */
  readonly productKey: string;
  /** The app's plan, as Adminium keys it. */
  readonly planKey: string;
  /** The plan's name, as the member sees it on the provider's page. */
  readonly name: string;
  /** For ONE unit, per period. */
  readonly amount: string;
  readonly currency: string;
  readonly interval: SubscriptionInterval;
  /** How many intervals one period is (3 months: `month` × 3). */
  readonly intervalCount: number;
  /** A fixed number of periods after which it ends ("3 monthly payments"), or null for no end. */
  readonly maxCycles: number | null;
  readonly idempotencyKey: string;
}

export interface PriceEnsured {
  readonly ok: true;
  readonly productRef: string;
  /** The same input always answers the same price; a different amount, a new one. */
  readonly priceRef: string;
  /**
   * Whether the provider itself ends a subscription on this price after
   * `maxCycles` periods (PayPal's `total_cycles`). False where it cannot
   * (a Stripe price has no cycle count): the engine then sets the end with
   * `cancel(ref, { at })` once the subscription runs. Always true when
   * `maxCycles` is null.
   */
  readonly cyclesEnforced: boolean;
  readonly livemode: boolean;
}

export const priceEnsuredSchema = z
  .object({ ok: z.literal(true), productRef: ref, priceRef: ref, cyclesEnforced: z.boolean(), livemode: z.boolean() })
  .strict();

// ─── Sign-up ────────────────────────────────────────────────────────────────

export interface SignupInput {
  readonly priceRef: string;
  /** A whole number from 1. */
  readonly quantity: number;
  readonly customerRef: string | null;
  readonly customerEmail: string;
  readonly locale: string | null;
  /**
   * When the first charge is taken (epoch ms), for a trial with a card; null
   * charges now. One less than {@link FIRST_CHARGE_MIN_LEAD_MS} ahead is
   * refused `TOO_SOON`: Adminium charges now instead.
   */
  readonly firstChargeAt: number | null;
  /**
   * What `firstChargeAt` is, when it is set; `trial` when left out.
   *
   * - `trial`: a free trial runs until then.
   * - `start`: the membership was bought and begins then: nothing is free, and
   *   nothing is given before it. A provider with a start date of its own
   *   (PayPal `start_time`, GoCardless `start_date`) uses that. One that can
   *   only delay a first charge as a trial (Stripe `trial_end`) does so, and
   *   says the start date on its page where it may add words, never "trial".
   *   A `joiningFee` goes with the first charge; a provider that can take one
   *   only at sign-up takes it then, as a `fee` period.
   *
   * Either way the subscription reads `delayed` until then, with `firstChargeAt`.
   */
  readonly firstChargeFor?: FirstChargeReason;
  /** A one-off amount added to the first charge, in the price's currency, or null. */
  readonly joiningFee: string | null;
  /** Adminium's own URLs, never the member's. */
  readonly successUrl: string;
  readonly cancelUrl: string;
  /** Adminium's membership id: the client reference and metadata. */
  readonly membershipId: string;
  readonly idempotencyKey: string;
  /**
   * The sign-up Adminium stored for this membership the last time it asked
   * with the same key, if any. A provider that cannot answer the same sign-up
   * for the same key (PayPal makes a new subscription on every create, request
   * id or not) re-reads this one and answers it again while it is open and
   * made with the same terms; one that can ignores it.
   */
  readonly knownRef?: string | null;
}

export interface SignupStarted {
  readonly ok: true;
  /** The provider's id for the sign-up (a Checkout session, a PayPal subscription awaiting approval). */
  readonly signupRef: string;
  /** The hosted page. The engine checks its host before sending anyone there, and never logs or stores it. */
  readonly url: string;
  /** When the provider ends it unfinished (epoch ms), if it says. */
  readonly expiresAt: number | null;
}

export const signupStartedSchema = z
  .object({ ok: z.literal(true), signupRef: ref, url, expiresAt: epochMs.nullable() })
  .strict();

/** How a sign-up stands, re-read from the provider. */
export interface SignupState {
  readonly ok: true;
  readonly signupRef: string;
  readonly status: SignupStatus;
  /** The client reference it was made with: Adminium's membership id. */
  readonly membershipId: string | null;
  /** The subscription it made, once completed. */
  readonly subscriptionRef: string | null;
  readonly customerRef: string | null;
  readonly livemode: boolean;
}

export const signupStateSchema = z
  .object({
    ok: z.literal(true),
    signupRef: ref,
    status: z.enum(SIGNUP_STATUSES),
    membershipId: ref.nullable(),
    subscriptionRef: ref.nullable(),
    customerRef: ref.nullable(),
    livemode: z.boolean(),
  })
  .strict()
  .refine((state) => state.status !== 'completed' || state.subscriptionRef !== null, 'a completed sign-up names its subscription');

// ─── The subscription ───────────────────────────────────────────────────────

/**
 * A quantity as the provider reports it. Adminium asks for 1 to 10,000; one
 * set in the provider's dashboard may be anything, and is read, not refused.
 */
const reportedQuantity = z.number().int().min(0).max(1_000_000);

/** A price change waiting on a payment (Stripe's pending update), or on the member's approval (a PayPal revise). */
export interface PendingChange {
  readonly priceRef: string;
  readonly quantity: number;
  /** `payment`: applies once the difference is paid; `approval`: once the member approves on the provider's page. */
  readonly waitsFor: 'payment' | 'approval';
  readonly expiresAt: number | null;
}

/** How a subscription stands, re-read from the provider (never from a webhook body). */
export interface SubscriptionState {
  readonly ok: true;
  readonly subscriptionRef: string;
  readonly status: SubscriptionStatus;
  /** The client reference: Adminium's membership id. */
  readonly membershipId: string | null;
  readonly customerRef: string | null;
  readonly priceRef: string;
  readonly quantity: number;
  /** The price of one unit per period, as the provider will charge it next; null for a price that is not per unit (tiered, metered). */
  readonly unitAmount: string | null;
  readonly currency: string;
  /** The period being served now, from the subscription's own line (never a proration line). Null before it starts. */
  readonly currentPeriodStart: number | null;
  readonly currentPeriodEnd: number | null;
  /** When the delayed first charge is taken, while `delayed`. */
  readonly firstChargeAt: number | null;
  readonly cancelAtPeriodEnd: boolean;
  /** A set end date (Stripe `cancel_at`), from Adminium's `cancel(ref, { at })` or the provider's dashboard. */
  readonly cancelAt: number | null;
  readonly pausedBy: SubscriptionPauser | null;
  /** Failed charges on the latest period (PayPal `failed_payments_count`). */
  readonly failedAttempts: number;
  /** True when any discount or coupon applies: never current until a person looks. */
  readonly discounted: boolean;
  /**
   * True when the subscription is shaped in a way Adminium never makes: more
   * than one item, a price that is not per unit, a quantity it never asked
   * for. Read and flagged for a person, never guessed.
   */
  readonly foreign: boolean;
  /** True when the member pays by a method whose money arrives days later (SEPA, Bacs, US bank debit). */
  readonly delayedMethod: boolean;
  readonly pendingChange: PendingChange | null;
  /** When it ended, once `ended`. */
  readonly endedAt: number | null;
  readonly livemode: boolean;
}

export const pendingChangeSchema = z
  .object({
    priceRef: ref,
    quantity: reportedQuantity,
    waitsFor: z.enum(['payment', 'approval']),
    expiresAt: epochMs.nullable(),
  })
  .strict();

export const subscriptionStateSchema = z
  .object({
    ok: z.literal(true),
    subscriptionRef: ref,
    status: z.enum(SUBSCRIPTION_STATUSES),
    membershipId: ref.nullable(),
    customerRef: ref.nullable(),
    priceRef: ref,
    quantity: reportedQuantity,
    unitAmount: decimalAmountSchema.nullable(),
    currency: currencyCodeSchema,
    currentPeriodStart: epochMs.nullable(),
    currentPeriodEnd: epochMs.nullable(),
    firstChargeAt: epochMs.nullable(),
    cancelAtPeriodEnd: z.boolean(),
    cancelAt: epochMs.nullable(),
    pausedBy: z.enum(SUBSCRIPTION_PAUSERS).nullable(),
    failedAttempts: z.number().int().min(0).max(1000),
    discounted: z.boolean(),
    foreign: z.boolean(),
    delayedMethod: z.boolean(),
    pendingChange: pendingChangeSchema.nullable(),
    endedAt: epochMs.nullable(),
    livemode: z.boolean(),
  })
  .strict()
  .refine((state) => (state.currentPeriodStart === null) === (state.currentPeriodEnd === null), 'a period has both ends')
  .refine(
    (state) => state.currentPeriodStart === null || state.currentPeriodEnd === null || state.currentPeriodEnd > state.currentPeriodStart,
    'a period ends after it starts',
  )
  .refine((state) => (state.status === 'paused') === (state.pausedBy !== null), 'a paused subscription says who paused it')
  .refine((state) => (state.status === 'ended') === (state.endedAt !== null), 'an ended subscription says when');

/** One charged period: an invoice (Stripe) or a sale (PayPal). Zero-amount ones are left out. */
export interface SubscriptionPeriod {
  /** The invoice or sale id: unique per provider and mode. */
  readonly periodRef: string;
  readonly kind: PeriodKind;
  readonly state: PeriodState;
  /** What the provider charged (or will charge, while open), the joining fee included. */
  readonly amount: string;
  readonly currency: string;
  /** The part of `amount` that is a joining fee, or null. */
  readonly joiningFee: string | null;
  /** The service period it pays for, from the subscription's own line. */
  readonly start: number;
  readonly end: number;
  /**
   * The provider's id for the money (a PaymentIntent or a sale), once there is
   * one: refunds and disputes name it. A period marked paid with no money
   * (paid outside the provider, or from a credit balance) has none: the
   * engine records no payment for it and flags it for a person.
   */
  readonly chargeRef: string | null;
  /** How it was paid, once it was. */
  readonly paidWith: PaidWith | null;
  readonly paidAt: number | null;
  readonly failureMessage: string | null;
}

export const subscriptionPeriodSchema = z
  .object({
    periodRef: ref,
    kind: z.enum(PERIOD_KINDS),
    state: z.enum(PERIOD_STATES),
    amount: decimalAmountSchema,
    currency: currencyCodeSchema,
    joiningFee: decimalAmountSchema.nullable(),
    start: epochMs,
    end: epochMs,
    chargeRef: ref.nullable(),
    paidWith: paidWithSchema.nullable(),
    paidAt: epochMs.nullable(),
    failureMessage: z.string().max(2000).nullable(),
  })
  .strict()
  .refine((period) => (period.kind === 'fee' ? period.end === period.start : period.end > period.start), 'a period ends after it starts; a fee pays for no time')
  .refine((period) => period.state !== 'paid' || period.paidAt !== null, 'a paid period says when')
  .refine((period) => !/^0+(\.0+)?$/.test(period.amount), 'a zero-amount period is left out');

/** Which periods to list: those made at or after `since` (epoch ms; null for all), a page at a time. */
export interface PeriodsQuery {
  readonly since: number | null;
  readonly cursor: string | null;
}

export interface SubscriptionPeriods {
  readonly ok: true;
  /** Oldest first, within the window asked for. */
  readonly periods: readonly SubscriptionPeriod[];
  /** Pass back for the next page. Null on the last. */
  readonly cursor: string | null;
  readonly more: boolean;
  readonly livemode: boolean;
}

export const subscriptionPeriodsSchema = z
  .object({
    ok: z.literal(true),
    periods: z.array(subscriptionPeriodSchema).max(100),
    cursor: z.string().max(1024).nullable(),
    more: z.boolean(),
    livemode: z.boolean(),
  })
  .strict();

// ─── Changes ────────────────────────────────────────────────────────────────

export interface CancelInput {
  /**
   * `now`: it ends at once. `period_end`: it ends when the paid period ends.
   * A number (epoch ms): it ends then, for a fixed number of periods the
   * provider does not end by itself (`PriceEnsured.cyclesEnforced`). A
   * provider without the last two answers `NOT_SUPPORTED`.
   */
  readonly at: 'now' | 'period_end' | number;
}

export interface ChangeInput {
  readonly priceRef: string;
  readonly quantity: number;
  /**
   * `renewal`: the new price is charged from the next period, nothing now.
   * `now`: the difference is charged at once and the change applies once it
   * is paid (`pendingChange` until then). A provider without it answers
   * `NOT_SUPPORTED`.
   */
  readonly when: 'renewal' | 'now';
  /** Where the member comes back to after approving on the provider's page (a PayPal revise). */
  readonly returnUrl: string;
  readonly idempotencyKey: string;
}

export interface ChangeMade {
  readonly ok: true;
  readonly subscription: SubscriptionState;
  /** The provider's page where the member must approve the change, or null when none is needed. */
  readonly approveUrl: string | null;
  /** The invoice charging the difference, for `now`. */
  readonly differenceRef: string | null;
}

export const changeMadeSchema = z
  .object({ ok: z.literal(true), subscription: subscriptionStateSchema, approveUrl: url.nullable(), differenceRef: ref.nullable() })
  .strict();

export interface ChangePreview {
  readonly ok: true;
  /** What an at-once change would charge now. */
  readonly amount: string;
  readonly currency: string;
  /** The period end the charge runs to. */
  readonly periodEnd: number;
}

export const changePreviewSchema = z
  .object({ ok: z.literal(true), amount: decimalAmountSchema, currency: currencyCodeSchema, periodEnd: epochMs })
  .strict();

export interface ResumeInput {
  readonly idempotencyKey: string;
  /**
   * `now` (the default): a pause begun ends with a fresh paid period, charged now. A provider that cannot (PayPal: a
   * new sign-up instead) answers `NOT_SUPPORTED`.
   * `renewal`: a pause booked ahead is taken back while the paid period still runs. Billing goes on at the period end
   * it had, and nothing is charged now. Every provider that pauses takes one back; once the paid period has ended it
   * answers `INVALID_REQUEST` (resume `now` instead).
   */
  readonly at?: 'now' | 'renewal';
}

export interface PortalInput {
  /** The configuration Adminium stored the last time, if any: re-checked, and made again only when it is gone or changed. */
  readonly knownRef: string | null;
  readonly idempotencyKey: string;
}

// ─── The card page ──────────────────────────────────────────────────────────

export interface PortalEnsured {
  readonly ok: true;
  /** Adminium's own configuration (card and invoice history only), made or re-checked. Null for a provider with no portal. */
  readonly configurationRef: string | null;
  /** What the provider's DEFAULT configuration allows that Adminium's does not: Studio warns. */
  readonly defaultWarnings: readonly PortalWarning[];
}

export const portalEnsuredSchema = z
  .object({
    ok: z.literal(true),
    configurationRef: ref.nullable(),
    defaultWarnings: z.array(z.enum(PORTAL_WARNINGS)).max(PORTAL_WARNINGS.length),
  })
  .strict();

export interface ManageLinkInput {
  /** Built by the engine on the app's own hosts. */
  readonly returnUrl: string;
  readonly locale: string | null;
  /** The configuration `ensurePortal` answered, named on every session. */
  readonly configurationRef: string | null;
}

export interface ManageLink {
  readonly ok: true;
  /** The provider's card page for this customer only, or null when the provider has none (PayPal: the member's own account). */
  readonly url: string | null;
}

export const manageLinkSchema = z.object({ ok: z.literal(true), url: url.nullable() }).strict();

// ─── Events ─────────────────────────────────────────────────────────────────

/** A webhook's identity, after its signature verified. Never a status to trust. */
export interface SubscriptionEvent {
  readonly ok: true;
  /** Unique per provider and mode, across both halves. */
  readonly eventId: string;
  readonly type: string;
  readonly kind: SubscriptionEventKind;
  readonly signupRef: string | null;
  readonly subscriptionRef: string | null;
  /** The client reference the event carries, when it does. */
  readonly membershipId: string | null;
  readonly periodRef: string | null;
  readonly chargeRef: string | null;
  readonly refundRef: string | null;
  /** A declined card on the hosted page or the first charge: counted toward the card-testing breakers. */
  readonly declined: boolean;
  readonly dispute?: PaymentDispute;
  readonly livemode: boolean;
  readonly occurredAt: number;
}

export const subscriptionEventSchema = z
  .object({
    ok: z.literal(true),
    eventId: ref,
    type: z.string().min(1).max(120),
    kind: z.enum(SUBSCRIPTION_EVENT_KINDS),
    signupRef: ref.nullable(),
    subscriptionRef: ref.nullable(),
    membershipId: ref.nullable(),
    periodRef: ref.nullable(),
    chargeRef: ref.nullable(),
    refundRef: ref.nullable(),
    declined: z.boolean(),
    dispute: z
      .object({
        status: z.enum(['open', 'won', 'lost', 'closed']),
        amount: decimalAmountSchema.nullable(),
        currency: currencyCodeSchema.nullable(),
        openedAt: epochMs.nullable().optional(),
      })
      .strict()
      .optional(),
    livemode: z.boolean(),
    occurredAt: epochMs,
  })
  .strict();

export interface SubscriptionMissedEvents {
  readonly ok: true;
  readonly events: readonly SubscriptionEvent[];
  readonly cursor: string | null;
  readonly more: boolean;
}

export const subscriptionMissedEventsSchema = z
  .object({
    ok: z.literal(true),
    events: z.array(subscriptionEventSchema).max(500),
    cursor: z.string().max(1024).nullable(),
    more: z.boolean(),
  })
  .strict();

// ─── The half ───────────────────────────────────────────────────────────────

/**
 * One payment service's recurring half. Every method may return a
 * `ProviderError` instead of its answer; none throws for an ordinary refusal.
 * An unknown ref is `NOT_FOUND`; a call on an ended subscription that would
 * change it is `SUBSCRIPTION_ENDED`.
 */
export interface SubscriptionProvider {
  /** The add-on's key: the same as its payment half's. */
  readonly key: string;
  readonly mode: PaymentMode;
  /**
   * `false` for a provider that changes what a member pays from the next period only (PayPal): the engine then never
   * offers an upgrade at once to its members. Left out, a change at once is taken.
   */
  readonly changesAtOnce?: boolean;
  /**
   * `true` for a provider whose `resume` brings back a pause that has begun by charging a fresh period then (Stripe).
   * Only its members may pause by themselves, since such a pause ends on a day with nobody there to act. Left out, or
   * `false` (PayPal resumes by a new sign-up; a service whose pause is not one to one with a period), staff alone pause.
   */
  readonly resumesAtOnce?: boolean;
  /**
   * How many whole days before a renewal the provider may already have made its charge, at the price it knew then (a
   * bank debit is made days ahead of the day it is taken). A member's new price is handed over that long before the
   * renewal it starts at. From {@link PRICE_CHANGE_LEAD_DAYS} to {@link PRICE_CHANGE_LEAD_DAYS_MAX}; left out, the
   * first of the two. A charge made ahead is listed by `periods()` as soon as it is made, and keeps its amount.
   */
  readonly priceChangeLeadDays?: number;
  /** Whether the key can do what memberships need; `missing` names each permission in the provider's own words. */
  checkCredentials(): Promise<CredentialCheck | ProviderError>;
  ensureCustomer(input: CustomerInput): Promise<CustomerEnsured | ProviderError>;
  ensurePrice(input: PriceInput): Promise<PriceEnsured | ProviderError>;
  startSignup(input: SignupInput): Promise<SignupStarted | ProviderError>;
  signupStatus(signupRef: string): Promise<SignupState | ProviderError>;
  /**
   * Ends an open sign-up. One that already completed is `ALREADY_COMPLETED`; one that expired answers its state. A
   * provider that cannot end a sign-up nobody approved yet (PayPal refuses every call on an `APPROVAL_PENDING`
   * subscription but a read) answers `NOT_SUPPORTED`: its page then lapses at `expiresAt`, when `signupStatus`
   * reads it expired, and a member who approves it after that is a subscription the engine never bound.
   */
  endSignup(signupRef: string): Promise<SignupState | ProviderError>;
  status(subscriptionRef: string): Promise<SubscriptionState | ProviderError>;
  periods(subscriptionRef: string, query: PeriodsQuery): Promise<SubscriptionPeriods | ProviderError>;
  cancel(subscriptionRef: string, input: CancelInput): Promise<SubscriptionState | ProviderError>;
  undoCancel(subscriptionRef: string): Promise<SubscriptionState | ProviderError>;
  pause(subscriptionRef: string): Promise<SubscriptionState | ProviderError>;
  resume(subscriptionRef: string, input: ResumeInput): Promise<SubscriptionState | ProviderError>;
  changePrice(subscriptionRef: string, input: ChangeInput): Promise<ChangeMade | ProviderError>;
  /** What an at-once change would charge now. A provider that cannot say answers `NOT_SUPPORTED`; the engine sums it. */
  previewChange(subscriptionRef: string, input: { priceRef: string; quantity: number }): Promise<ChangePreview | ProviderError>;
  /** Refunds a period's charge (`SubscriptionPeriod.chargeRef`). */
  refund(input: RefundInput): Promise<RefundState | ProviderError>;
  refundStatus(refundRef: string): Promise<RefundState | ProviderError>;
  /** What it gave back of a charge so far, as `PaymentProvider.refundedOf`. Optional. */
  refundedOf?(chargeRef: string): Promise<RefundedTotal | ProviderError>;
  ensurePortal(input: PortalInput): Promise<PortalEnsured | ProviderError>;
  manageLink(customerRef: string, input: ManageLinkInput): Promise<ManageLink | ProviderError>;
  /** Verifies the delivery's signature and answers its identity. An event about one-off payments only is kind `other`. */
  readEvent(delivery: WebhookDelivery): Promise<SubscriptionEvent | ProviderError>;
  /** This half's own event types, by when they were made, whether or not their delivery failed. */
  listMissedEvents(cursor: string | null): Promise<SubscriptionMissedEvents | ProviderError>;
}

/** The server half's export. Called once per operation. */
export type CreateSubscriptionProvider = (context: PaymentProviderContext) => SubscriptionProvider;

/**
 * The schema each answer must pass, by call. The engine parses every answer
 * with these; a provider whose answer fails is treated as unavailable.
 */
export const SUBSCRIPTION_ANSWER_SCHEMAS = {
  checkCredentials: credentialCheckSchema,
  ensureCustomer: customerEnsuredSchema,
  ensurePrice: priceEnsuredSchema,
  startSignup: signupStartedSchema,
  signupStatus: signupStateSchema,
  endSignup: signupStateSchema,
  status: subscriptionStateSchema,
  periods: subscriptionPeriodsSchema,
  cancel: subscriptionStateSchema,
  undoCancel: subscriptionStateSchema,
  pause: subscriptionStateSchema,
  resume: subscriptionStateSchema,
  changePrice: changeMadeSchema,
  previewChange: changePreviewSchema,
  refund: refundStateSchema,
  refundStatus: refundStateSchema,
  ensurePortal: portalEnsuredSchema,
  manageLink: manageLinkSchema,
  readEvent: subscriptionEventSchema,
  listMissedEvents: subscriptionMissedEventsSchema,
} as const;

export type SubscriptionCall = keyof typeof SUBSCRIPTION_ANSWER_SCHEMAS;

/** Every call of the half, in the order above: the conformance suite and the engine's guard walk it. */
export const SUBSCRIPTION_CALLS = Object.keys(SUBSCRIPTION_ANSWER_SCHEMAS) as readonly SubscriptionCall[];
