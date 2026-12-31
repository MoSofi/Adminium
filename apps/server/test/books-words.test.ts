// SPDX-License-Identifier: MIT
/** The books' words: every code a person can meet has a sentence in every language, with its names in it. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createServerI18n } from '@adminium/i18n/server';
import { DOCUMENT_PROBLEMS } from '@adminium/add-on-contracts';
import { OUTSIDE_PASSING_HOLDS, OUTSIDE_PERSON_HOLDS } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

import { BOOKS_WHYS } from '../src/books/sources.js';
import { BOOKS_LINE_WORDS, booksWords } from '../src/books/words.js';

const LOCALES = ['en_US', 'de_DE', 'fr_FR', 'da_DK', 'cs_CZ', 'ar_EG', 'zh_CN', 'zh_TW'];
const src = (file: string): string => readFileSync(resolve(import.meta.dirname, '../src', file), 'utf8');
const all = (text: string, pattern: RegExp): string[] => [...new Set([...text.matchAll(pattern)].map((one) => one[1]!))];

/** Read from the code itself, so that a new code without words fails here. */
const REFUSED = all(src('books/desk.ts'), /BooksRefused\(\s*'([a-z-]+)'/g);
/** What it passes on from the sender, the store and the apps. */
const PASSED = ['changed', 'stuck', 'off', 'before-start', 'moved-on', 'row-taken', 'too-late', 'cannot', 'cards-went', 'sign-in', 'setup', 'permission', 'unavailable', 'busy', 'held', 'down', 'nothing-to-write', 'no-file-made'];
const STUCK = [...all(src('outside-sends/service.ts'), /to: 'needs-you', code: '([a-z-]+)'/g), ...all(src('outside-sends/service.ts'), /why: 'stuck', code: '([a-z-]+)'/g), ...all(src('books/kind.ts'), /how: 'stuck', code: '([a-z-]+)'/g), 'no-match', 'number-used', 'row-taken', 'base-left-out', 'differs', 'twice', 'void'];
const CHECKS = ['order-total', 'order-paid', 'refund-total', 'order-state', 'currency', 'day-payments', 'day-sales', 'day-sides', 'sample', 'invoice-lines', 'invoice-total', 'party', 'customer-removed', 'credit-customer-removed'];

describe.each(LOCALES)('the words of the books in %s', async (locale) => {
  const i18n = await createServerI18n({ locale });
  const words = booksWords(i18n);
  const detail = { line: 'pos:sales.1900', month: '2026-03', day: '2026-03-02', count: 7, numbers: ['ADM-1', 'ADM-2'], apps: [] };
  /** A sentence: no code, no empty name and no key in it. */
  const good = (said: string): void => {
    expect(said.length).toBeGreaterThan(5);
    expect(said).not.toMatch(/[{}]|addOns:|undefined|books\.[a-z]+\./);
  };

  it('has a sentence for every refusal', () => {
    expect(REFUSED.length).toBeGreaterThan(30);
    const cannot = words.refused('cannot');
    for (const reason of new Set([...REFUSED, ...PASSED])) {
      const said = words.refused(reason, detail);
      good(said);
      expect(said).not.toContain(reason.includes('-') ? reason : `: ${reason}.`);
      if (reason !== 'cannot') expect(said, reason).not.toBe(cannot);
    }
    expect(words.refused('open-problems', detail)).toContain('ADM-2');
    expect(words.refused('month-not-over', { ...detail, apps: ['Point of Sale'] })).toContain('Point of Sale');
    expect(words.refused('setup', { settings: ['company'] })).toContain('company');
    expect(words.refused('customer-fields', { customer: ['name', 'taxNumber'] })).not.toContain('taxNumber');
    expect(words.refused('customer-fields', { customer: [] })).not.toBe(words.refused('customer-fields', { customer: ['name'] }));
  });

  it('has a sentence for everything that is stuck, and names the order', () => {
    const refused = words.stuck({ code: 'refused' }, 'ADM-7');
    for (const code of new Set(STUCK.filter((one) => one !== 'does-not-add-up'))) {
      const said = words.stuck({ code, ref: 'pos:sales.1900' }, 'ADM-7');
      good(said);
      if (code !== 'refused') expect(said, code).not.toBe(refused);
    }
    for (const check of CHECKS) {
      good(words.stuck({ code: 'does-not-add-up', part: 'check', ref: check }, 'ADM-7'));
      expect(words.stuck({ code: 'does-not-add-up', part: 'check', ref: check }, 'ADM-7', [{ label: 'T-41' }, { label: 'T-42' }]), check).toMatch(/T-41.*T-42/);
    }
    for (const why of ['unnamed', 'more', 'less'] as const) {
      const said = words.refundOff({ why, label: 'T-41', currency: 'EUR', total: -490 });
      good(said);
      expect(said, why).toContain('T-41');
      expect(said, why).toContain(new Intl.NumberFormat(locale.replace('_', '-'), { style: 'currency', currency: 'EUR' }).format(4.9));
    }
    for (const ref of DOCUMENT_PROBLEMS) expect(words.stuck({ code: 'does-not-add-up', part: 'figures', ref }, 'ADM-7')).toContain('ADM-7');
    const many = words.stuck({ code: 'does-not-add-up', part: 'check', ref: 'day-sides' }, 'ADM-7', Array.from({ length: 9 }, (_, i) => ({ label: `T-${String(i)}` })));
    expect([many.includes('T-4'), many.includes('T-5'), many.includes('…')]).toEqual([true, false, true]);
  });

  it('has a sentence for every reason of the proof and of what was left out', () => {
    expect(new Set(BOOKS_WHYS.map(words.why)).size).toBe(BOOKS_WHYS.length);
    // One that changed after it went says what it went with and what it is now; the tax alone changes no sum.
    const euro = (sum: number) => new Intl.NumberFormat(locale.replace('_', '-'), { style: 'currency', currency: 'EUR' }).format(sum);
    for (const why of ['changed', 'by-hand'] as const) {
      const both = words.whyOf({ why, currency: 'EUR', sums: { went: 5000, now: 7000 } });
      good(both);
      expect([both.includes(euro(50)), both.includes(euro(70)), both === words.why(why)]).toEqual([true, true, false]);
      expect(words.whyOf({ why, currency: 'EUR' })).toBe(words.why(why));
    }
    expect(words.whyOf({ why: 'changed', currency: 'EUR', sums: { went: 5000, now: 5000 } })).toBe(words.why('changed'));
    const send = { state: 'left-out', code: null, part: null, ref: null, number: 'ADM-7', reason: null } as const;
    const said = [...['gone', 'before-start', 'opening', 'nothing-open', 'nothing', 'less', 'test-payment'].map((code) => words.entry({ ...send, code })!), words.entry({ ...send, code: 'gone', reason: 'Booked by hand' })!];
    said.forEach(good);
    expect(new Set(said).size).toBe(said.length);
    expect(words.entry({ ...send, code: 'old-invoice' })).toBe(words.entry({ ...send, code: 'before-start' }));
    expect(words.entry({ ...send, state: 'sent' })).toBeNull();
    // A change of a day that was left out says so, and does not only wait like any other.
    const waits = (source: string) => words.entry({ ...send, state: 'prepared', kind: 'takings', source })!;
    good(waits('pos~2026-03-02~EUR#2?'));
    expect(waits('pos~2026-03-02~EUR#2?')).not.toBe(waits('pos~2026-03-02~EUR#2'));
    // With both sums where they are known, or that only the split is another.
    const was = (total: number, tax: number) => words.entry({ ...send, state: 'prepared', kind: 'takings', source: 'pos~2026-03-02~EUR#2?', currency: 'EUR', total, tax }, { total: 41_200, tax: 6578 })!;
    const [other, split] = [was(-1350, -216), was(0, 0)];
    [other, split].forEach(good);
    expect(new Set([other, split, waits('pos~2026-03-02~EUR#2?')]).size).toBe(3);
  });

  it('has a sentence for every reason why nothing goes, and names the orders a list blames', () => {
    const said = [...[...OUTSIDE_PASSING_HOLDS, ...OUTSIDE_PERSON_HOLDS].map((hold) => words.hold(hold, 'Acme Ltd', null)), words.hold('away', 'Acme Ltd', 'ADM-9')];
    said.forEach(good);
    expect(new Set(said).size).toBe(said.length);
    expect(said.at(-1)).toContain('ADM-9');
    const send = { state: 'needs-you', code: 'does-not-add-up', part: 'check', ref: 'order-total', number: 'ADM-7', reason: null } as const;
    expect(words.entry({ ...send, blamed: ['T-41', 'T-42'] })).toMatch(/T-41.*T-42/);
  });

  it('calls a line what it is', () => {
    for (const line of BOOKS_LINE_WORDS) expect(words.line(`pos:${line}`)).not.toBe(line);
    expect(words.line('pos:sales.1900')).toMatch(/19|١٩/);
    expect(words.line('online:stripe')).toContain('stripe');
    expect(words.line('voucher')).toBe('voucher');
  });
});
