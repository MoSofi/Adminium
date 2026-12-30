// SPDX-License-Identifier: MIT
/**
 * Twelve cases of a business's books, each worked out by hand first and held
 * here to the cent: both sides of every entry, and the entry after it.
 */
import { describe, expect, it } from 'vitest';

import { bookDay, type BookedFigures, type CountedState, type DayBooked, type DayRules, type FamilyState } from '../src/books/takings/day.js';
import { drawerFigures, eventsOf, filledBy, leftOpen, notEntered, plus, refundsOff, share, wrongWith, type Family, type Figures, type FigureRules, type OrderFigures, type OrderPart, type PaymentFigures, type RefundFigures } from '../src/books/takings/figures.js';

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
const refund = (line: string, amount: number, day: string, over: Partial<RefundFigures> = {}): RefundFigures => ({ key: String(++key), moved: false, payment: null, day, at: Date.parse(day) + key, made: Date.parse(day) + key, line, amount, done: true, counted: true, tax: null, only: null, weights: null, turns: null, ...over });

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

describe('more than one tax rate on an order', () => {
  const food = (net: number, tax: number) => split('sales', net, tax, 7_000);
  const drink = (net: number, tax: number) => split('sales', net, tax);
  /** 21.40 of food and 11.90 of drink. */
  const table = (over: Partial<OrderFigures> = {}) => ({ order: order([food(2000, 140), drink(1000, 190)], over), payments: [payment('card', 3330, MON)], refunds: [] as RefundFigures[] });
  const back = (foods: [number, number], drinks: [number, number]) => ({ back: [{ gross: foods[0] + foods[1], tax: foods[1] }, { gross: drinks[0] + drinks[1], tax: drinks[1] }] });

  it('has a line for each, and none for a rate without sales', () => {
    const sold = { sales: { 'sales.700': [2000, 140], 'sales.1900': [1000, 190] }, money: { card: 3330 }, both: 3330 };
    expect(said(ledger().day(MON, [table()]))).toEqual(sold);
    const third = table();
    expect(said(ledger().day(MON, [{ ...third, order: { ...third.order, parts: [...third.order.parts, split('sales', 0, 0, 0)] } }]))).toEqual(sold);
    // Two columns at one rate are one line.
    expect(said(ledger().day(MON, [{ order: order([drink(1000, 190), drink(500, 95)]), payments: [payment('cash', 1785, MON)], refunds: [] }]))).toEqual({ sales: { 'sales.1900': [1500, 285] }, money: { cash: 1785 }, both: 1785 });
  });

  it('takes what came back from the rate it was sold at', () => {
    const books = ledger();
    const sale = table();
    books.day(MON, [sale]);
    const drinks = refund('card', 595, TUE, back([0, 0], [500, 95]));
    expect(said(books.day(TUE, [{ ...sale, refunds: [drinks] }]))).toEqual({ sales: { 'sales.1900': [-500, -95] }, money: { card: -595 }, both: -595 });
    const rest = refund('card', 2735, THU, back([2000, 140], [500, 95]));
    expect(said(books.day(THU, [{ ...sale, refunds: [drinks, rest] }]))).toEqual({ sales: { 'sales.700': [-2000, -140], 'sales.1900': [-500, -95] }, money: { card: -2735 }, both: -2735 });
  });

  it('shares a refund that is less than what came back, one that says nothing like its order, and gives back no more than a rate had', () => {
    const one = (it: RefundFigures) => {
      const books = ledger();
      const sale = table();
      books.day(MON, [sale]);
      return said(books.day(TUE, [{ ...sale, refunds: [it] }])).sales;
    };
    expect(one(refund('card', 595, TUE, { ...back([0, 0], [1000, 190]), backRow: '7' }))).toEqual({ 'sales.1900': [-500, -95] });
    expect(one(refund('card', 333, TUE, back([0, 0], [0, 0])))).toEqual({ 'sales.700': [-200, -14], 'sales.1900': [-100, -19] });
    expect(one(refund('card', 1400, TUE, back([0, 0], [1176, 224])))).toEqual({ 'sales.700': [-196, -14], 'sales.1900': [-1000, -190] });
  });

  it('keeps the money of a ticket that was no sale at the rates it had, or at the first', () => {
    const kept = (family: ReturnType<typeof table>) => said(ledger().day(MON, [family])).sales;
    expect(kept({ ...table({ is: 'kept', soldDay: null }), payments: [payment('card', 1000, MON)] })).toEqual({ 'sales.700': [601, 42], 'sales.1900': [300, 57] });
    expect(kept({ order: order([food(0, 0), drink(0, 0)], { is: 'kept', soldDay: null, total: 0 }), payments: [payment('card', 1070, MON)], refunds: [] })).toEqual({ 'sales.700': [1000, 70] });
  });

  it('checks the total against all of them', () => {
    expect(wrongWith(table())).toBeNull();
    expect(wrongWith(table({ total: 2140 }))).toBe('order-total');
    expect(wrongWith(table({ total: 3332 }))).toBe('order-total');
  });

  /** What a person is told of its refunds; and `held` where the day waits for them. */
  const off = (family: Family, rules: Partial<FigureRules> = {}) => refundsOff(family, { cardsTax: 'used', rateOf: () => 19_000, ...rules }).map((one) => [one.why, one.off, ...(one.wrong ? ['held'] : [])]);
  const DRINK = back([0, 0], [500, 95]);

  it('holds a refund that hands out more than it names, where nobody can tell at which rate', () => {
    const one = (amount: number, over: Partial<RefundFigures> = DRINK) => off({ ...table(), refunds: [refund('card', amount, TUE, over)] });
    expect([594, 595, 596].map((amount) => one(amount))).toEqual([[], [], []]);
    // 8.95 handed out, 5.95 of it named: 3.00 would stand at a rate that nobody named.
    expect(one(895)).toEqual([['more', 300, 'held']]);
    // Less goes at the rates that are named, and is said.
    expect(one(395)).toEqual([['less', -200]]);
    // It says nothing, or no money went: nothing to hold against each other.
    expect([one(895, back([0, 0], [0, 0])), one(895, {}), one(895, { ...DRINK, done: false })]).toEqual([[], [], []]);
    expect(off({ ...table({ is: 'none', soldDay: null }), refunds: [refund('card', 895, TUE, DRINK)] })).toEqual([]);
    // One that came back again asks nobody anything.
    const back895 = refund('card', 895, TUE, DRINK);
    expect(off({ ...table(), refunds: [back895, refund('card', 895, THU, { turns: back895.key, moved: true })] })).toEqual([]);
    // The check of the order is the order's own, whatever its refunds do.
    const wrong = { ...table(), refunds: [refund('card', 895, TUE, DRINK)] };
    expect([wrongWith(wrong), wrongWith(wrong, refundsOff(wrong, { cardsTax: 'used', rateOf: () => null }))]).toEqual([null, 'refund-total']);
  });

  it('at one rate it has only that one to go to, so it goes, and is said', () => {
    const one = { order: order([drink(1000, 190)]), payments: [payment('card', 1190, MON)], refunds: [refund('card', 895, TUE, { back: [{ gross: 595, tax: 95 }] })] };
    expect(off(one)).toEqual([['more', 300]]);
    const books = ledger();
    books.day(MON, [one]);
    expect(said(books.day(TUE, [one]))).toEqual({ sales: { 'sales.1900': [-752, -143] }, money: { card: -895 }, both: -895 });
  });

  it('lets the tip go back with it, once', () => {
    const tipped = { ...table(), payments: [payment('card', 3630, MON, { tip: 300, amount: 3330 })] };
    const [all, more] = [refund('card', 3630, TUE, back([2000, 140], [1000, 190])), refund('card', 895, TUE, DRINK)];
    expect(off({ ...tipped, refunds: [all] })).toEqual([]);
    expect(off({ ...tipped, refunds: [more] })).toEqual([]);
    expect(off({ ...tipped, refunds: [more, { ...more, key: 'again' }] })).toEqual([['more', 300, 'held']]);
    expect(off({ ...tipped, refunds: [{ ...more, amount: 1000 }] })).toEqual([['more', 105, 'held']]);
    const books = ledger();
    books.day(MON, [tipped]);
    expect(said(books.day(TUE, [{ ...tipped, refunds: [more] }]))).toEqual({ sales: { 'sales.1900': [-500, -95], tips: [-300, 0] }, money: { card: -895 }, both: -895 });
  });

  it('adds up the refunds that pay out what one row says came back, which may be less', () => {
    const paid = (...amounts: number[]) => off({ ...table(), refunds: amounts.map((amount) => refund('card', amount, TUE, { ...back([0, 0], [1000, 190]), backRow: '7' })) });
    expect([paid(600), paid(600, 590), paid(600, 700), paid(1400)]).toEqual([[], [], [['more', 110, 'held']], [['more', 210, 'held']]]);
  });

  it('knows a sum rounded to a coin, and a cent for each rate', () => {
    // 11.88 or 11.92 named, 11.90 handed out in cash.
    const cash = (net: number, line = 'cash', over: Partial<OrderFigures> = {}) => off({ order: order([food(2000, 140), drink(1002, 190)], over), payments: [payment('cash', 3332, MON)], refunds: [refund(line, 1190, TUE, back([0, 0], [net, 190]))] });
    expect([cash(998), cash(1002), cash(1002, 'card'), cash(996, 'card')]).toEqual([[], [], [['less', -2]], [['more', 4, 'held']]]);
    // The order's own rounding explains it too, however it goes back.
    const rounded = { order: order([drink(1002, 190), plain('rounding', -2)]), payments: [payment('card', 1190, MON)] };
    expect(off({ ...rounded, refunds: [refund('card', 1190, TUE, { back: [{ gross: 1192, tax: 190 }, null] })] })).toEqual([]);
    // Whole crowns: up to half of one.
    expect([cash(960), cash(960, 'cash', { cashOff: 50 })]).toEqual([[['more', 40, 'held']], []]);
    const three = { order: order([drink(1000, 190), food(1000, 70), split('sales', 1000, 0, 0)]), payments: [payment('card', 3260, MON)] };
    const each = { back: [{ gross: 332, tax: 53 }, { gross: 333, tax: 22 }, { gross: 333, tax: 0 }] };
    expect([1000, 1001].map((amount) => off({ ...three, refunds: [refund('card', amount, TUE, each)] }))).toEqual([[], []]);
    expect(off({ ...three, refunds: [refund('card', 1002, TUE, each)] })).toEqual([['more', 4, 'held']]);
  });

  it('puts what the row has no sum for to those parts, and says so', () => {
    // Two at 11.90, a delivery of 4.90 and a gift card of 50.00; one of the two comes back with the delivery, or with the card.
    const sale = (extra: OrderPart) => ({ order: order([drink(2000, 380), food(1000, 70), extra]), payments: [payment('card', 3450 + extra.net, MON)] });
    const named = { back: [{ gross: 1190, tax: 190 }, { gross: 0, tax: 0 }, null] };
    const delivery = { ...sale(plain('delivery', 490)), refunds: [refund('card', 1680, TUE, named)] };
    const card = { ...sale(cards(5000)), refunds: [refund('card', 6190, TUE, named)] };
    expect([off(delivery), off(card)]).toEqual([[['unnamed', 490]], [['unnamed', 5000]]]);
    for (const [one, line, sum] of [[delivery, 'delivery', 490], [card, 'cards', 5000]] as const) {
      const books = ledger();
      books.day(MON, [one]);
      expect(said(books.day(TUE, [one])).sales).toEqual({ 'sales.1900': [-1000, -190], [line]: [-sum, 0] });
    }
    // A till that never gives a card's money back: the card explains nothing, so nobody can tell what the rest is.
    expect(off({ ...card, refunds: [refund('card', 6190, TUE, { ...named, only: ['sales'] })] })).toEqual([['more', 5000, 'held']]);
    // More than those had: held.
    expect(off({ ...delivery, refunds: [refund('card', 1980, TUE, named)] })).toEqual([['more', 790, 'held']]);
  });

  it('takes one return that is paid out in two ways as one', () => {
    const all = back([2000, 140], [1000, 190]);
    const paid = (...sums: [string, number][]) => ({ ...table(), refunds: sums.map(([line, amount]) => refund(line, amount, TUE, all)) });
    expect(off(paid(['cash', 2000], ['card', 1330]))).toEqual([]);
    expect(off(paid(['cash', 2000], ['card', 1000]))).toEqual([['less', -330]]);
    const books = ledger();
    const both = paid(['cash', 2000], ['card', 1330]);
    books.day(MON, [both]);
    expect(said(books.day(TUE, [both]))).toEqual({ sales: { 'sales.700': [-2000, -140], 'sales.1900': [-1000, -190] }, money: { cash: -2000, card: -1330 }, both: -3330 });
    // Each names its own share; and the same thing brought back twice is two returns.
    expect(off({ ...table(), refunds: [refund('cash', 2140, TUE, back([2000, 140], [0, 0])), refund('card', 1190, TUE, back([0, 0], [1000, 190]))] })).toEqual([]);
    expect(off({ ...table(), refunds: [refund('card', 595, TUE, DRINK), refund('card', 595, TUE, DRINK)] })).toEqual([]);
  });

  it('never holds a day for a refund of one before', () => {
    const old = { ...table(), refunds: [refund('card', 895, TUE, DRINK)] };
    const rules: FigureRules = { cardsTax: 'used', rateOf: () => 19_000 };
    const booked: BookedFigures[] = [];
    const day = (at: string, family: Family) => {
      const done = bookDay([{ key: family.order.key, family, rules, booked: [...booked], own: [], noted: true, taxed: false }], [], { day: at, startDay: '2026-01-01', corrections: true, closed: false });
      booked.push(...done.parts);
      return [done.wrong.map((one) => one.check), done.parts.length > 0];
    };
    expect([day(MON, old), day(TUE, old), day(THU, { ...old, payments: [...old.payments, payment('card', 100, THU)] })]).toEqual([[[], true], [['refund-total'], true], [[], true]]);
  });

  it('is right for the till, for food ordered online and for bookings as they write it', () => {
    // A till: up to three rates, the third empty, and a gift card that is loaded on the ticket. A discount shared out again puts a cent at another rate.
    const till = { order: order([drink(1000, 190), food(2000, 140), split('sales', 0, 0, 0), cards(5000)]), payments: [payment('cash', 8330, MON)] };
    const rates = (...three: [number, number][]) => ({ back: [...three.map(([net, tax]) => ({ gross: net + tax, tax })), null] });
    expect(off({ ...till, refunds: [refund('cash', 595, TUE, rates([499, 95], [1, 0], [0, 0]))] })).toEqual([]);
    expect(off({ ...till, refunds: [refund('cash', 3330, TUE, rates([1000, 190], [2000, 140], [0, 0]))] })).toEqual([]);
    expect(off({ ...till, refunds: [refund('cash', 8330, TUE, rates([1000, 190], [2000, 140], [0, 0]))] })).toEqual([['unnamed', 5000]]);
    // Online: one part with everything in it, given back by hand and online on one day.
    const meal = { order: order([food(3028, 212)]), payments: [payment('online:stripe', 3240, MON)] };
    const some = (gross: number, tax: number) => ({ back: [{ gross, tax }] });
    expect(off({ ...meal, refunds: [refund('online:stripe', 1070, TUE, some(1070, 70)), refund('cash', 500, TUE, some(500, 33))] })).toEqual([]);
    expect(off({ ...meal, refunds: [refund('online:stripe', 1000, TUE, some(1070, 70))] })).toEqual([['less', -70]]);
    // Bookings: a pack with its tax inside, and a gift card sold with it, which the row has no sum for.
    const pack = { order: order([cards(5000), inside('packs', 9000)]), payments: [payment('card', 14_000, MON)] };
    const packs = { back: [null, { gross: 9000, tax: null }] };
    expect([off({ ...pack, refunds: [refund('card', 9000, TUE, packs)] }), off({ ...pack, refunds: [refund('card', 14_000, TUE, packs)] })]).toEqual([[], [['unnamed', 5000]]]);
  });
});

describe('money given back before the sale', () => {
  const at = (day: string) => Date.parse(day);
  /** Sold on Thursday. `owed`: what went back before is owed again. */
  const sold = (parts: OrderPart[], owed = true): OrderFigures => order(parts, { soldDay: THU, ...(owed ? { owedAgainBefore: at(THU) } : {}) });
  const waits = ({ owedAgainBefore: _none, ...one }: OrderFigures): OrderFigures => ({ ...one, is: 'none', soldDay: null });
  /** What stays open of all that is in the books. */
  const open = (books: ReturnType<typeof ledger>) => books.booked.reduce((sum, one) => sum + (one.aspect.startsWith('open') ? -leftOpen(one.figures) : 0), 0);

  it('is only money where it is owed again: 10.00, 4.00 back, 26.40 at pickup are a sale of 32.40', () => {
    const books = ledger();
    const meal = sold([split('sales', 3028, 212, 7_000)]);
    const [first, back, rest] = [payment('card', 1000, MON), refund('card', 400, TUE), payment('cash', 2640, THU)];
    expect(said(books.day(MON, [{ order: waits(meal), payments: [first], refunds: [] }]))).toEqual({ sales: { open: [1000, 0] }, money: { card: 1000 }, both: 1000 });
    expect(said(books.day(TUE, [{ order: waits(meal), payments: [first], refunds: [back] }]))).toEqual({ sales: { open: [-400, 0] }, money: { card: -400 }, both: -400 });
    expect(said(books.day(THU, [{ order: meal, payments: [first, rest], refunds: [back] }]))).toEqual({ sales: { 'sales.700': [3028, 212], open: [-600, 0] }, money: { cash: 2640 }, both: 2640 });
    expect(open(books)).toBe(0);
  });

  it('takes its part of the sale without the word, as before', () => {
    const books = ledger();
    const visit = sold([split('sales', 2521, 479)], false);
    const family = { order: visit, payments: [payment('card', 3000, MON)], refunds: [refund('card', 500, TUE)] };
    for (const [day, now] of [[MON, { ...family, order: waits(visit), refunds: [] }], [TUE, { ...family, order: waits(visit) }], [THU, family]] as const) books.day(day, [now]);
    expect(books.booked.filter((one) => one.aspect === 'sale').reduce<Figures>((sum, one) => plus(sum, one.figures), {})).toMatchObject({ 'sales.1900': [2101, 399] });
    expect(open(books)).toBe(0);
  });

  it('goes by when it was made, not by when the money went, and one made at the sale or after it takes its part', () => {
    const paid = [payment('card', 2900, MON), payment('cash', 400, THU)];
    const sale = (back: RefundFigures) => eventsOf({ order: sold([plain('sales', 2900)]), payments: paid, refunds: [back] }, { cardsTax: 'used', rateOf: () => 0 }).find((one) => one.row === 'refund' && one.aspect === 'sale')!.figures;
    expect(sale(refund('card', 400, '2026-03-09', { made: at(TUE) }))).toEqual({});
    expect(sale(refund('card', 400, THU, { made: at(THU) }))).toEqual({ sales: [-400, 0] });
    expect(sale(refund('card', 400, '2026-03-09'))).toEqual({ sales: [-400, 0] });
  });

  it('that comes back again, as a refund that failed, is only money too', () => {
    const back = refund('online:stripe', 400, TUE);
    const turned = refund('online:stripe', 400, '2026-03-06', { moved: true, turns: back.key });
    const events = eventsOf({ order: sold([plain('sales', 2900)]), payments: [payment('online:stripe', 2900, MON)], refunds: [back, turned] }, { cardsTax: 'used', rateOf: () => 0 });
    expect(events.filter((one) => one.row !== 'payment' && one.row !== 'order').map((one) => one.figures)).toEqual([{ 'm.online:stripe': -400 }, {}, { 'm.online:stripe': 400 }, {}]);
  });

  it('keeps to the order in one that was cancelled: what is kept is what was not given back', () => {
    const events = eventsOf({ order: { ...sold([plain('sales', 2900)]), is: 'kept' }, payments: [payment('card', 1000, MON)], refunds: [refund('card', 400, TUE)] }, { cardsTax: 'used', rateOf: () => 0 });
    expect(events.filter((one) => one.aspect === 'sale').reduce<Figures>((sum, one) => plus(sum, one.figures), {})).toEqual({ sales: [600, 0] });
  });

  it('without a day of its own takes nothing as far as more was paid than the total', () => {
    const gone = (again: number, owed = true): number => {
      const events = eventsOf({ order: sold([plain('sales', 2900)], owed), payments: [payment('card', 1000, MON, { less: 400, undated: 400 }), payment('cash', 1900 + again, THU)], refunds: [] }, { cardsTax: 'used', rateOf: () => 0 });
      const sum = events.reduce<Figures>((all, one) => plus(all, one.figures), {});
      return (sum['sales'] as [number, number])[0];
    };
    expect([gone(400), gone(150), gone(0), gone(400, false)]).toEqual([2900, 2650, 2500, 2500]);
  });

  it('is not entered either, where a sale counts only as far as its money was entered', () => {
    const rules: FigureRules = { cardsTax: 'used', rateOf: () => 0, asEntered: true };
    const back = refund('card', 400, TUE);
    const family = (last: number, refunds = [back]): Family => ({ order: sold([plain('sales', 2900)]), payments: [payment('card', 1000, MON), ...(last === 0 ? [] : [payment('cash', last, THU)])], refunds });
    const sum = (one: Family) => eventsOf(one, rules).reduce<Figures>((all, event) => plus(all, event.figures), {});
    for (const [last, entered] of [[2300, 2900], [1900, 2500], [0, 600]] as const) {
      expect(sum(family(last))['sales'], String(last)).toEqual([entered, 0]);
      expect(leftOpen(sum(family(last)))).toBe(0);
      expect(notEntered(family(last), rules)).toEqual(entered === 2900 ? {} : { sales: [2900 - entered, 0] });
    }
    const turned = refund('card', 400, '2026-03-06', { moved: true, turns: back.key });
    expect([sum(family(1900, [back, turned]))['sales'], notEntered(family(1900, [back, turned]), rules)]).toEqual([[2900, 0], {}]);
  });

  it('has to come once more before an order dated by its payment is filled', () => {
    const [first, second, third] = [payment('transfer', 1000, MON), payment('transfer', 1900, TUE), payment('transfer', 400, THU)];
    const back = refund('transfer', 400, MON);
    const of = (owed: boolean, refunds = [back]) => filledBy({ payments: [first, second, third], refunds }, 2900, owed)?.key;
    expect([of(false), of(true), of(true, [{ ...back, done: false }])]).toEqual([second.key, third.key, second.key]);
  });

  it('comes out even in 3,000 orders by chance, wherever the total is paid once more', () => {
    let seed = 7;
    const roll = (to: number): number => ((seed = (seed * 48_271) % 2_147_483_647), seed % to);
    for (let nth = 0; nth < 3000; nth += 1) {
      const net = 100 + roll(9000);
      const parts = [split('sales', net, share(net, 19_000, 100_000)), ...(roll(3) === 0 ? [plain('delivery', 1 + roll(500))] : [])];
      const one = sold(parts);
      const payments: PaymentFigures[] = [];
      const refunds: RefundFigures[] = [];
      let kept = 0;
      for (let step = 0; step < 1 + roll(3); step += 1) {
        const amount = 1 + roll(one.total - kept);
        payments.push(payment('card', amount, MON, { at: at(MON) + 2 * step }));
        kept += amount;
        if (roll(2) === 0) {
          const back = 1 + roll(kept);
          refunds.push(refund('card', back, MON, { at: at(MON) + 2 * step + 1, made: at(MON) + 2 * step + 1 }));
          kept -= back;
        }
        if (kept === one.total) break;
      }
      if (kept < one.total) payments.push(payment('cash', one.total - kept, THU));
      const after = roll(2) === 0 ? 0 : 1 + roll(one.total);
      if (after > 0) refunds.push(refund('cash', after, '2026-03-09'));
      for (const asEntered of [false, true]) {
        const sum = eventsOf({ order: one, payments, refunds }, { cardsTax: 'used', rateOf: () => 19_000, asEntered }).reduce<Figures>((all, event) => plus(all, event.figures), {});
        expect(leftOpen(sum), `order ${String(nth)}`).toBe(0);
        const sales = Object.entries(sum).reduce((all, [line, figure]) => all + (!line.startsWith('r.') && typeof figure !== 'number' ? figure[0] + figure[1] : 0), 0);
        expect(sales, `order ${String(nth)}`).toBe(one.total - after);
      }
    }
  });
});
