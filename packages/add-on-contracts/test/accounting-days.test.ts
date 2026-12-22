// SPDX-License-Identifier: MIT
/**
 * Days as shops, tills and studios really have them, to the cent: both sides
 * come to the same sum, the rules of a document let each one through, and the
 * books hold it as it was sent.
 */
import { describe, expect, it } from 'vitest';

import { documentProblems, guardAccountingProvider, isAccountingError, type AccountingDocument } from '../src/accounting-provider.js';
import { DEMO_ACCOUNTING_COMPANY, createDemoAccountingBackend } from '../src/accounting-demo.js';

type Sale = [what: 'sales' | 'tips' | 'debt' | 'open' | 'delivery' | 'over', net: number, tax?: number];
type Money = [way: 'cash' | 'card' | 'online' | 'used', amount: number];

const ACCOUNTS = { sales: 'acc-sales', delivery: 'acc-sales', over: 'acc-sales', tips: 'acc-tips', debt: 'acc-cards', open: 'acc-cards', cash: 'acc-cash', card: 'acc-card', online: 'acc-online', used: 'acc-cards' } as const;
const cents = (value: number) => Math.round(value * 100);

const DAYS: [name: string, sales: Sale[], money: Money[], both: number][] = [
  ['a till day at one rate', [['sales', 800, 152], ['tips', 40], ['debt', 50]], [['cash', 310], ['card', 690], ['used', 42]], 1_042],
  ['a gift card is sold: a debt, no sale', [['debt', 50]], [['cash', 50]], 50],
  ['it is used, with cash on top', [['sales', 50, 9.5]], [['used', 50], ['cash', 9.5]], 59.5],
  ['a card taxed when it is sold', [['sales', 42.02, 7.98]], [['cash', 50]], 50],
  ['and used: its tax is turned round', [['sales', 50, 9.5], ['sales', -42.02, -7.98]], [['cash', 9.5]], 9.5],
  ['a card of 100 sold', [['debt', 100]], [['cash', 100]], 100],
  ['and used up at the till', [['sales', 84.03, 15.97]], [['used', 100]], 100],
  ['an order paid by gift card', [['open', 30]], [['used', 30]], 30],
  ['cancelled the next day: no sale, and the card is owed again', [['open', -30]], [['used', -30]], -30],
  ['a tip with the card', [['sales', 38.66, 7.34], ['tips', 4]], [['card', 50]], 50],
  ['two more of it the next day', [['tips', 2]], [['card', 2]], 2],
  ['a deposit with its tax', [['open', 16.81, 3.19]], [['online', 20]], 20],
  ['the day of its sale', [['sales', 42.02, 7.98], ['open', -16.81, -3.19]], [['cash', 30]], 30],
  ['a sale', [['sales', 100, 19]], [['cash', 119]], 119],
  ['given back in another month', [['sales', -100, -19]], [['cash', -119]], -119],
  ['a coffee and a gift card on one ticket', [['sales', 10, 1.9], ['debt', 50]], [['cash', 61.9]], 61.9],
  ['the coffee comes back, the card stays owed', [['sales', -10, -1.9]], [['cash', -11.9]], -11.9],
  ['tax on top, and delivery without', [['sales', 100, 8.25], ['delivery', 10]], [['online', 118.25]], 118.25],
  ['the goods come back, the delivery does not', [['sales', -100, -8.25]], [['online', -108.25]], -108.25],
  ['a drawer that is short', [['sales', 260.5, 49.5], ['over', -5.5]], [['cash', 304.5]], 304.5],
  ['paid before midnight', [['open', 20]], [['card', 20]], 20],
  ['sold after it: nothing but turning round', [['sales', 16.81, 3.19], ['open', -20]], [], 0],
  ['an order paid online', [['sales', 25.21, 4.79]], [['online', 30]], 30],
  ['part of it given back', [['sales', -8.4, -1.6]], [['online', -10]], -10],
  ['a month of membership', [['sales', 33.61, 6.39]], [['online', 40]], 40],
  ['given back, once', [['sales', -33.61, -6.39]], [['online', -40]], -40],
];

describe('days, to the cent', () => {
  const books = createDemoAccountingBackend();
  const provider = guardAccountingProvider(books.providerFor('demo-books:days'));
  it.each(DAYS)('%s', async (name, sales, money, both) => {
    const lines = sales.map(([what, net, tax = 0]) => ({ text: what, account: ACCOUNTS[what], taxCode: tax === 0 ? null : 'tax-20', net: cents(net), tax: cents(tax) }));
    const net = lines.reduce((sum, one) => sum + one.net, 0);
    const tax = lines.reduce((sum, one) => sum + one.tax, 0);
    const document: AccountingDocument = {
      kind: 'takings',
      number: name.slice(0, 40),
      day: '2026-03-14',
      due: null,
      currency: 'GBP',
      decimals: 2,
      party: null,
      on: null,
      lines,
      money: money.map(([way, amount]) => ({ account: ACCOUNTS[way], amount: cents(amount) })),
      net,
      tax,
      total: net + tax,
    };
    expect(document.total).toBe(cents(both));
    expect(documentProblems(document)).toEqual([]);
    const answer = await provider.put({ company: DEMO_ACCOUNTING_COMPANY, mark: `DAY${name.replace(/[^a-z]/gi, '').slice(0, 20).toUpperCase()}`, repeatKey: name, document });
    if (isAccountingError(answer)) throw new Error(answer.accountingError);
    expect(answer.saved).toMatchObject({ total: cents(both), tax, state: 'live' });
  });
});
