// SPDX-License-Identifier: MIT
/**
 * What an app has for the books, as the desk asks for it. Whoever reads an
 * app's rows implements {@link BooksSources}; the desk matches the lines to
 * accounts, asks the owner's switches, and sends.
 *
 * A source speaks of LINES (`sales.1900`, `cash`), never of accounts: which
 * account a line goes to is the owner's to say, and may change.
 */
import type { AccountingDocumentKind, AccountingParty } from '@adminium/add-on-contracts';
import type { BooksSeenPart, OutsideChannel, OutsidePart, OutsideSend, PartFigures } from '@adminium/meta';

import type { NamedRow, SendRow, SourceRef } from '../outside-sends/service.js';

/** The name of a line or a rule: fixed words and rates, never a person's or a product's. */
export const BOOKS_WORD = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;

/** An app's document before its lines are matched. Amounts are whole minor units. */
export interface AppDocument {
  number: string;
  day: string;
  due: string | null;
  currency: string;
  decimals: number;
  party: AccountingParty | null;
  lines: readonly { line: string; text: string; net: number; tax: number }[];
  money: readonly { line: string; amount: number }[];
  net: number;
  tax: number;
  total: number;
  /** The rows in it, each with what of it is booked here. */
  parts: readonly OutsidePart[];
  /** The send it hangs on and that must be there first. A credit, a payment and a refund have one. */
  needs?: SourceRef | null;
  /** Written down and never sent, with this word as the reason. */
  never?: string;
  /** From before the start and in the books already: looked for by its number, and never created. */
  lookOnly?: boolean;
}

/** Both sides of a document by its lines: what was sold, and where the money went. */
export interface AppSides {
  decimals: number;
  lines: readonly { line: string; net: number; tax: number }[];
  money: readonly { line: string; amount: number }[];
}

/** What was open of an app's orders on the evening before the first day: written down, and never sent. */
export interface BooksOpening extends AppSides {
  place: string;
  app: string;
  /** That evening. */
  day: string;
  currency: string;
  orders: number;
  /** How many gift cards had something left on them, where an add-on sells them itself. */
  cards?: number;
  total: number;
  /** The entry it is written down in. Null: it is worked out from the rows as they are now. */
  entry: string | null;
}

/** Whose an invoice is, and every cell that says so: whoever may not read one of them is not told. */
export interface NamedCustomer {
  name: string;
  from: readonly (SendRow & { column: string })[];
}

/** Every check of a source's own that may not hold. Each has its sentence under `addOns:books.check`, which a test reads off this list. */
export const BOOKS_CHECKS = ['order-total', 'order-paid', 'refund-total', 'order-state', 'order-rate', 'currency', 'day-payments', 'day-sales', 'day-sides', 'sample', 'invoice-lines', 'invoice-total', 'party', 'customer-removed', 'credit-customer-removed'] as const;
export type BooksCheck = (typeof BOOKS_CHECKS)[number];

/** `gone`: nothing to send there any more. `later`: the app could not be read. `failed`: a check of the source's own did not hold; `rows` are the ones to blame. */
export type AppDocumentAnswer = { ok: true; document: AppDocument } | { ok: false; why: 'gone' | 'later' } | { ok: false; why: 'failed'; check: BooksCheck; rows?: readonly NamedRow[]; document: AppDocument };

export const BOOKS_LINE_GROUPS = ['sales', 'debts', 'money'] as const;
export type BooksLineGroup = (typeof BOOKS_LINE_GROUPS)[number];

/** One line of the matching page. */
export interface BooksLine {
  line: string;
  group: BooksLineGroup;
  /** Whether it needs a tax code besides its account. */
  taxed: boolean;
  /** Hundredths of a percent, where the line is one rate's. */
  rateBp: number | null;
  /** What it is, for its words on the page: `{ key: 'sales', app: 'Point of Sale' }`. */
  words: { key: string; app: string | null };
}

/** Something only the owner knows. Kept with their name and the moment. */
export interface BooksQuestion {
  /** A fixed word, with the app where it is about one: `one-rate:pos`. */
  question: string;
  options: readonly string[];
  /** What it is asked about as things are now (the rates in use): once that is another, an old answer no longer counts. */
  about: string | null;
  /** What holds until somebody answers. Null: nothing does. */
  start: string | null;
  /** These switches stay off, by hand too, until the answer is this one. Null: until there is one. */
  needed?: { answer: string | null; rules: readonly string[] };
  /** Another answer changes what was only written down for this reason: it is collected anew. */
  redo?: string;
  words: { key: string; app: string | null };
}

/** The answers that count now, by question. One without an answer and without a start is not in it. */
export type BooksAnswers = ReadonlyMap<string, string>;

/**
 * Why something a row says is not in the books. Each has words that say what
 * comes next, or what a person can do.
 *
 *  - goes by itself: `day-not-over`, `next-day`, `next-look` (days that are
 *    still being caught up), `on-its-way`;
 *  - waits for a person: `needs-yes`, `needs-you`, `closed-month`;
 *  - goes nowhere by itself: `corrections-off`, `row-gone`, `sample` (it went,
 *    and is sample data now), `too-old`, `changed`, `incomplete` (no date or no
 *    currency), `before-start` (a day from before the books began stands on it,
 *    and it was not there then), `not-as-then` (it was there then, and was
 *    deleted or changed since), `no-order`, `not-sent` (money for an invoice
 *    nobody sent),
 *    `other-currency`, `by-hand` (somebody saw to it, and it changed since),
 *    `no-way` (a gift card's row that says neither what was paid with nor whose
 *    it is), `cards-differ` (what is left on gift cards is not what the books
 *    owe on them, and no line of the add-on's own days says why);
 *  - left out: `left-out` (by a person), `test-payment`;
 *  - `open`: sold, and not all of its money is here, or too much;
 *  - `not-entered`: sold, and its money was never entered here, so that much of
 *    the sale is not in the books, as the owner said it should be;
 *  - `real-sale`: in the books because somebody said so.
 */
export const BOOKS_WHYS = ['day-not-over', 'next-day', 'next-look', 'on-its-way', 'needs-yes', 'needs-you', 'closed-month', 'corrections-off', 'row-gone', 'sample', 'too-old', 'incomplete', 'changed', 'before-start', 'not-as-then', 'no-order', 'not-sent', 'other-currency', 'by-hand', 'left-out', 'test-payment', 'open', 'no-way', 'cards-differ', 'not-entered', 'real-sale'] as const;
export type BooksWhy = (typeof BOOKS_WHYS)[number];

/** An order or an invoice the books and its rows do not agree about, with the figures it is about (lines of sales, and of money as `m.cash`). */
export interface ProvedRow extends NamedRow {
  currency: string;
  figures: PartFigures;
  why: BooksWhy;
  /** The entry it stands in, where it is written down. */
  entry: string | null;
  /** The day it is of, or that it goes on. Null: it has none. */
  day: string | null;
  /** What it says, by its digest: whoever has seen to it names this. */
  seen: string;
  /** What counts as entered by hand once somebody has seen to it. */
  byHand?: { owner: string | null; parts: readonly BooksSeenPart[] | null };
  /** What an entry came to when it went, and what it comes to now: said in words, since the figures are only the difference. */
  sums?: { went: number; now: number } | undefined;
}

/** One that a person has seen to, or has called a real sale. */
export interface SeenRow extends ProvedRow {
  id: string;
  by: string;
  at: number;
  note: string | null;
}

/** What an app has for the books and no day to put it on. It is in no month, so it stands beside them, once. */
export interface BooksUndated {
  place: string;
  app: string;
  of: 'days' | 'invoices';
  rows: readonly ProvedRow[];
  seen: readonly SeenRow[];
  real: readonly SeenRow[];
  /** There are more: these are the newest. */
  more: boolean;
}

/** What is left on gift cards against what is owed on them in the books, on the evening of `day`. Whole minor units. */
export interface BooksCardsProof {
  day: string;
  /** Left on them on the evening before the first day, as the rows tell it now; and as it was written down then. */
  start: number;
  startWritten: number | null;
  /** Brought over since with a value that the books hold already. */
  brought: number;
  /** Left on them that evening. */
  left: number;
  /** Each app with a part in it: what it did to the cards since, and what of that the books hold. `on`: its days go there. `notSent`: what it did while they did not. `listed`: what lines of its own days name already. */
  apps: readonly { app: string; on: boolean; cards: number; booked: number; waiting: number; leftOut: number; byHand: number; listed: number; notSent: number; differs: number }[];
  /** What a person entered by hand against such a difference. */
  byHand: number;
  /** Done with cards while the days of that app did not go. */
  notSent: number;
  /** What nobody booked: nought is how it should be. Above it, the books owe too little. */
  differs: number;
}

/** Gift cards an add-on sold that do not go to the books. */
export interface CardsNotSent {
  place: string;
  app: string;
  /** This month, up to today. */
  from: string;
  to: string;
  count: number;
  sums: readonly { currency: string; total: number }[];
}

/**
 * One app's rows of a time against what ARRIVED in the books. Whatever a row
 * says that they do not hold stands in one of these lists, with a reason.
 */
export interface BooksProof {
  place: string;
  app: string;
  /** Its days, or its invoices. */
  of: 'days' | 'invoices';
  currency: string | null;
  orders: number;
  /** Nothing is missing, nothing waits and nothing was left out: all four lists before `open` are empty. What was seen to by hand stands in `seen`, so nobody takes it for equal in silence. */
  equal: boolean;
  /** What the rows say now less what the books hold, where nothing puts it right by itself. */
  differ: readonly ProvedRow[];
  /** The same, where it goes by itself, or with a person's yes. */
  waiting: readonly ProvedRow[];
  /** Left out by a person: the order alone, or its whole day. */
  apart: readonly ProvedRow[];
  /** Nothing but a test payment stands for its money: it is in no day, and written down as left out for that. */
  tried: readonly ProvedRow[];
  /** In the books, and yet not all of its money is here: or too much. */
  open: readonly ProvedRow[];
  /** Sold, and not all of its money was ever entered here: what is missing is in no entry, as the owner said. No fault, and counted as none. */
  unentered: readonly ProvedRow[];
  /** What is left on gift cards, against the books. Null: they are not this app's. */
  cards: BooksCardsProof | null;
  /** The apps whose days were not looked through yet, so that the cards are not compared. */
  cardsWait?: readonly string[];
  /** Somebody saw to it by hand, with these very figures. */
  seen: readonly SeenRow[];
  /** Only a test payment stands for its money, and it is in the books because somebody called it a real sale. */
  real: readonly SeenRow[];
}

/** An order whose refund and its parts do not come to the same: `unnamed`, of parts it has no sum for; else nobody can tell why. */
export type RefundNote = NamedRow & { currency: string; total: number; why: 'unnamed' | 'more' | 'less' };

export interface BooksSources {
  /** The switches there are: invoices, one for each app's days, corrections. */
  rules(channel: OutsideChannel): Promise<readonly { rule: string; words: { key: string; app: string | null } }[]>;
  /** What the owner must be asked. Read before every single create, so it has to be quick. */
  questions(channel: OutsideChannel): Promise<readonly BooksQuestion[]>;
  /** Every line that can occur, so it can be matched before it does. */
  lines(channel: OutsideChannel): Promise<readonly BooksLine[]>;
  /** The switch a source belongs to. Pure: from the name alone. */
  ruleOf(ref: SourceRef): string;
  /** Whether this one goes only with a person's yes, whatever its switch says. Pure: from the name alone. */
  asks?(ref: SourceRef): boolean;
  /** Where an entry is what changed of a day that was left out: that day's entry, and its figures before this. Null: it is no such entry. */
  before?(channel: OutsideChannel, send: OutsideSend): Promise<{ entry: OutsideSend; sides: AppSides } | null>;
  /** Sources of these rules that may be new; a base before what needs it. */
  collect(channel: OutsideChannel, rules: ReadonlySet<string>, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>, answers: BooksAnswers): AsyncIterable<SourceRef> | Iterable<SourceRef>;
  /** What a source is right now, on `asDay` if that is given. `id`: the send it has already. */
  document(channel: OutsideChannel, what: SourceRef & { asDay: string | null; id: string | null }, answers: BooksAnswers): Promise<AppDocumentAnswer>;
  /** The source that one row of a day is, alone. Its document must hold that row, and the day's from then on must not. */
  apart?(channel: OutsideChannel, send: OutsideSend, row: SendRow): Promise<SourceRef | null>;
  changedHere?(channel: OutsideChannel, send: OutsideSend): Promise<boolean>;
  /** Another answer is about to be kept: what the old one was goes on counting for what was before. */
  answering?(channel: OutsideChannel, question: string, before: string): Promise<void>;
  /** The orders of a day's entry of which not all money was ever entered here, and what of them is in no entry. */
  unentered?(channel: OutsideChannel, send: OutsideSend): Promise<readonly (NamedRow & { currency: string; total: number })[]>;
  /** The orders of an entry with a refund that handed out another sum than it says came back. `total`: how much more, or less. */
  refundsOff?(channel: OutsideChannel, send: OutsideSend): Promise<readonly RefundNote[]>;
  /** Gift cards sold on an add-on's own page that nobody sends. */
  cardsNotSent?(channel: OutsideChannel): Promise<readonly CardsNotSent[]>;
  /** The first day of a switch is another one: what was only written down is forgotten, and collected anew. False: something of it went, or a person has decided about it. */
  restart?(channel: OutsideChannel, rule: string): Promise<boolean>;
  /** Why this question cannot be answered anew any more. Null: it can. */
  refuses?(channel: OutsideChannel, question: string): Promise<string | null>;
  /** The apps of which this day may still get something: it is not over there, or not put together yet. */
  unsettled?(channel: OutsideChannel, day: string): Promise<readonly string[]>;
  /** Whether this day is over in every app the books are kept for, by each one's own clock. */
  dayOver?(channel: OutsideChannel, day: string): Promise<boolean>;
  /** The order of an entry that was left out for a test payment. Null: it is no such entry. */
  realSale?(channel: OutsideChannel, send: OutsideSend): Promise<{ place: string; entry: string; rowKey: string } | null>;
  /** The rows of a time against the books, app by app. `only`: these rows alone, by their keys. */
  proof?(channel: OutsideChannel, span: { from: string; to: string }, only?: ReadonlySet<string>): Promise<readonly BooksProof[]>;
  /** What has no day, app by app. */
  undated?(channel: OutsideChannel): Promise<readonly BooksUndated[]>;
  /** The name of the app each entry comes from, by entry. One whose app is gone is not in it. */
  apps?(sends: readonly OutsideSend[]): Promise<ReadonlyMap<string, string>>;
  /** Both sides of an entry as it was written down. Null: that cannot be told any more. */
  sides?(channel: OutsideChannel, send: OutsideSend): Promise<AppSides | null>;
  /** The number of the order or the invoice each of these rows belongs to, by `rowRef`. A row that has none is not in it. */
  labels?(send: OutsideSend, parts: readonly OutsidePart[]): Promise<ReadonlyMap<string, string>>;
  /** Whose the invoices behind these entries are, by entry. */
  customers?(sends: readonly OutsideSend[]): Promise<ReadonlyMap<string, NamedCustomer>>;
  /** What was open before the first day, app by app: also before any switch is on. `start`: were this the first day. */
  openings?(channel: OutsideChannel, start?: string): Promise<readonly BooksOpening[]>;
}

/** Checks that say: nobody is left to name on it. */
export const NOBODY_NAMED: readonly string[] = ['party', 'customer-removed', 'credit-customer-removed'];
/** How the kept word begins. */
export const COLLECTIVE = '@collective:';
/** Where a person's word is kept that this entry goes to the collective contact. */
export const collectiveQuestion = (sendId: string): string => `${COLLECTIVE}${sendId}`;

export const rowRef = (row: Pick<SendRow, 'tableName' | 'rowKey'>): string => `${row.tableName} ${row.rowKey}`;

/** The kinds of source: every document kind, what was open at the start, and the old payments there were then. */
export type BooksSourceKind = AccountingDocumentKind | 'opening' | 'listed';

/** No app says yet what it has for the books. */
export const NO_BOOKS_SOURCES: BooksSources = {
  rules: async () => [],
  questions: async () => [],
  lines: async () => [],
  ruleOf: () => 'none',
  collect: () => [],
  document: async () => ({ ok: false, why: 'gone' }),
};
