// SPDX-License-Identifier: MIT
/**
 * THE E-MAILS' LEGAL WORDS. Every language has every word; the receipt and
 * its rows name the business by `{business}`, which the builders fill; the
 * model form keeps its statutory lines and says where it is a translation.
 */
import { describe, expect, it } from 'vitest';

import { EU_LANGUAGES, LEGAL_EMAIL_WORDS, LOCALES, MODEL_FORM } from '../src/index.js';

const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

describe('the e-mails’ legal words', () => {
  it('are written in every language, none empty, each language with the same words', () => {
    expect(Object.keys(LEGAL_EMAIL_WORDS)).toEqual([...LOCALES]);
    const shape = (value: unknown): unknown =>
      Array.isArray(value) ? value.length : value !== null && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value;
    for (const locale of LOCALES) {
      expect(shape(LEGAL_EMAIL_WORDS[locale])).toEqual(shape(LEGAL_EMAIL_WORDS['en-US']));
      for (const words of strings(LEGAL_EMAIL_WORDS[locale])) expect(words.trim()).not.toBe('');
    }
  });

  it('name the business in the receipt, and keep the receipt’s variables the same in every language', () => {
    for (const locale of LOCALES) {
      const w = LEGAL_EMAIL_WORDS[locale];
      expect(w.whyWithdrawal).toContain('{business}');
      expect(w.receipt.after.join(' ')).toContain('{business}');
      expect(w.receipt.subject).toContain('{{withdrawal.number}}');
      expect(w.receipt.preheader).toContain('{{withdrawal.received_at}}');
    }
  });

  it('print the statutory form, a translation saying so first', () => {
    for (const locale of LOCALES) {
      const { form } = LEGAL_EMAIL_WORDS[locale];
      expect(form.lines).toEqual(MODEL_FORM[locale].lines);
      if (EU_LANGUAGES.includes(locale)) expect(form.intro).toBe(MODEL_FORM[locale].intro);
      else expect(form.intro).toBe(`${MODEL_FORM[locale].translation!} ${MODEL_FORM[locale].intro}`);
    }
  });
});
