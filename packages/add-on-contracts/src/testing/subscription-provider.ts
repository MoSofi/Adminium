// SPDX-License-Identifier: MIT
/**
 * The `subscription-provider@1` conformance suite.
 *
 * Every provider runs it against itself: the demo provider in this package
 * (in both of its styles), and each real one in its own add-on against
 * recorded answers in the API version it pins. A DRIVER plays the member and
 * the provider's back office (paying on the hosted page, billing the next
 * period); a driver that cannot do something leaves it out, and the cases
 * that need it are skipped by name.
 *
 * What it holds a provider to:
 *   - every answer parses with the contract's schema, and a refusal is data;
 *   - an unknown ref is `NOT_FOUND`, never a throw;
 *   - the same idempotency key gives the same customer, price, sign-up and
 *     refund, and the same terms give the same price;
 *   - a delayed first charge under 48 hours is `TOO_SOON`;
 *   - a completed sign-up names its subscription, which carries the
 *     membership id, the price, the quantity and the mode it was made with;
 *   - a paid period says when it was paid, and a refund names its charge;
 *   - what the provider cannot do is `NOT_SUPPORTED`, exactly where its
 *     `capabilities` say, and never a guess;
 *   - nothing changes an ended subscription;
 *   - a forged or altered webhook is refused;
 *   - no credential value appears in any answer.
 */
import { describe, expect, it } from 'vitest';

import { compareAmounts, sameAmount } from '../payment-money.js';
import { isProviderError, providerErrorSchema, type PaymentCredentials, type PaymentMode, type ProviderError, type WebhookDelivery } from '../payment-provider.js';
import {
  FIRST_CHARGE_MIN_LEAD_MS,
  PRICE_CHANGE_LEAD_DAYS,
  PRICE_CHANGE_LEAD_DAYS_MAX,
  SUBSCRIPTION_ANSWER_SCHEMAS,
  SUBSCRIPTION_CALLS,
  type PeriodsQuery,
  type PriceInput,
  type SubscriptionCall,
  type SubscriptionProvider,
} from '../subscription-provider.js';

const EVERY_PERIOD: PeriodsQuery = { since: null, cursor: null };

/** What this provider can do. The suite checks `NOT_SUPPORTED` comes exactly where one is false. */
export interface SubscriptionCapabilities {
  /** Customers of its own (Stripe): false answers a null customer ref. */
  customers: boolean;
  /** Cancel at the period's end or on a date, and its undo. */
  cancelAtPeriodEnd: boolean;
  /** Resume a paused subscription (false: a new sign-up instead). */
  resume: boolean;
  /** A change charged at once, and its preview. */
  changeNow: boolean;
  /** A change at renewal that waits for the member's approval (a PayPal revise). */
  changeNeedsApproval: boolean;
  /** A card page for the customer. */
  portal: boolean;
  /** Ends a sign-up nobody finished (false: the page lapses at its `expiresAt`, and `endSignup` is `NOT_SUPPORTED`). */
  endSignup: boolean;
}

/** The member and the provider's back office, as far as this provider's test tools reach. */
export interface SubscriptionConformanceDriver {
  /** The member pays on the hosted sign-up page. Required for every case past "a sign-up can be made". */
  completeSignup?(signupRef: string, outcome: 'succeeds' | 'fails'): Promise<void>;
  /** The provider bills the next period now, the card answering with `outcome`. */
  renew?(subscriptionRef: string, outcome: 'succeeds' | 'fails'): Promise<void>;
  /** The member approves a change on the provider's page. */
  approveChange?(subscriptionRef: string): Promise<void>;
  /** A genuine signed delivery of the newest event about this subscription or sign-up, or null. */
  latestDelivery?(about: { subscriptionRef: string | null; signupRef: string | null }): Promise<WebhookDelivery | null>;
}

export interface SubscriptionConformanceOptions {
  name: string;
  /** Builds the half for one operation, as the engine does. */
  make: () => SubscriptionProvider;
  credentials: PaymentCredentials;
  mode: PaymentMode;
  capabilities: SubscriptionCapabilities;
  driver: SubscriptionConformanceDriver;
  /** A plan the provider takes; `upgradeAmount` is a dearer price for the same period. */
  plan: Omit<PriceInput, 'idempotencyKey'>;
  upgradeAmount: string;
  /** An amount the plan's currency cannot hold exactly. */
  unrepresentableAmount: string;
  email: string;
  /** https URLs the provider accepts as return addresses. */
  successUrl: string;
  cancelUrl: string;
  /** The clock the provider reads, for the 48-hour rule. Defaults to `Date.now`. */
  now?: () => number;
}

let sequence = 0;
function freshKey(label: string): string {
  sequence += 1;
  return `conformance-${label}-${Date.now().toString(36)}-${sequence}`;
}

function parsesAs(call: SubscriptionCall, answer: unknown): string[] {
  const parsed = isProviderError(answer) ? providerErrorSchema.safeParse(answer) : SUBSCRIPTION_ANSWER_SCHEMAS[call].safeParse(answer);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
}

function ok<T>(answer: T | ProviderError, what: string): T {
  if (isProviderError(answer)) throw new Error(`${what} was refused: ${answer.code} ${answer.providerMessage}`);
  return answer;
}

const codeOf = (answer: unknown): string => (isProviderError(answer) ? answer.code : 'no refusal');

/** Registers the suite's tests for one provider. Call it inside a test file. */
export function subscriptionProviderConformance(options: SubscriptionConformanceOptions): void {
  const { driver, capabilities } = options;
  const now = options.now ?? (() => Date.now());
  const secrets = Object.values(options.credentials).filter((value) => value.length >= 6);
  const live = options.mode === 'live';
  const cannotSign = driver.completeSignup === undefined;

  function leaks(answer: unknown): string[] {
    const text = JSON.stringify(answer);
    return secrets.filter((secret) => text.includes(secret)).map(() => 'a credential value appears in an answer');
  }

  async function price(amount = options.plan.amount): Promise<string> {
    return ok(await options.make().ensurePrice({ ...options.plan, amount, idempotencyKey: freshKey('price') }), 'ensurePrice').priceRef;
  }

  async function customer(membershipId: string): Promise<string | null> {
    const made = await options.make().ensureCustomer({
      membershipId,
      email: options.email,
      locale: 'en-US',
      knownRef: null,
      idempotencyKey: freshKey('customer'),
    });
    return ok(made, 'ensureCustomer').customerRef;
  }

  async function signup(label: string, extra: { firstChargeAt?: number | null; firstChargeFor?: 'trial' | 'start'; quantity?: number } = {}) {
    const membershipId = freshKey(`membership-${label}`);
    const priceRef = await price();
    const customerRef = await customer(membershipId);
    const started = ok(
      await options.make().startSignup({
        priceRef,
        quantity: extra.quantity ?? 1,
        customerRef,
        customerEmail: options.email,
        locale: 'en-US',
        firstChargeAt: extra.firstChargeAt ?? null,
        ...(extra.firstChargeFor === undefined ? {} : { firstChargeFor: extra.firstChargeFor }),
        joiningFee: null,
        successUrl: options.successUrl,
        cancelUrl: options.cancelUrl,
        membershipId,
        idempotencyKey: freshKey(`signup-${label}`),
      }),
      'startSignup',
    );
    return { membershipId, priceRef, customerRef, signupRef: started.signupRef };
  }

  async function member(label: string, extra: { firstChargeAt?: number | null; firstChargeFor?: 'trial' | 'start'; quantity?: number } = {}) {
    const made = await signup(label, extra);
    await driver.completeSignup!(made.signupRef, 'succeeds');
    const state = ok(await options.make().signupStatus(made.signupRef), 'signupStatus');
    if (state.subscriptionRef === null) throw new Error('a completed sign-up named no subscription');
    return { ...made, subscriptionRef: state.subscriptionRef };
  }

  async function paidCharge(subscriptionRef: string) {
    const periods = ok(await options.make().periods(subscriptionRef, EVERY_PERIOD), 'periods').periods;
    const paid = periods.find((one) => one.state === 'paid');
    if (paid === undefined || paid.chargeRef === null) throw new Error('no paid period');
    return paid;
  }

  describe(`subscription-provider@1 conformance — ${options.name} (${options.mode})`, () => {
    it('is a factory product with every call', () => {
      const provider = options.make();
      expect(typeof provider.key).toBe('string');
      expect(provider.mode).toBe(options.mode);
      for (const call of SUBSCRIPTION_CALLS) expect(typeof provider[call], call).toBe('function');
    });

    it('says how long before a renewal it must know a new price in whole days the engine takes, or not at all', () => {
      const said = options.make().priceChangeLeadDays;
      if (said === undefined) return;
      expect(Number.isInteger(said)).toBe(true);
      expect(said).toBeGreaterThanOrEqual(PRICE_CHANGE_LEAD_DAYS);
      expect(said).toBeLessThanOrEqual(PRICE_CHANGE_LEAD_DAYS_MAX);
    });

    it('checks its credentials and names the account', async () => {
      const answer = await options.make().checkCredentials();
      expect(parsesAs('checkCredentials', answer)).toEqual([]);
      expect(ok(answer, 'checkCredentials').livemode).toBe(live);
      expect(leaks(answer)).toEqual([]);
    });

    it('makes a customer once per idempotency key, and re-reads a known one', async () => {
      const input = { membershipId: freshKey('membership'), email: options.email, locale: null, knownRef: null, idempotencyKey: freshKey('customer') };
      const first = await options.make().ensureCustomer(input);
      expect(parsesAs('ensureCustomer', first)).toEqual([]);
      const made = ok(first, 'ensureCustomer');
      expect(made.livemode).toBe(live);
      expect(made.customerRef === null).toBe(!capabilities.customers);
      expect(ok(await options.make().ensureCustomer(input), 'ensureCustomer again').customerRef).toBe(made.customerRef);
      if (made.customerRef !== null) {
        const known = await options.make().ensureCustomer({ ...input, knownRef: made.customerRef, idempotencyKey: freshKey('customer-known') });
        expect(ok(known, 'ensureCustomer known').customerRef).toBe(made.customerRef);
      }
      expect(leaks(first)).toEqual([]);
    });

    it('answers the same price for the same terms, and a new one for a new amount', async () => {
      const first = await options.make().ensurePrice({ ...options.plan, idempotencyKey: freshKey('price') });
      expect(parsesAs('ensurePrice', first)).toEqual([]);
      const made = ok(first, 'ensurePrice');
      const again = ok(await options.make().ensurePrice({ ...options.plan, idempotencyKey: freshKey('price') }), 'ensurePrice again');
      expect(again.priceRef).toBe(made.priceRef);
      const dearer = ok(
        await options.make().ensurePrice({ ...options.plan, amount: options.upgradeAmount, idempotencyKey: freshKey('price') }),
        'ensurePrice dearer',
      );
      expect(dearer.priceRef).not.toBe(made.priceRef);
      expect(dearer.productRef).toBe(made.productRef);
      const wrong = await options.make().ensurePrice({ ...options.plan, amount: options.unrepresentableAmount, idempotencyKey: freshKey('price') });
      expect(codeOf(wrong)).toMatch(/^(AMOUNT_UNREPRESENTABLE|CURRENCY_UNSUPPORTED)$/);
    });

    it('starts a sign-up on an https page, once per idempotency key', async () => {
      const membershipId = freshKey('membership');
      const priceRef = await price();
      const input = {
        priceRef,
        quantity: 1,
        customerRef: await customer(membershipId),
        customerEmail: options.email,
        locale: 'en-US',
        firstChargeAt: null,
        joiningFee: null,
        successUrl: options.successUrl,
        cancelUrl: options.cancelUrl,
        membershipId,
        idempotencyKey: freshKey('signup'),
      };
      const first = await options.make().startSignup(input);
      expect(parsesAs('startSignup', first)).toEqual([]);
      expect(ok(first, 'startSignup').url.startsWith('https://')).toBe(true);
      // Asked again as the engine asks: the same key, and the sign-up it stored the first time.
      const again = await options.make().startSignup({ ...input, knownRef: ok(first, 'startSignup').signupRef });
      expect(ok(again, 'startSignup again').signupRef).toBe(ok(first, 'startSignup').signupRef);
      expect(leaks(first)).toEqual([]);
    });

    it('refuses a delayed first charge under 48 hours as TOO_SOON', async () => {
      const membershipId = freshKey('membership');
      const answer = await options.make().startSignup({
        priceRef: await price(),
        quantity: 1,
        customerRef: await customer(membershipId),
        customerEmail: options.email,
        locale: null,
        firstChargeAt: now() + FIRST_CHARGE_MIN_LEAD_MS - 60 * 60 * 1000,
        joiningFee: null,
        successUrl: options.successUrl,
        cancelUrl: options.cancelUrl,
        membershipId,
        idempotencyKey: freshKey('signup-soon'),
      });
      expect(codeOf(answer)).toBe('TOO_SOON');
    });

    it('reads a new sign-up as open, carrying the membership id, and ends it', async () => {
      const made = await signup('fresh');
      const read = await options.make().signupStatus(made.signupRef);
      expect(parsesAs('signupStatus', read)).toEqual([]);
      const state = ok(read, 'signupStatus');
      expect(state.status).toBe('open');
      expect(state.membershipId).toBe(made.membershipId);
      expect(state.livemode).toBe(live);
      const ended = await options.make().endSignup(made.signupRef);
      expect(parsesAs('endSignup', ended)).toEqual([]);
      if (!capabilities.endSignup) {
        expect(codeOf(ended)).toBe('NOT_SUPPORTED');
        expect(ok(await options.make().signupStatus(made.signupRef), 'signupStatus').status).toBe('open');
        return;
      }
      expect(ok(ended, 'endSignup').status).toBe('expired');
      expect(ok(await options.make().signupStatus(made.signupRef), 'signupStatus').status).toBe('expired');
    });

    it('answers an unknown ref with NOT_FOUND, as data', async () => {
      const provider = options.make();
      for (const [call, answer] of [
        ['signupStatus', await provider.signupStatus('no-such-signup-0000')],
        ['status', await provider.status('no-such-subscription-0000')],
        ['periods', await provider.periods('no-such-subscription-0000', EVERY_PERIOD)],
        ['refundStatus', await provider.refundStatus('no-such-refund-0000')],
      ] as const) {
        expect(codeOf(answer), call).toBe('NOT_FOUND');
        expect(parsesAs(call, answer)).toEqual([]);
      }
    });

    it.skipIf(cannotSign)('binds a completed sign-up to its subscription, as it was made', async () => {
      const made = await member('bind', { quantity: 2 });
      const read = await options.make().status(made.subscriptionRef);
      expect(parsesAs('status', read)).toEqual([]);
      const state = ok(read, 'status');
      expect(state.status).toBe('active');
      expect(state.membershipId).toBe(made.membershipId);
      expect(state.priceRef).toBe(made.priceRef);
      expect(state.quantity).toBe(2);
      expect(state.currency).toBe(options.plan.currency);
      expect(state.unitAmount !== null && sameAmount(state.unitAmount, options.plan.amount)).toBe(true);
      expect(state.foreign).toBe(false);
      expect(state.cancelAt).toBeNull();
      expect(state.livemode).toBe(live);
      expect(state.discounted).toBe(false);
      expect(state.currentPeriodEnd).not.toBeNull();
      expect(leaks(read)).toEqual([]);
      expect(codeOf(await options.make().endSignup(made.signupRef))).toBe('ALREADY_COMPLETED');
    });

    it.skipIf(cannotSign)('lists the paid first period with the charge that paid it', async () => {
      const made = await member('period');
      const answer = await options.make().periods(made.subscriptionRef, EVERY_PERIOD);
      expect(parsesAs('periods', answer)).toEqual([]);
      const periods = ok(answer, 'periods').periods;
      expect(periods).toHaveLength(1);
      expect(periods[0]!.kind).toBe('period');
      expect(periods[0]!.state).toBe('paid');
      expect(periods[0]!.chargeRef).not.toBeNull();
      expect(sameAmount(periods[0]!.amount, options.plan.amount)).toBe(true);
    });

    it.skipIf(cannotSign)('holds a delayed first charge with nothing paid', async () => {
      const at = now() + FIRST_CHARGE_MIN_LEAD_MS + 24 * 60 * 60 * 1000;
      const made = await member('delayed', { firstChargeAt: at });
      const state = ok(await options.make().status(made.subscriptionRef), 'status');
      expect(state.status).toBe('delayed');
      expect(state.firstChargeAt).not.toBeNull();
      const periods = ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods;
      expect(periods.filter((one) => one.state === 'paid')).toEqual([]);
    });

    it.skipIf(cannotSign)('holds the first charge of a membership that starts later the same way: delayed, nothing paid for its time', async () => {
      const at = now() + 15 * 24 * 60 * 60 * 1000;
      const made = await member('later-start', { firstChargeAt: at, firstChargeFor: 'start' });
      const state = ok(await options.make().status(made.subscriptionRef), 'status');
      expect(state.status).toBe('delayed');
      expect(state.firstChargeAt).not.toBeNull();
      const periods = ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods;
      expect(periods.filter((one) => one.state === 'paid' && one.kind === 'period')).toEqual([]);
    });

    it.skipIf(cannotSign)('keeps a sign-up open when the card is declined on its page', async () => {
      const made = await signup('declined');
      await driver.completeSignup!(made.signupRef, 'fails');
      expect(ok(await options.make().signupStatus(made.signupRef), 'signupStatus').status).toBe('open');
    });

    it.skipIf(cannotSign || driver.renew === undefined)('bills the next period, and reads a failure as past due', async () => {
      const made = await member('renew');
      await driver.renew!(made.subscriptionRef, 'succeeds');
      const two = ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods;
      expect(two.filter((one) => one.state === 'paid' && one.kind === 'period')).toHaveLength(2);
      await driver.renew!(made.subscriptionRef, 'fails');
      const state = ok(await options.make().status(made.subscriptionRef), 'status');
      expect(state.status).toBe('past_due');
      expect(state.failedAttempts).toBeGreaterThanOrEqual(1);
      const three = ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods;
      expect(three.at(-1)!.state).toBe('failed');
    });

    it.skipIf(cannotSign)('cancels at the period end exactly where it can', async () => {
      const made = await member('cancel-end');
      const answer = await options.make().cancel(made.subscriptionRef, { at: 'period_end' });
      const undo = await options.make().undoCancel(made.subscriptionRef);
      if (!capabilities.cancelAtPeriodEnd) {
        expect(codeOf(answer)).toBe('NOT_SUPPORTED');
        expect(codeOf(undo)).toBe('NOT_SUPPORTED');
        return;
      }
      expect(parsesAs('cancel', answer)).toEqual([]);
      expect(ok(answer, 'cancel').cancelAtPeriodEnd).toBe(true);
      expect(ok(answer, 'cancel').status).toBe('active');
      expect(ok(undo, 'undoCancel').cancelAtPeriodEnd).toBe(false);
    });

    it.skipIf(cannotSign)('ends on a set date exactly where it can', async () => {
      const made = await member('cancel-date');
      const at = now() + 90 * 24 * 60 * 60 * 1000;
      const answer = await options.make().cancel(made.subscriptionRef, { at });
      if (!capabilities.cancelAtPeriodEnd) {
        expect(codeOf(answer)).toBe('NOT_SUPPORTED');
        return;
      }
      expect(parsesAs('cancel', answer)).toEqual([]);
      expect(ok(answer, 'cancel').cancelAt).toBe(at);
      expect(ok(answer, 'cancel').status).toBe('active');
      expect(ok(await options.make().undoCancel(made.subscriptionRef), 'undoCancel').cancelAt).toBeNull();
    });

    it('says whether it ends a price after a set number of periods itself', async () => {
      const capped = await options.make().ensurePrice({ ...options.plan, maxCycles: 3, idempotencyKey: freshKey('price-capped') });
      expect(parsesAs('ensurePrice', capped)).toEqual([]);
      expect(typeof ok(capped, 'ensurePrice').cyclesEnforced).toBe('boolean');
      const open = ok(await options.make().ensurePrice({ ...options.plan, maxCycles: null, idempotencyKey: freshKey('price-open') }), 'ensurePrice');
      expect(open.cyclesEnforced).toBe(true);
    });

    it.skipIf(cannotSign)('cancels now, and nothing changes an ended subscription', async () => {
      const made = await member('cancel-now');
      const answer = await options.make().cancel(made.subscriptionRef, { at: 'now' });
      expect(parsesAs('cancel', answer)).toEqual([]);
      const state = ok(answer, 'cancel');
      expect(state.status).toBe('ended');
      expect(state.endedAt).not.toBeNull();
      expect(codeOf(await options.make().pause(made.subscriptionRef))).toBe('SUBSCRIPTION_ENDED');
      expect(codeOf(await options.make().cancel(made.subscriptionRef, { at: 'now' }))).toBe('SUBSCRIPTION_ENDED');
      const change = await options.make().changePrice(made.subscriptionRef, {
        priceRef: made.priceRef,
        quantity: 1,
        when: 'renewal',
        returnUrl: options.successUrl,
        idempotencyKey: freshKey('change-ended'),
      });
      expect(codeOf(change)).toBe('SUBSCRIPTION_ENDED');
    });

    it.skipIf(cannotSign)('pauses on request and resumes into a fresh period', async () => {
      const made = await member('pause');
      const paused = await options.make().pause(made.subscriptionRef);
      expect(parsesAs('pause', paused)).toEqual([]);
      expect(ok(paused, 'pause').status).toBe('paused');
      expect(ok(paused, 'pause').pausedBy).toBe('request');
      const resumed = await options.make().resume(made.subscriptionRef, { idempotencyKey: freshKey('resume') });
      if (!capabilities.resume) {
        expect(codeOf(resumed)).toBe('NOT_SUPPORTED');
        return;
      }
      expect(parsesAs('resume', resumed)).toEqual([]);
      expect(ok(resumed, 'resume').status).toBe('active');
    });

    it.skipIf(cannotSign)('takes back a pause booked ahead at the renewal, charging nothing', async () => {
      const made = await member('pause-renewal');
      const before = ok(await options.make().status(made.subscriptionRef), 'status');
      const charged = async () => ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods.length;
      const periods = await charged();
      expect(ok(await options.make().pause(made.subscriptionRef), 'pause').status).toBe('paused');
      const back = await options.make().resume(made.subscriptionRef, { idempotencyKey: freshKey('resume-renewal'), at: 'renewal' });
      expect(parsesAs('resume', back)).toEqual([]);
      expect(ok(back, 'resume')).toMatchObject({ status: 'active', pausedBy: null, currentPeriodEnd: before.currentPeriodEnd });
      expect(await charged()).toBe(periods);
    });

    it.skipIf(cannotSign)('changes the price at the renewal, with the member approving where it must', async () => {
      const made = await member('change-renewal');
      const dearer = await price(options.upgradeAmount);
      const answer = await options.make().changePrice(made.subscriptionRef, {
        priceRef: dearer,
        quantity: 1,
        when: 'renewal',
        returnUrl: options.successUrl,
        idempotencyKey: freshKey('change-renewal'),
      });
      expect(parsesAs('changePrice', answer)).toEqual([]);
      const change = ok(answer, 'changePrice');
      expect(change.differenceRef).toBeNull();
      if (capabilities.changeNeedsApproval) {
        expect(change.approveUrl?.startsWith('https://')).toBe(true);
        expect(change.subscription.pendingChange?.waitsFor).toBe('approval');
        expect(change.subscription.priceRef).toBe(made.priceRef);
        if (driver.approveChange === undefined) return;
        await driver.approveChange(made.subscriptionRef);
      } else {
        expect(change.approveUrl).toBeNull();
      }
      expect(ok(await options.make().status(made.subscriptionRef), 'status').priceRef).toBe(dearer);
    });

    it.skipIf(cannotSign)('charges an at-once change as a difference exactly where it can', async () => {
      const made = await member('change-now');
      const dearer = await price(options.upgradeAmount);
      const preview = await options.make().previewChange(made.subscriptionRef, { priceRef: dearer, quantity: 1 });
      const answer = await options.make().changePrice(made.subscriptionRef, {
        priceRef: dearer,
        quantity: 1,
        when: 'now',
        returnUrl: options.successUrl,
        idempotencyKey: freshKey('change-now'),
      });
      if (!capabilities.changeNow) {
        expect(codeOf(answer)).toBe('NOT_SUPPORTED');
        expect(codeOf(preview)).toBe('NOT_SUPPORTED');
        return;
      }
      expect(parsesAs('previewChange', preview)).toEqual([]);
      expect(parsesAs('changePrice', answer)).toEqual([]);
      const change = ok(answer, 'changePrice');
      expect(change.differenceRef).not.toBeNull();
      const periods = ok(await options.make().periods(made.subscriptionRef, EVERY_PERIOD), 'periods').periods;
      const difference = periods.find((one) => one.periodRef === change.differenceRef);
      expect(difference?.kind).toBe('difference');
      // Charged a moment after the preview, so never more than previewed, and never nothing.
      expect(compareAmounts(difference!.amount, ok(preview, 'previewChange').amount)).not.toBe(1);
      expect(compareAmounts(difference!.amount, '0')).toBe(1);
    });

    it.skipIf(cannotSign)('refunds a period in parts, never past what was taken, once per key', async () => {
      const made = await member('refund');
      const paid = await paidCharge(made.subscriptionRef);
      const part = options.plan.currency === 'JPY' ? '1' : '0.01';
      const input = { paymentRef: paid.chargeRef!, amount: part, currency: paid.currency, reason: 'requested_by_customer' as const, idempotencyKey: freshKey('refund') };
      const first = await options.make().refund(input);
      expect(parsesAs('refund', first)).toEqual([]);
      expect(ok(first, 'refund').paymentRef).toBe(paid.chargeRef);
      expect(ok(await options.make().refund(input), 'refund again').ref).toBe(ok(first, 'refund').ref);
      const read = await options.make().refundStatus(ok(first, 'refund').ref);
      expect(parsesAs('refundStatus', read)).toEqual([]);
      const over = await options.make().refund({ ...input, amount: paid.amount, idempotencyKey: freshKey('refund-over') });
      expect(codeOf(over)).toBe('REFUND_REFUSED');
    });

    it('ensures its card page configuration', async () => {
      const answer = await options.make().ensurePortal({ knownRef: null, idempotencyKey: freshKey('portal') });
      expect(parsesAs('ensurePortal', answer)).toEqual([]);
      const made = ok(answer, 'ensurePortal');
      expect(made.configurationRef === null).toBe(!capabilities.portal);
      if (made.configurationRef !== null) {
        const known = await options.make().ensurePortal({ knownRef: made.configurationRef, idempotencyKey: freshKey('portal-known') });
        expect(ok(known, 'ensurePortal known').configurationRef).toBe(made.configurationRef);
      }
    });

    it.skipIf(cannotSign)('opens the card page for the customer exactly where it has one', async () => {
      const made = await member('portal');
      const portal = ok(await options.make().ensurePortal({ knownRef: null, idempotencyKey: freshKey('portal-link') }), 'ensurePortal');
      const answer = await options.make().manageLink(made.customerRef ?? 'none', {
        returnUrl: options.successUrl,
        locale: 'en-US',
        configurationRef: portal.configurationRef,
      });
      expect(parsesAs('manageLink', answer)).toEqual([]);
      const link = ok(answer, 'manageLink');
      if (capabilities.portal) expect(link.url?.startsWith('https://')).toBe(true);
      else expect(link.url).toBeNull();
      expect(leaks(answer)).toEqual([]);
    });

    it.skipIf(cannotSign || driver.latestDelivery === undefined)('verifies a genuine webhook and refuses a forged or altered one', async () => {
      const made = await member('webhook');
      const delivery = await driver.latestDelivery!({ subscriptionRef: made.subscriptionRef, signupRef: made.signupRef });
      expect(delivery, 'the driver gave no delivery').not.toBeNull();
      const genuine = await options.make().readEvent(delivery!);
      expect(parsesAs('readEvent', genuine)).toEqual([]);
      const event = ok(genuine, 'readEvent');
      expect(event.livemode).toBe(live);
      expect(event.subscriptionRef === made.subscriptionRef || event.signupRef === made.signupRef).toBe(true);
      const altered = await options.make().readEvent({ ...delivery!, rawBody: delivery!.rawBody.replace(made.subscriptionRef, `${made.subscriptionRef}x`) });
      expect(codeOf(altered)).toBe('SIGNATURE_INVALID');
      const unsigned = await options.make().readEvent({ rawBody: delivery!.rawBody, headers: {} });
      expect(codeOf(unsigned)).toBe('SIGNATURE_INVALID');
    });

    it('lists its events in the declared shape, moving its cursor forward', async () => {
      const first = await options.make().listMissedEvents(null);
      expect(parsesAs('listMissedEvents', first)).toEqual([]);
      const page = ok(first, 'listMissedEvents');
      const next = await options.make().listMissedEvents(page.cursor);
      expect(parsesAs('listMissedEvents', next)).toEqual([]);
      const seen = new Set(page.events.map((one) => one.eventId));
      expect(ok(next, 'listMissedEvents again').events.filter((one) => seen.has(one.eventId))).toEqual([]);
    });
  });
}
