// SPDX-License-Identifier: MIT
/**
 * What the charges a service lists make of a move to a new price, read one by
 * one: which day is the first it has made no charge for, when the move is
 * over, and when its day moves on. No store.
 */
import type { SubscriptionPeriod, SubscriptionProvider } from '@adminium/add-on-contracts';
import type { MembershipPrice } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { firstUncharged, followMove } from '../src/memberships/price-move.js';
import { DAY_MS } from '../src/memberships/states.js';

const FROM = Date.UTC(2027, 2, 5);
const day = (days: number) => FROM + days * DAY_MS;
const PRICE = { id: 'mpr_new', planKey: '7', amount: '35.00', priceRef: 'price_new' } as MembershipPrice;
const MEMBER = { priceAmount: '30.00', priceMoveFrom: FROM, quantity: 2 };
type Charge = Pick<SubscriptionPeriod, 'kind' | 'state' | 'amount' | 'start' | 'end'>;
const charge = (over: Partial<Charge>): Charge => ({ kind: 'period', state: 'paid', amount: '60.00', start: day(-28), end: day(0), ...over });
const after = (charges: [Charge, boolean][], from: number | null = FROM) => {
  const move = followMove(MEMBER, PRICE);
  for (const [one, paidNow] of charges) move.read(one, paidNow);
  return move.change({ planKey: '7', priceMoveFrom: from });
};
const DONE = { priceAmount: '35.00', priceId: 'mpr_new', priceRef: 'price_new', priceMoveFrom: null };

describe('a moved price, read from the charges', () => {
  it('is over with the first period paid at the new price, also where the read that saw it paid was cut short', () => {
    expect(after([[charge({}), false], [charge({ amount: '70.00', start: day(0), end: day(31) }), true]])).toEqual(DONE);
    expect(after([[charge({ amount: '70.00', start: day(0), end: day(31) }), false]])).toEqual(DONE);
    // Taken a working day or two off the day told.
    expect(after([[charge({ amount: '70.00', start: day(-2), end: day(29) }), false]])).toEqual(DONE);
  });

  it('is not over with one made and not paid, nor with an older period that cost the same', () => {
    expect(after([[charge({ amount: '70.00', state: 'open', start: day(0), end: day(31) }), false]])).toEqual({});
    expect(after([[charge({ amount: '70.00', start: day(-90), end: day(-59) }), false]])).toEqual({});
  });

  it('leaves a later move of its own on, once the first is charged', () => {
    const { priceMoveFrom: _, ...price } = DONE;
    expect(after([[charge({ amount: '70.00', start: day(0), end: day(31) }), true]], day(61))).toEqual(price);
  });

  it('moves its day on for a charge at the old price only, and not for one a few days off', () => {
    expect(after([[charge({ state: 'open', start: day(0), end: day(31) }), false]])).toEqual({ priceMoveFrom: day(31) });
    expect(after([[charge({ start: day(-25), end: day(3) }), false]])).toEqual({});
    expect(after([[charge({ state: 'void', start: day(0), end: day(31) }), false]])).toEqual({});
    expect(after([[charge({ kind: 'difference', start: day(0), end: day(31) }), false]])).toEqual({});
  });

  it('counts a charge made ahead, page by page, and never a stopped one or a joining fee', async () => {
    const service = (pages: Charge[][], end: number | null = day(-7)) =>
      ({
        status: async () => ({ ok: true, currentPeriodEnd: end }),
        periods: async (_ref: string, query: { cursor: string | null }) => {
          const at = Number(query.cursor ?? 0);
          return { ok: true, periods: pages[at] ?? [], cursor: at + 1 < pages.length ? String(at + 1) : null, more: at + 1 < pages.length, livemode: false };
        },
      }) as unknown as SubscriptionProvider;
    const running = charge({ start: day(-14), end: day(-7) });
    const ahead = charge({ state: 'open', start: day(-7), end: day(0) });
    expect(await firstUncharged(service([[running]]), 'sub')).toBe(day(-7));
    expect(await firstUncharged(service([[running], [ahead]]), 'sub')).toBe(day(0));
    expect(await firstUncharged(service([[running, { ...ahead, state: 'void' }]]), 'sub')).toBe(day(-7));
    expect(await firstUncharged(service([[running, { ...ahead, kind: 'fee' }]]), 'sub')).toBe(day(-7));
    expect(await firstUncharged(service([[running]], null), 'sub')).toBeNull();
    const gone = { ok: false, code: 'UNAVAILABLE', providerMessage: 'no', retryable: true };
    expect(await firstUncharged({ ...service([[running]]), periods: async () => gone } as never, 'sub')).toBeNull();
    expect(await firstUncharged({ ...service([[running]]), status: async () => gone } as never, 'sub')).toBeNull();
  });
});
