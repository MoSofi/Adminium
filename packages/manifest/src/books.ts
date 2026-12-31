// SPDX-License-Identifier: MIT
/**
 * WHAT AN APP HAS FOR THE BOOKS: which of its rows are sales, and which are money.
 *
 * A business keeps its books elsewhere (Xero, QuickBooks, its adviser). A till's
 * day goes there as ONE entry, and an invoice as an invoice. The app only names
 * the columns; Adminium reads them, adds up the day and proves it, and whoever
 * connects the books says which account each line goes to.
 *
 * Four places say it:
 *  - `books.takings`: orders, tickets and purchases, a day at a time. Their
 *    payments and refunds are the ones `payments.payables` names already;
 *  - `addOn.shapes[].books`: an invoice, said once by the add-on whose shape it
 *    is. An app that builds its table on the shape says nothing;
 *  - `books.invoices`: the same words, by an app that keeps its invoices in a
 *    table of its own. Its rows are issued as a shape's are: one original
 *    each, and no number before that can be made. The accounting export does
 *    not read them yet;
 *  - `books.cards`: an add-on that sells gift cards on a page of its own. Each
 *    row of its ledger says which way the money came, or that it is an app's.
 *
 * Every state of an order stands in one list and in one only (`sold`, `kept`,
 * `none`), so a state added later is not left out of the books in silence. A
 * rate is read, never worked out from a sum: a row that does not add up to its
 * own `total` stops the day, with the row named. An order with more than one
 * rate says the same kind of part once for each.
 *
 * Pure.
 */
import { z } from 'zod';

import { issuedToOf, type IssuedToView } from './issued-to.js';
import { personalColumn } from './public-access.js';
import { refSchema, type ColumnShape, type ReferenceIssue, type TableIndex } from './refs.js';
import { isShapePayable, type SavedPayable, type SavedPayableEntry } from './saved-parts.js';

/** The most kinds of takings one app declares. */
export const BOOKS_TAKINGS_MAX = 8;
/** What a part of an order is, for the books. */
export const BOOKS_PARTS = ['sales', 'delivery', 'packs', 'memberships', 'cards'] as const;
export type BooksPartKind = (typeof BOOKS_PARTS)[number];
/** `sold.at`: the sale is dated by the payment that filled it. */
export const BOOKS_AT_PAID = 'paid';

const state = z.string().min(1).max(64);
const states = z.array(state).min(1).max(32);
const chosen = z.object({ column: refSchema, in: states }).strict();

const partSchema = z
  .object({
    as: z.enum(BOOKS_PARTS),
    /** A sum without tax, with the columns of its tax and its rate in percent. */
    net: refSchema.optional(),
    /** The tax column beside `net`; or, beside `amount`, whether tax is `inside` it (at the rate it is matched with) or there is `none`. */
    tax: refSchema.optional(),
    rate: refSchema.optional(),
    /** A sum that is not split here. */
    amount: refSchema.optional(),
    /** Where it was sold, such as a state: only for tax that comes on top. */
    place: refSchema.optional(),
    /** What a refund gave back of this part: columns of the refund's own row, or of the row it links to (`refunds.via`). `amount` has its tax in it. Where they come to less than was handed out, the rest is of the parts without `back` that a refund can give back (`only`), then a tip. Where there is neither, and more than one tax rate, the day is held; any other difference is said with the entry. */
    back: z.object({ net: refSchema.optional(), tax: refSchema.optional(), amount: refSchema.optional() }).strict().optional(),
  })
  .strict();
export type BooksPart = z.infer<typeof partSchema>;

const moneySchema = z
  .object({
    /** The payment's amount, where the books need another column than the payable names. */
    amount: refSchema.optional(),
    /** The payment's own tip. */
    tips: refSchema.optional(),
    /** The order's tip as it stands now: what the payments do not name of it goes to the last payment. */
    tipNow: refSchema.optional(),
    /** Money given back that a payment keeps as a figure. */
    less: z.array(refSchema).min(1).max(3).optional(),
    /** Payment rows that are money given back. */
    minus: chosen.optional(),
    /** Payments that went back by themselves, with no refund row: they count as nothing while the order reads so. */
    undone: z.object({ method: z.array(state).min(1).max(8), when: z.object({ column: refSchema, in: z.array(z.union([state, z.number().int()])).min(1).max(32) }).strict() }).strict().optional(),
  })
  .strict();

const refundsSchema = z
  .object({
    /** When a refund was made: the refund table's own moment. */
    at: refSchema.optional(),
    /** When the money of one that was only asked for went. Where it is empty, `at` stands. */
    done: refSchema.optional(),
    /** How it was given back. Left out: the way its payment came. */
    way: refSchema.optional(),
    /** The tax in it. Left out: like its order. */
    tax: refSchema.optional(),
    /** The parts a refund can ever give back. */
    only: z.array(z.enum(BOOKS_PARTS)).min(1).max(6).optional(),
    /** The refund's link to the row that says what came back, and that row's sum for each part. */
    via: refSchema.optional(),
    parts: z.partialRecord(z.enum(BOOKS_PARTS), refSchema).optional(),
    /** One made before `sold.at` is only money: the order's total stands, and what went back is owed again. Left out: every refund takes its part of the sale with it. */
    beforeSale: z.literal('money').optional(),
  })
  .strict();

export const booksTakingsSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{0,23}$/, 'an id is kebab-case, at most 24 characters'),
    table: refSchema,
    /** What people call one: the ticket's or the order's number. */
    number: refSchema,
    sold: z.object({ when: chosen, at: refSchema }).strict(),
    /** States without a sale in which money not given back stays with the business: a deposit after a no-show. */
    kept: states.optional(),
    /** States in which nothing is booked. */
    none: states.optional(),
    total: refSchema,
    parts: z.array(partSchema).min(1).max(6),
    /**
     * Each order says its own tax rate, in the `rate` beside its `net` and `tax`, so the owner is not asked whether all
     * have one. An empty rate with no tax beside it: the sum has its tax inside, at the rate its line is matched with.
     * An empty rate beside a tax stops the day, with the order named. Not said where `rate` is the shop's one rate.
     */
    ownRate: z.literal(true).optional(),
    money: moneySchema.optional(),
    /** The order's own sum of its payments, and whether what was given back is still in it. */
    paid: z.object({ column: refSchema, refunds: z.enum(['left-in', 'taken-off']) }).strict().optional(),
    /** Money taken with no payment row, as it was paid and when. */
    rest: z.object({ amount: refSchema, way: z.array(refSchema).min(1).max(2), at: refSchema }).strict().optional(),
    refunds: refundsSchema.optional(),
    /** Some businesses don't enter every payment here: ask the owner, and on a no count a sale only as far as its money was entered. */
    unentered: z.literal('ask').optional(),
  })
  .strict();
export type BooksTakings = z.infer<typeof booksTakingsSchema>;

/** Cash counted less cash expected, of a drawer or a shift that is closed. */
export const booksDrawerSchema = z.object({ table: refSchema, amount: refSchema, at: refSchema }).strict();
export type BooksDrawer = z.infer<typeof booksDrawerSchema>;

const ways = z.array(state).min(1).max(16);
/** Gift cards an add-on sells, tops up, corrects and ends on a page of its own. */
export const booksCardsSchema = z
  .object({
    /** One row for each change of what is owed on cards. */
    table: refSchema,
    /** What is owed grows by it, or shrinks. */
    amount: refSchema,
    at: refSchema,
    /** Which table a row came from. One that names no way and comes from another's table is an app's. */
    source: refSchema.optional(),
    way: z
      .object({
        column: refSchema,
        /** Money, by the way it came. */
        money: ways,
        /** No money: a correction, a card that ended. All of these go to one line. */
        other: ways.optional(),
        /** An app books it, or has booked it. */
        elsewhere: ways.optional(),
        /** Value taken over from another system, whichever table the row names and however old it is: the books hold it already. */
        brought: ways.optional(),
      })
      .strict(),
    /** What is left on each card: the start, and the proof of every month. */
    balances: z.object({ table: refSchema, amount: refSchema }).strict(),
  })
  .strict();
export type BooksCards = z.infer<typeof booksCardsSchema>;

/** An invoice, as an add-on's shape says it once for every app built on it. Every column is one of a part of the shape. */
export const shapeBooksSchema = z
  .object({
    document: z
      .object({
        number: refSchema,
        day: refSchema,
        due: refSchema.optional(),
        currency: refSchema,
        /** The states in which it is sent, and in which it counts no more. */
        when: chosen,
        void: chosen.optional(),
        net: refSchema,
        tax: refSchema,
        total: refSchema,
        /** The one rate of the invoice, in percent; or its lines, each with its own. */
        rate: refSchema.optional(),
        /** `taxBy`: a text of the invoice. Where it says `rate`, the tax is worked out once for each rate, from all its lines together. */
        lines: z.object({ part: refSchema, net: refSchema, tax: refSchema, rate: refSchema, exempt: refSchema.optional(), taxBy: refSchema.optional() }).strict().optional(),
        /** Why there is no tax: reverse charge, exempt, or a rate of 0 % by law (`solar-zero-rate`), which is booked as a sale at 0 %. */
        note: refSchema.optional(),
      })
      .strict(),
    payments: z
      .object({
        part: refSchema,
        day: refSchema,
        amount: refSchema,
        less: z.array(refSchema).min(1).max(3).optional(),
        method: refSchema,
        provider: refSchema.optional(),
        unless: refSchema.optional(),
      })
      .strict()
      .optional(),
    /**
     * Credit notes on the invoice. `rate`: the one rate, in percent, a note
     * takes its amount back of; of a note that leaves it empty, and of all of
     * them without the word, the amount is divided as the invoice is.
     */
    credits: z.object({ part: refSchema, number: refSchema, day: refSchema, amount: refSchema, rate: refSchema.optional() }).strict().optional(),
  })
  .strict();
export type ShapeBooks = z.infer<typeof shapeBooksSchema>;

/**
 * An app's own invoices, in the words of a shape. `table`, and each `part`, is
 * a table of the app. What says of a payment which invoice it is for is the
 * app's `payments.payables`, so there is no word for it here.
 */
export const booksInvoicesSchema = shapeBooksSchema.omit({ payments: true }).extend({ table: refSchema }).strict();
export type BooksInvoices = z.infer<typeof booksInvoicesSchema>;

export const booksSchema = z
  .object({
    /** An app's. */
    takings: z.array(booksTakingsSchema).min(1).max(BOOKS_TAKINGS_MAX).optional(),
    drawers: z.array(booksDrawerSchema).min(1).max(4).optional(),
    /** An app's own invoices, where they stand on no add-on's shape. */
    invoices: booksInvoicesSchema.optional(),
    /** An add-on's. */
    cards: booksCardsSchema.optional(),
  })
  .strict();
export type Books = z.infer<typeof booksSchema>;

type Column = ColumnShape & { rules?: Record<string, unknown> | undefined };

interface BooksTable {
  ref: string;
  columns: readonly Column[];
  builtOn?: string | undefined;
  private?: unknown;
  access?: unknown;
  readLog?: unknown;
  special?: unknown;
}

interface BooksManifest {
  kind?: string | undefined;
  books?: Books | undefined;
  payments?: { payables?: readonly SavedPayableEntry[] | undefined } | undefined;
  requiredSchema?: { tables: readonly BooksTable[] } | undefined;
}

/** What `books.invoices` is checked against besides: who an app's documents are for. */
type InvoicesManifest = BooksManifest & IssuedToView;

const MONEY: ReadonlySet<string> = new Set(['money', 'decimal']);
const MOMENT = 'timestamptz';
type Path = (string | number)[];
type Check = (table: string, ref: string, path: Path, ok: (column: Column) => boolean, what: string) => Column | undefined;

/** The payable an entry's payments are read by. */
export function booksPayable(m: BooksManifest, table: string): SavedPayable | null {
  const found = (m.payments?.payables ?? []).find((entry) => entry.table === table);
  return found === undefined || isShapePayable(found) ? null : found;
}

const money = (column: Column): boolean => MONEY.has(column.type);
const words = (column: Column): boolean => column.type === 'enum' || column.type === 'text';

function columnCheck(index: TableIndex, tables: ReadonlyMap<string, BooksTable>, issue: (path: Path, message: string) => void): Check {
  return (table, ref, path, ok, what) => {
    const found = index.column(table, ref) as Column | undefined;
    if (found === undefined) {
      issue(path, `"${table}.${ref}" is not a column`);
      return undefined;
    }
    if (!ok(found)) issue(path, `"${table}.${ref}" is not ${what}`);
    const own = tables.get(table);
    if (found.rules?.['secret'] === true || (own !== undefined && personalColumn(own as never, ref) !== null)) issue(path, `"${table}.${ref}" holds personal data, and nothing of a person goes into a day's books`);
    return found;
  };
}

/** Why nobody's books read this table. Null: they may. */
const keptFrom = (table: BooksTable): string | null => (table.private === true ? 'private' : table.readLog !== undefined ? 'read-logged' : table.special !== undefined ? 'special' : null);

/** What is wrong with one part of an order. */
function partIssues(entry: BooksTakings, at: (...rest: Path) => Path, check: Check, issue: (path: Path, message: string) => void): void {
  const said = new Map<string, BooksPart[]>();
  entry.parts.forEach((part, p) => {
    const here = (...rest: Path) => at('parts', p, ...rest);
    const before = said.get(part.as) ?? [];
    if (before.length > 0) {
      // Its rate tells one from the other in the books. Two sums without one would be the same line twice.
      if ([...before, part].some((one) => one.net === undefined)) issue(here('as'), `"${part.as}" is a part of this order already: it stands once for each tax rate, each with its own "net", "tax" and "rate", or once with one "amount"`);
      for (const key of ['net', 'tax'] as const) if (part[key] !== undefined && before.some((one) => one[key] === part[key])) issue(here(key), `"${part[key]}" is the sum of another "${part.as}" already: it would be booked twice`);
      if ((part.back === undefined) !== (before[0]!.back === undefined)) issue(here('back'), `say "back" at every "${part.as}" of this order, or at none`);
    }
    said.set(part.as, [...before, part]);
    if ((part.net === undefined) === (part.amount === undefined)) {
      issue(here(), `"${part.as}" says either "net" with its "tax" and "rate", or one "amount"`);
      return;
    }
    if (part.amount !== undefined) {
      check(entry.table, part.amount, here('amount'), money, 'a sum of money');
      if (part.rate !== undefined) issue(here('rate'), `a rate is said beside "net" and "tax": an "amount" is split at the rate it is matched with, or not at all`);
      if (part.place !== undefined) issue(here('place'), 'a place is said only where the tax comes on top: beside "net", "tax" and "rate"');
      if (part.as === 'cards') {
        if (part.tax !== undefined) issue(here('tax'), 'a gift card sold names no tax: whoever keeps the books says when its tax is due');
      } else if (part.tax !== 'inside' && part.tax !== 'none') issue(here('tax'), `"${part.as}" says whether tax is "inside" its amount, or there is "none"`);
      return;
    }
    if (part.as === 'cards') issue(here(), 'a gift card sold is one "amount", with no tax: whoever keeps the books says when its tax is due');
    check(entry.table, part.net!, here('net'), money, 'a sum of money');
    if (part.tax === undefined) issue(here(part.rate === undefined ? 'net' : 'rate'), part.rate === undefined ? 'a sum without tax names the column of its tax' : 'a rate stands beside the tax it made: name the column in "tax"');
    else check(entry.table, part.tax, here('tax'), money, 'a sum of money');
    if (part.tax !== undefined && part.rate === undefined) issue(here('tax'), 'a tax names its rate, in percent: it is never worked out from the sums');
    if (part.rate !== undefined) check(entry.table, part.rate, here('rate'), (c) => MONEY.has(c.type) || c.type === 'int', 'a number of percent');
    if (part.place !== undefined) check(entry.table, part.place, here('place'), words, 'a short text or a choice');
  });
  if (entry.kept !== undefined && entry.parts.every((part) => part.as === 'cards')) issue(at('kept'), 'money kept is income, and this order has no part that is a sale');
}

function takingsIssues(m: BooksManifest, entry: BooksTakings, e: number, tables: ReadonlyMap<string, BooksTable>, check: Check, issue: (path: Path, message: string) => void): void {
  const at = (...rest: Path): Path => ['books', 'takings', e, ...rest];
  const table = tables.get(entry.table);
  if (table === undefined) return issue(at('table'), `"${entry.table}" is not a table of this manifest`);
  if (table.builtOn?.startsWith('invoices/') === true) return issue(at('table'), `"${entry.table}" is built on an invoice, which goes to the books one by one: the shape says how, and the app nothing`);
  const kept = keptFrom(table);
  if (kept !== null) return issue(at('table'), `"${entry.table}" is ${kept}: its rows are read for nobody's books`);

  check(entry.table, entry.number, at('number'), (c) => ['text', 'int', 'bigint', 'enum'].includes(c.type), 'a number or a text');
  check(entry.table, entry.total, at('total'), money, 'a sum of money');
  const column = check(entry.table, entry.sold.when.column, at('sold', 'when', 'column'), (c) => c.type === 'enum', 'a choice of states');
  if (entry.sold.at !== BOOKS_AT_PAID) check(entry.table, entry.sold.at, at('sold', 'at'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  if (column?.type === 'enum') {
    const list = { sold: entry.sold.when.in, kept: entry.kept ?? [], none: entry.none ?? [] };
    const seen = new Map<string, string>();
    for (const [name, values] of Object.entries(list)) {
      const path = name === 'sold' ? at('sold', 'when', 'in') : at(name);
      for (const value of values) {
        if (!(column.enum ?? []).includes(value)) issue(path, `"${value}" is not one of "${column.ref}"'s values`);
        const before = seen.get(value);
        if (before !== undefined) issue(path, `"${value}" is in "${before}"${before === name ? ' twice' : ` and in "${name}"`}: a state is sold, or money kept, or nothing yet`);
        seen.set(value, name);
      }
    }
    const missing = (column.enum ?? []).filter((value) => !seen.has(value));
    if (missing.length > 0) issue(at('sold', 'when'), `"${column.ref}" may also be ${missing.map((value) => `"${value}"`).join(', ')}: say it in "sold", "kept" or "none"`);
  }
  partIssues(entry, at, check, issue);
  if (entry.ownRate !== undefined && entry.parts.every((part) => part.rate === undefined)) issue(at('ownRate'), 'an order that says its own tax rate has a part with "net", "tax" and "rate"');
  if (entry.unentered !== undefined && entry.sold.at === BOOKS_AT_PAID) issue(at('unentered'), 'a sale dated by its payment is always paid, so there is nothing to ask');
  if (entry.paid !== undefined) check(entry.table, entry.paid.column, at('paid', 'column'), money, 'a sum of money');
  if (entry.rest !== undefined) {
    check(entry.table, entry.rest.amount, at('rest', 'amount'), money, 'a sum of money');
    entry.rest.way.forEach((way, w) => check(entry.table, way, at('rest', 'way', w), words, 'a way to pay (a choice or a text)'));
    check(entry.table, entry.rest.at, at('rest', 'at'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  }

  const payable = booksPayable(m, entry.table);
  if (payable === null) return issue(at('table'), `"${entry.table}" is not one of this app's payable tables: its payments are read from payments.payables`);
  if (payable.payments.kind !== 'table') return issue(at('table'), `the payments of "${entry.table}" are not rows of this app, so no day could be proved by them: give the payable its own payments table`);
  const paid = payable.payments;
  const moment = paid.paidAt ?? paid.date;
  if (moment === undefined) issue(at('table'), `the payments of "${entry.table}" name no moment: say "paidAt" in payments.payables`);
  const m2 = entry.money;
  if (m2 !== undefined) {
    if (m2.amount !== undefined) check(paid.table, m2.amount, at('money', 'amount'), money, 'a sum of money');
    if (m2.tips !== undefined) check(paid.table, m2.tips, at('money', 'tips'), money, 'a sum of money');
    if (m2.tipNow !== undefined) check(entry.table, m2.tipNow, at('money', 'tipNow'), money, 'a sum of money');
    (m2.less ?? []).forEach((less, l) => check(paid.table, less, at('money', 'less', l), money, 'a sum of money'));
    if (m2.minus !== undefined) valuesFit(check(paid.table, m2.minus.column, at('money', 'minus', 'column'), (c) => c.type === 'enum', 'a choice'), m2.minus.in, at('money', 'minus', 'in'), issue);
    if (m2.undone !== undefined) {
      const method = check(paid.table, paid.method.column, at('money', 'undone', 'method'), words, 'a way to pay');
      valuesFit(method, m2.undone.method, at('money', 'undone', 'method'), issue);
      valuesFit(check(entry.table, m2.undone.when.column, at('money', 'undone', 'when', 'column'), (c) => c.type === 'enum' || c.type === 'int' || c.type === 'text', 'a choice or a number'), m2.undone.when.in, at('money', 'undone', 'when', 'in'), issue);
    }
  }

  const rows = payable.refunds?.model === 'rows' ? payable.refunds : null;
  const back = entry.refunds;
  const parted = entry.parts.some((part) => part.back !== undefined);
  if (rows === null) {
    if (back !== undefined || parted) issue(at('refunds'), `"${entry.table}" keeps no refunds as rows in payments.payables, so there is nothing to split`);
    return;
  }
  if (back?.at === undefined) issue(at('refunds'), `the refunds of "${entry.table}" are rows of "${rows.table}": name the moment one was made in "refunds.at", so that it stands on its own day`);
  else check(rows.table, back.at, at('refunds', 'at'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  if (back?.done !== undefined) check(rows.table, back.done, at('refunds', 'done'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  if (back === undefined) return;
  if (back.way !== undefined) check(rows.table, back.way, at('refunds', 'way'), words, 'a way to pay (a choice or a text)');
  if (back.tax !== undefined) check(rows.table, back.tax, at('refunds', 'tax'), money, 'a sum of money');
  const has = new Set(entry.parts.map((part) => part.as));
  (back.only ?? []).forEach((as, o) => {
    if (!has.has(as)) issue(at('refunds', 'only', o), `"${as}" is no part of this order`);
  });
  if (back.tax !== undefined && !entry.parts.some((part) => part.net !== undefined && (back.only ?? [part.as]).includes(part.as))) issue(at('refunds', 'tax'), 'a refund\'s own tax belongs to a part with a "tax" column, and no part it gives back has one');
  const several = [...new Set(entry.parts.filter((part, p) => entry.parts.some((other, o) => o !== p && other.as === part.as)).map((part) => part.as))];
  for (const as of several) {
    if (back.tax !== undefined && (back.only ?? [as]).includes(as)) issue(at('refunds', 'tax'), `"${as}" has more than one tax rate, and one tax does not say which came back: name what came back of each in its "back"`);
    if (back.parts?.[as] !== undefined) issue(at('refunds', 'parts', as), `"${as}" has more than one tax rate, and one sum does not say which came back: name what came back of each in its "back"`);
  }
  if (parted) {
    if (back.tax !== undefined || back.parts !== undefined) issue(at('refunds'), 'what came back is said at each part ("back"), or in "tax" or "parts" here, not in both');
    const link = back.via === undefined ? undefined : check(rows.table, back.via, at('refunds', 'via'), (c) => c.type === 'fk', 'a link to the row that says what came back');
    const table = back.via === undefined ? rows.table : link?.type === 'fk' ? link.references : undefined;
    entry.parts.forEach((part, p) => {
      if (part.back === undefined) return;
      const { net, tax, amount } = part.back;
      if ((amount === undefined) === (net === undefined) || (net === undefined) !== (tax === undefined)) issue(at('parts', p, 'back'), 'what came back is "net" with its "tax", or one "amount" with the tax in it');
      if (net !== undefined && part.net === undefined) issue(at('parts', p, 'back', 'net'), `"${part.as}" is one "amount", so what came back of it is one too`);
      if (back.only !== undefined && !back.only.includes(part.as)) issue(at('parts', p, 'back'), `"refunds.only" says that "${part.as}" is never given back`);
      if (table !== undefined) for (const [key, ref] of Object.entries({ net, tax, amount })) if (ref !== undefined) check(table, ref, at('parts', p, 'back', key), money, 'a sum of money');
    });
    return;
  }
  if ((back.via === undefined) !== (back.parts === undefined)) issue(at('refunds'), '"via" names the link to the row that says what came back, and "parts" its sums: say both or neither');
  if (back.via === undefined || back.parts === undefined) return;
  if (back.tax !== undefined || back.only !== undefined) issue(at('refunds'), 'a refund is split by its own "tax" and "only", or by the row it links to ("via", "parts"), not by both');
  const link = check(rows.table, back.via, at('refunds', 'via'), (c) => c.type === 'fk', 'a link to the row that says what came back');
  for (const [as, sum] of Object.entries(back.parts)) {
    if (!has.has(as as BooksPartKind)) issue(at('refunds', 'parts', as), `"${as}" is no part of this order`);
    if (link?.type === 'fk' && link.references !== undefined) check(link.references, sum, at('refunds', 'parts', as), money, 'a sum of money');
  }
}

function valuesFit(column: Column | undefined, values: readonly (string | number)[], path: Path, issue: (path: Path, message: string) => void): void {
  if (column?.type === 'int') for (const value of values) if (typeof value !== 'number') issue(path, `"${column.ref}" is a number, and "${value}" is not`);
  if (column?.type !== 'enum') return;
  for (const value of values) if (!(column.enum ?? []).includes(String(value))) issue(path, `"${String(value)}" is not one of "${column.ref}"'s values`);
}

/** What is wrong with the gift cards an add-on says it sells. */
function cardsIssues(cards: BooksCards, tables: ReadonlyMap<string, BooksTable>, check: Check, issue: (path: Path, message: string) => void): void {
  const at = (...rest: Path): Path => ['books', 'cards', ...rest];
  const { table, way, balances } = cards;
  for (const [ref, path] of [[table, at('table')], [balances.table, at('balances', 'table')]] as const) {
    const found = tables.get(ref);
    if (found === undefined) return issue(path, `"${ref}" is not a table of this manifest`);
    const kept = keptFrom(found);
    if (kept !== null) return issue(path, `"${ref}" is ${kept}: its rows are read for nobody's books`);
  }
  if (balances.table === table) return issue(at('balances', 'table'), 'what is left on each card stands in another table than what was done with it');
  check(table, cards.amount, at('amount'), money, 'a sum of money');
  check(table, cards.at, at('at'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  if (cards.source !== undefined) check(table, cards.source, at('source'), (c) => c.rules?.['tableRef'] === true, 'the name of a table (rules.tableRef)');
  check(balances.table, balances.amount, at('balances', 'amount'), money, 'a sum of money');
  if ((tables.get(table)!.columns.filter((column) => column.type === 'fk' && column.references === balances.table)).length !== 1) issue(at('balances', 'table'), `"${table}" has one link to "${balances.table}", so that each row is known to be of a card`);
  const column = check(table, way.column, at('way', 'column'), (c) => c.type === 'enum', 'a choice');
  if (column?.type !== 'enum') return;
  const seen = new Map<string, string>();
  for (const name of ['money', 'other', 'elsewhere', 'brought'] as const) {
    for (const value of way[name] ?? []) {
      if (!(column.enum ?? []).includes(value)) issue(at('way', name), `"${value}" is not one of "${column.ref}"'s values`);
      const before = seen.get(value);
      if (before !== undefined) issue(at('way', name), `"${value}" is in "${before}"${before === name ? ' twice' : ` and in "${name}"`}: a row is money, or none, or booked elsewhere, or brought over`);
      seen.set(value, name);
    }
  }
  const missing = (column.enum ?? []).filter((value) => !seen.has(value));
  if (missing.length > 0) issue(at('way'), `"${column.ref}" may also be ${missing.map((value) => `"${value}"`).join(', ')}: say it in "money", "other", "elsewhere" or "brought"`);
}

/** What is wrong with an app's own invoices: what a shape is checked for, and what only a table of an app can get wrong. */
function invoicesIssues(m: InvoicesManifest, words: BooksInvoices, tables: ReadonlyMap<string, BooksTable>): ReferenceIssue[] {
  const at = (...rest: Path): Path => ['books', 'invoices', ...rest];
  const { table, credits, document } = words;
  const out: ReferenceIssue[] = [];
  for (const [ref, path] of [[table, at('table')], [credits?.part, at('credits', 'part')], [document.lines?.part, at('document', 'lines', 'part')]] as const) {
    const found = ref === undefined ? undefined : tables.get(ref);
    if (ref === undefined) continue;
    if (found === undefined) {
      out.push({ path, message: `"${ref}" is not a table of this manifest` });
      continue;
    }
    const kept = keptFrom(found);
    if (kept !== null) out.push({ path, message: `"${ref}" is ${kept}: its rows are read for nobody's books` });
    if (found.builtOn !== undefined) out.push({ path, message: `"${ref}" is built on "${found.builtOn}", which says itself what an invoice is: leave it out here` });
    if (ref === table || !tables.has(table)) continue;
    if (found.columns.filter((column) => column.type === 'fk' && column.references === table).length !== 1) out.push({ path, message: `"${ref}" has one link to "${table}", so that each row is known to be of an invoice` });
  }
  if (out.length > 0) return out;
  // The original of an issued row is handed to whom it was issued to, and the app says who that is.
  if ((m.documents ?? []).some((one) => one.table === table && one.statement === undefined) && issuedToOf(m, table) === null) {
    out.push({ path: at('table'), message: `the rows of "${table}" are issued to somebody, and nothing says to whom, so nobody but the office could open their documents: name the column that holds the customer or their address in "issuedTo" of one of its "documents"` });
  }
  return [...out, ...shapeBooksIssues(words, Object.fromEntries(tables), table).map((one) => ({ ...one, path: at(...one.path.slice(1)) }))];
}

/** Everything wrong with what an app or an add-on says it has for the books. */
export function booksIssues(m: InvoicesManifest, index: TableIndex): ReferenceIssue[] {
  if (m.books === undefined) return [];
  const out: ReferenceIssue[] = [];
  const issue = (path: Path, message: string) => void out.push({ path, message });
  const tables = new Map((m.requiredSchema?.tables ?? []).map((table) => [table.ref, table]));
  const check = columnCheck(index, tables, issue);
  if (m.kind === 'add-on') {
    // A word that nothing reads is refused: whoever wrote it would think that it counts.
    for (const key of ['takings', 'drawers', 'invoices'] as const) if (m.books[key] !== undefined) issue(['books', key], `"${key}" is an app's word: of an add-on nobody reads it, and nothing of it would reach the books. An add-on says "cards", or "books" on a shape`);
    if (m.books.cards !== undefined) cardsIssues(m.books.cards, tables, check, issue);
    else if (m.books.takings === undefined && m.books.drawers === undefined && m.books.invoices === undefined) issue(['books'], 'say in "cards" what goes to the books, or leave "books" out');
    return out;
  }
  if (m.books.cards !== undefined) issue(['books', 'cards'], '"cards" is an add-on\'s word: an app says the gift cards it sells as a part of an order, in "takings"');
  if (m.books.takings === undefined && (m.books.invoices === undefined || m.books.drawers !== undefined)) issue(['books'], 'say in "takings" which rows are sales, or leave "books" out');
  if (m.books.invoices !== undefined) out.push(...invoicesIssues(m, m.books.invoices, tables));
  const [ids, taken] = [new Set<string>(), new Set<string>()];
  (m.books.takings ?? []).forEach((entry, e) => {
    if (ids.has(entry.id)) issue(['books', 'takings', e, 'id'], `"${entry.id}" is declared twice`);
    if (taken.has(entry.table)) issue(['books', 'takings', e, 'table'], `"${entry.table}" is in the takings already: its rows would be booked twice`);
    ids.add(entry.id);
    taken.add(entry.table);
    takingsIssues(m, entry, e, tables, check, issue);
  });
  const drawers = new Set<string>();
  (m.books.drawers ?? []).forEach((drawer, d) => {
    const at = (...rest: Path): Path => ['books', 'drawers', d, ...rest];
    if (!tables.has(drawer.table)) return issue(at('table'), `"${drawer.table}" is not a table of this manifest`);
    if (drawers.has(drawer.table) || taken.has(drawer.table)) issue(at('table'), `"${drawer.table}" is booked already`);
    drawers.add(drawer.table);
    check(drawer.table, drawer.amount, at('amount'), money, 'a sum of money');
    check(drawer.table, drawer.at, at('at'), (c) => c.type === MOMENT, 'a moment (timestamptz)');
  });
  return out;
}

/** Everything wrong with what a shape says of its invoice. `parts`: the shape's own, by name. */
export function shapeBooksIssues(books: ShapeBooks, parts: Readonly<Record<string, { columns: readonly Column[] }>>, main: string): ReferenceIssue[] {
  const out: ReferenceIssue[] = [];
  const issue = (path: Path, message: string) => void out.push({ path: ['books', ...path], message });
  const day = (c: Column) => ['date', 'timestamptz'].includes(c.type);
  const check = (part: string, ref: string, path: Path, ok: (c: Column) => boolean, what: string): Column | undefined => {
    const found = parts[part]?.columns.find((one) => one.ref === ref);
    if (parts[part] === undefined) return undefined;
    if (found === undefined) issue(path, `"${ref}" is not a column of the part "${part}"`);
    else if (!ok(found)) issue(path, `"${part}.${ref}" is not ${what}`);
    return found;
  };
  const known = (part: string, path: Path) => {
    if (parts[part] === undefined) issue(path, `the shape has no part "${part}"`);
  };
  known(main, ['document']);
  const { document } = books;
  const doc = (key: string, ref: string | undefined, ok: (c: Column) => boolean, what: string) => (ref === undefined ? undefined : check(main, ref, ['document', key], ok, what));
  doc('number', document.number, (c) => c.type === 'text', 'a text');
  doc('day', document.day, day, 'a day');
  doc('due', document.due, day, 'a day');
  doc('currency', document.currency, words, 'a currency code');
  for (const key of ['net', 'tax', 'total'] as const) doc(key, document[key], money, 'a sum of money');
  doc('rate', document.rate, (c) => MONEY.has(c.type) || c.type === 'int', 'a number of percent');
  doc('note', document.note, words, 'a text or a choice');
  for (const key of ['when', 'void'] as const) {
    const said = document[key];
    if (said !== undefined) valuesFit(check(main, said.column, ['document', key, 'column'], (c) => c.type === 'enum', 'a choice of states'), said.in, ['document', key, 'in'], issue);
  }
  for (const value of document.void?.in ?? []) if (document.void!.column === document.when.column && document.when.in.includes(value)) issue(['document', 'void', 'in'], `"${value}" is sent and void at once`);
  if ((document.rate === undefined) === (document.lines === undefined)) issue(['document'], 'an invoice says its one "rate", or its "lines" with a rate each');
  if (document.lines !== undefined) {
    const { part, net, tax, rate, exempt, taxBy } = document.lines;
    known(part, ['document', 'lines', 'part']);
    check(part, net, ['document', 'lines', 'net'], money, 'a sum of money');
    check(part, tax, ['document', 'lines', 'tax'], money, 'a sum of money');
    check(part, rate, ['document', 'lines', 'rate'], (c) => MONEY.has(c.type) || c.type === 'int', 'a number of percent');
    if (exempt !== undefined) check(part, exempt, ['document', 'lines', 'exempt'], words, 'a text or a choice');
    if (taxBy !== undefined) check(main, taxBy, ['document', 'lines', 'taxBy'], words, 'a text or a choice');
  }
  if (books.payments !== undefined) {
    const { part, ...paid } = books.payments;
    known(part, ['payments', 'part']);
    check(part, paid.day, ['payments', 'day'], day, 'a day');
    check(part, paid.amount, ['payments', 'amount'], money, 'a sum of money');
    (paid.less ?? []).forEach((less, l) => check(part, less, ['payments', 'less', l], money, 'a sum of money'));
    check(part, paid.method, ['payments', 'method'], words, 'a way to pay');
    if (paid.provider !== undefined) check(part, paid.provider, ['payments', 'provider'], words, 'a text');
    if (paid.unless !== undefined) check(part, paid.unless, ['payments', 'unless'], (c) => c.type === 'bool', 'a yes or no');
  }
  if (books.credits !== undefined) {
    const { part, number, day: on, amount, rate } = books.credits;
    known(part, ['credits', 'part']);
    check(part, number, ['credits', 'number'], (c) => c.type === 'text', 'a text');
    check(part, on, ['credits', 'day'], day, 'a day');
    check(part, amount, ['credits', 'amount'], money, 'a sum of money');
    if (rate !== undefined) check(part, rate, ['credits', 'rate'], (c) => MONEY.has(c.type) || c.type === 'int', 'a number of percent');
  }
  return out;
}

/** The part of an invoice's shape its document is: the one other parts link to. */
export const BOOKS_DOCUMENT_PART = 'document';
