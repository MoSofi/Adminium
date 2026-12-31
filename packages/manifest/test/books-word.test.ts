// SPDX-License-Identifier: MIT
/**
 * What an app says it has for the books: a till that says it whole, each
 * refusal one break at a time in words a person can act on, and an invoice's
 * shape that says it once for every app built on it.
 */
import { describe, expect, it } from 'vitest';

import { BOOKS_CARDS_FLOOR, BOOKS_EARLY_FLOOR, BOOKS_FLOOR, BOOKS_INVOICES_FLOOR, BOOKS_OWN_RATE_FLOOR, BOOKS_RATES_FLOOR, installFloorWords, shapeBooksSchema, validateManifest, withoutModules, WORD_FLOORS, type ShapeBooks } from '../src/index.js';
import { shapeBooksIssues } from '../src/books.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Doc = Record<string, any>;

const money = (ref: string) => ({ ref, type: 'decimal', scale: 2, default: 0 });
const moment = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
const id = { ref: 'id', type: 'int', role: 'pk' };

const takings = (): Doc => ({
  id: 'tickets',
  table: 'tickets',
  number: 'number',
  sold: { when: { column: 'status', in: ['paid'] }, at: 'closed_at' },
  kept: ['void'],
  none: ['open'],
  total: 'total',
  parts: [
    { as: 'sales', net: 'net', tax: 'tax', rate: 'books_rate' },
    { as: 'cards', amount: 'cards_sold' },
  ],
  money: { amount: 'took', tips: 'tip', tipNow: 'tip', less: ['refunded_elsewhere'], undone: { method: ['gift_card'], when: { column: 'status', in: ['void'] } } },
  paid: { column: 'paid', refunds: 'left-in' },
  refunds: { at: 'made_at', way: 'method', tax: 'tax', only: ['sales'] },
});

function till(change: (doc: Doc) => void = () => undefined): Doc {
  const doc: Doc = {
    kind: 'app',
    manifestVersion: 1,
    key: 'counter',
    name: 'Counter',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'c.desc', fallback: 'A counter.' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: BOOKS_FLOOR },
    requiredSchema: {
      tables: [
        {
          ref: 'tickets',
          columns: [
            id,
            { ref: 'number', type: 'text', maxLength: 40 },
            { ref: 'status', type: 'enum', enum: ['open', 'paid', 'void'], default: 'open' },
            { ref: 'state_code', type: 'text', maxLength: 2, nullable: true },
            { ref: 'guest_email', type: 'text', maxLength: 80, nullable: true },
            ...['total', 'net', 'tax', 'books_rate', 'cards_sold', 'tip', 'paid', 'due'].map(money),
            moment('closed_at'),
          ],
        },
        {
          ref: 'ticket_payments',
          columns: [
            id,
            { ref: 'ticket_id', type: 'fk', references: 'tickets' },
            { ref: 'method', type: 'enum', enum: ['cash', 'gift_card', 'online'], default: 'cash' },
            ...['amount', 'took', 'tip', 'refunded_elsewhere'].map(money),
            { ref: 'payment_ref', type: 'text', maxLength: 64, nullable: true, unique: true },
            moment('paid_at'),
          ],
        },
        {
          ref: 'came_back',
          columns: [id, money('goods_back'), moment('made_at')],
        },
        {
          ref: 'ticket_refunds',
          columns: [
            id,
            { ref: 'payment_id', type: 'fk', references: 'ticket_payments' },
            { ref: 'back_id', type: 'fk', references: 'came_back', nullable: true },
            { ref: 'method', type: 'enum', enum: ['cash', 'online'], default: 'cash' },
            ...['amount', 'tax'].map(money),
            { ref: 'refund_ref', type: 'text', maxLength: 64, nullable: true },
            { ref: 'refund_state', type: 'enum', enum: ['asked', 'pending', 'done', 'not-sent'], nullable: true },
            moment('made_at'),
          ],
        },
        { ref: 'shifts', columns: [id, money('over_short'), moment('ended_at')], module: 'drawer' },
      ],
    },
    pages: [{ ref: 'counter-tickets', template: 'page-crud', title: { key: 'c.t', fallback: 'Tickets' }, nav: { group: 'manifest:counter', icon: 'list', order: 1 }, bindings: { main: 'tickets' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    modules: [{ id: 'drawer', label: { 'en-US': 'Drawer' }, default: 'on' }],
    payments: {
      payables: [
        {
          table: 'tickets',
          label: 'number',
          amount: { column: 'total' },
          currency: { fixed: 'EUR' },
          due: { column: 'due' },
          payments: { kind: 'table', table: 'ticket_payments', link: 'ticket_id', amount: 'amount', paidAt: 'paid_at', method: { column: 'method', values: { '*': 'online' } }, reference: 'payment_ref' },
          payableWhen: [{ column: 'status', eq: 'open' }],
          receipt: 'engine',
          refunds: { model: 'rows', table: 'ticket_refunds', payment: 'payment_id', amount: 'amount', when: [{ column: 'method', eq: 'online' }], providerRef: 'refund_ref', state: 'refund_state' },
        },
      ],
    },
    books: { takings: [takings()], drawers: [{ table: 'shifts', amount: 'over_short', at: 'ended_at' }] },
  };
  change(doc);
  return doc;
}

const said = (change: (entry: Doc, doc: Doc) => void): string => {
  const doc = till();
  change(doc['books'].takings[0], doc);
  const result = validateManifest(doc);
  return result.ok ? 'accepted' : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`).join('\n');
};

describe('the word "books"', () => {
  it('takes a till that says it whole, from its own floor on', () => {
    const result = validateManifest(till());
    expect(result.ok ? [] : result.issues).toEqual([]);
    expect(installFloorWords(till()).map((one) => one.word)).toContain('books');
    expect([WORD_FLOORS['books'], WORD_FLOORS['addOn.shapes.books']]).toEqual([BOOKS_FLOOR, BOOKS_FLOOR]);
    expect(said((_, doc) => (doc['compatibility'].minAdminiumVersion = '0.4.18'))).toContain(`"books" is read by Adminium ${BOOKS_FLOOR} and later`);
  });

  it('wants every state in exactly one of the three lists', () => {
    expect(said((entry) => delete entry['none'])).toContain('"status" may also be "open": say it in "sold", "kept" or "none"');
    expect(said((entry) => entry['none'].push('void'))).toContain('"void" is in "kept" and in "none"');
    expect(said((entry) => entry['none'].push('gone'))).toContain('"gone" is not one of "status"\'s values');
  });

  it('refuses a column that is not there, or that cannot be what it is said to be', () => {
    expect(said((entry) => (entry['total'] = 'sum'))).toContain('"tickets.sum" is not a column');
    expect(said((entry) => (entry['total'] = 'number'))).toContain('"tickets.number" is not a sum of money');
    expect(said((entry) => (entry['sold'].at = 'total'))).toContain('"tickets.total" is not a moment (timestamptz)');
    expect(said((entry) => (entry['money'].less = ['gone']))).toContain('"ticket_payments.gone" is not a column');
    expect(said((entry) => (entry['money'].undone.method = ['points']))).toContain('"points" is not one of "method"\'s values');
    expect(said((entry) => (entry['sold'].at = 'paid'))).toBe('accepted');
  });

  it('holds each part to its own way of saying its tax', () => {
    const part = (p: number, over: Doc) => said((entry) => (entry['parts'][p] = over));
    expect(part(1, { as: 'cards', amount: 'cards_sold', tax: 'inside' })).toContain('a gift card sold names no tax');
    expect(part(0, { as: 'sales', net: 'net', rate: 'books_rate' })).toContain('a rate stands beside the tax it made');
    expect(part(0, { as: 'sales', net: 'net', tax: 'tax' })).toContain('a tax names its rate, in percent: it is never worked out from the sums');
    expect(part(0, { as: 'sales', amount: 'total' })).toContain('"sales" says whether tax is "inside" its amount, or there is "none"');
    expect(part(0, { as: 'sales', amount: 'total', net: 'net', tax: 'tax' })).toContain('says either "net" with its "tax" and "rate", or one "amount"');
    expect(part(0, { as: 'sales', amount: 'total', tax: 'inside', place: 'state_code' })).toContain('a place is said only where the tax comes on top');
    expect(part(1, { as: 'sales', amount: 'cards_sold', tax: 'none' })).toContain('"sales" is a part of this order already');
  });

  it('reads payments and refunds only where the app\'s payables name them, each refund with its moment', () => {
    expect(said((_, doc) => delete doc['payments'])).toContain('"tickets" is not one of this app\'s payable tables');
    expect(said((entry) => delete entry['refunds'].at)).toContain('name the moment one was made in "refunds.at"');
    expect(said((entry) => (entry['refunds'].only = ['delivery']))).toContain('"delivery" is no part of this order');
    expect(said((entry) => (entry['refunds'] = { at: 'made_at', via: 'back_id', parts: { sales: 'goods_back' } }))).toBe('accepted');
    expect(said((entry) => (entry['refunds'] = { at: 'made_at', via: 'back_id', parts: { delivery: 'goods_back' } }))).toContain('"delivery" is no part of this order');
    expect(said((entry) => (entry['refunds'] = { at: 'made_at', via: 'back_id' }))).toContain('say both or neither');
    expect(said((entry) => (entry['refunds'].via = 'back_id'))).toContain('say both or neither');
    expect(said((_, doc) => delete doc['payments'].payables[0].refunds)).toContain('keeps no refunds as rows');
  });

  it('keeps people out of the books, and rows nobody reads', () => {
    expect(said((entry) => (entry['number'] = 'guest_email'))).toContain('"tickets.guest_email" holds personal data');
    expect(said((entry, doc) => ((entry['table'] = 'nowhere'), delete doc['payments']))).toContain('"nowhere" is not a table of this manifest');
    expect(said((_, doc) => doc['books'].takings.push({ ...takings(), id: 'again' }))).toContain('its rows would be booked twice');
    expect(said((_, doc) => doc['books'].takings.push({ ...takings(), table: 'shifts' }))).toContain('"tickets" is declared twice');
    expect(said((_, doc) => doc['books'].drawers.push({ table: 'shifts', amount: 'over_short', at: 'ended_at' }))).toContain('"shifts" is booked already');
  });

  it('goes with the part of the app it hangs on', () => {
    expect((withoutModules(till(), ['drawer']) as Doc)['books']).toEqual({ takings: [takings()] });
    expect((withoutModules(till((doc) => (doc['requiredSchema'].tables[1].module = 'drawer')), ['drawer']) as Doc)['books']).toBeUndefined();
  });
});

/** The counter with bills in a table of its own, their lines and the credit notes written on them. */
function biller(change: (doc: Doc) => void = () => undefined): Doc {
  return till((doc) => {
    doc['compatibility'].minAdminiumVersion = BOOKS_INVOICES_FLOOR;
    const link = { ref: 'bill_id', type: 'fk', references: 'bills' };
    doc['requiredSchema'].tables.push(
      {
        ref: 'bills',
        columns: [
          id,
          { ref: 'number', type: 'text', maxLength: 40, nullable: true },
          { ref: 'status', type: 'enum', enum: ['draft', 'sent', 'void'], default: 'draft' },
          { ref: 'issued_on', type: 'date', nullable: true },
          { ref: 'currency', type: 'text', maxLength: 3, nullable: true },
          { ref: 'email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' },
          ...['net', 'tax', 'total'].map(money),
        ],
      },
      { ref: 'bill_lines', columns: [id, link, ...['net', 'tax', 'rate'].map(money)] },
      { ref: 'bill_credits', columns: [id, link, { ref: 'number', type: 'text', maxLength: 40, nullable: true }, { ref: 'issued_on', type: 'date', nullable: true }, money('amount')] },
    );
    doc['addOns'] = { requires: [{ key: 'invoices', range: '>=1.0.0', reason: { 'en-US': 'Draws the bills.' } }] };
    doc['documents'] = [{ kind: 'invoice', addOn: 'invoices', table: 'bills', name: 'Bill', issuedTo: { column: 'email' }, mapping: { number: { column: 'number' } } }];
    doc['books'].invoices = {
      table: 'bills',
      document: { number: 'number', day: 'issued_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'net', tax: 'tax', total: 'total', lines: { part: 'bill_lines', net: 'net', tax: 'tax', rate: 'rate' } },
      credits: { part: 'bill_credits', number: 'number', day: 'issued_on', amount: 'amount' },
    };
    change(doc);
  });
}

describe('an app\'s own invoices, "books.invoices"', () => {
  const says = (change: (words: Doc, table: (ref: string) => Doc, doc: Doc) => void): string => {
    const doc = biller((made) => change(made['books'].invoices, (ref) => made['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref), made));
    const result = validateManifest(doc);
    return result.ok ? 'accepted' : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`).join('\n');
  };

  it('is said beside takings or alone, from its own floor on', () => {
    expect(says(() => undefined)).toBe('accepted');
    expect(says((_, __, doc) => (delete doc['books'].takings, delete doc['books'].drawers))).toBe('accepted');
    expect(WORD_FLOORS['books.invoices']).toBe(BOOKS_INVOICES_FLOOR);
    expect(installFloorWords(biller()).map((one) => one.word)).toContain('books.invoices');
    expect(installFloorWords(till()).map((one) => one.word)).not.toContain('books.invoices');
    expect(says((_, __, doc) => (doc['compatibility'].minAdminiumVersion = '0.4.32'))).toContain(`"books.invoices" is read by Adminium ${BOOKS_INVOICES_FLOOR} and later`);
    // A drawer still belongs to a till.
    expect(says((_, __, doc) => delete doc['books'].takings)).toContain('say in "takings" which rows are sales');
  });

  it('is never a second word beside a shape\'s', () => {
    expect(says((_, table) => Object.assign(table('bills'), { builtOn: 'invoices/invoice@1', part: 'document' }))).toContain('"bills" is built on "invoices/invoice@1", which says itself what an invoice is');
    expect(says((words) => (words['payments'] = { part: 'ticket_payments', day: 'paid_at', amount: 'amount', method: 'method' }))).toContain('books.invoices');
  });

  it('names tables and columns that are there, each row of an invoice', () => {
    expect(says((words) => (words['table'] = 'nowhere'))).toContain('books.invoices.table: "nowhere" is not a table of this manifest');
    expect(says((words) => (words['credits'].part = 'nowhere'))).toContain('books.invoices.credits.part: "nowhere" is not a table');
    expect(says((words) => (words['document'].number = 'gone'))).toContain('books.invoices.document.number: "gone" is not a column');
    expect(says((words) => (words['document'].total = 'number'))).toContain('"bills.number" is not a sum of money');
    expect(says((words) => (words['document'].when.in = ['posted']))).toContain('books.invoices.document.when.in');
    expect(says((words) => (words['credits'].part = 'ticket_refunds'))).toContain('"ticket_refunds" has one link to "bills"');
    expect(says((_, table) => table('bill_lines')['columns'].push({ ref: 'other_bill', type: 'fk', references: 'bills', nullable: true }))).toContain('"bill_lines" has one link to "bills"');
  });

  it('says whom its documents are for', () => {
    expect(says((_, __, doc) => delete doc['documents'][0].issuedTo)).toContain('name the column that holds the customer or their address in "issuedTo"');
  });

  it('goes with the part of the app its tables are in', () => {
    const without = (ref: string, over: (doc: Doc) => void = () => undefined) =>
      (withoutModules(biller((doc) => ((doc['requiredSchema'].tables.find((one: Doc) => one['ref'] === ref).module = 'drawer'), over(doc))), ['drawer']) as Doc)['books'];
    expect(without('bills').invoices).toBeUndefined();
    expect(without('bill_lines').invoices).toBeUndefined();
    expect(without('bill_credits').invoices).toMatchObject({ table: 'bills', document: { number: 'number' } });
    expect(without('bill_credits').invoices.credits).toBeUndefined();
    // Its takings gone, its invoices are still said.
    expect(without('tickets')).toEqual({ invoices: expect.objectContaining({ table: 'bills' }) });
  });
});

/** An add-on that sells gift cards on a page of its own. */
function counterCards(change: (doc: Doc) => void = () => undefined): Doc {
  const doc: Doc = {
    kind: 'add-on',
    manifestVersion: 1,
    key: 'offers',
    name: 'Offers',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'o.desc', fallback: 'Gift cards.' },
    categories: ['marketing'],
    compatibility: { minAdminiumVersion: BOOKS_CARDS_FLOOR, requires: [] },
    addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' }, slots: [] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'gift_cards', columns: [id, money('balance')] },
        {
          ref: 'card_ledger',
          columns: [id, { ref: 'card_id', type: 'fk', references: 'gift_cards' }, money('amount'), { ref: 'books_way', type: 'enum', enum: ['app', 'cash', 'card', 'corrected'], nullable: true }, { ref: 'source_table', type: 'text', maxLength: 96, nullable: true, rules: { tableRef: true } }, { ref: 'at', type: 'timestamptz' }],
        },
      ],
    },
    books: { cards: { table: 'card_ledger', amount: 'amount', at: 'at', source: 'source_table', way: { column: 'books_way', money: ['cash', 'card'], other: ['corrected'], elsewhere: ['app'] }, balances: { table: 'gift_cards', amount: 'balance' } } },
  };
  change(doc);
  return doc;
}

describe('gift cards an add-on sells itself', () => {
  const judged = (change: (cards: Doc, doc: Doc) => void): string => {
    const result = validateManifest(counterCards((doc) => change(doc['books'].cards, doc)));
    return result.ok ? 'accepted' : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`).join('\n');
  };

  it('takes one that says it whole, from a floor of its own on', () => {
    expect(judged(() => undefined)).toBe('accepted');
    expect(installFloorWords(counterCards()).map((one) => one.word)).toContain('books.cards');
    expect(judged((_, doc) => (doc['compatibility'].minAdminiumVersion = BOOKS_FLOOR))).toContain(`"books.cards" is read by Adminium ${BOOKS_CARDS_FLOOR} and later`);
  });

  it('wants every way in exactly one list, and one link to the cards', () => {
    expect(judged((cards) => delete cards['way'].other)).toContain('"books_way" may also be "corrected": say it in "money", "other", "elsewhere" or "brought"');
    expect(judged((cards) => cards['way'].money.push('app'))).toContain('"app" is in "money" and in "elsewhere"');
    expect(judged((cards) => cards['way'].money.push('points'))).toContain('"points" is not one of "books_way"\'s values');
    expect(judged((_, doc) => doc['requiredSchema'].tables[1].columns.push({ ref: 'other_card', type: 'fk', references: 'gift_cards', nullable: true }))).toContain('has one link to "gift_cards"');
    expect(judged((cards) => (cards['balances'].table = 'card_ledger'))).toContain('stands in another table');
    expect(judged((cards) => (cards['source'] = 'books_way'))).toContain('is not the name of a table (rules.tableRef)');
    expect(judged((cards) => (cards['at'] = 'amount'))).toContain('is not a moment (timestamptz)');
    expect(judged((cards) => (cards['table'] = 'nowhere'))).toContain('"nowhere" is not a table of this manifest');
  });

  it('refuses a word that nothing would read: an app\'s in an add-on, and an add-on\'s in an app', () => {
    expect(judged((_, doc) => (doc['books'].takings = [takings()]))).toContain('"takings" is an app\'s word');
    expect(judged((_, doc) => (doc['books'] = { takings: [takings()] }))).toContain('nothing of it would reach the books');
    expect(judged((_, doc) => (doc['books'].drawers = [{ table: 'card_ledger', amount: 'amount', at: 'at' }]))).toContain('"drawers" is an app\'s word');
    expect(judged((_, doc) => (doc['books'] = {}))).toContain('say in "cards" what goes to the books');
    expect(said((_, doc) => (doc['books'].cards = counterCards()['books'].cards))).toContain('"cards" is an add-on\'s word');
    expect(said((_, doc) => delete doc['books'].takings)).toContain('say in "takings" which rows are sales');
  });

  it('goes with the part that keeps its cards', () => {
    const parted = counterCards((doc) => (doc['requiredSchema'].tables[0].module = 'cards'));
    expect((withoutModules(parted, ['cards']) as Doc)['books']).toBeUndefined();
    expect((withoutModules(parted, ['other']) as Doc)['books'].cards).toBeDefined();
  });
});

describe('what a second look at the word brought', () => {
  it('knows the day a refund was done, and asks whether every payment is entered', () => {
    const later = (_: Doc, doc: Doc) => (doc['compatibility'].minAdminiumVersion = BOOKS_CARDS_FLOOR);
    expect(said((entry, doc) => (later(entry, doc), (entry['refunds'].done = 'made_at'), (entry['unentered'] = 'ask')))).toBe('accepted');
    expect(said((entry) => (entry['refunds'].done = 'made_at'))).toContain(`"books.takings.refunds.done" is read by Adminium ${BOOKS_CARDS_FLOOR} and later`);
    expect(said((entry) => (entry['unentered'] = 'ask'))).toContain(`"books.takings.unentered" is read by Adminium ${BOOKS_CARDS_FLOOR} and later`);
    expect(said((entry, doc) => (later(entry, doc), (entry['refunds'].done = 'amount')))).toContain('is not a moment (timestamptz)');
    expect(said((entry, doc) => (later(entry, doc), (entry['sold'].at = 'paid'), (entry['unentered'] = 'ask')))).toContain('is always paid, so there is nothing to ask');
  });

  it('knows that money given back before the sale is owed again', () => {
    const later = (_: Doc, doc: Doc) => (doc['compatibility'].minAdminiumVersion = BOOKS_EARLY_FLOOR);
    expect(said((entry, doc) => (later(entry, doc), (entry['refunds'].beforeSale = 'money')))).toBe('accepted');
    expect(said((entry, doc) => (later(entry, doc), (entry['sold'].at = 'paid'), (entry['refunds'].beforeSale = 'money')))).toBe('accepted');
    expect(said((entry) => (entry['refunds'].beforeSale = 'money'))).toContain(`"books.takings.refunds.beforeSale" is read by Adminium ${BOOKS_EARLY_FLOOR} and later`);
    expect(said((entry, doc) => (later(entry, doc), (entry['refunds'].beforeSale = 'sale')))).not.toBe('accepted');
  });

  it('knows an order with more than one tax rate, and what came back of each', () => {
    type Part = Record<string, unknown>;
    const second: Part = { as: 'sales', net: 'cards_sold', tax: 'due', rate: 'books_rate' };
    const judged = (parts: (first: Part) => Part[], refunds: Record<string, unknown> = { at: 'made_at' }, floor = BOOKS_RATES_FLOOR) =>
      said((entry, doc) => {
        doc['compatibility'].minAdminiumVersion = floor;
        entry['parts'] = parts(entry['parts'][0]);
        entry['refunds'] = refunds;
      });
    const back = { net: 'amount', tax: 'tax' };
    expect(judged((first) => [first, second])).toBe('accepted');
    expect(judged((first) => [{ ...first, back }, { ...second, back: { amount: 'amount' } }], { at: 'made_at', only: ['sales'] })).toBe('accepted');
    expect(judged((first) => [{ ...first, back: { amount: 'goods_back' } }, { ...second, back: { amount: 'goods_back' } }], { at: 'made_at', via: 'back_id' })).toBe('accepted');
    const old = judged((first) => [{ ...first, back }, { ...second, back }], { at: 'made_at' }, BOOKS_EARLY_FLOOR);
    expect(old).toContain(`"books.takings.parts.again" is read by Adminium ${BOOKS_RATES_FLOOR} and later`);
    expect(old).toContain(`"books.takings.parts.back" is read by Adminium ${BOOKS_RATES_FLOOR} and later`);

    expect(judged((first) => [first, { as: 'sales', amount: 'cards_sold', tax: 'none' }])).toContain('it stands once for each tax rate');
    expect(judged((first) => [first, { ...second, net: 'net' }])).toContain('"net" is the sum of another "sales" already');
    expect(judged((first) => [{ ...first, back }, second])).toContain('say "back" at every "sales" of this order, or at none');
    expect(judged((first) => [first, second], { at: 'made_at', tax: 'tax' })).toContain('one tax does not say which came back');
    expect(judged((first) => [first, second], { at: 'made_at', via: 'back_id', parts: { sales: 'goods_back' } })).toContain('one sum does not say which came back');
    expect(judged((first) => [{ ...first, back }], { at: 'made_at', tax: 'tax' })).toContain('not in both');
    expect(judged((first) => [{ ...first, back: { net: 'amount' } }])).toContain('"net" with its "tax", or one "amount"');
    expect(judged((first) => [{ ...first, back: { amount: 'gone' } }])).toContain('"ticket_refunds.gone" is not a column');
    expect(judged((first) => [first, { as: 'cards', amount: 'cards_sold', back: { amount: 'amount' } }], { at: 'made_at', only: ['sales'] })).toContain('"refunds.only" says that "cards" is never given back');
    expect(said((entry, doc) => (delete doc['payments'].payables[0].refunds, delete entry['refunds'], (entry['parts'][0].back = back)))).toContain('keeps no refunds as rows');
  });

  it('knows an order that says its own tax rate', () => {
    const own = (change: (entry: Record<string, any>, doc: Record<string, any>) => void = () => undefined) =>
      said((entry, doc) => {
        doc['compatibility'].minAdminiumVersion = BOOKS_OWN_RATE_FLOOR;
        entry['ownRate'] = true;
        change(entry, doc);
      });
    expect(own()).toBe('accepted');
    expect(own((_entry, doc) => (doc['compatibility'].minAdminiumVersion = BOOKS_RATES_FLOOR))).toContain(`"books.takings.ownRate" is read by Adminium ${BOOKS_OWN_RATE_FLOOR} and later`);
    expect(own((entry) => (entry['ownRate'] = false))).not.toBe('accepted');
    expect(own((entry) => ((entry['parts'] = [{ as: 'sales', amount: 'total', tax: 'inside' }]), delete entry['refunds'].tax, delete entry['refunds'].only))).toContain('has a part with "net", "tax" and "rate"');
  });

  it('knows value that was only brought over to a gift card', () => {
    const judged = (change: (way: Doc, doc: Doc) => void): string => {
      const result = validateManifest(counterCards((doc) => (doc['requiredSchema'].tables[1].columns.find((one: Doc) => one['ref'] === 'books_way').enum.push('brought'), change(doc['books'].cards.way, doc))));
      return result.ok ? 'accepted' : result.issues.map((issue) => issue.message).join('\n');
    };
    const later = (doc: Doc) => (doc['compatibility'].minAdminiumVersion = BOOKS_EARLY_FLOOR);
    expect(judged((way, doc) => (later(doc), (way['brought'] = ['brought'])))).toBe('accepted');
    expect(judged((way) => (way['brought'] = ['brought']))).toContain(`"books.cards.way.brought" is read by Adminium ${BOOKS_EARLY_FLOOR} and later`);
    expect(judged((way, doc) => (later(doc), way['elsewhere'].push('brought'), (way['brought'] = ['brought'])))).toContain('"brought" is in "elsewhere" and in "brought"');
  });
});

describe('an invoice said once, by its shape', () => {
  const column = (ref: string, type = 'decimal', more: Doc = {}) => ({ ref, type, ...more });
  const parts = {
    document: { columns: [column('number', 'text'), column('issued_on', 'date'), column('currency', 'text'), column('status', 'enum', { enum: ['draft', 'sent', 'void'] }), ...['subtotal', 'tax', 'total', 'tax_rate'].map((ref) => column(ref))] },
    payments: { columns: [column('amount'), column('paid_on', 'date'), column('method', 'text'), column('voided', 'bool')] },
  };
  const books = (): Doc => ({
    document: { number: 'number', day: 'issued_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'subtotal', tax: 'tax', total: 'total', rate: 'tax_rate' },
    payments: { part: 'payments', day: 'paid_on', amount: 'amount', method: 'method', unless: 'voided' },
  });
  const wrong = (change: (doc: Doc) => void): string => {
    const doc = books();
    change(doc);
    return shapeBooksIssues(shapeBooksSchema.parse(doc) as ShapeBooks, parts as never, 'document')
      .map((one) => `${one.path.join('.')}: ${one.message}`)
      .join('\n');
  };

  it('takes one that names its own columns, and says what is wrong with another', () => {
    expect(wrong(() => undefined)).toBe('');
    expect(wrong((doc) => (doc['document'].total = 'sum'))).toBe('books.document.total: "sum" is not a column of the part "document"');
    expect(wrong((doc) => (doc['document'].when.in = ['posted']))).toContain('"posted" is not one of "status"\'s values');
    expect(wrong((doc) => (doc['document'].void.in = ['sent']))).toContain('"sent" is sent and void at once');
    expect(wrong((doc) => delete doc['document'].rate)).toContain('its one "rate", or its "lines"');
    expect(wrong((doc) => (doc['payments'].part = 'money'))).toContain('the shape has no part "money"');
    expect(wrong((doc) => (doc['credits'] = { part: 'credits', number: 'number', day: 'issued_on', amount: 'amount' }))).toContain('the shape has no part "credits"');
  });
});
