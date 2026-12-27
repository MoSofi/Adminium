// SPDX-License-Identifier: MIT
/** `accounting-file@1`: the conformance suite against the practice file, and what the guard does not believe. */
import { describe, expect, it } from 'vitest';

import { accountingFileProblems, guardAccountingFile, type AccountingFileAbout, type AccountingFileAnswer, type AccountingFileInput, type AccountingFileWriter } from '../src/accounting-file.js';
import { demoAccountingFile } from '../src/accounting-file-demo.js';
import { accountingFileConformance, accountingFileDocuments } from '../src/testing/accounting-file.js';

const options = { name: 'the practice file', writer: demoAccountingFile, settings: { company: 'Acme' }, match: { sales: '8400', tax: { code: '3', rateBp: 1900 }, money: '1000' }, currency: 'EUR' };
accountingFileConformance(options);

const input = (change: Partial<AccountingFileInput> = {}): AccountingFileInput => ({ settings: options.settings, from: '2026-03-01', to: '2026-03-31', madeAt: '2026-04-02T08:00:00.000Z', part: 1, documents: accountingFileDocuments(options), ...change });
const like = (change: Partial<AccountingFileWriter>): AccountingFileWriter => ({ ...demoAccountingFile, ...change });
const after = (change: (answer: AccountingFileAnswer) => unknown) => guardAccountingFile(like({ build: (one) => change(demoAccountingFile.build(one)) as AccountingFileAnswer })).build(input());

describe('what is asked of a file', () => {
  it('is one month, whole, and nothing that does not add up', () => {
    expect(accountingFileProblems(input())).toEqual([]);
    expect(accountingFileProblems(input({ to: '2026-04-01' }))).toEqual(['days']);
    expect(accountingFileProblems(input({ part: 0 }))).toEqual(['shape']);
    expect(accountingFileProblems(input({ documents: [] }))).toEqual(['documents']);
    const [first] = accountingFileDocuments(options);
    expect(accountingFileProblems(input({ documents: [first!, first!] }))).toEqual(['documents']);
    expect(accountingFileProblems(input({ documents: [{ ...first!, day: '2026-02-28' }] }))).toEqual(['day']);
    expect(accountingFileProblems(input({ documents: [{ ...first!, customer: { phone: '1' } as never }] }))).toEqual(['shape']);
    expect(accountingFileProblems(input({ documents: [{ ...first!, tax: 1 }] }))).toEqual(['total-does-not-add-up', 'lines-do-not-add-up']);
    expect(guardAccountingFile(demoAccountingFile).build(input({ documents: [{ ...first!, tax: 1 }] }))).toBeNull();
  });

  it('names a document that cannot be written, and writes the others', () => {
    const [first, ...others] = accountingFileDocuments(options);
    const file = guardAccountingFile(demoAccountingFile).build(input({ documents: [{ ...first!, currency: 'USD' }, ...others] }));
    expect(file!.problems).toEqual([{ document: 'k1', code: 'currency', ref: 'USD' }]);
    expect(file!.placed.map((one) => one.document)).toEqual(['k2', 'k3', 'k4', 'k5']);
    expect(new TextDecoder().decode(file!.bytes).split('\r\n')[file!.placed[0]!.line - 1]).toBe('2026-03-02;credit;CONF-2;CONF-1;8400;3;100.00;19.00;119.00');
  });
});

describe('what a file is told of a customer', () => {
  const customer = { name: 'Nordlicht GmbH', email: 'a@example.com', address: ['Hafenstr. 1'], taxNumber: 'DE1', country: 'DE' };
  const handed = (fields: AccountingFileAbout['customer']) => {
    let got: unknown = 'never called';
    const writer = like({ about: (settings) => ({ ...demoAccountingFile.about(settings), customer: fields }), build: (one) => ((got = one.documents[0]!.customer), demoAccountingFile.build(one)) });
    const [first, ...others] = accountingFileDocuments(options);
    expect(guardAccountingFile(writer).build(input({ documents: [{ ...first!, customer }, ...others] }))).not.toBeNull();
    return got;
  };
  it('is nothing, unless its format asks for it field by field', () => {
    expect(handed([])).toBeNull();
    expect(handed(['name', 'country'])).toEqual({ name: 'Nordlicht GmbH', country: 'DE' });
    expect(guardAccountingFile(like({ about: (settings) => ({ ...demoAccountingFile.about(settings), customer: ['phone'] as never }) })).about(options.settings)).toBeNull();
  });
});

describe('what a file says beside its documents', () => {
  it('is a few words of its own about the whole of it', () => {
    expect(after((one) => ({ ...one, notes: [{ code: 'cents', ref: '0.01' }] }))!.notes).toEqual([{ code: 'cents', ref: '0.01' }]);
    expect(after((one) => ({ ...one, notes: [{ code: 'Not a word' }] }))).toBeNull();
    expect(after((one) => ({ ...one, notes: Array.from({ length: 21 }, () => ({ code: 'cents' })) }))).toBeNull();
  });

  it('and it is told which line of the core each amount is', () => {
    const [first] = accountingFileDocuments(options);
    const lines: unknown[] = [];
    const writer = like({ build: (one) => (lines.push(one.documents[0]!.lines[0]!.line), demoAccountingFile.build(one)) });
    expect(guardAccountingFile(writer).build(input({ documents: [{ ...first!, lines: [{ ...first!.lines[0]!, line: 'reverse-charge' }] }] }))).not.toBeNull();
    expect(lines).toEqual(['reverse-charge']);
  });

  it('whether the adviser looked at the accounts, where its format asks for that', () => {
    const asked = { settings: options.settings, matches: [{ line: 'cash', account: '1000', taxCode: null }] };
    expect(guardAccountingFile(demoAccountingFile).agreed(asked)).toBeNull();
    expect(guardAccountingFile(like({ agreed: ({ matches }) => ({ setting: 'seen', holds: matches[0]!.account === '1000' }) })).agreed(asked)).toEqual({ setting: 'seen', holds: true });
    expect(guardAccountingFile(like({ agreed: () => ({ holds: true }) as never })).agreed(asked)).toBeNull();
    expect(guardAccountingFile(like({ agreed: () => { throw new Error('no'); } })).agreed(asked)).toBeNull();
  });
});

describe('an answer that is not believed', () => {
  it('leaves a document out in silence, has it twice, or names one nobody asked for', () => {
    expect(after((one) => one)).not.toBeNull();
    expect(after((one) => ({ ...one, placed: one.placed.slice(1) }))).toBeNull();
    expect(after((one) => ({ ...one, placed: [...one.placed, one.placed[0]] }))).toBeNull();
    expect(after((one) => ({ ...one, problems: [{ document: 'k1', code: 'odd' }] }))).toBeNull();
    expect(after((one) => ({ ...one, placed: [...one.placed.slice(1), { document: 'k9', line: 3 }] }))).toBeNull();
  });

  it('has a name with a folder in it, or is no answer at all', () => {
    expect(after((one) => ({ ...one, name: '../file.csv' }))).toBeNull();
    expect(after(() => undefined)).toBeNull();
    expect(
      after(() => {
        throw new Error('broken');
      }),
    ).toBeNull();
  });

  it('forgets a kind of document, or puts one into two files', () => {
    const files = (all: unknown) => guardAccountingFile(like({ about: (settings) => ({ ...demoAccountingFile.about(settings), files: all as never }) })).about(options.settings);
    expect(files([['invoice', 'credit', 'takings', 'payment', 'refund']])).not.toBeNull();
    expect(files([['invoice', 'credit', 'takings', 'payment']])).toBeNull();
    expect(files([['invoice', 'credit', 'takings', 'payment', 'refund'], ['refund']])).toBeNull();
  });

  it('changes what it was handed: the core keeps its own', () => {
    const asked = input();
    guardAccountingFile(like({ build: (one) => (((one.documents[0] as { number: string }).number = 'X'), demoAccountingFile.build(one)) })).build(asked);
    expect(asked.documents[0]!.number).toBe('CONF-1');
  });
});
