// SPDX-License-Identifier: MIT
/**
 * The `accounting-provider@1` conformance suite.
 *
 * Every provider runs it against itself: the demo books in this package, and
 * each real one in its own add-on (against recorded answers, and once against
 * its service's test company). A DRIVER plays the person at their books,
 * because only they can void a document or close a month there. A driver that
 * cannot do something leaves it out, and the cases that need it are skipped by
 * name.
 *
 * What it holds a provider to:
 *   - every answer parses with the contract's schema, and a refusal is data;
 *   - what was created is found by its number, with its mark and its figures;
 *   - a number finds everything under it: the void ones and the doubles too;
 *   - what was made since a moment is found by how its mark begins, whatever its kind;
 *   - creating never changes a document that is there;
 *   - the same repeat key makes no second document;
 *   - after every refusal but `UNAVAILABLE`, nothing was created;
 *   - a page it names for a document is a plain web address of that document.
 */
import { describe, expect, it } from 'vitest';

import {
  ACCOUNTING_ANSWER_SCHEMAS,
  accountingErrorSchema,
  accountingLinkSchema,
  documentProblems,
  isAccountingError,
  type AccountingAnswer,
  type AccountingCall,
  type AccountingDocument,
  type AccountingErrorCode,
  type AccountingProvider,
  type HeldDocument,
} from '../accounting-provider.js';

export interface AccountingConformanceDriver {
  /** The person voids a document in their books. */
  voidOutside?(id: string): Promise<void>;
  /** The person deletes a document, as far as their books allow it. */
  removeOutside?(id: string): Promise<void>;
  /** The person types in a second invoice under a number that is in use. Left out where the books refuse that. */
  doubleOutside?(document: { number: string; day: string; total: number }): Promise<void>;
  /** The person types in an invoice by hand, under this number. */
  typeOutside?(input: { number: string; day: string; total: number }): Promise<void>;
  /** The person closes the books up to and with this day; null opens them. */
  closeUntil?(day: string | null): Promise<void>;
}

export interface AccountingConformanceOptions {
  name: string;
  /** Builds a provider for one operation, as the engine does. */
  make: () => AccountingProvider;
  driver: AccountingConformanceDriver;
  company: string;
  /** Matches of that company: where a sale goes, its tax, and where money goes. `rateBp` in hundredths of a percent. */
  match: { sales: string; tax: { code: string; rateBp: number }; money: string; otherMoney?: string };
  currency: string;
  /** A day in an open month, and one in the month before it. */
  openDay: string;
  earlierDay: string;
  /** Makes the numbers of this run new to the company. At most 8 characters. */
  run: string;
  /** `false`: a refund or a payment cannot be tried here (a recorded run without one). */
  payments?: boolean;
}

function answered<T>(call: AccountingCall, answer: AccountingAnswer<T>): T {
  if (isAccountingError(answer)) throw new Error(`${call} refused: ${answer.accountingError}`);
  const parsed = ACCOUNTING_ANSWER_SCHEMAS[call].safeParse(answer);
  if (!parsed.success) throw new Error(`${call} answered outside its schema: ${parsed.error.message}`);
  return answer;
}

function refusedWith(answer: unknown, code: AccountingErrorCode): void {
  expect(isAccountingError(answer)).toBe(true);
  expect(accountingErrorSchema.safeParse(answer).success).toBe(true);
  expect((answer as { accountingError: string }).accountingError).toBe(code);
}

export interface AccountingConformanceCase {
  name: string;
  /** Skipped: the driver, or the options, cannot play it. */
  skip: boolean;
  run: () => Promise<void>;
}

/** Runs the suite as the caller's own tests. */
export function accountingProviderConformance(options: AccountingConformanceOptions): void {
  describe(`accounting-provider@1 — ${options.name}`, () => {
    for (const one of accountingConformanceCases(options)) (one.skip ? it.skip : it)(one.name, one.run);
  });
}

/** The suite's cases one by one, so a test can show which of them a broken provider fails. */
export function accountingConformanceCases(options: AccountingConformanceOptions): AccountingConformanceCase[] {
  const { make, driver, company, match, openDay } = options;
  const cases: AccountingConformanceCase[] = [];
  const when = (ready: unknown) => (name: string, run: () => Promise<void>) => void cases.push({ name, skip: ready === undefined || ready === false, run });
  const always = when(true);
  let serial = 0;
  const numbered = () => `${options.run}-${String(++serial)}`;
  const markOf = (number: string) => `CONF${number.toUpperCase().replace(/[^A-Z0-9]/g, '')}`.padEnd(8, '0').slice(0, 32);

  const invoice = (number: string, change: Partial<AccountingDocument> = {}): AccountingDocument => {
    const net = change.net ?? 10_000;
    const tax = change.tax ?? Math.round((net * match.tax.rateBp) / 10_000);
    return {
      kind: 'invoice',
      number,
      day: openDay,
      due: openDay,
      currency: options.currency,
      decimals: 2,
      party: { name: 'Conformance Customer', email: null, taxNumber: null, address: ['1 Test Street'], country: null },
      on: null,
      lines: [{ text: 'Conformance work', account: match.sales, taxCode: match.tax.code, net, tax }],
      money: [],
      net,
      tax,
      total: net + tax,
      ...change,
    };
  };
  const moved = (kind: 'payment' | 'refund', number: string, on: string, amount: number): AccountingDocument => ({
    ...invoice(number),
    kind,
    on,
    lines: [],
    money: [{ account: match.money, amount }],
    net: amount,
    tax: 0,
    total: amount,
  });
  const put = (document: AccountingDocument, repeatKey = `${document.kind}-${document.number}`) => make().put({ company, mark: markOf(document.number), repeatKey, document });
  const saved = async (document: AccountingDocument): Promise<HeldDocument> => answered('put', await put(document)).saved;
  const found = async (document: Pick<AccountingDocument, 'kind' | 'number'>): Promise<HeldDocument[]> => answered('find', await make().find({ company, kind: document.kind, numbers: [document.number] })).found;

  always('names the company, its accounts and its tax codes', async () => {
    expect(answered('companies', await make().companies()).companies.map((one) => one.id)).toContain(company);
    const accounts = answered('accounts', await make().accounts({ company })).accounts;
    expect(accounts.map((one) => one.id)).toEqual(expect.arrayContaining([match.sales, match.money]));
    const codes = answered('taxCodes', await make().taxCodes({ company })).taxCodes;
    expect(codes.find((one) => one.id === match.tax.code)?.rateBp ?? match.tax.rateBp).toBe(match.tax.rateBp);
  });

  always('says up to when the books are closed, or that it cannot', async () => {
    const provider = make();
    const answer = answered('closedUntil', await provider.closedUntil({ company }));
    expect(answer.known).toBe(provider.traits.readsClosed);
    if (!answer.known) expect(answer.day).toBeNull();
  });

  always('a company this sign-in cannot reach is COMPANY_MISSING, and nothing is made', async () => {
    refusedWith(await make().find({ company: 'conformance-no-such-company', kind: 'invoice', numbers: ['1'] }), 'COMPANY_MISSING');
    const document = invoice(numbered());
    refusedWith(await make().put({ company: 'conformance-no-such-company', mark: markOf(document.number), repeatKey: 'x', document }), 'COMPANY_MISSING');
    expect(await found(document)).toEqual([]);
  });

  always('finds nothing under a number nobody used', async () => {
    expect(await found({ kind: 'invoice', number: numbered() })).toEqual([]);
  });

  always('creates an invoice and finds it by number, with its mark and its figures', async () => {
    const document = invoice(numbered());
    const made = await saved(document);
    const as = { id: made.id, kind: 'invoice', number: document.number, day: document.day, currency: document.currency, total: document.total, state: 'live', mark: markOf(document.number) };
    expect(made).toMatchObject(as);
    expect(await found(document)).toMatchObject([as]);
    expect(answered('read', await make().read({ company, documents: [{ kind: 'invoice', id: made.id }] })).documents).toMatchObject([as]);
  });

  always('takes a number with a quote in it as a number', async () => {
    const document = invoice(`${numbered()}' or '1`);
    await saved(document);
    expect(await found(document)).toHaveLength(1);
    expect(await found({ kind: 'invoice', number: `${options.run}-0' or '1'='1` })).toEqual([]);
  });

  always('several numbers are found in one look', async () => {
    const both = [invoice(numbered()), invoice(numbered())];
    for (const document of both) await saved(document);
    const provider = make();
    if (provider.traits.batch < 2) return;
    const answer = answered('find', await provider.find({ company, kind: 'invoice', numbers: both.map((one) => one.number) }));
    expect(answer.found.map((one) => one.number).sort()).toEqual(both.map((one) => one.number).sort());
  });

  always('the same repeat key makes no second document', async () => {
    const document = invoice(numbered());
    const first = await saved(document);
    const again = await put(document);
    // Either the first answer again, or a word that promises nothing was made.
    if (isAccountingError(again)) expect(again.accountingError).not.toBe('UNAVAILABLE');
    else expect(again.saved.id).toBe(first.id);
    expect(await found(document)).toHaveLength(1);
  });

  always('creating never changes a document that has the number already', async () => {
    const document = invoice(numbered());
    const first = await saved(document);
    const answer = await put(invoice(document.number, { net: 77_700 }), 'another-key');
    const now = await found(document);
    expect(now.find((one) => one.id === first.id)).toMatchObject({ total: document.total, state: 'live' });
    if (isAccountingError(answer)) expect(now).toHaveLength(1);
    else expect(answer.saved.id).not.toBe(first.id);
  });

  always('an account or a tax code the company does not have is NOT_MATCHED, and nothing is made', async () => {
    for (const [part, change] of [['account', { account: 'conformance-none' }], ['tax', { taxCode: 'conformance-none' }]] as const) {
      const document = invoice(numbered());
      const answer = await put({ ...document, lines: [{ ...document.lines[0]!, ...change }] });
      refusedWith(answer, 'NOT_MATCHED');
      expect(answer).toMatchObject({ part });
      expect(await found(document)).toEqual([]);
    }
  });

  always('a day\'s takings go in one document, and name nobody', async () => {
    const total = 10_000 + Math.round((10_000 * match.tax.rateBp) / 10_000);
    const document: AccountingDocument = { ...invoice(numbered()), kind: 'takings', due: null, party: null, money: [{ account: match.money, amount: total }] };
    expect(documentProblems(document)).toEqual([]);
    await saved(document);
    expect(await found(document)).toMatchObject([{ kind: 'takings', total, state: 'live' }]);
    // A number is looked for among its own kind.
    expect(await found({ kind: 'invoice', number: document.number })).toEqual([]);
  });

  always('a deposit may be a line with its tax, turned round on the day of the sale', async () => {
    const tax = (net: number) => Math.round((net * match.tax.rateBp) / 10_000);
    const line = (text: string, net: number) => ({ text, account: match.sales, taxCode: match.tax.code, net, tax: Math.sign(net) * tax(Math.abs(net)) });
    const day = (lines: AccountingDocument['lines']): AccountingDocument => {
      const net = lines.reduce((sum, one) => sum + one.net, 0);
      const taxed = lines.reduce((sum, one) => sum + one.tax, 0);
      return { ...invoice(numbered()), kind: 'takings', due: null, party: null, lines, net, tax: taxed, total: net + taxed, money: [{ account: match.money, amount: net + taxed }] };
    };
    for (const document of [day([line('Deposits', 2_000)]), day([line('Sales', 5_000), line('Deposits', -2_000)])]) {
      expect(documentProblems(document)).toEqual([]);
      await saved(document);
      expect(await found(document)).toMatchObject([{ kind: 'takings', total: document.total, state: 'live' }]);
    }
  });

  always('a day on which money moved and nothing was sold is written, unless the traits say it cannot be', async () => {
    const provider = make();
    const document: AccountingDocument = { ...invoice(numbered()), kind: 'takings', due: null, party: null, lines: [], net: 0, tax: 0, total: 0, money: [{ account: match.money, amount: 2_000 }, { account: match.otherMoney ?? match.money, amount: -2_000 }] };
    expect(documentProblems(document)).toEqual([]);
    if (!provider.traits.zeroTakings) return;
    await saved(document);
    expect(await found(document)).toMatchObject([{ kind: 'takings', total: 0, state: 'live' }]);
  });

  when(options.payments !== false)('a payment, a credit note and money back hang on what they belong to', async () => {
    const document = invoice(numbered());
    const made = await saved(document);
    const payment = moved('payment', numbered(), made.id, document.total);
    await saved(payment);
    expect(await found(payment)).toMatchObject([{ kind: 'payment', total: document.total, mark: markOf(payment.number) }]);
    const credited = await saved(invoice(numbered()));
    const credit: AccountingDocument = { ...invoice(numbered()), kind: 'credit', on: credited.id };
    const note = await saved(credit);
    expect(await found(credit)).toMatchObject([{ kind: 'credit', total: credit.total }]);
    const refund = moved('refund', numbered(), note.id, credit.total);
    await saved(refund);
    expect(await found(refund)).toMatchObject([{ kind: 'refund', total: credit.total }]);
  });

  always('what carries our mark is found by when it was made, unless the traits say it cannot be', async () => {
    const provider = make();
    if (!provider.traits.findsMarked) return refusedWith(await provider.marked({ company, mark: 'CONF', since: new Date().toISOString() }), 'REFUSED');
    const document = invoice(numbered());
    const made = [await saved(document)];
    const total = document.total;
    made.push(await saved({ ...invoice(numbered()), kind: 'takings', due: null, party: null, money: [{ account: match.money, amount: total }] }));
    if (options.payments !== false) {
      made.push(await saved(moved('payment', numbered(), made[0]!.id, total)));
      const credited = await saved(invoice(numbered()));
      const note = await saved({ ...invoice(numbered()), kind: 'credit', on: credited.id });
      made.push(credited, note, await saved(moved('refund', numbered(), note.id, total)));
    }
    // An hour back: this machine's clock and the service's are two.
    const since = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const there = answered('marked', await make().marked({ company, mark: 'CONF', since: since(-1) })).documents;
    expect(there.map((one) => `${one.kind}:${one.id}`)).toEqual(expect.arrayContaining(made.map((one) => `${one.kind}:${one.id}`)));
    for (const one of there) expect(one.mark).toMatch(/^CONF/);
    // Marks that begin otherwise, and a time nothing was made in.
    expect(answered('marked', await make().marked({ company, mark: 'ZZZZ', since: since(-1) })).documents).toEqual([]);
    expect(answered('marked', await make().marked({ company, mark: 'CONF', since: since(24) })).documents).toEqual([]);
    refusedWith(await make().marked({ company: 'conformance-no-such-company', mark: 'CONF', since: since(-1) }), 'COMPANY_MISSING');
  });

  when(options.payments !== false)('a payment on nothing is TARGET_MISSING', async () => {
    const payment = moved('payment', numbered(), 'conformance-none', 100);
    refusedWith(await put(payment), 'TARGET_MISSING');
    expect(await found(payment)).toEqual([]);
  });

  when(driver.voidOutside)('a void document is still found, and says so', async () => {
    const document = invoice(numbered());
    const made = await saved(document);
    await driver.voidOutside!(made.id);
    expect(await found(document)).toMatchObject([{ id: made.id, state: 'void' }]);
    expect(answered('read', await make().read({ company, documents: [{ kind: 'invoice', id: made.id }] })).documents).toMatchObject([{ state: 'void' }]);
    if (!make().traits.findsMarked) return;
    const marked = answered('marked', await make().marked({ company, mark: markOf(document.number), since: new Date(Date.now() - 3_600_000).toISOString() })).documents;
    // Not every service still lists a void one; one that does must say that it is void.
    for (const one of marked.filter((one) => one.id === made.id)) expect(one.state).toBe('void');
  });

  when(driver.removeOutside)('a deleted document is left out of a read', async () => {
    const made = await saved(invoice(numbered()));
    await driver.removeOutside!(made.id);
    expect(answered('read', await make().read({ company, documents: [{ kind: 'invoice', id: made.id }] })).documents.filter((one) => one.state === 'live')).toEqual([]);
  });

  when(driver.doubleOutside)('a second one under the same number is found beside the first', async () => {
    const document = invoice(numbered());
    const made = await saved(document);
    await driver.doubleOutside!({ number: document.number, day: openDay, total: 5_000 });
    const there = await found(document);
    expect(there).toHaveLength(2);
    expect(there.filter((one) => one.mark === made.mark)).toMatchObject([{ id: made.id }]);
  });

  when(driver.typeOutside)('one typed in by hand is found, and carries no mark of ours', async () => {
    const number = numbered();
    await driver.typeOutside!({ number, day: openDay, total: 5_000 });
    const there = await found({ kind: 'invoice', number });
    expect(there).toMatchObject([{ total: 5_000 }]);
    expect(there[0]!.mark).not.toBe(markOf(number));
  });

  when(driver.closeUntil)('a closed month is CLOSED, and nothing is made', async () => {
    await driver.closeUntil!(options.earlierDay);
    try {
      const provider = make();
      if (provider.traits.readsClosed) expect(answered('closedUntil', await provider.closedUntil({ company })).day).toBe(options.earlierDay);
      const document = invoice(numbered(), { day: options.earlierDay, due: options.earlierDay });
      refusedWith(await put(document), 'CLOSED');
      expect(await found(document)).toEqual([]);
      await saved(invoice(numbered()));
    } finally {
      await driver.closeUntil!(null);
    }
  });

  always('names a page for a document as a plain web address, or none', async () => {
    const provider = make();
    const page = (id: string) => provider.link?.({ company, kind: 'invoice', id }) ?? null;
    const first = page('conf-1');
    if (first === null) return;
    expect(accountingLinkSchema.safeParse(first).success).toBe(true);
    expect(page('conf-1')).toBe(first);
    expect(page('conf-2')).not.toBe(first);
  });

  return cases;
}
