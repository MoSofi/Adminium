// SPDX-License-Identifier: MIT
/**
 * An order as it stood on the evening before the first day of the books. What
 * was so then is the owner's own matter and in their books already; only what
 * came after it is booked. Without this a deposit from before, given back
 * after it, would be money that nobody ever had.
 *
 * Most of a row says when it was. Three things do not, and are written down
 * at the start: whether an order was sold, given up or neither by then, what
 * money was given back that is only a figure, and what was open.
 *
 * Pure.
 */
import type { BookedFigures } from './day.js';
import { eventsOf, type Family, type FigureRules, type OrderFigures } from './figures.js';

export type OrderIs = OrderFigures['is'];
/** How the state then is kept beside what was open: a figure that no sum counts. */
export const THEN = 'r.then';
const IS: readonly OrderIs[] = ['none', 'sold', 'kept'];
export const thenFigure = (is: OrderIs): number => IS.indexOf(is);
export const thenOf = (figure: unknown): OrderIs | null => (typeof figure === 'number' ? (IS[figure] ?? null) : null);

export interface StartMarks {
  /** What it was on that evening, where that is written down or the log says it. Null: go by its rows. */
  then: OrderIs | null;
  /** Money given back that was only a figure on a payment by then, by payment. */
  less: ReadonlyMap<string, number>;
  /** Payments older than this were not looked at for such a figure: theirs counts as from before. */
  lessFrom: string;
  /** The day it was once sold on. */
  soldOnce: string | null;
}

const before = (day: string | null, start: string): boolean => day !== null && day < start;
/** Whether any row of it is of a day of the books. */
const movedSince = (family: Family, start: string): boolean => [...family.payments, ...family.refunds].some((one) => one.day !== null && one.day >= start);

/** What an order was, as far as its rows tell. `open`: money of it was open then, or may have been. */
export function thenByRows(family: Family, start: string, soldOnce: string | null, open: boolean): OrderIs {
  const { is, soldDay } = family.order;
  if (is === 'sold') return before(soldDay, start) ? 'sold' : 'none';
  const sold = before(soldOnce, start);
  if (is === 'none') return sold && !open ? 'sold' : 'none';
  // Given up, and nothing says when: before the start, unless money of it moved since.
  if (!movedSince(family, start)) return 'kept';
  return sold ? 'sold' : open ? 'none' : 'kept';
}

/** Null: nothing of it is from before. */
export function asItStood(family: Family, start: string, marks: StartMarks): Family | null {
  const { order } = family;
  const payments = family.payments.filter((one) => before(one.day, start));
  const refunds = family.refunds.filter((one) => before(one.day, start));
  if (payments.length === 0 && refunds.length === 0 && !before(marks.soldOnce, start)) return null;
  const is = marks.then ?? thenByRows(family, start, marks.soldOnce, false);
  const givenUp = order.is === 'kept' && is !== 'kept';
  return {
    order: {
      ...order,
      is,
      soldDay: order.soldDay ?? marks.soldOnce,
      // The tip of the whole order stands with its last payment: that one may be newer.
      tipNow: payments.length === family.payments.length ? order.tipNow : null,
      rest: order.rest !== null && before(order.rest.day, start) ? order.rest : null,
    },
    payments: payments.map((one) => ({ ...one, undated: marks.less.get(one.key) ?? (one.day! < marks.lessFrom ? one.undated : 0), undone: one.undone && !givenUp })),
    refunds,
  };
}

/** The same as figures that count as booked, though no entry holds them. */
export function pastOf(family: Family, start: string, marks: StartMarks, rules: FigureRules): BookedFigures[] {
  const then = asItStood(family, start, marks);
  if (then === null) return [];
  return eventsOf(then, rules).flatMap((event) => (Object.keys(event.figures).length === 0 ? [] : [{ row: event.row, key: event.key, aspect: event.aspect, figures: event.figures, past: true }]));
}
