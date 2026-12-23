// SPDX-License-Identifier: MIT
/**
 * A payment service that collects by bank debit: it makes each debit days
 * before the day it is taken, at the price it knew then, and the money is
 * there days after. A new price reaches only the debits it has not made yet.
 */
import { randomUUID } from 'node:crypto';

import { addInterval, type ChangeInput, type PriceInput, type SubscriptionInterval, type SubscriptionPeriod, type SubscriptionState } from '@adminium/add-on-contracts';

const DAY = 86_400_000;

export interface Debit {
  id: string;
  amount: string;
  start: number;
  end: number;
}

export interface BankDebits {
  /** Laid over the demo service (`WorldOptions.provider`). */
  provider: Record<string, unknown>;
  /** Every debit made so far, oldest first. */
  made(): Debit[];
  /** The prices handed over, with the moment each was. */
  handed: { amount: string; at: number }[];
  /** How often the service was asked how the subscription stands. */
  asked: { status: number };
}

export function bankDebits(options: { clock: () => number; from: number; ahead: number; interval?: SubscriptionInterval; rolled?: (day: number) => number; says?: Record<string, unknown> }): BankDebits {
  const interval = options.interval ?? 'month';
  /** One store holds many tests' prices: each service names its own. */
  const mine = randomUUID().slice(0, 8);
  const prices = new Map<string, string>();
  const debits: Debit[] = [];
  const handed: BankDebits['handed'] = [];
  const asked = { status: 0 };
  let priceRef = '';
  let membershipId = '';
  /** The next day of its rhythm, taken on a working day; the rhythm itself keeps the old day. */
  const next = () => (options.rolled ?? ((day: number) => day))(addInterval(options.from, interval, debits.length));
  const tick = () => {
    while (priceRef !== '' && next() - options.ahead * DAY <= options.clock()) {
      const start = next();
      debits.push({ id: `deb_${mine}_${String(debits.length + 1)}`, amount: prices.get(priceRef)!, start, end: addInterval(start, interval, 1) });
    }
  };
  const state = (): SubscriptionState => {
    tick();
    const now = options.clock();
    const running = debits.filter((one) => one.start <= now).at(-1)!;
    return {
      ok: true, subscriptionRef: `sub_${mine}`, status: 'active', membershipId, customerRef: null, priceRef, quantity: 1, unitAmount: prices.get(priceRef)!, currency: 'EUR',
      currentPeriodStart: running.start, currentPeriodEnd: debits.find((one) => one.start > now)?.start ?? next(), firstChargeAt: null, cancelAtPeriodEnd: false, cancelAt: null, pausedBy: null, failedAttempts: 0,
      discounted: false, foreign: false, delayedMethod: true, pendingChange: null, endedAt: null, livemode: false,
    };
  };
  return {
    handed,
    asked,
    made: () => {
      tick();
      return [...debits];
    },
    provider: {
      ...options.says,
      changesAtOnce: false,
      ensureCustomer: async () => ({ ok: true, customerRef: null, livemode: false }),
      ensurePrice: async (input: PriceInput) => {
        const ref = `price_${mine}_${input.planKey}_${input.amount}`;
        prices.set(ref, input.amount);
        return { ok: true, productRef: 'prod', priceRef: ref, cyclesEnforced: true, livemode: false };
      },
      startSignup: async (input: { priceRef: string; membershipId: string }) => {
        priceRef = input.priceRef;
        membershipId = input.membershipId;
        return { ok: true, signupRef: `sign_${mine}`, url: 'https://studio.example.test/join', expiresAt: null };
      },
      signupStatus: async () => ({ ok: true, signupRef: `sign_${mine}`, status: 'completed', membershipId, subscriptionRef: `sub_${mine}`, customerRef: null, livemode: false }),
      status: async () => {
        asked.status += 1;
        return state();
      },
      periods: async () => {
        tick();
        const now = options.clock();
        const periods = debits.map((one): SubscriptionPeriod => {
          const paid = now >= one.start + 2 * DAY;
          return {
            periodRef: one.id, kind: 'period', state: paid ? 'paid' : now >= one.start ? 'processing' : 'open', amount: one.amount, currency: 'EUR', joiningFee: null, start: one.start, end: one.end,
            chargeRef: paid ? `pay_${one.id}` : null, paidWith: null, paidAt: paid ? one.start : null, failureMessage: null,
          };
        });
        return { ok: true, periods, cursor: null, more: false, livemode: false };
      },
      changePrice: async (_ref: string, input: ChangeInput) => {
        tick();
        priceRef = input.priceRef;
        handed.push({ amount: prices.get(priceRef)!, at: options.clock() });
        return { ok: true, subscription: state(), approveUrl: null, differenceRef: null };
      },
    },
  };
}
