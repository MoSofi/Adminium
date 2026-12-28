// SPDX-License-Identifier: MIT
/**
 * Twelve cases of a business's books, each worked out by hand first and held
 * here to the cent: both sides of every entry, and the entry after it.
 */
import { describe, expect, it } from 'vitest';

import { bookDay, type BookedFigures, type CountedState, type DayBooked, type DayRules, type FamilyState } from '../src/books/takings/day.js';
import { drawerFigures, type Family, type FigureRules, type OrderFigures, type OrderPart, type PaymentFigures, type RefundFigures } from '../src/books/takings/figures.js';

const split = (as: string, net: number, tax: number, rate = 19_000, place: string | null = null): OrderPart => ({ as, mode: 'split', net, tax, rate, place });
const inside = (as: string, gross: number): OrderPart => ({ as, mode: 'inside', net: gross, tax: 0, rate: 0, place: null });
const cards = (sum: number): OrderPart => ({ as: 'cards', mode: 'cards', net: sum, tax: 0, rate: 0, place: null });
const plain = (as: string, sum: number): OrderPart => ({ as, mode: 'none', net: sum, tax: 0, rate: 0, place: null });

let key = 0;
const order = (parts: OrderPart[], over: Partial<OrderFigures> = {}): OrderFigures => {
  const total = parts.reduce((sum, one) => sum + one.net + one.tax, 0);
  return { key: String(++key), label: `#${String(key)}`, is: 'sold', soldDay: '2026-03-02', parts, total, tipNow: null, paid: null, paidLeftIn: true, rest: null, ...over };
};
const payment = (line: string, amount: number, day: string, over: Partial<PaymentFigures> = {}): PaymentFigures => ({ key: String(++key), day, at: Date.parse(day) + key, line, amount, tip: 0, less: 0, undated: 0, minus: false, undone: false, ...over });
const refund = (line: string, amount: number, day: string, over: Partial<RefundFigures> = {}): RefundFigures => ({ key: String(++key), moved: false, payment: null, day, at: Date.parse(day) + key, line, amount, done: true, counted: true, tax: null, only: null, weights: null, turns: null, ...over });

/** Books kept from day to day, as a server keeps them: what one day booked is what the next one starts from. */
function ledger(rules: Partial<FigureRules> & { taxed?: boolean; corrections?: boolean } = {}) {
  const booked: BookedFigures[] = [];
  const figureRules: FigureRules = { cardsTax: rules.cardsTax ?? 'used', rateOf: rules.rateOf ?? (() => 19_000) };
  return {
    booked,
    day(day: string, families: readonly Family[], more: { drawers?: { key: string; over: number }[]; noted?: boolean } = {}): DayBooked {
      const keys = (family: Family) => new Set([family.order.key, ...family.payments.map((one) => one.key), ...family.refunds.map((one) => one.key)]);
      const states = families.map((family): FamilyState => ({ key: family.order.key, family, rules: figureRules, booked: booked.filter((one) => keys(family).has(one.key)), own: [], noted: more.noted ?? true, taxed: rules.taxed ?? false }));
      const drawers = (more.drawers ?? []).map((one): CountedState => ({ row: 'drawer', key: one.key, day, says: drawerFigures(one.over), booked: [], own: [], noted: true }));
      const dayRules: DayRules = { day, startDay: '2026-01-01', corrections: rules.corrections ?? true, closed: false };
      const done = bookDay(states, drawers, dayRules);
      booked.push(...done.parts);
      expect(done.wrong).toEqual([]);
      expect([...done.money.values()].reduce((sum, one) => sum + one, 0)).toBe(done.total);
      return done;
    },
  };
}
const said = (day: DayBooked) => ({ sales: Object.fromEntries(day.lines), money: Object.fromEntries(day.money), both: day.total });

const MON = '2026-03-02';
const TUE = '2026-03-03';
const THU = '2026-03-05';

describe('twelve cases, booked', () => {
  it('1: a till day at one rate', () => {
    // Four tickets: 800.00 of sales in all, a tip of 40.00, a gift card of 50.00 sold, 42.00 paid with one.
    const families: Family[] = [
      { order: order([split('sales', 26050, 4950)]), payments: [payment('cash', 31000, MON)], refunds: [] },
      { order: order([split('sales', 50420, 9580)]), payments: [payment('card', 60000, MON, { tip: 4000 })], refunds: [] },
      { order: order([split('sales', 3530, 670)]), payments: [payment('cards', 4200, MON)], refunds: [] },
      { order: order([cards(5000)]), payments: [payment('card', 5000, MON)], refunds: [] },
    ];
    expect(said(ledger().day(MON, families))).toEqual({ sales: { 'sales.1900': [80000, 15200], tips: [4000, 0], cards: [5000, 0] }, money: { cash: 31000, card: 69000, cards: 4200 }, both: 104200 });
  });

  it('3a: a gift card of 50.00, tax when it is used', () => {
    const books = ledger();
    expect(said(books.day(MON, [{ order: order([cards(5000)]), payments: [payment('cash', 5000, MON)], refunds: [] }]))).toEqual({ sales: { cards: [5000, 0] }, money: { cash: 5000 }, both: 5000 });
    expect(said(books.day(TUE, [{ order: order([split('sales', 5000, 950)], { soldDay: TUE }), payments: [payment('cards', 5000, TUE), payment('cash', 950, TUE)], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [5000, 950] }, money: { cards: 5000, cash: 950 }, both: 5950 });
  });

  it('3b: the same, tax when it is sold', () => {
    const books = ledger({ cardsTax: 'sold' });
    expect(said(books.day(MON, [{ order: order([cards(5000)]), payments: [payment('cash', 5000, MON)], refunds: [] }]))).toEqual({ sales: { cards: [4202, 798] }, money: { cash: 5000 }, both: 5000 });
    expect(said(books.day(TUE, [{ order: order([split('sales', 5000, 950)], { soldDay: TUE }), payments: [payment('cards', 5000, TUE), payment('cash', 950, TUE)], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [5000, 950], cards: [-4202, -798] }, money: { cash: 950 }, both: 950 });
  });

  it('3c, the till\'s side: 100.00 paid with a card that was sold elsewhere', () => {
    expect(said(ledger().day(MON, [{ order: order([split('sales', 8403, 1597)]), payments: [payment('cards', 10000, MON)], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [8403, 1597] }, money: { cards: 10000 }, both: 10000 });
  });

  it('4: an order paid by gift card and cancelled the next day is no sale, and the card has its money again', () => {
    const books = ledger();
    const placed = order([split('sales', 2521, 479)], { is: 'none', soldDay: null });
    const paid = payment('cards', 3000, MON);
    expect(said(books.day(MON, [{ order: placed, payments: [paid], refunds: [] }]))).toEqual({ sales: { open: [3000, 0] }, money: { cards: 3000 }, both: 3000 });
    expect(said(books.day(TUE, [{ order: { ...placed, is: 'kept' }, payments: [{ ...paid, undone: true }], refunds: [] }]))).toEqual({ sales: { open: [-3000, 0] }, money: { cards: -3000 }, both: -3000 });
  });

  it('5: a tip that grows the next day', () => {
    const books = ledger();
    const meal = { order: order([split('sales', 3866, 734)], { tipNow: 400 }), payments: [payment('card', 4600, MON, { tip: 400 })], refunds: [] };
    expect(said(books.day(MON, [meal]))).toEqual({ sales: { 'sales.1900': [3866, 734], tips: [400, 0] }, money: { card: 5000 }, both: 5000 });
    expect(said(books.day(TUE, [{ ...meal, order: { ...meal.order, tipNow: 600 } }]))).toEqual({ sales: { tips: [200, 0] }, money: { card: 200 }, both: 200 });
    expect(said(ledger({ corrections: false }).day(TUE, [meal]))).toEqual({ sales: {}, money: {}, both: 0 });
  });

  it('6: a deposit on Monday, taxed as it comes, and the sale on Thursday', () => {
    const books = ledger({ taxed: true });
    const visit = order([split('sales', 4202, 798)], { is: 'none', soldDay: null });
    const deposit = payment('online', 2000, MON);
    expect(said(books.day(MON, [{ order: visit, payments: [deposit], refunds: [] }]))).toEqual({ sales: { 'open.1900': [1681, 319] }, money: { online: 2000 }, both: 2000 });
    expect(said(books.day(THU, [{ order: { ...visit, is: 'sold', soldDay: THU }, payments: [deposit, payment('cash', 3000, THU)], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [4202, 798], 'open.1900': [-1681, -319] }, money: { cash: 3000 }, both: 3000 });
  });

  it('8a: sold in March, given back in April', () => {
    const books = ledger();
    const sale = { order: order([split('sales', 10000, 1900)], { paid: 11900 }), payments: [payment('cash', 11900, MON)], refunds: [] as RefundFigures[] };
    expect(said(books.day(MON, [sale]))).toEqual({ sales: { 'sales.1900': [10000, 1900] }, money: { cash: 11900 }, both: 11900 });
    expect(said(books.day('2026-04-02', [{ ...sale, refunds: [refund('cash', 11900, '2026-04-02')] }]))).toEqual({ sales: { 'sales.1900': [-10000, -1900] }, money: { cash: -11900 }, both: -11900 });
  });

  it('8b: a coffee and a gift card; only the coffee comes back', () => {
    const books = ledger();
    const sale = { order: order([split('sales', 1000, 190), cards(5000)]), payments: [payment('cash', 6190, MON)], refunds: [] as RefundFigures[] };
    expect(said(books.day(MON, [sale]))).toEqual({ sales: { 'sales.1900': [1000, 190], cards: [5000, 0] }, money: { cash: 6190 }, both: 6190 });
    expect(said(books.day(TUE, [{ ...sale, refunds: [refund('cash', 1190, TUE, { tax: 190, only: ['sales'] })] }]))).toEqual({ sales: { 'sales.1900': [-1000, -190] }, money: { cash: -1190 }, both: -1190 });
  });

  it('8c: tax on top, delivery without: the goods come back, the delivery does not', () => {
    const books = ledger();
    const sale = { order: order([split('sales', 10000, 825, 8_250, 'tx'), plain('delivery', 1000)]), payments: [payment('online:stripe', 11825, MON)], refunds: [] as RefundFigures[] };
    expect(said(books.day(MON, [sale]))).toEqual({ sales: { 'sales.825.tx': [10000, 825], delivery: [1000, 0] }, money: { 'online:stripe': 11825 }, both: 11825 });
    expect(said(books.day(TUE, [{ ...sale, refunds: [refund('online:stripe', 10825, TUE, { weights: { sales: 10825, delivery: 0 } })] }]))).toEqual({ sales: { 'sales.825.tx': [-10000, -825] }, money: { 'online:stripe': -10825 }, both: -10825 });
  });

  it('9: the drawer holds 5.50 less than it should', () => {
    expect(said(ledger().day(MON, [{ order: order([split('sales', 26050, 4950)]), payments: [payment('cash', 31000, MON)], refunds: [] }], { drawers: [{ key: '9', over: -550 }] }))).toEqual({ sales: { 'sales.1900': [26050, 4950], over: [-550, 0] }, money: { cash: 30450 }, both: 30450 });
  });

  it('10: paid at 23:58 and closed at 00:03; and 300 tickets, each with its own cent', () => {
    const books = ledger();
    const ticket = order([split('sales', 1681, 319)], { is: 'none', soldDay: null });
    const paid = payment('card', 2000, MON);
    expect(said(books.day(MON, [{ order: ticket, payments: [paid], refunds: [] }]))).toEqual({ sales: { open: [2000, 0] }, money: { card: 2000 }, both: 2000 });
    expect(said(books.day(TUE, [{ order: { ...ticket, is: 'sold', soldDay: TUE }, payments: [paid], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [1681, 319], open: [-2000, 0] }, money: {}, both: 0 });
    // Tax ticket by ticket: 786.90. From the day's gross sum it would be 786.94.
    const many = Array.from({ length: 300 }, (_, i): Family => {
      const gross = 1642 + (i < 268 ? 1 : 0);
      const tax = i < 90 ? 263 : 262;
      return { order: order([split('sales', gross - tax, tax)]), payments: [payment('cash', gross, MON)], refunds: [] };
    });
    const day = ledger().day(MON, many);
    expect([day.tax, day.lines.get('sales.1900')![1]]).toEqual([78690, 78690]);
  });

  it('11: paid online, picked up, a third refunded the next day; nothing stays open', () => {
    const books = ledger();
    const meal = order([split('sales', 2521, 479)], { rest: { amount: 0, line: 'cash', day: MON }, paidLeftIn: false, paid: 3000 });
    const paid = payment('online:stripe', 3000, MON);
    expect(said(books.day(MON, [{ order: meal, payments: [paid], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [2521, 479] }, money: { 'online:stripe': 3000 }, both: 3000 });
    expect(said(books.day(TUE, [{ order: { ...meal, paid: 2000 }, payments: [paid], refunds: [refund('online:stripe', 1000, TUE)] }]))).toEqual({ sales: { 'sales.1900': [-840, -160] }, money: { 'online:stripe': -1000 }, both: -1000 });
  });

  it('12: a month of membership paid, then refunded: once, not twice', () => {
    const books = ledger();
    const month = order([inside('memberships', 4000)]);
    const paid = payment('online:stripe', 4000, MON);
    expect(said(books.day(MON, [{ order: month, payments: [paid], refunds: [] }]))).toEqual({ sales: { memberships: [3361, 639] }, money: { 'online:stripe': 4000 }, both: 4000 });
    const back = { order: month, payments: [paid], refunds: [refund('online:stripe', 4000, TUE)] };
    expect(said(books.day(TUE, [back]))).toEqual({ sales: { memberships: [-3361, -639] }, money: { 'online:stripe': -4000 }, both: -4000 });
    expect(said(books.day(THU, [back]))).toEqual({ sales: {}, money: {}, both: 0 });
  });
});
