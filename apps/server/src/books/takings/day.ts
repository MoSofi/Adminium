// SPDX-License-Identifier: MIT
/**
 * A day of an app's takings, put together from the orders that have anything
 * on it. For each row: its figure now, less everything booked for it before.
 *
 * WHAT GOES ON A DAY. A row's first figure goes on the row's own day. One with
 * no day (a deposit kept after a no-show) and every later change go on the day
 * they are noticed, a change only while the owner's switch for corrections is
 * on. So a day that was sent never has to change: what comes later is on
 * another day, or in an addition to it.
 *
 * Pure.
 */
import { eventsOf, leftOpen, minus, openSplit, plus, tidy, wrongWith, type Family, type FigureEvent, type FigureRules, type Figures, type RowKind } from './figures.js';

/** What was booked of a row before, in another send. */
export interface BookedFigures {
  row: RowKind;
  key: string;
  /** As stored: `sale`, `sale.2`. */
  aspect: string;
  figures: Figures;
  /** It is in a send that came to nothing, or it was booked as another order's: its name is taken, and its figures count for nothing. */
  dead?: boolean;
  /** It was so before the first day of the books, and stands in none of their entries. */
  past?: boolean;
}

export interface FamilyState {
  key: string;
  /** Null: the order is not there any more. */
  family: Family | null;
  rules: FigureRules;
  booked: readonly BookedFigures[];
  /** What this day's own send holds of it. */
  own: readonly Pick<BookedFigures, 'row' | 'key' | 'aspect'>[];
  /** Whether something of it was noticed on this day. */
  noted: boolean;
  /** Whether money that comes before its sale carries tax. */
  taxed: boolean;
  /** Rows of it that stand in an entry as another order's (`payment 7`): a payment that was moved is a change on both. */
  moved?: ReadonlySet<string>;
  /** Where the order is not there any more: rows of it that are another order's now. Only those are taken back by themselves. */
  elsewhere?: ReadonlySet<string>;
}

export interface DayRules {
  day: string;
  startDay: string;
  corrections: boolean;
  /** Somebody said yes to it: no row joins it any more. */
  closed: boolean;
}

export interface DayPart {
  row: RowKind;
  key: string;
  aspect: string;
  figures: Figures;
}

const baseOf = (aspect: string): string => aspect.split('.')[0]!;
const numberOf = (aspect: string): number => Number(aspect.split('.')[1] ?? 1);
export const idOf = (one: { row: RowKind; key: string; aspect: string }): string => `${one.row} ${baseOf(one.aspect)} ${one.key}`;

/** Everything of one order that is not in the books, whatever day it belongs to: figures now less figures booked. */
export interface Unbooked {
  event: FigureEvent;
  /** Something of this row and matter was booked before. */
  again: boolean;
  figures: Figures;
}

export function unbookedOf(state: Pick<FamilyState, 'family' | 'rules' | 'booked' | 'moved' | 'elsewhere'>): Unbooked[] {
  const live = state.booked.filter((one) => one.dead !== true && baseOf(one.aspect) !== 'open');
  const before = new Map<string, Figures>();
  for (const one of live) before.set(idOf(one), plus(before.get(idOf(one)) ?? {}, one.figures));
  const events = state.family === null ? [] : eventsOf(state.family, state.rules);
  const seen = new Set(events.map(idOf));
  // What was booked for a row that says nothing now (an order opened again, a payment taken away) is taken back.
  // An order that is gone whole may have been cleaned up: that is a person's to say, and is only shown.
  const gone = [...new Map(live.filter((one) => !seen.has(idOf(one)) && (state.family !== null || state.elsewhere?.has(`${one.row} ${one.key}`) === true)).map((one) => [idOf(one), one])).values()].map((one): FigureEvent => ({ row: one.row, key: one.key, aspect: baseOf(one.aspect) as FigureEvent['aspect'], when: 'change', day: null, figures: {} }));
  return [...events, ...gone].map((event) => {
    const had = before.get(idOf(event));
    // A figure on a payment that says money went back is a change of that payment.
    const changes = event.row === 'payment' && event.aspect === 'sale' && before.has(idOf({ ...event, aspect: 'money' }));
    return { event, again: had !== undefined || changes || state.moved?.has(`${event.row} ${event.key}`) === true, figures: minus(event.figures, had ?? {}) };
  });
}

/** What of one order goes on a day. `taken`: the names other orders of this day gave to the same rows. */
export function bookFamily(state: FamilyState, rules: DayRules, taken = new Map<string, number>()): DayPart[] {
  const own = new Map(state.own.map((one) => [idOf(one), one.aspect]));
  const top = new Map<string, number>();
  for (const one of state.booked) if (one.past !== true) top.set(idOf(one), Math.max(top.get(idOf(one)) ?? 0, numberOf(one.aspect)));
  const named = (id: string, base: string): string => {
    const mine = own.get(id);
    if (mine !== undefined) return mine;
    const n = Math.max(top.get(id) ?? 0, taken.get(id) ?? 0) + 1;
    taken.set(id, n);
    return n === 1 ? base : `${base}.${String(n)}`;
  };

  const parts: DayPart[] = [];
  let sum: Figures = {};
  for (const { event, again, figures } of unbookedOf(state)) {
    const id = idOf(event);
    if (Object.keys(tidy(figures)).length === 0) continue;
    const here = again ? rules.corrections && (state.noted || own.has(id)) : event.when === 'own' ? event.day === rules.day && rules.day >= rules.startDay : state.noted || own.has(id);
    if (!here || (rules.closed && !own.has(id))) continue;
    parts.push({ row: event.row, key: event.key, aspect: named(id, event.aspect), figures });
    sum = plus(sum, figures);
  }
  if (parts.length === 0) return [];

  const id = idOf({ row: 'order', key: state.key, aspect: 'open' });
  let had: Figures = {};
  for (const one of state.booked) if (one.dead !== true && baseOf(one.aspect) === 'open') had = plus(had, one.figures);
  const delta = leftOpen(sum);
  if (delta !== 0) {
    // An order goes on as it was opened, whatever the owner has said since.
    const taxed = Object.keys(had).some((line) => line.startsWith('open.')) || (had['open'] === undefined && state.taxed);
    const now = -leftOpen(had) + delta;
    const target = state.family === null ? ({ open: [now, 0] } as Figures) : openSplit(state.family.order, now, state.rules, taxed);
    parts.push({ row: 'order', key: state.key, aspect: named(id, 'open'), figures: minus(target, had) });
  }
  return parts;
}

export interface DayBooked {
  parts: DayPart[];
  /** The sales side, by line; and the money, by line. */
  lines: Map<string, [number, number]>;
  money: Map<string, number>;
  net: number;
  tax: number;
  total: number;
  /** Orders whose own rows do not agree, with the check that says so. */
  wrong: { key: string; label: string; check: 'order-total' | 'order-paid' }[];
}

/** A row that is counted by itself, and belongs to no order: a drawer, or a gift card's. */
export interface CountedState {
  row: 'drawer' | 'card';
  key: string;
  day: string | null;
  /** What it says now. */
  says: Figures;
  /** Nobody can tell where its money went: it is named, and never booked. */
  unknown?: boolean;
  booked: readonly BookedFigures[];
  own: readonly Pick<BookedFigures, 'row' | 'key' | 'aspect'>[];
  noted: boolean;
}

export function bookCounted(state: CountedState, rules: DayRules): DayPart[] {
  if (state.unknown === true) return [];
  const live = state.booked.filter((one) => one.dead !== true);
  const figures = minus(state.says, live.reduce<Figures>((sum, one) => plus(sum, one.figures), {}));
  const mine = state.own[0]?.aspect;
  if (Object.keys(figures).length === 0 || (rules.closed && mine === undefined)) return [];
  const here = live.length > 0 ? rules.corrections && (state.noted || mine !== undefined) : state.day === rules.day && rules.day >= rules.startDay;
  const n = Math.max(0, ...state.booked.map((one) => numberOf(one.aspect))) + 1;
  return here ? [{ row: state.row, key: state.key, aspect: mine ?? (n === 1 ? state.row : `${state.row}.${String(n)}`), figures }] : [];
}

/** Adds up a day. */
export function bookDay(families: readonly FamilyState[], counted: readonly CountedState[], rules: DayRules, taken = new Map<string, number>()): DayBooked {
  const out: DayBooked = { parts: [], lines: new Map(), money: new Map(), net: 0, tax: 0, total: 0, wrong: [] };
  for (const state of families) {
    const parts = bookFamily(state, rules, taken);
    if (parts.length === 0) continue;
    out.parts.push(...parts);
    const check = state.family === null ? null : wrongWith(state.family);
    if (check !== null) out.wrong.push({ key: state.key, label: state.family!.order.label, check });
  }
  for (const state of counted) out.parts.push(...bookCounted(state, rules));
  for (const { figures } of out.parts) {
    for (const [line, one] of Object.entries(figures)) {
      if (line.startsWith('r.')) continue;
      if (typeof one === 'number') out.money.set(line.slice(2), (out.money.get(line.slice(2)) ?? 0) + one);
      else {
        const [net, tax] = out.lines.get(line) ?? [0, 0];
        out.lines.set(line, [net + one[0], tax + one[1]]);
      }
    }
  }
  for (const [line, [net, tax]] of [...out.lines]) if (net === 0 && tax === 0) out.lines.delete(line);
  for (const [line, amount] of [...out.money]) if (amount === 0) out.money.delete(line);
  for (const [net, tax] of out.lines.values()) {
    out.net += net;
    out.tax += tax;
  }
  out.total = out.net + out.tax;
  return out;
}
