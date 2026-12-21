// SPDX-License-Identifier: MIT
/**
 * `subscription-provider@1`: the demo provider against the conformance suite
 * in both of its styles, and what the demo does beyond it — retries and giving
 * up, a delayed first charge, the end of a cancelled period, a fixed number
 * of periods, the joining fee, the difference sum, a change that expires,
 * a bank debit settling late, refunds and disputes as events the payment half
 * also reads, and a transport that keeps every failure as data.
 */
import { describe, expect, it } from 'vitest';

import {
  FIRST_CHARGE_MIN_LEAD_MS,
  SUBSCRIPTION_CALLS,
  addInterval,
  createDemoPaymentProvider,
  createDemoSubscriptionBackend,
  createDemoSubscriptionProvider,
  isProviderError,
  prorateDifference,
  subscriptionEventSchema,
  type DemoSubscriptionBackend,
  type DemoSubscriptionBackendOptions,
  type PaymentHttpClient,
  type ProviderError,
  type SubscriptionPeriod,
  type SubscriptionProvider,
  type SubscriptionState,
} from '../src/index.js';
import { subscriptionProviderConformance, type SubscriptionCapabilities } from '../src/testing/index.js';

const credentials = { secretKey: 'demo_test_subscribe01', webhookSecret: 'demo_whsec_subscribe01' };
const plan = {
  productKey: 'bookings:memberships',
  planKey: 'plan-monthly',
  name: 'Monthly',
  amount: '30.00',
  currency: 'EUR',
  interval: 'month' as const,
  intervalCount: 1,
  maxCycles: null,
};

function driverFor(backend: DemoSubscriptionBackend) {
  return {
    completeSignup: (ref: string, outcome: 'succeeds' | 'fails') => backend.completeSignup(ref, outcome),
    renew: async (ref: string, outcome: 'succeeds' | 'fails') => {
      backend.setCard(ref, outcome);
      await backend.renewNow(ref);
    },
    approveChange: (ref: string) => backend.approveChange(ref),
    latestDelivery: async (about: { subscriptionRef: string | null; signupRef: string | null }) => {
      const event = [...backend.events()].reverse().find((one) => one.subscriptionRef === about.subscriptionRef || one.signupRef === about.signupRef);
      return event === undefined ? null : backend.deliveryFor(event.id, credentials.webhookSecret);
    },
  };
}

const STYLES: { style: 'card' | 'wallet'; capabilities: SubscriptionCapabilities }[] = [
  { style: 'card', capabilities: { customers: true, cancelAtPeriodEnd: true, resume: true, changeNow: true, changeNeedsApproval: false, portal: true, endSignup: true } },
  { style: 'wallet', capabilities: { customers: false, cancelAtPeriodEnd: false, resume: false, changeNow: false, changeNeedsApproval: true, portal: false, endSignup: true } },
];

for (const { style, capabilities } of STYLES) {
  const backend = createDemoSubscriptionBackend({ style });
  subscriptionProviderConformance({
    name: `demo, ${style} style`,
    make: () => createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' }),
    credentials,
    mode: 'test',
    capabilities,
    driver: driverFor(backend),
    plan,
    upgradeAmount: '45.00',
    unrepresentableAmount: '30.005',
    email: 'member@example.test',
    successUrl: 'https://shop.example.test/membership',
    cancelUrl: 'https://shop.example.test/membership?left=1',
  });
}

// ─── Beyond the suite ───────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
let made = 0;

function setup(options: DemoSubscriptionBackendOptions = {}) {
  let at = Date.UTC(2027, 0, 31, 9, 0, 0);
  const backend = createDemoSubscriptionBackend({ now: () => at, ...options });
  const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
  const ok = <T>(answer: T | ProviderError): T => {
    if (isProviderError(answer)) throw new Error(`${answer.code}: ${answer.providerMessage}`);
    return answer;
  };
  async function join(extra: { firstChargeAt?: number | null; firstChargeFor?: 'trial' | 'start'; joiningFee?: string | null; maxCycles?: number | null; amount?: string; quantity?: number } = {}) {
    made += 1;
    const membershipId = `mem_${made}`;
    const price = ok(
      await provider.ensurePrice({ ...plan, amount: extra.amount ?? plan.amount, maxCycles: extra.maxCycles ?? null, idempotencyKey: `price-${made}` }),
    );
    const customer = ok(await provider.ensureCustomer({ membershipId, email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: `cus-${made}` }));
    const signup = ok(
      await provider.startSignup({
        priceRef: price.priceRef,
        quantity: extra.quantity ?? 1,
        customerRef: customer.customerRef,
        customerEmail: 'm@example.test',
        locale: null,
        firstChargeAt: extra.firstChargeAt ?? null,
        ...(extra.firstChargeFor === undefined ? {} : { firstChargeFor: extra.firstChargeFor }),
        joiningFee: extra.joiningFee ?? null,
        successUrl: 'https://shop.example.test/m',
        cancelUrl: 'https://shop.example.test/m',
        membershipId,
        idempotencyKey: `signup-${made}`,
      }),
    );
    return { membershipId, priceRef: price.priceRef, customerRef: customer.customerRef, signupRef: signup.signupRef };
  }
  async function member(extra: Parameters<typeof join>[0] = {}) {
    const joined = await join(extra);
    await backend.completeSignup(joined.signupRef, 'succeeds');
    const subscriptionRef = ok(await provider.signupStatus(joined.signupRef)).subscriptionRef!;
    return { ...joined, subscriptionRef };
  }
  const status = async (ref: string): Promise<SubscriptionState> => ok(await provider.status(ref));
  const periods = async (ref: string): Promise<readonly SubscriptionPeriod[]> => ok(await provider.periods(ref, { since: null, cursor: null })).periods;
  return {
    backend,
    provider,
    ok,
    join,
    member,
    status,
    periods,
    move: (ms: number) => {
      at += ms;
    },
    at: () => at,
  };
}

const code = (answer: unknown) => (answer as ProviderError).code;

describe('the demo bills over its own clock', () => {
  it('renews when the period ends, and dates the next period from the last', async () => {
    const { member, status, periods, move } = setup();
    const { subscriptionRef } = await member();
    const first = await status(subscriptionRef);
    // 31 January + one month is the last day of February.
    expect(new Date(first.currentPeriodEnd!).toISOString()).toBe('2027-02-28T09:00:00.000Z');
    move(29 * DAY);
    const second = await status(subscriptionRef);
    expect(second.currentPeriodStart).toBe(first.currentPeriodEnd);
    expect((await periods(subscriptionRef)).map((one) => one.state)).toEqual(['paid', 'paid']);
  });

  it('retries a failed renewal, then gives up, and comes back when the member pays', async () => {
    const { backend, member, status, periods, move } = setup({ maxFailures: 3 });
    const { subscriptionRef } = await member();
    backend.setCard(subscriptionRef, 'fails');
    await backend.renewNow(subscriptionRef);
    expect((await status(subscriptionRef)).status).toBe('past_due');
    move(DAY);
    expect((await status(subscriptionRef)).failedAttempts).toBe(2);
    move(DAY);
    const lapsed = await status(subscriptionRef);
    expect(lapsed.status).toBe('lapsed');
    expect(lapsed.failedAttempts).toBe(3);
    await backend.payOutstanding(subscriptionRef);
    const back = await status(subscriptionRef);
    expect(back.status).toBe('active');
    expect(back.failedAttempts).toBe(0);
    expect((await periods(subscriptionRef)).at(-1)!.state).toBe('paid');
  });

  it('recovers on a retry that succeeds', async () => {
    const { backend, member, status } = setup();
    const { subscriptionRef } = await member();
    backend.setCard(subscriptionRef, 'fails');
    await backend.renewNow(subscriptionRef);
    backend.setCard(subscriptionRef, 'succeeds');
    await backend.retryNow(subscriptionRef);
    expect((await status(subscriptionRef)).status).toBe('active');
  });

  it('gives up after two failures in the wallet style', async () => {
    const { backend, member, status, move } = setup({ style: 'wallet' });
    const { subscriptionRef } = await member();
    backend.setCard(subscriptionRef, 'fails');
    await backend.renewNow(subscriptionRef);
    move(DAY);
    expect((await status(subscriptionRef)).status).toBe('lapsed');
  });

  it('charges the joining fee at sign-up on its own, and the delayed first period when its day comes', async () => {
    const { member, status, periods, move, at } = setup();
    const firstChargeAt = at() + FIRST_CHARGE_MIN_LEAD_MS + DAY;
    const { subscriptionRef } = await member({ firstChargeAt, joiningFee: '10.00' });
    expect((await status(subscriptionRef)).status).toBe('delayed');
    const [fee] = await periods(subscriptionRef);
    expect(fee).toMatchObject({ kind: 'fee', state: 'paid', amount: '10.00', joiningFee: '10.00' });
    expect(fee!.end).toBe(fee!.start);
    expect(fee!.paidWith?.method).toBe('card');
    move(firstChargeAt - at());
    const state = await status(subscriptionRef);
    expect(state.status).toBe('active');
    expect(state.currentPeriodStart).toBe(firstChargeAt);
    const first = (await periods(subscriptionRef)).at(-1)!;
    expect(first).toMatchObject({ kind: 'period', amount: '30.00', joiningFee: null });
  });

  it('adds the joining fee to the first period when it is charged at once', async () => {
    const { member, periods } = setup();
    const { subscriptionRef } = await member({ joiningFee: '10.00' });
    expect(await periods(subscriptionRef)).toMatchObject([{ kind: 'period', amount: '40.00', joiningFee: '10.00' }]);
  });

  it('reads the periods since a date', async () => {
    const { provider, member, ok, move, periods } = setup();
    const { subscriptionRef } = await member();
    move(31 * DAY);
    const every = await periods(subscriptionRef);
    expect(every).toHaveLength(2);
    const since = every[0]!.start + 1;
    const later = ok(await provider.periods(subscriptionRef, { since, cursor: null })).periods;
    expect(later).toHaveLength(1);
    expect(later[0]!.start).toBeGreaterThanOrEqual(since);
  });

  it('bills a delayed first charge now when asked to move to the renewal', async () => {
    const { backend, member, status, at } = setup();
    const { subscriptionRef } = await member({ firstChargeAt: at() + 5 * DAY });
    const billed = await backend.renewNow(subscriptionRef);
    expect(billed).not.toBeNull();
    expect((await status(subscriptionRef)).currentPeriodStart).toBe(at());
  });

  it('moves to the next renewal a period at a time, end to end, while the clock stays', async () => {
    const { backend, member, status, periods, at, move } = setup();
    const { subscriptionRef } = await member();
    move(10 * DAY);
    const first = await status(subscriptionRef);
    for (let renewal = 0; renewal < 3; renewal += 1) await backend.renewNow(subscriptionRef);
    const every = await periods(subscriptionRef);
    expect(every.map((one) => one.state)).toEqual(['paid', 'paid', 'paid', 'paid']);
    // Each period starts where the last ended: paid-through moves a period on per renewal.
    for (let i = 1; i < every.length; i += 1) expect(every[i]!.start).toBe(every[i - 1]!.end);
    expect(every.map((one) => new Date(one.end).toISOString().slice(0, 10))).toEqual(['2027-02-28', '2027-03-28', '2027-04-28', '2027-05-28']);
    const after = await status(subscriptionRef);
    expect(after.currentPeriodStart).toBe(every[3]!.start);
    expect(after.currentPeriodEnd).toBe(every[3]!.end);
    expect(after.currentPeriodStart).toBeGreaterThan(first.currentPeriodEnd! - 1);
    // Paid now, by the real clock.
    expect(every.slice(1).every((one) => one.paidAt === at())).toBe(true);
    // Real time then bills from the last end, and not before.
    move(every[3]!.end - at() - 1);
    expect(await periods(subscriptionRef)).toHaveLength(4);
    move(1);
    const later = await periods(subscriptionRef);
    expect(later).toHaveLength(5);
    expect(later[4]!.start).toBe(every[3]!.end);
  });

  it('ends a subscription set to end at the period end when moved to the renewal, and bills nothing', async () => {
    const { backend, provider, member, status, periods, ok, at, move } = setup();
    const one = await member();
    ok(await provider.cancel(one.subscriptionRef, { at: 'period_end' }));
    expect(await backend.renewNow(one.subscriptionRef)).toBeNull();
    expect(await status(one.subscriptionRef)).toMatchObject({ status: 'ended', endedAt: at() });
    expect(await periods(one.subscriptionRef)).toHaveLength(1);
    // An end date on or before the period's end is the same.
    const two = await member();
    move(DAY);
    const running = await status(two.subscriptionRef);
    ok(await provider.cancel(two.subscriptionRef, { at: running.currentPeriodEnd! }));
    expect(await backend.renewNow(two.subscriptionRef)).toBeNull();
    expect((await status(two.subscriptionRef)).status).toBe('ended');
  });

  it('bills the next period end to end after a failed renewal is moved on', async () => {
    const { backend, member, periods } = setup();
    const { subscriptionRef } = await member();
    backend.setCard(subscriptionRef, 'fails');
    await backend.renewNow(subscriptionRef);
    backend.setCard(subscriptionRef, 'succeeds');
    await backend.renewNow(subscriptionRef);
    const every = await periods(subscriptionRef);
    expect(every.map((one) => one.state)).toEqual(['paid', 'failed', 'paid']);
    expect(every[1]!.start).toBe(every[0]!.end);
    expect(every[2]!.start).toBe(every[1]!.end);
  });

  it('ends a cancelled subscription when its paid period ends, not before', async () => {
    const { provider, member, status, ok, move } = setup();
    const { subscriptionRef } = await member();
    const cancelled = ok(await provider.cancel(subscriptionRef, { at: 'period_end' }));
    move(27 * DAY);
    expect((await status(subscriptionRef)).status).toBe('active');
    move(2 * DAY);
    const ended = await status(subscriptionRef);
    expect(ended.status).toBe('ended');
    expect(ended.endedAt).toBe(cancelled.currentPeriodEnd);
  });

  it('ends a wallet price after its fixed number of periods by itself', async () => {
    const { provider, ok, member, status, periods, move } = setup({ style: 'wallet' });
    const { subscriptionRef } = await member({ maxCycles: 2 });
    move(29 * DAY);
    expect((await status(subscriptionRef)).status).toBe('active');
    move(31 * DAY);
    expect((await status(subscriptionRef)).status).toBe('ended');
    expect(await periods(subscriptionRef)).toHaveLength(2);
    expect(ok(await provider.ensurePrice({ ...plan, maxCycles: 2, idempotencyKey: 'wallet-capped' })).cyclesEnforced).toBe(true);
  });

  it('leaves a card price uncounted, so the end is a set date', async () => {
    const { provider, ok, member, status, move, at } = setup();
    expect(ok(await provider.ensurePrice({ ...plan, maxCycles: 2, idempotencyKey: 'card-capped' })).cyclesEnforced).toBe(false);
    const { subscriptionRef } = await member({ maxCycles: 2 });
    move(60 * DAY);
    expect((await status(subscriptionRef)).status).toBe('active');
    const end = at() + 10 * DAY;
    expect(ok(await provider.cancel(subscriptionRef, { at: end })).cancelAt).toBe(end);
    move(10 * DAY);
    const ended = await status(subscriptionRef);
    expect(ended.status).toBe('ended');
    expect(ended.endedAt).toBe(end);
  });

  it('refuses an end date in the past, and a cancel that is none of the three', async () => {
    const { provider, member, at } = setup();
    const { subscriptionRef } = await member();
    expect(code(await provider.cancel(subscriptionRef, { at: at() - 1 }))).toBe('INVALID_REQUEST');
    expect(code(await provider.cancel(subscriptionRef, { at: 'later' as never }))).toBe('INVALID_REQUEST');
  });

  it('settles a bank debit late, keeping the subscription active meanwhile', async () => {
    const { backend, join, provider, ok, status, periods } = setup();
    const joined = await join();
    await backend.completeSignup(joined.signupRef, 'settles-late');
    const subscriptionRef = ok(await provider.signupStatus(joined.signupRef)).subscriptionRef!;
    expect((await status(subscriptionRef)).status).toBe('active');
    const [waiting] = await periods(subscriptionRef);
    expect(waiting!.state).toBe('processing');
    await backend.settleNow(waiting!.periodRef);
    expect((await periods(subscriptionRef))[0]!.state).toBe('paid');
  });

  it('expires an unfinished sign-up after its lifetime', async () => {
    const { join, provider, ok, move } = setup();
    const { signupRef } = await join();
    move(DAY);
    expect(ok(await provider.signupStatus(signupRef)).status).toBe('expired');
  });

  it('finishes a sign-up whose card needed a step', async () => {
    const { backend, join, provider, ok } = setup();
    const { signupRef } = await join();
    await backend.completeSignup(signupRef, 'needs-a-step');
    expect(ok(await provider.signupStatus(signupRef)).status).toBe('open');
    await backend.finishStep(signupRef);
    expect(ok(await provider.signupStatus(signupRef)).status).toBe('completed');
    await expect(backend.finishStep(signupRef)).rejects.toThrow(/needs no step/);
  });
});

describe('the demo pauses, resumes and cancels', () => {
  it('stays paused when the resume charge fails, and resumes once it is paid', async () => {
    const { backend, provider, member, ok } = setup();
    const { subscriptionRef } = await member();
    ok(await provider.pause(subscriptionRef));
    backend.setCard(subscriptionRef, 'fails');
    const tried = ok(await provider.resume(subscriptionRef, { idempotencyKey: 'resume-1' }));
    expect(tried.status).toBe('paused');
    await backend.payOutstanding(subscriptionRef);
    expect(ok(await provider.status(subscriptionRef)).status).toBe('active');
  });

  it('takes back a pause before the paid period ends with nothing charged, and refuses once it has ended', async () => {
    for (const style of ['card', 'wallet'] as const) {
      const { provider, member, ok, status, periods, move, at } = setup({ style });
      const { subscriptionRef } = await member();
      const before = await status(subscriptionRef);
      ok(await provider.pause(subscriptionRef));
      const back = ok(await provider.resume(subscriptionRef, { idempotencyKey: `back-${style}`, at: 'renewal' }));
      expect(back).toMatchObject({ status: 'active', currentPeriodEnd: before.currentPeriodEnd });
      expect(await periods(subscriptionRef)).toHaveLength(1);
      ok(await provider.pause(subscriptionRef));
      move(before.currentPeriodEnd! - at() + 1);
      expect(code(await provider.resume(subscriptionRef, { idempotencyKey: `late-${style}`, at: 'renewal' }))).toBe('INVALID_REQUEST');
    }
  });

  it('gives up on a past-due subscription when asked, and only on one', async () => {
    const { backend, member, status } = setup();
    const { subscriptionRef } = await member();
    await expect(backend.giveUp(subscriptionRef)).rejects.toThrow(/is active/);
    backend.setCard(subscriptionRef, 'fails');
    await backend.renewNow(subscriptionRef);
    expect((await status(subscriptionRef)).status).toBe('past_due');
    await backend.giveUp(subscriptionRef);
    expect((await status(subscriptionRef)).status).toBe('lapsed');
    await backend.payOutstanding(subscriptionRef);
    expect((await status(subscriptionRef)).status).toBe('active');
  });

  it('tells its own pause from a requested one', async () => {
    const { backend, member, status } = setup();
    const { subscriptionRef } = await member();
    await backend.pauseAtProvider(subscriptionRef);
    expect((await status(subscriptionRef)).pausedBy).toBe('rule');
  });

  it('cancels from the member’s own account: at the period end on cards, at once on the wallet', async () => {
    const card = setup();
    const one = await card.member();
    await card.backend.cancelAtProvider(one.subscriptionRef);
    expect((await card.status(one.subscriptionRef)).cancelAtPeriodEnd).toBe(true);
    const wallet = setup({ style: 'wallet' });
    const two = await wallet.member();
    await wallet.backend.cancelAtProvider(two.subscriptionRef);
    expect((await wallet.status(two.subscriptionRef)).status).toBe('ended');
  });

  it('makes the sign-up the subscription on the wallet style, pending until approved', async () => {
    const { join, provider, ok } = setup({ style: 'wallet' });
    const { signupRef } = await join();
    expect(ok(await provider.status(signupRef)).status).toBe('pending');
    ok(await provider.endSignup(signupRef));
    expect(ok(await provider.status(signupRef)).status).toBe('ended');
  });
});

describe('the demo changes prices', () => {
  it('sums the difference over the seconds left, rounded down', () => {
    const start = Date.UTC(2027, 0, 1);
    const end = Date.UTC(2027, 0, 31);
    const at = start + 10 * DAY;
    expect(
      prorateDifference({ oldUnit: '30.00', oldQuantity: 1, newUnit: '45.00', newQuantity: 1, currency: 'EUR', periodStart: start, periodEnd: end, at }),
    ).toBe('10.00');
    // 15.00 × 1/3 of a period is 5.00; 10.00 × 1/3 is 3.333… and rounds down to 3.33.
    expect(
      prorateDifference({ oldUnit: '30.00', oldQuantity: 1, newUnit: '40.00', newQuantity: 1, currency: 'EUR', periodStart: start, periodEnd: start + 3 * DAY, at: start + 2 * DAY }),
    ).toBe('3.33');
    expect(
      prorateDifference({ oldUnit: '30.00', oldQuantity: 2, newUnit: '20.00', newQuantity: 2, currency: 'EUR', periodStart: start, periodEnd: end, at }),
    ).toBe('0.00');
    expect(prorateDifference({ oldUnit: '3000', oldQuantity: 1, newUnit: '4500', newQuantity: 1, currency: 'JPY', periodStart: start, periodEnd: end, at })).toBe('1000');
  });

  it('applies an at-once change only once its difference is paid, and lets a failed one expire', async () => {
    const { backend, provider, member, ok, status, periods, move } = setup();
    const { subscriptionRef, priceRef } = await member();
    const dearer = ok(await provider.ensurePrice({ ...plan, amount: '45.00', idempotencyKey: 'dearer' })).priceRef;
    backend.setCard(subscriptionRef, 'fails');
    const change = ok(
      await provider.changePrice(subscriptionRef, { priceRef: dearer, quantity: 1, when: 'now', returnUrl: 'https://shop.example.test/m', idempotencyKey: 'up-1' }),
    );
    expect(change.subscription.priceRef).toBe(priceRef);
    expect(change.subscription.pendingChange?.waitsFor).toBe('payment');
    move(DAY);
    const after = await status(subscriptionRef);
    expect(after.pendingChange).toBeNull();
    expect(after.priceRef).toBe(priceRef);
    expect((await periods(subscriptionRef)).find((one) => one.periodRef === change.differenceRef)!.state).toBe('void');
  });

  it('refuses an at-once change that costs nothing more, or changes the period', async () => {
    const { provider, member, ok } = setup();
    const { subscriptionRef } = await member();
    const cheaper = ok(await provider.ensurePrice({ ...plan, amount: '20.00', idempotencyKey: 'cheaper' })).priceRef;
    const yearly = ok(await provider.ensurePrice({ ...plan, amount: '300.00', interval: 'year', idempotencyKey: 'yearly' })).priceRef;
    const base = { quantity: 1, when: 'now' as const, returnUrl: 'https://shop.example.test/m' };
    expect(code(await provider.changePrice(subscriptionRef, { ...base, priceRef: cheaper, idempotencyKey: 'down' }))).toBe('INVALID_REQUEST');
    expect(code(await provider.changePrice(subscriptionRef, { ...base, priceRef: yearly, idempotencyKey: 'yearly' }))).toBe('INVALID_REQUEST');
  });

  it('keeps the old plan when a wallet member never approves the change', async () => {
    const { provider, member, ok, status, move } = setup({ style: 'wallet' });
    const { subscriptionRef, priceRef } = await member();
    const dearer = ok(await provider.ensurePrice({ ...plan, amount: '45.00', idempotencyKey: 'w-dearer' })).priceRef;
    ok(await provider.changePrice(subscriptionRef, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: 'https://shop.example.test/m', idempotencyKey: 'w-1' }));
    move(DAY);
    const after = await status(subscriptionRef);
    expect(after.pendingChange).toBeNull();
    expect(after.priceRef).toBe(priceRef);
  });

  it('charges the new price from the renewal after a swap on cards', async () => {
    const { provider, member, ok, periods, move } = setup();
    const { subscriptionRef } = await member();
    const dearer = ok(await provider.ensurePrice({ ...plan, amount: '45.00', idempotencyKey: 'c-dearer' })).priceRef;
    ok(await provider.changePrice(subscriptionRef, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: 'https://shop.example.test/m', idempotencyKey: 'c-1' }));
    move(29 * DAY);
    expect((await periods(subscriptionRef)).map((one) => one.amount)).toEqual(['30.00', '45.00']);
  });

  it('refuses an idempotency key used again with another request', async () => {
    const { provider } = setup();
    const first = await provider.ensurePrice({ ...plan, idempotencyKey: 'same-key' });
    expect(isProviderError(first)).toBe(false);
    expect(code(await provider.ensurePrice({ ...plan, amount: '31.00', idempotencyKey: 'same-key' }))).toBe('INVALID_REQUEST');
  });
});

describe('the demo’s events', () => {
  it('sends refunds and disputes of a period’s charge, which the payment half reads as about the charge', async () => {
    const { backend, member, periods } = setup();
    const { subscriptionRef } = await member();
    const [paid] = await periods(subscriptionRef);
    await backend.dispute(paid!.chargeRef!);
    await backend.refundAtProvider(paid!.chargeRef!, '5.00');
    const [dispute, refund] = backend.events().slice(-2);
    expect(dispute!.kind).toBe('dispute');
    expect(refund!.kind).toBe('refund');
    // The period's own ref names its charge too.
    await backend.dispute(paid!.periodRef);
    await backend.refundAtProvider(paid!.periodRef, '1.00');
    const [byPeriod, refundByPeriod] = backend.events().slice(-2);
    const read = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
    expect(await read.readEvent(await backend.deliveryFor(byPeriod!.id, credentials.webhookSecret))).toMatchObject({ kind: 'dispute', chargeRef: paid!.chargeRef, periodRef: paid!.periodRef });
    expect(await read.readEvent(await backend.deliveryFor(refundByPeriod!.id, credentials.webhookSecret))).toMatchObject({ kind: 'refund', chargeRef: paid!.chargeRef });
    await expect(backend.dispute('in_none')).rejects.toThrow(/No demo charge/);
    const payment = createDemoPaymentProvider({ http: backend.http, credentials, mode: 'test' });
    const subscription = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
    const delivery = await backend.deliveryFor(dispute!.id, credentials.webhookSecret);
    const asPayment = await payment.verifyWebhook(delivery);
    expect(asPayment).toMatchObject({ ok: true, kind: 'dispute', paymentRef: paid!.chargeRef });
    const asSubscription = await subscription.readEvent(delivery);
    expect(asSubscription).toMatchObject({ ok: true, kind: 'dispute', chargeRef: paid!.chargeRef, subscriptionRef, dispute: { status: 'open' } });
    const period = await backend.deliveryFor(backend.events().find((one) => one.kind === 'period')!.id, credentials.webhookSecret);
    expect(await payment.verifyWebhook(period)).toMatchObject({ ok: true, kind: 'other' });
  });

  it('marks a declined card on the sign-up page as a decline', async () => {
    const { backend, join, provider } = setup();
    const { signupRef } = await join();
    await backend.completeSignup(signupRef, 'fails');
    const declined = backend.events().at(-1)!;
    const event = await provider.readEvent(await backend.deliveryFor(declined.id, credentials.webhookSecret));
    expect(subscriptionEventSchema.safeParse(event).success).toBe(true);
    expect(event).toMatchObject({ kind: 'signup', signupRef, declined: true });
  });

  it('reads a one-off payment’s event as about nothing here', async () => {
    const { provider } = setup();
    const rawBody = JSON.stringify({ id: 'evt_x', type: 'checkout.succeeded', kind: 'checkout', checkoutRef: 'cs_1', occurredAt: 1, livemode: false });
    const { signDemoWebhook, DEMO_SIGNATURE_HEADER } = await import('../src/index.js');
    const event = await provider.readEvent({ rawBody, headers: { [DEMO_SIGNATURE_HEADER]: await signDemoWebhook(rawBody, credentials.webhookSecret, Date.now()) } });
    expect(event).toMatchObject({ ok: true, kind: 'other', subscriptionRef: null });
  });

  it('lists every event, delivered or not, a page at a time', async () => {
    const { member, provider, ok } = setup();
    for (let i = 0; i < 40; i += 1) await member();
    const first = ok(await provider.listMissedEvents(null));
    expect(first.events).toHaveLength(100);
    expect(first.more).toBe(true);
    const second = ok(await provider.listMissedEvents(first.cursor));
    expect(second.events[0]!.eventId).not.toBe(first.events[0]!.eventId);
  });
});

describe('the demo transport', () => {
  it('refuses live mode before any call is made', async () => {
    let called = 0;
    const http: PaymentHttpClient = async () => {
      called += 1;
      throw new Error('no');
    };
    const provider = createDemoSubscriptionProvider({ http, credentials, mode: 'live' });
    expect(code(await provider.status('sub_1'))).toBe('MODE_MISMATCH');
    expect(code(await provider.readEvent({ rawBody: '{}', headers: {} }))).toBe('MODE_MISMATCH');
    expect(called).toBe(0);
  });

  it('keeps an unreachable service, a body that is not JSON and a server error as data', async () => {
    const thrown = createDemoSubscriptionProvider({ http: async () => Promise.reject(new Error('down')), credentials, mode: 'test' });
    expect(await thrown.status('sub_1')).toMatchObject({ code: 'UNAVAILABLE', retryable: true });
    const garbled = createDemoSubscriptionProvider({
      http: async () => ({ status: 200, headers: { get: () => null }, text: async () => 'not json' }),
      credentials,
      mode: 'test',
    });
    expect(code(await garbled.status('sub_1'))).toBe('UNAVAILABLE');
    const failing = createDemoSubscriptionProvider({
      http: async () => ({ status: 503, headers: { get: () => null }, text: async () => '{"error":"BOOM","message":"down"}' }),
      credentials,
      mode: 'test',
    });
    expect(await failing.status('sub_1')).toMatchObject({ code: 'UNAVAILABLE', retryable: true });
  });

  it('refuses a key that is not a demo test key', async () => {
    const backend = createDemoSubscriptionBackend();
    const provider: SubscriptionProvider = createDemoSubscriptionProvider({ http: backend.http, credentials: { secretKey: 'sk_live_x' }, mode: 'test' });
    expect(code(await provider.checkCredentials())).toBe('CREDENTIALS_REFUSED');
  });

  it('refuses an amount the currency cannot hold, before the call', async () => {
    const { provider } = setup();
    expect(code(await provider.ensurePrice({ ...plan, amount: '30.005', idempotencyKey: 'odd' }))).toBe('AMOUNT_UNREPRESENTABLE');
    expect(code(await provider.ensurePrice({ ...plan, currency: 'EURO', idempotencyKey: 'odd-2' }))).toBe('CURRENCY_UNSUPPORTED');
  });

  it('has every call the contract names', () => {
    const provider = createDemoSubscriptionProvider({ http: createDemoSubscriptionBackend().http, credentials, mode: 'test' });
    for (const call of SUBSCRIPTION_CALLS) expect(typeof provider[call]).toBe('function');
  });
});

describe('period arithmetic', () => {
  it('clamps months to their last day and keeps the time of day', () => {
    expect(new Date(addInterval(Date.UTC(2027, 0, 31, 9), 'month', 1)).toISOString()).toBe('2027-02-28T09:00:00.000Z');
    expect(new Date(addInterval(Date.UTC(2028, 0, 31, 9), 'month', 1)).toISOString()).toBe('2028-02-29T09:00:00.000Z');
    expect(new Date(addInterval(Date.UTC(2027, 10, 30), 'month', 3)).toISOString()).toBe('2028-02-29T00:00:00.000Z');
    expect(new Date(addInterval(Date.UTC(2028, 1, 29), 'year', 1)).toISOString()).toBe('2029-02-28T00:00:00.000Z');
    expect(addInterval(0, 'week', 2)).toBe(14 * DAY);
    expect(addInterval(0, 'day', 3)).toBe(3 * DAY);
  });
});

describe('the demo’s back office and refusals', () => {
  it('settles a refund with time, and fails one afterwards', async () => {
    const { backend, provider, member, periods, ok, move } = setup();
    const { subscriptionRef } = await member();
    const [paid] = await periods(subscriptionRef);
    const refund = ok(await provider.refund({ paymentRef: paid!.chargeRef!, amount: '5.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: 'r-1' }));
    expect(refund.status).toBe('pending');
    move(60_000);
    expect(ok(await provider.refundStatus(refund.ref)).status).toBe('succeeded');
    await backend.failRefund(refund.ref);
    expect(ok(await provider.refundStatus(refund.ref)).status).toBe('failed');
    const second = ok(await provider.refund({ paymentRef: paid!.chargeRef!, amount: '5.00', currency: 'EUR', reason: 'duplicate', idempotencyKey: 'r-2' }));
    await backend.settleNow(second.ref);
    expect(ok(await provider.refundStatus(second.ref)).status).toBe('succeeded');
    expect(code(await provider.refund({ paymentRef: paid!.chargeRef!, amount: '1.00', currency: 'USD', reason: 'duplicate', idempotencyKey: 'r-3' }))).toBe('REFUND_REFUSED');
    await expect(backend.settleNow(second.ref)).rejects.toThrow(/waiting to settle/);
    await expect(backend.failRefund('re_none')).rejects.toThrow(/No demo refund/);
  });

  it('finds the sign-up a membership made, for the hosted page', async () => {
    const { backend, join } = setup();
    const { membershipId, signupRef } = await join({ quantity: 2 });
    expect(backend.signupForMembership(membershipId)).toEqual({
      id: signupRef,
      status: 'open',
      name: 'Monthly',
      amount: '60.00',
      currency: 'EUR',
      interval: 'month',
      intervalCount: 1,
      firstChargeAt: null,
      firstChargeFor: 'trial',
      joiningFee: null,
      dueToday: '60.00',
      stepPending: false,
      back: expect.stringMatching(/^https:\/\//),
    });
    expect(backend.signupForMembership('mem_none')).toBeNull();
  });

  it('tells the hosted page what is charged when: a trial, a joining fee, the plan’s name', async () => {
    const { backend, join, at } = setup();
    const firstChargeAt = at() + 14 * DAY;
    const trial = await join({ firstChargeAt, joiningFee: '10.00' });
    expect(backend.signupForMembership(trial.membershipId)).toMatchObject({ name: 'Monthly', amount: '30.00', firstChargeAt, joiningFee: '10.00', dueToday: '10.00' });
    const plain = await join({ firstChargeAt });
    expect(backend.signupForMembership(plain.membershipId)).toMatchObject({ firstChargeAt, joiningFee: null, dueToday: '0.00' });
    // One that starts then is no trial: its joining fee waits for the first charge too.
    const later = await join({ firstChargeAt, firstChargeFor: 'start', joiningFee: '10.00' });
    expect(backend.signupForMembership(later.membershipId)).toMatchObject({ firstChargeFor: 'start', joiningFee: '10.00', dueToday: '0.00' });
    const now = await join({ joiningFee: '10.00' });
    expect(backend.signupForMembership(now.membershipId)).toMatchObject({ firstChargeAt: null, joiningFee: '10.00', dueToday: '40.00' });
  });

  it('names no plan on the hosted page when the price was sent with no name', async () => {
    const { backend, provider, ok } = setup();
    const price = ok(await provider.ensurePrice({ ...plan, planKey: 'unnamed', name: '', idempotencyKey: 'unnamed' }));
    const customer = ok(await provider.ensureCustomer({ membershipId: 'mem_unnamed', email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: 'cus-unnamed' }));
    ok(
      await provider.startSignup({ priceRef: price.priceRef, quantity: 1, customerRef: customer.customerRef, customerEmail: 'm@example.test', locale: null, firstChargeAt: null, joiningFee: null, successUrl: 'https://shop.example.test/m', cancelUrl: 'https://shop.example.test/m', membershipId: 'mem_unnamed', idempotencyKey: 'signup-unnamed' }),
    );
    expect(backend.signupForMembership('mem_unnamed')!.name).toBeNull();
  });

  it('opens its card page on the server the member comes back to, with the test card on it', async () => {
    const { backend, provider, member, ok } = setup();
    const one = await member();
    const portal = ok(await provider.ensurePortal({ knownRef: null, idempotencyKey: 'portal-manage' }));
    const link = ok(await provider.manageLink(one.customerRef!, { returnUrl: 'https://shop.example.test/membership', locale: null, configurationRef: portal.configurationRef }));
    const match = /^https:\/\/shop\.example\.test\/pay\/demo\/manage\/([^/]+)$/.exec(link.url!);
    expect(match).not.toBeNull();
    const session = decodeURIComponent(match![1]!);
    expect(backend.manageSession(session)).toEqual({ membershipId: one.membershipId, subscriptionRef: one.subscriptionRef, card: 'succeeds', back: 'https://shop.example.test/membership' });
    backend.setCard(one.subscriptionRef, 'fails');
    expect(backend.manageSession(session)!.card).toBe('fails');
    expect(backend.manageSession('bps_none')).toBeNull();
    // No address to come back to: the demo's own origin.
    const away = ok(await provider.manageLink(one.customerRef!, { returnUrl: 'not a url', locale: null, configurationRef: portal.configurationRef }));
    expect(away.url).toMatch(/^https:\/\/demo-payments\.invalid\/portal\//);
  });

  it('refuses a change on a paused subscription, and an at-once change while past due', async () => {
    const { backend, provider, member, ok } = setup();
    const one = await member();
    const dearer = ok(await provider.ensurePrice({ ...plan, amount: '45.00', idempotencyKey: 'p-dearer' })).priceRef;
    ok(await provider.pause(one.subscriptionRef));
    const base = { priceRef: dearer, quantity: 1, returnUrl: 'https://shop.example.test/m' };
    expect(code(await provider.changePrice(one.subscriptionRef, { ...base, when: 'renewal', idempotencyKey: 'p-1' }))).toBe('INVALID_REQUEST');
    expect(await backend.renewNow(one.subscriptionRef)).toBeNull();
    const two = await member();
    backend.setCard(two.subscriptionRef, 'fails');
    await backend.renewNow(two.subscriptionRef);
    expect(code(await provider.changePrice(two.subscriptionRef, { ...base, when: 'now', idempotencyKey: 'p-2' }))).toBe('INVALID_REQUEST');
    expect(code(await provider.changePrice(two.subscriptionRef, { ...base, when: 'later' as 'now', idempotencyKey: 'p-3' }))).toBe('INVALID_REQUEST');
  });

  it('refuses prices it cannot make, and a joining fee the currency cannot hold', async () => {
    const { provider, ok } = setup();
    expect(code(await provider.ensurePrice({ ...plan, interval: 'fortnight' as 'week', idempotencyKey: 'bad-1' }))).toBe('INVALID_REQUEST');
    expect(code(await provider.ensurePrice({ ...plan, intervalCount: 37, idempotencyKey: 'bad-2' }))).toBe('INVALID_REQUEST');
    expect(code(await provider.ensurePrice({ ...plan, maxCycles: 0, idempotencyKey: 'bad-3' }))).toBe('INVALID_REQUEST');
    const price = ok(await provider.ensurePrice({ ...plan, idempotencyKey: 'good' }));
    const customer = ok(await provider.ensureCustomer({ membershipId: 'mem_fee', email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: 'cus-fee' }));
    const answer = await provider.startSignup({
      priceRef: price.priceRef,
      quantity: 1,
      customerRef: customer.customerRef,
      customerEmail: 'm@example.test',
      locale: null,
      firstChargeAt: null,
      joiningFee: '1.005',
      successUrl: 'https://shop.example.test/m',
      cancelUrl: 'https://shop.example.test/m',
      membershipId: 'mem_fee',
      idempotencyKey: 'signup-fee',
    });
    expect(code(answer)).toBe('AMOUNT_UNREPRESENTABLE');
  });

  it('answers an unknown route, a body that is not JSON, and an event that is not JSON', async () => {
    const backend = createDemoSubscriptionBackend();
    const headers = { authorization: `Bearer ${credentials.secretKey}` };
    expect((await backend.http('https://demo-payments.invalid/billing/nowhere', { headers })).status).toBe(404);
    expect((await backend.http('https://demo-payments.invalid/checkouts', { headers })).status).toBe(404);
    expect((await backend.http('https://demo-payments.invalid/billing/subscriptions/sub_x/nowhere', { method: 'POST', headers, body: '{}' })).status).toBe(404);
    expect((await backend.http('https://demo-payments.invalid/billing/prices', { method: 'POST', headers, body: 'not json' })).status).toBe(400);
    const provider = createDemoSubscriptionProvider({ http: backend.http, credentials, mode: 'test' });
    const { signDemoWebhook, DEMO_SIGNATURE_HEADER } = await import('../src/index.js');
    const rawBody = 'not json';
    const event = await provider.readEvent({ rawBody, headers: { [DEMO_SIGNATURE_HEADER]: await signDemoWebhook(rawBody, credentials.webhookSecret, Date.now()) } });
    expect(code(event)).toBe('INVALID_REQUEST');
  });
});
