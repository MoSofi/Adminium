// SPDX-License-Identifier: MIT
/**
 * The promise of the days, on trade nobody made up by hand: whatever happens
 * to orders on whatever day, each day's two sides come to the same total, and
 * in the end the books hold exactly what the rows say, order by order.
 */
import { describe, expect, it } from 'vitest';

import { bookDay, type BookedFigures, type FamilyState } from '../src/books/takings/day.js';
import { eventsOf, leftOpen, plus, share, tidy, type Family, type FigureRules, type Figures, type OrderPart, type PaymentFigures, type RefundFigures } from '../src/books/takings/figures.js';

/** The same numbers at every run. */
function dice(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (Math.imul(state, 1_103_515_245) + 12_345) >>> 0;
    return ((state >>> 8) % 100_000) / 100_000;
  };
  return { to: (n: number) => Math.floor(next() * n), often: (part: number) => next() < part, of: <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)]! };
}
const DAYS = Array.from({ length: 12 }, (_, i) => `2026-03-${String(i + 2).padStart(2, '0')}`);
const WAYS = ['cash', 'card', 'cards', 'online:stripe', 'transfer'];

interface Made {
  family: Family;
  key: string;
}

/** An order as it stands on one day of its life: some of it has not happened yet. */
function life(roll: ReturnType<typeof dice>, id: number): (day: number) => Made | null {
  const parts: OrderPart[] = [];
  const rate = roll.of([19_000, 7_000, 8_250]);
  const goods = 1 + roll.to(20_000);
  if (roll.often(0.85)) parts.push({ as: 'sales', mode: 'split', net: goods, tax: share(goods, rate, 100_000), rate, place: null });
  if (roll.often(0.2)) parts.push({ as: 'cards', mode: 'cards', net: 100 * (1 + roll.to(100)), tax: 0, rate: 0, place: null });
  if (roll.often(0.2)) parts.push({ as: 'delivery', mode: 'none', net: 100 + roll.to(900), tax: 0, rate: 0, place: null });
  if (parts.length === 0 || roll.often(0.2)) parts.push({ as: 'packs', mode: 'inside', net: 100 + roll.to(9_000), tax: 0, rate: 0, place: null });
  const total = parts.reduce((sum, one) => sum + one.net + one.tax, 0);
  const born = roll.to(8);
  const soldOn = born + roll.to(4);
  const end = roll.of(['sold', 'sold', 'sold', 'sold', 'kept', 'none'] as const);
  const pays = 1 + roll.to(3);
  const payments: (PaymentFigures & { from: number })[] = [];
  let left = total;
  for (let i = 0; i < pays && left > 0; i += 1) {
    const amount = i === pays - 1 && roll.often(0.9) ? left : 1 + roll.to(left);
    left -= amount;
    const on = Math.min(born + roll.to(5), 11);
    payments.push({ from: on, key: `p${String(id)}.${String(i)}`, day: DAYS[on]!, at: on * 100 + i, line: roll.of(WAYS), amount, tip: roll.often(0.2) ? roll.to(500) : 0, less: 0, undated: 0, minus: false, undone: false });
  }
  const refunds: (RefundFigures & { from: number })[] = [];
  let room = total - left;
  for (let i = 0; end === 'sold' && i < 3 && room > 0 && roll.often(0.5); i += 1) {
    const from = roll.of(payments);
    const on = Math.min(Math.max(from.from, soldOn) + roll.to(4), 11);
    const amount = roll.often(0.4) ? room : 1 + roll.to(room);
    room -= amount;
    const refund = { from: on, key: `r${String(id)}.${String(i)}`, moved: false, payment: from.key, day: DAYS[on]!, at: on * 100 + 50 + i, made: on * 100 + 50 + i, line: from.line, amount, done: true, counted: true, tax: null, only: null, weights: null, turns: null };
    refunds.push(refund);
    if (roll.often(0.15) && on < 11) {
      refunds.push({ ...refund, from: on + 1, key: `returned:${refund.key}`, moved: true, day: DAYS[on + 1]!, at: (on + 1) * 100, made: (on + 1) * 100, turns: refund.key });
      room += amount;
    }
  }
  const grows = roll.often(0.2) ? roll.to(700) : 0;
  const growsOn = roll.to(12);
  const lost = roll.often(0.1) ? { of: roll.to(payments.length), on: 3 + roll.to(9), by: 1 + roll.to(200) } : null;
  return (day) => {
    if (day < born) return null;
    const is = day < soldOn ? 'none' : end;
    const here = payments.filter((one) => one.from <= day).map(({ from: _from, ...one }, i) => (lost !== null && lost.of === i && day >= lost.on && end === 'sold' ? { ...one, less: Math.min(lost.by, one.amount), undated: Math.min(lost.by, one.amount) } : one));
    const tips = here.reduce((sum, one) => sum + one.tip, 0);
    return {
      key: String(id),
      family: {
        order: { key: String(id), label: String(id), is, soldDay: is === 'sold' ? DAYS[Math.min(soldOn, 11)]! : null, parts, total, tipNow: tips + (day >= growsOn && here.length > 0 ? grows : 0), paid: null, paidLeftIn: true, rest: null },
        payments: here,
        refunds: refunds.filter((one) => one.from <= day).map(({ from: _from, ...one }) => one),
      },
    };
  };
}

const total = (all: readonly BookedFigures[]): Figures => tidy(all.reduce<Figures>((sum, one) => plus(sum, one.figures), {}));
const plain = (figures: Figures): Figures => Object.fromEntries(Object.entries(figures).filter(([line]) => !line.startsWith('r.')));

describe('days of made-up trade', () => {
  for (const [name, how] of [['tax when it is used', { cardsTax: 'used', taxed: false }], ['tax when it arrives', { cardsTax: 'sold', taxed: true }]] as const) {
    it(`come out to the cent: ${name}`, () => {
      const rules: FigureRules = { cardsTax: how.cardsTax, rateOf: () => 19_000 };
      for (let seed = 1; seed <= 40; seed += 1) {
        const roll = dice(seed * 7_919);
        const orders = Array.from({ length: 25 }, (_, id) => life(roll, id));
        const books = new Map<string, BookedFigures[]>();
        DAYS.forEach((day, i) => {
          // Seen once before the day ends, and once late: a day that skips an order picks it up on a later one.
          const states = orders.flatMap((order, id): FamilyState[] => {
            const now = order(i);
            if (now === null) return [];
            const booked = books.get(String(id)) ?? [];
            return [{ key: now.key, family: now.family, rules, booked, own: [], noted: true, taxed: how.taxed }];
          });
          const done = bookDay(states, [], { day, startDay: DAYS[0]!, corrections: true, closed: false });
          expect([...done.money.values()].reduce((sum, one) => sum + one, 0), `${String(seed)} ${day}`).toBe(done.total);
          for (const part of done.parts) {
            const id = /^[pr]|^returned/.test(part.key) ? /(\d+)\./.exec(part.key)![1]! : part.key;
            books.set(id, [...(books.get(id) ?? []), part]);
          }
        });
        orders.forEach((order, id) => {
          const last = order(11)!;
          const booked = books.get(String(id)) ?? [];
          const now = eventsOf(last.family, rules).reduce<Figures>((sum, event) => plus(sum, event.figures), {});
          const open = total(booked.filter((one) => one.aspect.startsWith('open')));
          expect(plain(total(booked.filter((one) => !one.aspect.startsWith('open')))), `${String(seed)} order ${String(id)}`).toEqual(plain(tidy(now)));
          // What is open is what the money is ahead of the sale, and nothing else.
          expect(0 - leftOpen(open), `${String(seed)} order ${String(id)}, open`).toBe(leftOpen(now));
        });
      }
    });
  }
});
