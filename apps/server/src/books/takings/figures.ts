// SPDX-License-Identifier: MIT
/**
 * What the rows of ONE order come to for the books: the order, its payments,
 * its refunds and what moved of its money afterwards. Whole minor units, and
 * no reading or writing here.
 *
 * Each row gives an EVENT: figures on a day of its own. A figure on the sales
 * side is a line with its tax, one on the money side a sum. What the two sides
 * of an order leave over is money for a sale that is not made yet, or a sale
 * whose money is not here yet: `open`, which is never written by hand but
 * always worked out from the rows of that one order. So a day can carry no
 * rest that nobody could name.
 */

/** `[net, tax]` on the sales side; a number for money (`m.`) and for a rate that was used (`r.`). */
export type Figures = Record<string, number | [number, number]>;
export type SplitMode = 'split' | 'inside' | 'none' | 'cards';

/** A part of an order. `split`: net and tax are the row's own; else `net` is the whole sum. */
export interface OrderPart {
  as: string;
  mode: SplitMode;
  net: number;
  tax: number;
  /** Thousandths of a percent. */
  rate: number;
  place: string | null;
}

export interface OrderFigures {
  key: string;
  label: string;
  is: 'sold' | 'kept' | 'none';
  /** The day it was sold on; null where its row does not say. */
  soldDay: string | null;
  parts: readonly OrderPart[];
  total: number;
  tipNow: number | null;
  paid: number | null;
  /** What tries came to, which is taken out of `paid` already: the app counts them, unless somebody put its sum right. */
  triedIn?: number;
  /** Whether what was given back is still in `paid`. */
  paidLeftIn: boolean;
  rest: { amount: number; line: string; day: string | null } | null;
  /**
   * Money given back before this moment, that of the sale, is owed again: the total stands, and it takes nothing of the
   * sale. Left out where the app does not say so: then all that goes back takes its part of the sale with it.
   */
  owedAgainBefore?: number;
  /** The most that rounding to a coin changes a sum handed out in cash. Left out: {@link CASH_OFF}. */
  cashOff?: number;
}

/** Rounded to 5 or 10 of the smallest coins, as with the euro and most others. */
export const CASH_OFF = 5;

export interface PaymentFigures {
  key: string;
  day: string | null;
  /** For the order in which things happened. */
  at: number;
  line: string;
  amount: number;
  tip: number;
  /** Money given back that is a figure on the row, all of it; and what of it no dated movement explains. */
  less: number;
  undated: number;
  /** The row is money given back. */
  minus: boolean;
  /** It went back by itself, with no refund row. */
  undone: boolean;
}

export interface RefundFigures {
  key: string;
  /** The row it stands on in the parts: an app's refund row, or a movement the payment service told of. */
  moved: boolean;
  payment: string | null;
  day: string | null;
  at: number;
  /** When it was made or asked for, which may be days before the money went. */
  made: number;
  line: string;
  amount: number;
  /** Whether the money went. One that is only asked for is nothing yet. */
  done: boolean;
  /** Whether the app's own sum of payments has it. */
  counted: boolean;
  tax: number | null;
  only: readonly string[] | null;
  weights: Readonly<Record<string, number>> | null;
  /** What the row says came back of each part, in the order's own list of them; `tax` null: like its part. Null: it says nothing of the kind. */
  back?: readonly ({ gross: number; tax: number | null } | null)[] | null;
  /** The row that says so, where the refund links to it: several refunds may pay out what one row says came back. Null: the refund's own. */
  backRow?: string | null;
  /** It came back again (a refund that failed, a dispute won): the key of the one it turns round. */
  turns: string | null;
}

export interface Family {
  order: OrderFigures;
  payments: readonly PaymentFigures[];
  refunds: readonly RefundFigures[];
}

/** What the owner's matching and answers say, or what was used when the order was first booked. */
export interface FigureRules {
  /** `sold`: the tax of a gift card is due when it is sold. */
  cardsTax: 'used' | 'sold';
  /** The rate a line without one of its own is matched with, in thousandths of a percent. Null: not matched yet. */
  rateOf(line: string): number | null;
  /** Not every payment is entered here: a sale counts only as far as its money was. */
  asEntered?: boolean;
}

export type RowKind = 'order' | 'payment' | 'refund' | 'moved' | 'drawer' | 'card';

/**
 * `own`: it stands on `day`. `seen`: it has no day, and stands on the one it is
 * first noticed. `change`: it is a later change of something booked before.
 */
export interface FigureEvent {
  row: RowKind;
  key: string;
  /** `share`: what one payment brings of a sale that counts only as far as it was paid. */
  aspect: 'sale' | 'share' | 'money' | 'drawer' | 'card';
  when: 'own' | 'seen' | 'change';
  day: string | null;
  figures: Figures;
}

/** Rounded half away from nought. */
export function share(amount: number, part: number, whole: number): number {
  if (whole === 0) return 0;
  const sign = Math.sign(amount) * Math.sign(part) * Math.sign(whole);
  const by = BigInt(Math.abs(whole));
  const done = Number((BigInt(Math.abs(amount)) * BigInt(Math.abs(part)) * 2n + by) / (by * 2n));
  return done === 0 ? 0 : sign * done;
}

/** The tax inside a sum, at a rate in thousandths of a percent. */
export const taxInside = (gross: number, rate: number): number => share(gross, rate, 100_000 + rate);

export const rateBp = (rate: number): number => Math.round(rate / 10);

const add = (to: Figures, line: string, net: number, tax: number): void => {
  const [n, t] = (to[line] as [number, number] | undefined) ?? [0, 0];
  to[line] = [n + net, t + tax];
};
const pay = (to: Figures, line: string, amount: number): void => {
  to[`m.${line}`] = ((to[`m.${line}`] as number | undefined) ?? 0) + amount;
};

/** The figures without the lines that are nothing. Rates stay only beside something. */
export function tidy(figures: Figures): Figures {
  const kept = Object.entries(figures).filter(([line, one]) => !line.startsWith('r.') && (typeof one === 'number' ? one !== 0 : one[0] !== 0 || one[1] !== 0));
  return kept.length === 0 ? {} : Object.fromEntries([...kept, ...Object.entries(figures).filter(([line]) => line.startsWith('r.'))].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** One less the other, line by line. Rates are the first's. */
export function minus(a: Figures, b: Figures): Figures {
  const out: Figures = { ...a };
  for (const [line, one] of Object.entries(b)) {
    if (line.startsWith('r.')) continue;
    const had = out[line];
    if (typeof one === 'number') out[line] = ((had as number | undefined) ?? 0) - one;
    else {
      const [n, t] = (had as [number, number] | undefined) ?? [0, 0];
      out[line] = [n - one[0], t - one[1]];
    }
  }
  return tidy(out);
}
export const plus = (a: Figures, b: Figures): Figures => minus(a, Object.fromEntries(Object.entries(b).map(([line, one]) => [line, line.startsWith('r.') ? one : typeof one === 'number' ? -one : ([-one[0], -one[1]] as [number, number])])));

/** Money less sales: what of these figures stays open. */
export function leftOpen(figures: Figures): number {
  let left = 0;
  for (const [line, one] of Object.entries(figures)) {
    if (line.startsWith('r.')) continue;
    left += typeof one === 'number' ? one : -(one[0] + one[1]);
  }
  return left;
}

const isTaxed = (part: Pick<OrderPart, 'mode'>): boolean => part.mode === 'split' || part.mode === 'inside';

/** The name of a part's line: its rate and place where they are the row's own. */
export function lineOf(part: Pick<OrderPart, 'as' | 'mode' | 'rate' | 'place'>): string {
  if (part.mode !== 'split') return part.as;
  return `${part.as}.${String(rateBp(part.rate))}${part.place === null ? '' : `.${part.place}`}`;
}

interface Share {
  /** Its place among the order's parts. Null: it is none of them. */
  part: number | null;
  as: string;
  line: string;
  gross: number;
  tax: number;
  /** What its open money is taxed at; null for one without tax. */
  rate: number | null;
}

/** An order's parts, each with its tax worked out. */
function sharesOf(order: OrderFigures, rules: FigureRules, used: Record<string, number>): Share[] {
  const shares = order.parts.map((part, at): Share => {
    const line = lineOf(part);
    if (part.mode === 'split') return { part: at, as: part.as, line, gross: part.net + part.tax, tax: part.tax, rate: part.rate };
    if (part.mode === 'none' || (part.mode === 'cards' && rules.cardsTax === 'used')) return { part: at, as: part.as, line, gross: part.net, tax: 0, rate: null };
    const rate = rules.rateOf(line) ?? 0;
    used[`r.${part.as}`] = rate;
    return { part: at, as: part.as, line, gross: part.net, tax: taxInside(part.net, rate), rate };
  });
  const cent = centOf(order);
  return cent === 0 ? shares : [...shares, { part: null, as: 'rounding', line: 'rounding', gross: cent, tax: 0, rate: null }];
}

const over = (order: OrderFigures): number => order.total - order.parts.reduce((sum, one) => sum + one.net + one.tax, 0);
/** What rounding each part left between the parts and the total: one smallest coin at most. */
function centOf(order: OrderFigures): number {
  const left = order.is === 'sold' ? over(order) : 0;
  return Math.abs(left) === 1 ? left : 0;
}

/** Shares a sum out by weights, each part at most to its room; what is left goes wherever there is room. */
function shareOut(amount: number, weights: readonly number[], rooms: readonly number[]): number[] {
  const out = rooms.map(() => 0);
  const weight = weights.reduce((sum, one) => sum + one, 0);
  let left = amount;
  if (weight > 0) {
    let [seen, given] = [0, 0];
    weights.forEach((one, i) => {
      seen += one;
      const upTo = share(amount, seen, weight);
      const mine = Math.min(upTo - given, rooms[i]!);
      given = upTo;
      out[i] = Math.max(0, mine);
      left -= out[i]!;
    });
  }
  // Those that were weighed come first; the others only for what fits nowhere else.
  for (const first of [true, false]) {
    rooms.forEach((room, i) => {
      if (left <= 0 || weights[i]! > 0 !== first) return;
      const more = Math.min(left, room - out[i]!);
      out[i] = out[i]! + more;
      left -= more;
    });
  }
  return out;
}

/** So much of a sale of `whole` as `upTo` of its money pays for, split as the sale is. Cent for cent: all of the money gives all of the sale. */
function partOf(sale: readonly Share[], upTo: number, whole: number): { gross: number; tax: number }[] {
  let [seen, given] = [0, 0];
  return sale.map((one) => {
    seen += one.gross;
    const to = share(upTo, seen, whole);
    const gross = to - given;
    given = to;
    return { gross, tax: one.gross === 0 ? 0 : share(one.tax, gross, one.gross) };
  });
}

const inTime = <T extends { at: number; key: string }>(rows: readonly T[]): T[] => [...rows].sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

/** A row of money given back. `went`: what really left by it. `early`: it is owed again, and takes nothing of the sale. */
type Back = RefundFigures & { row: RowKind; went: number; early: boolean };

/** All that came back of an order, in the order it did. */
function backsOf({ order, payments, refunds }: Family): Back[] {
  // One that went back by itself, whole, has given back what its refund rows say already: those that went the same way
  // count for nothing then. What was handed out another way left all the same.
  const whole = new Map(payments.filter((one) => one.undone && !one.minus).map((one) => [one.key, one.line]));
  const rows = [
    ...refunds.map((one) => ({ ...one, row: one.moved ? ('moved' as const) : ('refund' as const) })),
    ...payments.filter((one) => one.minus).map((one) => ({ row: 'payment' as const, key: one.key, moved: false, payment: null, day: one.day, at: one.at, made: one.at, line: one.line, amount: one.amount + one.tip, done: !one.undone, counted: true, tax: null, only: null, weights: null, turns: null })),
  ];
  const { owedAgainBefore } = order;
  const isEarly = (one: RefundFigures): boolean => order.is === 'sold' && owedAgainBefore !== undefined && one.made < owedAgainBefore;
  const early = new Set(rows.filter((one) => one.row !== 'payment' && isEarly(one)).map((one) => one.key));
  return inTime(rows).map((one) => ({
    ...one,
    went: one.done && (one.payment === null || whole.get(one.payment) !== one.line) ? one.amount : 0,
    early: one.turns === null ? isEarly(one) : early.has(one.turns),
  }));
}
/** What was given back before the sale and is owed again. One that came back since is not. */
const owedAgain = (backs: readonly Back[]): number => backs.reduce((sum, one) => sum + (one.early ? (one.turns === null ? one.went : -one.went) : 0), 0);

/** What of an order's money was ever entered here, whatever went back since the sale. */
const enteredOf = (family: Family): number => family.payments.reduce((sum, one) => sum + (one.minus || one.undone ? 0 : one.amount), 0) + (family.order.rest?.amount ?? 0) - owedAgain(backsOf(family));

/** The payment that filled an order. `owed`: money given back before that is owed again, and has to come once more. */
export function filledBy({ payments, refunds }: Pick<Family, 'payments' | 'refunds'>, total: number, owed: boolean): PaymentFigures | undefined {
  const steps: { at: number; key: string; adds: number; by: PaymentFigures | null }[] = payments.filter((one) => !one.minus).map((one) => ({ at: one.at, key: one.key, adds: one.amount, by: one }));
  if (owed) {
    for (const one of refunds) if (one.done) steps.push({ at: one.turns === null ? one.made : one.at, key: one.key, adds: one.turns === null ? -one.amount : one.amount, by: null });
    for (const one of payments) if (one.minus && !one.undone) steps.push({ at: one.at, key: one.key, adds: -one.amount, by: null });
  }
  let filled = 0;
  return inTime(steps).find((one) => (filled += one.adds) >= total && total > 0 && one.by !== null)?.by ?? undefined;
}

/** What of a sale is not in the books, for its money was never entered. Empty: nothing. */
export function notEntered(family: Family, rules: FigureRules): Figures {
  const { order } = family;
  const left = order.is === 'sold' && rules.asEntered === true ? order.total - Math.max(0, enteredOf(family)) : 0;
  if (left <= 0) return {};
  const sale = sharesOf(order, rules, {});
  const parts = partOf(sale, order.total - left, order.total);
  const out: Figures = {};
  sale.forEach((one, i) => add(out, one.line, one.gross - one.tax - (parts[i]!.gross - parts[i]!.tax), one.tax - parts[i]!.tax));
  return tidy(out);
}

/**
 * A refund that names what came back of each part, and handed out another sum.
 * `unnamed`: the rest is of parts it has no sum for, such as a delivery or a
 * gift card, and is booked to those. `more`, `less`: nobody can tell why.
 */
export interface RefundOff {
  /** The refunds: one, or all that pay out the same return. */
  keys: readonly string[];
  /** What was handed out, less what the parts come to. */
  off: number;
  why: 'unnamed' | 'more' | 'less';
  /** It would stand at a tax rate that nobody named: not booked before a person looked. */
  wrong: boolean;
}

/** One return, as the parts of its row name it, and what its refunds have paid out of it so far. */
interface Named {
  keys: string[];
  /** It came back again: it is shared out by its names, and asks nobody anything. */
  turned: boolean;
  /** It stands on a row of its own, of which not all need be paid out, or not at once. */
  linked: boolean;
  gross: number;
  went: number;
  /** What is still to be paid out, by the order's own list of parts. */
  left: number[];
  /** What rounding explains: a cent for each part that is named, a cash sum's coin, and the order's own rounding. */
  slack: number;
  unnamed: number;
  tips: number;
  /** Put to parts by guessing. */
  guessed: number;
}

/** The returns that refunds name part by part, by the key of each refund. */
function namedOf(order: OrderFigures, backs: readonly Back[]): Map<string, Named> {
  const out = new Map<string, Named>();
  const rounding = order.parts.reduce((sum, one) => sum + (one.as === 'rounding' ? Math.abs(one.net) : 0), 0);
  const turned = new Set(backs.flatMap((one) => (one.turns === null ? [] : [one.turns])));
  const rows = new Map<string, { one: Back; left: number[]; gross: number }[]>();
  for (const one of backs) {
    if (one.row !== 'refund' || one.turns !== null || one.early || one.went <= 0) continue;
    const left = (one.back ?? []).map((part) => Math.max(0, part?.gross ?? 0));
    const gross = left.reduce((sum, part) => sum + part, 0);
    if (gross === 0) continue;
    // One return paid out in two ways: each of its refunds names all of it.
    const name = turned.has(one.key) ? `turned ${one.key}` : one.backRow != null ? `row ${one.backRow}` : JSON.stringify(one.back);
    rows.set(name, [...(rows.get(name) ?? []), { one, left, gross }]);
  }
  for (const [name, all] of rows) {
    const linked = name.startsWith('row ');
    const slackOf = (few: typeof all): number => few[0]!.left.filter((part) => part > 0).length + rounding + (few.some(({ one }) => one.line === 'cash') ? (order.cashOff ?? CASH_OFF) : 0);
    const together = linked || (all.every(({ one, gross }) => one.went < gross) && all.reduce((sum, { one }) => sum + one.went, 0) <= all[0]!.gross + slackOf(all));
    for (const few of together ? [all] : all.map((one) => [one])) {
      const named: Named = { keys: few.map(({ one }) => one.key), turned: name.startsWith('turned '), linked, gross: few[0]!.gross, went: few.reduce((sum, { one }) => sum + one.went, 0), left: few[0]!.left, slack: slackOf(few), unnamed: 0, tips: 0, guessed: 0 };
      for (const { one } of few) out.set(one.key, named);
    }
  }
  return out;
}

/** The refunds of an order that handed out another sum than their parts come to, but for what rounding or a tip explains. */
export function refundsOff(family: Family, rules: FigureRules): RefundOff[] {
  const named = new Set<Named>();
  eventsOf(family, rules, named);
  const { order } = family;
  // The rates of the parts that a refund could have named: at one alone, nobody has to guess it.
  const rates = new Set(order.parts.flatMap((part, at) => (part.net + part.tax > 0 && family.refunds.some((one) => one.back?.[at] != null) ? [part.mode === 'split' ? part.rate : part.mode === 'none' ? 0 : lineOf(part)] : [])));
  return [...named].flatMap((one): RefundOff[] => {
    const off = one.went - one.gross - one.tips;
    if (one.guessed > one.slack) return [{ keys: one.keys, off, why: 'more', wrong: rates.size > 1 }];
    if (off > one.slack) return [{ keys: one.keys, off, why: one.unnamed > 0 && off - one.unnamed <= one.slack ? 'unnamed' : 'more', wrong: false }];
    return off < -one.slack && !one.linked ? [{ keys: one.keys, off, why: 'less', wrong: false }] : [];
  });
}

/** Every event of one order. `named`: filled with the returns its refunds name part by part. */
export function eventsOf(family: Family, rules: FigureRules, named?: Set<Named>): FigureEvent[] {
  const { order, payments } = family;
  const out: FigureEvent[] = [];
  const rates: Record<string, number> = {};
  const shares = sharesOf(order, rules, rates);
  const cardsRate = rules.cardsTax === 'sold' ? (rules.rateOf('cards') ?? 0) : null;

  /** Money by one way. A gift card whose tax was due when it was sold is no money, but a sale taken back. */
  const byWay = (line: string, amount: number): Figures => {
    const to: Figures = {};
    if (line !== 'cards' || cardsRate === null) pay(to, line, amount);
    else {
      const tax = taxInside(amount, cardsRate);
      add(to, 'cards', -(amount - tax), -tax);
      to['r.cards'] = cardsRate;
    }
    return to;
  };

  const taken = inTime(payments.filter((one) => !one.minus));
  const backs = backsOf(family);

  // The tip as it stands now goes to the last payment, where the payments do not say it.
  const tips = taken.reduce((sum, one) => sum + one.tip, 0);
  const extra = order.tipNow === null || taken.length === 0 ? 0 : order.tipNow - tips;
  const last = [...taken].reverse().find((one) => !one.undone)?.key ?? null;
  let tipped = 0;
  for (const one of taken) {
    const tip = one.undone ? 0 : one.tip + (one.key === last ? extra : 0);
    const figures = byWay(one.line, one.undone ? 0 : one.amount + tip - one.undated);
    if (tip !== 0) add(figures, 'tips', tip, 0);
    tipped += tip;
    out.push({ row: 'payment', key: one.key, aspect: 'money', when: one.day === null ? 'seen' : 'own', day: one.day, figures: tidy(figures) });
  }
  if (order.rest !== null && order.rest.amount !== 0) out.push({ row: 'order', key: order.key, aspect: 'money', when: order.rest.day === null ? 'seen' : 'own', day: order.rest.day, figures: tidy(byWay(order.rest.line, order.rest.amount)) });

  // What the sale is. Money kept without one is income at the order's own rate.
  let sale: Share[] = [];
  /** What each payment brings of a sale that counts only as far as it was paid, and money owed again takes; and the money taken with no payment, under ''. */
  const brings = new Map<string, Figures>();
  if (order.is === 'sold' && rules.asEntered === true && order.total > 0) {
    let [money, before] = [0, shares.map(() => ({ gross: 0, tax: 0 }))];
    const next = (key: string, amount: number): void => {
      money += amount;
      const now = partOf(shares, Math.min(Math.max(money, 0), order.total), order.total);
      const figures: Figures = {};
      shares.forEach((one, i) => add(figures, one.line, now[i]!.gross - now[i]!.tax - (before[i]!.gross - before[i]!.tax), now[i]!.tax - before[i]!.tax));
      brings.set(key, tidy({ ...figures, ...rates }));
      before = now;
    };
    const steps = [
      ...taken.flatMap((one) => (one.undone ? [] : [{ at: one.at, key: `payment ${one.key}`, adds: one.amount }])),
      ...backs.flatMap((one) => (one.early ? [{ at: one.at, key: `${one.row} ${one.key}`, adds: one.turns === null ? -one.went : one.went }] : [])),
    ];
    for (const one of inTime(steps)) next(one.key, one.adds);
    if (order.rest !== null) next('', order.rest.amount);
    sale = shares.map((one, i) => ({ ...one, ...before[i]! }));
  } else if (order.is === 'sold') sale = shares;
  else if (order.is === 'kept') {
    const kept = taken.reduce((sum, one) => sum + (one.undone ? 0 : one.amount), 0) + (order.rest?.amount ?? 0);
    const as = shares.find((one) => one.as === 'sales') ?? shares.find((one) => one.as !== 'cards');
    // At more than one rate: as the order has them. Nothing left on it: at the first.
    const each = as === undefined ? [] : shares.filter((one) => one.as === as.as && one.gross > 0);
    const those = each.length > 1 ? each : as === undefined ? [] : [each[0] ?? as];
    const parts = shareOut(kept, those.map((one) => one.gross), those.map(() => Math.max(kept, 0)));
    if (kept !== 0) sale = those.map((one, i) => ({ ...one, gross: those.length === 1 ? kept : parts[i]! })).map((one) => ({ ...one, tax: one.rate === null ? 0 : taxInside(one.gross, one.rate) }));
  }
  if (order.is !== 'none') {
    const figures: Figures = {};
    const asEntered = order.is === 'sold' && rules.asEntered === true && order.total > 0;
    if (!asEntered) for (const one of sale) add(figures, one.line, one.gross - one.tax, one.tax);
    out.push({ row: 'order', key: order.key, aspect: 'sale', when: order.is === 'sold' && order.soldDay !== null ? 'own' : 'seen', day: order.is === 'sold' ? order.soldDay : null, figures: asEntered ? (brings.get('') ?? {}) : tidy({ ...figures, ...rates }) });
  }

  // What came back, in the order it did: each part gives back no more than it had, and the last one all that is left.
  // A tip goes back last, and only where more goes back than the sale has left.
  const room = [...sale, ...(tipped > 0 ? [{ part: null, as: 'tips', line: 'tips', gross: tipped, tax: 0, rate: null }] : [])].map((one) => ({ ...one, left: one.gross, taxLeft: one.tax }));
  const gave = new Map<string, { gross: number[]; tax: number[] }>();
  const returns = namedOf(order, backs);
  const giveBack = (amount: number, how: Pick<RefundFigures, 'tax' | 'only' | 'weights' | 'back'>, key: string, its?: Named): Figures => {
    const cameBack = room.map((one) => (one.part === null ? null : (how.back?.[one.part] ?? null)));
    const parted = its !== undefined;
    const weights = room.map((one, i) => (parted ? Math.max(0, cameBack[i]?.gross ?? 0) : one.as === 'rounding' || one.as === 'tips' ? 0 : how.weights !== null ? Math.max(0, how.weights[one.as] ?? 0) : how.only !== null ? (how.only.includes(one.as) ? one.gross : 0) : one.gross));
    // A refund says where it can never go: what fits nowhere stays open, and is seen.
    const rooms = room.map((one) => (how.only !== null && one.as !== 'rounding' && one.as !== 'tips' && !how.only.includes(one.as) ? 0 : Math.max(0, one.left)));
    const gross = parted ? byName(amount, how, its, weights, rooms) : shareOut(amount, weights, rooms);
    const taxed = gross.reduce((sum, one, i) => sum + (room[i]!.rate === null ? 0 : one), 0);
    const figures: Figures = {};
    const tax = gross.map((one, i) => {
      const from = room[i]!;
      if (from.rate === null || one === 0) return 0;
      if (one === from.left) return from.taxLeft;
      const came = cameBack[i];
      if (parted && came != null && came.gross > 0 && came.tax !== null) return Math.min(Math.max(share(came.tax, one, came.gross), 0), from.taxLeft);
      const upTo = how.tax !== null ? share(how.tax, one, taxed) : share(from.tax, from.gross - from.left + one, from.gross) - (from.tax - from.taxLeft);
      return Math.min(Math.max(upTo, 0), from.taxLeft);
    });
    gross.forEach((one, i) => {
      room[i]!.left -= one;
      room[i]!.taxLeft -= tax[i]!;
      add(figures, room[i]!.line, -(one - tax[i]!), -tax[i]!);
    });
    gave.set(key, { gross, tax });
    return tidy(figures);
  };

  /** Shares out what a refund handed out by what its row names. More than that is of the parts it has no sum for, then a tip; only then of any other. */
  function byName(amount: number, how: Pick<RefundFigures, 'back'>, its: Named, weights: readonly number[], rooms: readonly number[]): number[] {
    if (!its.turned) named?.add(its);
    const left = room.map((one) => (one.part === null ? 0 : (its.left[one.part] ?? 0)));
    const more = amount - left.reduce((sum, one) => sum + one, 0);
    let gross: number[];
    if (more <= its.slack) gross = shareOut(amount, more < amount ? left : weights, rooms);
    else {
      gross = left.map((one, i) => Math.min(one, rooms[i]!));
      let rest = amount - gross.reduce((sum, one) => sum + one, 0);
      const put = (most: readonly number[]): number => {
        const mine = shareOut(Math.min(rest, most.reduce((sum, one) => sum + one, 0)), most, most);
        const sum = mine.reduce((all, one) => all + one, 0);
        gross = gross.map((one, i) => one + mine[i]!);
        rest -= sum;
        return sum;
      };
      its.unnamed += put(room.map((one, i) => (one.part !== null && one.as !== 'rounding' && how.back?.[one.part] == null ? rooms[i]! - gross[i]! : 0)));
      its.tips += put(room.map((one, i) => (one.as === 'tips' ? rooms[i]! : 0)));
      its.guessed += put(rooms.map((one, i) => one - gross[i]!));
    }
    room.forEach((one, i) => {
      if (one.part !== null && its.left[one.part] !== undefined) its.left[one.part] = Math.max(0, its.left[one.part]! - gross[i]!);
    });
    return gross;
  }

  const saleDay = order.is === 'sold' ? order.soldDay : null;
  const later = (day: string | null): Pick<FigureEvent, 'when' | 'day'> => (day === null || order.is !== 'sold' || saleDay === null ? { when: 'seen', day } : { when: 'own', day: day > saleDay ? day : saleDay });
  for (const one of backs) {
    const amount = one.went;
    const money = byWay(one.line, one.turns === null ? -amount : amount);
    out.push({ row: one.row, key: one.key, aspect: 'money', when: one.day === null ? 'seen' : 'own', day: one.day, figures: tidy(money) });
    if (order.is === 'none') continue;
    let figures: Figures = {};
    // The total stands, and it was to be paid once more: only money.
    if (one.early) figures = brings.get(`${one.row} ${one.key}`) ?? {};
    else if (one.turns === null) figures = amount === 0 ? {} : giveBack(amount, one, one.row === 'payment' ? `payment:${one.key}` : one.key, one.row === 'refund' ? returns.get(one.key) : undefined);
    else {
      const turned = gave.get(one.turns);
      turned?.gross.forEach((gross, i) => {
        room[i]!.left += gross;
        room[i]!.taxLeft += turned.tax[i]!;
        add(figures, room[i]!.line, gross - turned.tax[i]!, turned.tax[i]!);
      });
      figures = tidy(figures);
    }
    out.push({ row: one.row, key: one.key, aspect: 'sale', ...later(one.day), figures });
  }
  // Money given back that is only a figure on its payment: nobody knows the day.
  if (order.is !== 'none') {
    // Where it is owed again: what more came than the total has paid for it once more, whenever that was.
    let paidAgain = order.is !== 'sold' || order.owedAgainBefore === undefined ? 0 : Math.max(0, taken.reduce((sum, one) => sum + (one.undone ? 0 : one.amount), 0) + (order.rest?.amount ?? 0) - owedAgain(backs) - order.total);
    for (const one of taken) {
      const share = brings.get(`payment ${one.key}`);
      const again = one.undone ? 0 : Math.min(one.undated, paidAgain);
      paidAgain -= again;
      const lost = one.undone ? 0 : one.undated - again;
      if (share !== undefined) out.push({ row: 'payment', key: one.key, aspect: 'share', ...later(one.day), figures: share });
      out.push({ row: 'payment', key: one.key, aspect: 'sale', ...later(one.day), figures: lost === 0 ? {} : giveBack(lost, { tax: null, only: null, weights: null }, `less:${one.key}`) });
    }
  }
  return out;
}

/** What of a ledger of gift cards goes to the books: the way its money came, or no money at all. */
export type CardWay = { is: 'money'; line: string } | { is: 'other' };
/**
 * What is owed on gift cards grows, or shrinks, by `amount`: against the money
 * that came for it, or against one line for corrections and cards that ended.
 * Where the tax of a card is due when it is sold, both sides carry it.
 */
export function cardFigures(amount: number, way: CardWay, rules: FigureRules): Figures {
  const rate = rules.cardsTax === 'sold' ? (rules.rateOf('cards') ?? 0) : null;
  const tax = rate === null ? 0 : taxInside(amount, rate);
  const out: Figures = { cards: [amount - tax, tax], ...(rate === null ? {} : { 'r.cards': rate }) };
  if (way.is === 'money') pay(out, way.line, amount);
  else add(out, 'cards-other', -(amount - tax), -tax);
  return tidy(out);
}
/** What these figures do to what is owed on cards. */
export function onCards(figures: Figures): number {
  const [line, used] = [figures['cards'], figures['m.cards']];
  return (Array.isArray(line) ? line[0] + line[1] : 0) - (typeof used === 'number' ? used : 0);
}

/** Cash counted less cash expected. */
export const drawerFigures = (over: number): Figures => tidy({ over: [over, 0], 'm.cash': over });

/**
 * What is open of an order, split as the order is. Only money that is here for
 * a sale still to come carries tax; a sale still to be paid has its tax already.
 */
export function openSplit(order: OrderFigures, open: number, rules: FigureRules, taxed: boolean): Figures {
  if (open === 0) return {};
  const shares = sharesOf(order, rules, {}).filter((one) => one.gross > 0 && one.as !== 'rounding');
  const whole = shares.reduce((sum, one) => sum + one.gross, 0);
  if (!taxed || open < 0 || whole <= 0 || !order.parts.some(isTaxed)) return { open: [open, 0] };
  const out: Figures = {};
  let [seen, given] = [0, 0];
  for (const one of shares) {
    seen += one.gross;
    const upTo = share(open, seen, whole);
    const mine = upTo - given;
    given = upTo;
    if (one.rate === null || one.as === 'cards') add(out, 'open', mine, 0);
    else {
      const tax = share(mine, one.tax, one.gross);
      add(out, `open.${String(rateBp(one.rate))}`, mine - tax, tax);
    }
  }
  return tidy(out);
}

export type Differs = 'order-total' | 'order-paid' | 'refund-total';

/** Checks 1 to 3: whether an order's own rows say the same thing twice. Null: they do. `off`: its refunds that count here. */
export function wrongWith(family: Family, off: readonly RefundOff[] = []): Differs | null {
  const { order, payments, refunds } = family;
  if (order.is === 'sold' && Math.abs(over(order)) > 1) return 'order-total';
  if (off.some((one) => one.wrong)) return 'refund-total';
  if (order.paid === null) return null;
  let paid = 0;
  for (const one of payments) paid += one.minus ? -one.amount : one.amount - (order.paidLeftIn ? 0 : one.less);
  if (!order.paidLeftIn) for (const one of refunds) if (one.counted && one.turns === null) paid -= one.amount;
  return paid === order.paid || paid === order.paid + (order.triedIn ?? 0) ? null : 'order-paid';
}
