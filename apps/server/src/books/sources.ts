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
import type { OutsideChannel, OutsidePart, OutsideSend, PartFigures } from '@adminium/meta';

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

/** `gone`: nothing to send there any more. `later`: the app could not be read. `failed`: a check of the source's own did not hold; `rows` are the ones to blame. */
export type AppDocumentAnswer = { ok: true; document: AppDocument } | { ok: false; why: 'gone' | 'later' } | { ok: false; why: 'failed'; check: string; rows?: readonly NamedRow[]; document: AppDocument };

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
  /** These switches stay off, by hand too, until the answer is this one. */
  needed?: { answer: string; rules: readonly string[] };
  /** Another answer changes what was only written down for this reason: it is collected anew. */
  redo?: string;
  words: { key: string; app: string | null };
}

/** The answers that count now, by question. One without an answer and without a start is not in it. */
export type BooksAnswers = ReadonlyMap<string, string>;

/** An order the books and its rows do not agree about, with the figures it is about (lines of sales, and of money as `m.cash`). */
export interface ProvedRow extends NamedRow {
  currency: string;
  figures: PartFigures;
}

/** One app's rows of a time against the books. */
export interface BooksProof {
  place: string;
  app: string;
  currency: string | null;
  orders: number;
  /** What the rows say now less what was booked. */
  differ: readonly ProvedRow[];
  /** The same, where the next day takes it by itself: an order given up today, a change once corrections go. */
  waiting: readonly ProvedRow[];
  /** Taken out by a person, and not gone by itself yet. */
  apart: readonly ProvedRow[];
  /** Sold, and yet not all of its money is here: or too much. */
  open: readonly ProvedRow[];
  /** Nothing but a test payment made it a sale: it is in no day, and written down as left out for that. */
  tried: readonly ProvedRow[];
}

export interface BooksSources {
  /** The switches there are: invoices, one for each app's days, corrections. */
  rules(channel: OutsideChannel): Promise<readonly { rule: string; words: { key: string; app: string | null } }[]>;
  /** What the owner must be asked. Read before every single create, so it has to be quick. */
  questions(channel: OutsideChannel): Promise<readonly BooksQuestion[]>;
  /** Every line that can occur, so it can be matched before it does. */
  lines(channel: OutsideChannel): Promise<readonly BooksLine[]>;
  /** The switch a source belongs to. Pure: from the name alone. */
  ruleOf(ref: SourceRef): string;
  /** Sources of these rules that may be new; a base before what needs it. */
  collect(channel: OutsideChannel, rules: ReadonlySet<string>, fresh: (kind: string, sources: readonly string[]) => Promise<string[]>, answers: BooksAnswers): AsyncIterable<SourceRef> | Iterable<SourceRef>;
  /** What a source is right now, on `asDay` if that is given. `id`: the send it has already. */
  document(channel: OutsideChannel, what: SourceRef & { asDay: string | null; id: string | null }, answers: BooksAnswers): Promise<AppDocumentAnswer>;
  /** The source that one row of a day is, alone. Its document must hold that row, and the day's from then on must not. */
  apart?(channel: OutsideChannel, send: OutsideSend, row: SendRow): Promise<SourceRef | null>;
  changedHere?(channel: OutsideChannel, send: OutsideSend): Promise<boolean>;
  /** The rows of a time against the books, app by app. */
  proof?(channel: OutsideChannel, span: { from: string; to: string }): Promise<readonly BooksProof[]>;
}

/** The kinds of source: every document kind, and what was open at the start. */
export type BooksSourceKind = AccountingDocumentKind | 'opening';

/** No app says yet what it has for the books. */
export const NO_BOOKS_SOURCES: BooksSources = {
  rules: async () => [],
  questions: async () => [],
  lines: async () => [],
  ruleOf: () => 'none',
  collect: () => [],
  document: async () => ({ ok: false, why: 'gone' }),
};
