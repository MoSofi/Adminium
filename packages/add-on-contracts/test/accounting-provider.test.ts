// SPDX-License-Identifier: MIT
/**
 * `accounting-provider@1`: the conformance suite against the built-in demo
 * books, what a document must add up to, and the guard every real provider is
 * called through.
 */
import { describe, expect, it } from 'vitest';

import {
  accountingError,
  documentProblems,
  guardAccountingProvider,
  isAccountingError,
  type AccountingDocument,
  type AccountingProvider,
  type HeldDocument,
} from '../src/accounting-provider.js';
import { DEMO_ACCOUNTING_COMPANY, DEMO_REPEAT_KEY_MS, createDemoAccountingBackend } from '../src/accounting-demo.js';
import { accountingConformanceCases, accountingProviderConformance, type AccountingConformanceOptions } from '../src/testing/accounting-provider.js';

const SUBJECT = 'demo-books:test';
const COMPANY = DEMO_ACCOUNTING_COMPANY;

function demoOptions(backend: ReturnType<typeof createDemoAccountingBackend>, name: string): AccountingConformanceOptions {
  return {
    name,
    make: () => guardAccountingProvider(backend.providerFor(SUBJECT)),
    company: COMPANY,
    match: { sales: 'acc-sales', tax: { code: 'tax-20', rateBp: 2000 }, money: 'acc-card', otherMoney: 'acc-online' },
    currency: 'GBP',
    openDay: '2026-03-14',
    earlierDay: '2026-02-28',
    run: 'C',
    driver: {
      voidOutside: async (id) => backend.voidDocument(COMPANY, id),
      removeOutside: async (id) => backend.remove(COMPANY, id),
      typeOutside: async ({ number, day, total }) => void backend.type(COMPANY, { kind: 'invoice', number, day, currency: 'GBP', total, tax: 0, party: 'By hand' }),
      doubleOutside: async ({ number, day, total }) => void backend.type(COMPANY, { kind: 'invoice', number, day, currency: 'GBP', total, tax: 0, party: 'By hand' }),
      closeUntil: async (day) => backend.close(COMPANY, day),
    },
  };
}

accountingProviderConformance(demoOptions(createDemoAccountingBackend(), 'the built-in demo books'));

/** A service of the other sort: one number a look, months it cannot name, numbers it lets repeat. */
const plain = createDemoAccountingBackend({ traits: { batch: 1, readsClosed: false, numberMax: 21, zeroTakings: false, findsMarked: false } });
accountingProviderConformance({ ...demoOptions(plain, 'demo books that can do less'), payments: false, driver: {} });

const invoice: AccountingDocument = {
  kind: 'invoice',
  number: 'INV-1',
  day: '2026-03-14',
  due: null,
  currency: 'GBP',
  decimals: 2,
  party: { name: 'Anna Berg', email: null, taxNumber: null, address: [], country: null },
  on: null,
  lines: [
    { text: 'Work', account: 'acc-sales', taxCode: 'tax-20', net: 1000, tax: 200 },
    { text: 'Books', account: 'acc-sales', taxCode: 'tax-0', net: 500, tax: 0 },
  ],
  money: [],
  net: 1500,
  tax: 200,
  total: 1700,
};
const takings: AccountingDocument = { ...invoice, kind: 'takings', party: null, money: [{ account: 'acc-cash', amount: 700 }, { account: 'acc-card', amount: 1000 }] };
const payment: AccountingDocument = { ...invoice, kind: 'payment', on: 'doc-1', lines: [], money: [{ account: 'acc-card', amount: 1700 }], net: 1700, tax: 0 };
const put = (document: AccountingDocument, repeatKey = 'k') => ({ company: COMPANY, mark: 'MARKMARK', repeatKey, document });

describe('what a document must add up to', () => {
  it('takes the good ones', () => {
    for (const document of [invoice, takings, payment, { ...payment, kind: 'refund' as const }, { ...invoice, kind: 'credit' as const, on: 'doc-1' }]) expect(documentProblems(document)).toEqual([]);
    // A day on which more went back than came in.
    expect(documentProblems({ ...takings, lines: [{ ...invoice.lines[0]!, net: -500, tax: -100 }], money: [{ account: 'acc-cash', amount: -600 }], net: -500, tax: -100, total: -600 })).toEqual([]);
    // A deposit for another day: money moved, nothing sold. And a day whose sales and returns come to nothing.
    const deposit: AccountingDocument = { ...takings, lines: [], net: 0, tax: 0, total: 0, money: [{ account: 'acc-online', amount: 2_000 }, { account: 'acc-open', amount: -2_000 }] };
    expect(documentProblems(deposit)).toEqual([]);
    const evened: AccountingDocument = { ...takings, lines: [{ ...invoice.lines[0]!, net: 100, tax: 20 }, { ...invoice.lines[0]!, net: -100, tax: -20 }], net: 0, tax: 0, total: 0, money: [] };
    expect(documentProblems(evened)).toEqual([]);
    expect(documentProblems({ ...deposit, money: [] })).toEqual(['no-lines']);
    expect(documentProblems({ ...deposit, money: [{ account: 'acc-online', amount: 1 }] })).toEqual(['money-does-not-add-up']);
  });

  it.each([
    ['a cent off in the lines', { ...invoice, lines: [{ ...invoice.lines[0]!, net: 1001 }, invoice.lines[1]!] }, 'lines-do-not-add-up'],
    ['a tax that is not the lines\' tax', { ...invoice, tax: 201, total: 1701 }, 'lines-do-not-add-up'],
    ['a total that is not net and tax', { ...invoice, total: 1699 }, 'total-does-not-add-up'],
    ['a day whose money is short', { ...takings, money: [{ account: 'acc-cash', amount: 1699 }] }, 'money-does-not-add-up'],
    ['a day without money', { ...takings, money: [] }, 'no-money'],
    ['an invoice with money in it', { ...invoice, money: takings.money }, 'money-not-wanted'],
    ['an invoice for nobody', { ...invoice, party: null }, 'no-party'],
    ['an invoice without lines', { ...invoice, lines: [], net: 0, tax: 0, total: 0 }, 'no-lines'],
    ['an invoice on another document', { ...invoice, on: 'doc-1' }, 'target-not-wanted'],
    ['a payment on nothing', { ...payment, on: null }, 'no-target'],
    ['a payment with a sale in it', { ...payment, lines: invoice.lines }, 'lines-do-not-add-up'],
    ['an invoice below nothing', { ...invoice, lines: [{ ...invoice.lines[0]!, net: -1000, tax: -200 }], net: -1000, tax: -200, total: -1200 }, 'negative'],
    ['half a cent', { ...invoice, total: 1700.5 }, 'shape'],
    ['a number with a line break', { ...invoice, number: 'INV\n1' }, 'shape'],
  ] as const)('refuses %s', (_, document, problem) => {
    expect(documentProblems(document as AccountingDocument)).toContain(problem);
  });
});

describe('the guard around a provider', () => {
  const backend = createDemoAccountingBackend();
  const broken = (change: Partial<AccountingProvider>, log?: (message: string, fields: Record<string, unknown>) => void) => guardAccountingProvider({ ...backend.providerFor(SUBJECT), ...change }, log);
  const held: HeldDocument = { id: 'd', kind: 'invoice', number: 'INV-1', day: '2026-03-14', currency: 'GBP', total: 1700, tax: 200, state: 'live', mark: null, party: 'Anna Berg', version: null };
  const unavailable = accountingError('UNAVAILABLE');

  it('turns a throw into UNAVAILABLE, and tells no words of it', async () => {
    const logged: unknown[] = [];
    const provider = broken({ put: () => Promise.reject(new Error('Bearer secret, Anna Berg')) }, (...line) => logged.push(line));
    expect(await provider.put(put(invoice))).toEqual(unavailable);
    expect(JSON.stringify(logged)).not.toMatch(/secret|Anna/);
    expect(logged).toHaveLength(1);
  });

  it('turns an answer outside the schema into UNAVAILABLE', async () => {
    expect(await broken({ put: async () => ({ saved: { ...held, note: 'x' } }) as never }).put(put(invoice))).toEqual(unavailable);
    expect(await broken({ companies: async () => ({ accountingError: 'Anna Berg owes' }) as never }).companies()).toEqual(unavailable);
  });

  it('does not believe what nobody asked for', async () => {
    const other = broken({ find: async () => ({ found: [{ ...held, number: 'INV-2' }] }), read: async () => ({ documents: [{ ...held, id: 'e' }] }) });
    expect(await other.find({ company: COMPANY, kind: 'invoice', numbers: ['INV-1'] })).toEqual(unavailable);
    expect(await other.read({ company: COMPANY, documents: [{ kind: 'invoice', id: 'd' }] })).toEqual(unavailable);
  });

  it('passes on a ref only when it was in the document', async () => {
    const saying = (ref: string) => broken({ put: async () => accountingError('NOT_MATCHED', { part: 'account', ref, retryAfterMs: 5 }) }).put(put(invoice));
    expect(await saying('acc-sales')).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: 'acc-sales', retryAfterMs: 5 });
    expect(await saying('Anna Berg')).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', retryAfterMs: 5 });
  });

  it('never lets a document go that does not add up, is too long a number, or has no proper mark', async () => {
    let asked = 0;
    const provider = broken({ traits: { numberMax: 8, batch: 1, readsClosed: true, settleMs: 0, zeroTakings: false, findsMarked: false }, put: async () => (asked++, { saved: held }) });
    expect(await provider.put(put({ ...invoice, total: 1 }))).toEqual(accountingError('REFUSED'));
    expect(await provider.put(put({ ...invoice, number: 'INV-12345' }))).toEqual(accountingError('REFUSED'));
    expect(await provider.put({ ...put(invoice), mark: 'x' })).toEqual(accountingError('REFUSED'));
    expect(await provider.put(put({ ...takings, lines: [], net: 0, tax: 0, total: 0, number: 'D-1', money: [{ account: 'acc-cash', amount: 5 }, { account: 'acc-card', amount: -5 }] }))).toEqual(accountingError('REFUSED'));
    expect(asked).toBe(0);
    expect(await provider.put(put(invoice))).toEqual({ saved: held });
    expect(await provider.find({ company: COMPANY, kind: 'invoice', numbers: ['1', '2'] })).toEqual(accountingError('REFUSED'));
    expect(await provider.read({ company: COMPANY, documents: [{ kind: 'invoice', id: '1' }, { kind: 'invoice', id: '2' }] })).toEqual(accountingError('REFUSED'));
    expect(await provider.find({ company: COMPANY, kind: 'invoice', numbers: [] })).toEqual({ found: [] });
    expect(await provider.read({ company: COMPANY, documents: [] })).toEqual({ documents: [] });
  });

  it('takes a page of a document only as a plain web address', () => {
    const at = { company: COMPANY, kind: 'invoice', id: 'd 1' } as const;
    expect(guardAccountingProvider(backend.providerFor(SUBJECT)).link?.(at)).toBe(`https://demo-books.example/${COMPANY}/invoice/d%201`);
    for (const link of ['http://books.example/1', 'javascript:alert(1)', 'https://me:secret@books.example/1', 'books/1', '', `https://books.example/${'x'.repeat(500)}`, 7]) expect(broken({ link: () => link as string }).link?.(at), String(link)).toBeNull();
    expect(broken({ link: () => { throw new Error('no'); } }).link?.(at)).toBeNull();
    const { link: _none, ...without } = backend.providerFor(SUBJECT);
    expect(guardAccountingProvider(without).link?.(at)).toBeNull();
  });

  it('reads as the least it could do when its traits are wrong', () => {
    expect(broken({ traits: { batch: 'many' } as never }).traits).toEqual({ numberMax: 20, batch: 1, readsClosed: false, settleMs: 3_600_000, zeroTakings: false, findsMarked: false });
  });
});

describe('the demo books', () => {
  it('forgets a repeat key after six minutes, as a real service does', async () => {
    let at = 0;
    const backend = createDemoAccountingBackend({ now: () => at });
    backend.providerFor(SUBJECT);
    backend.allowNumbersTwice(COMPANY);
    const make = () => backend.providerFor(SUBJECT);
    await make().put(put(invoice));
    expect(await make().put(put({ ...invoice, due: '2026-04-01' }))).toEqual(accountingError('REFUSED'));
    at = DEMO_REPEAT_KEY_MS - 1;
    await make().put(put(invoice));
    expect(backend.documents()).toHaveLength(1);
    at = DEMO_REPEAT_KEY_MS;
    await make().put(put(invoice));
    expect(backend.documents()).toHaveLength(2);
  });

  it('remembers a refusal under its key too: what was put right meanwhile needs another one', async () => {
    let at = 0;
    const backend = createDemoAccountingBackend({ now: () => at });
    const provider = backend.providerFor(SUBJECT);
    backend.close(COMPANY, invoice.day);
    expect(await provider.put(put(invoice))).toEqual(accountingError('CLOSED'));
    backend.close(COMPANY, null);
    expect(await provider.put(put(invoice))).toEqual(accountingError('CLOSED'));
    expect(await provider.put({ ...put(invoice), repeatKey: 'another-key' })).toHaveProperty('saved');
    expect(backend.documents()).toHaveLength(1);
  });

  it('plays a lost, a silent, a late, a double and a changed answer', async () => {
    const backend = createDemoAccountingBackend();
    const provider = backend.providerFor(SUBJECT);
    const numbers = () => backend.documents().map((one) => one.number);
    backend.next('put', { how: 'lost', saved: true });
    expect(await provider.put(put({ ...invoice, number: 'LOST' }, 'a'))).toEqual(accountingError('UNAVAILABLE'));
    backend.next('put', { how: 'lost', saved: false });
    await provider.put(put({ ...invoice, number: 'NEVER' }, 'b'));
    expect(numbers()).toEqual(['LOST']);
    backend.next('put', { how: 'silent', saved: true });
    const silence = provider.put(put({ ...invoice, number: 'SILENT' }, 'c'));
    expect(await Promise.race([silence, new Promise((resolve) => setTimeout(resolve, 5, 'still waiting'))])).toBe('still waiting');
    let land = (): void => undefined;
    backend.next('put', { how: 'late', until: new Promise<void>((resolve) => (land = resolve)) });
    const late = provider.put(put({ ...invoice, number: 'LATE' }, 'd'));
    expect(numbers()).toEqual(['LOST', 'SILENT']);
    land();
    expect(isAccountingError(await late)).toBe(false);
    backend.next('put', { how: 'twice' });
    await provider.put(put({ ...invoice, number: 'TWICE' }, 'e'));
    expect(numbers()).toEqual(['LOST', 'SILENT', 'LATE', 'TWICE', 'TWICE']);
    backend.next('put', { how: 'retax', tax: 201 });
    expect(await provider.put(put({ ...invoice, number: 'RETAX' }, 'f'))).toMatchObject({ saved: { tax: 201, total: 1701 } });
    backend.next('put', { how: 'refuse', error: accountingError('RATE_LIMITED', { retryAfterMs: 9 }) });
    expect(await provider.put(put({ ...invoice, number: 'BUSY' }, 'g'))).toEqual(accountingError('RATE_LIMITED', { retryAfterMs: 9 }));
    expect(backend.callCount('put')).toBe(7);
    backend.reset();
    expect(backend.documents()).toEqual([]);
    expect(backend.callCount('put')).toBe(0);
  });

  it('keeps companies apart, and refuses another currency', async () => {
    const backend = createDemoAccountingBackend();
    const provider = backend.providerFor(SUBJECT);
    backend.addCompany(SUBJECT, { id: 'second', name: 'Second', country: null, currency: null });
    expect(await provider.companies()).toMatchObject({ companies: [{ id: COMPANY }, { id: 'second' }] });
    await provider.put({ ...put({ ...invoice, currency: 'EUR' }), company: 'second' });
    expect(backend.documents()).toEqual([]);
    expect(backend.documents('second')).toHaveLength(1);
    expect(await provider.put(put({ ...invoice, currency: 'EUR' }, 'z'))).toEqual(accountingError('NOT_MATCHED', { part: 'currency' }));
    backend.removeReach(SUBJECT, 'second');
    expect(await provider.accounts({ company: 'second' })).toEqual(accountingError('COMPANY_MISSING'));
    expect(() => backend.close('third', null)).toThrow();
    expect(() => backend.edit(COMPANY, 'none', {})).toThrow();
    const typed = backend.type(COMPANY, { kind: 'invoice', number: 'H', day: '2026-03-14', currency: 'GBP', total: 1, tax: null, party: null });
    backend.edit(COMPANY, typed.id, { total: 2 });
    expect(backend.documents()).toMatchObject([{ total: 2, mark: null }]);
  });
});

/** Each of these is a way to post money twice, or to lose it: the suite must fail a provider that does it. */
describe('the conformance suite fails a provider that', () => {
  const failures = async (change: (inner: AccountingProvider, backend: ReturnType<typeof createDemoAccountingBackend>) => Partial<AccountingProvider>): Promise<string[]> => {
    const backend = createDemoAccountingBackend();
    backend.providerFor(SUBJECT);
    const options = { ...demoOptions(backend, 'broken'), make: () => ({ ...backend.providerFor(SUBJECT), ...change(backend.providerFor(SUBJECT), backend) }) };
    const failed: string[] = [];
    for (const one of accountingConformanceCases(options)) await one.run().catch(() => failed.push(one.name));
    return failed;
  };

  it('is sound', async () => {
    expect(await failures(() => ({}))).toEqual([]);
  });

  it('refuses after it saved', async () => {
    const failed = await failures((inner) => ({
      put: async (input) => {
        const answer = await inner.put({ ...input, document: { ...input.document, lines: input.document.lines.map((line) => ({ ...line, account: 'acc-sales', taxCode: 'tax-20' })) } });
        return input.document.lines.some((line) => line.account === 'conformance-none') ? accountingError('NOT_MATCHED', { part: 'account' }) : answer;
      },
    }));
    expect(failed).toContain('an account or a tax code the company does not have is NOT_MATCHED, and nothing is made');
  });

  it('changes a document that has the number', async () => {
    const failed = await failures((inner, backend) => ({
      put: async (input) => {
        const known = backend.documents().find((one) => one.kind === input.document.kind && one.number === input.document.number);
        if (known === undefined || known.total === input.document.total) return inner.put(input);
        backend.edit(COMPANY, known.id, { total: input.document.total, tax: input.document.tax });
        return { saved: backend.documents().find((one) => one.id === known.id)! };
      },
    }));
    expect(failed).toEqual(['creating never changes a document that has the number already']);
  });

  it('makes a second one for the same repeat key', async () => {
    const failed = await failures((inner, backend) => {
      backend.allowNumbersTwice(COMPANY);
      return { put: (input) => inner.put({ ...input, repeatKey: `${input.repeatKey}-${String(backend.callCount('put'))}` }) };
    });
    expect(failed).toEqual(['the same repeat key makes no second document']);
  });

  it('leaves void documents out of a look', async () => {
    const failed = await failures((inner) => ({
      find: async (input) => {
        const answer = await inner.find(input);
        return isAccountingError(answer) ? answer : { found: answer.found.filter((one) => one.state === 'live') };
      },
    }));
    expect(failed).toEqual(['a void document is still found, and says so']);
  });

  it('forgets the mark', async () => {
    const failed = await failures((inner) => ({
      find: async (input) => {
        const answer = await inner.find(input);
        return isAccountingError(answer) ? answer : { found: answer.found.map((one) => ({ ...one, mark: null })) };
      },
    }));
    expect(failed).toContain('creates an invoice and finds it by number, with its mark and its figures');
  });

  it('answers in another company\'s name', async () => {
    const failed = await failures((inner) => ({ put: (input) => inner.put({ ...input, company: COMPANY }) }));
    expect(failed).toEqual(['a company this sign-in cannot reach is COMPANY_MISSING, and nothing is made']);
  });
});
