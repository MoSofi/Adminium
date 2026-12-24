// SPDX-License-Identifier: MIT
/**
 * THE LOCKED LINES. Every kind of contract has its button words, every
 * exception its no-withdrawal line, in every language; the German words are
 * the statute's; no button carries an amount; a made-to-design line says
 * there is no right of withdrawal and never that a piece "can't be
 * returned"; the Art. 246c information names the kind's own button.
 */
import { describe, expect, it } from 'vitest';

import {
  BUTTON_KINDS,
  BUTTON_WORDS,
  buttonWords,
  CHECKOUT_WORDS,
  CONTRACT_KINDS,
  EARLY_ACCESS_DIGITAL,
  EARLY_START_REQUEST,
  ecommerceSteps,
  CANCEL_PAGE_WORDS,
  FULL_STOP,
  labels,
  LEGAL_EMAIL_WORDS,
  LOCALES,
  MODEL_FORM,
  NO_WITHDRAWAL,
  NO_WITHDRAWAL_BASIS,
  NO_WITHDRAWAL_REASONS,
  noWithdrawalLine,
  PAYMENT_WAYS,
  summaryHeading,
  WITHDRAWAL_BUTTONS,
} from '../src/index.js';
import { labels as manifestLabels } from '../src/manifest.js';

/** Every string in a value, however deep. */
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

describe('the locked lines', () => {
  it('are written in every language for every kind and reason, none empty', () => {
    for (const locale of LOCALES) {
      expect(Object.keys(BUTTON_WORDS[locale]).sort()).toEqual([...BUTTON_KINDS].sort());
      expect(Object.keys(NO_WITHDRAWAL[locale]).sort()).toEqual([...NO_WITHDRAWAL_REASONS].sort());
      expect(Object.keys(CHECKOUT_WORDS[locale].ways).sort()).toEqual([...PAYMENT_WAYS].sort());
      for (const words of [BUTTON_WORDS, NO_WITHDRAWAL, WITHDRAWAL_BUTTONS, CHECKOUT_WORDS, EARLY_START_REQUEST, EARLY_ACCESS_DIGITAL]) {
        for (const line of strings(words[locale])) expect(line.trim(), locale).not.toBe('');
      }
    }
    expect(Object.keys(NO_WITHDRAWAL_BASIS).sort()).toEqual([...NO_WITHDRAWAL_REASONS].sort());
  });

  it('give digital content its own start-now line: consent, and the right lost once it starts (CR-LEGAL-1)', () => {
    for (const locale of LOCALES) {
      const line = EARLY_ACCESS_DIGITAL[locale];
      expect(line, locale).not.toBe(EARLY_START_REQUEST[locale]);
      expect(line, locale).not.toMatch(/[{}]/);
      expect(line, locale).toMatch(/14|čtrnáct/);
      // One line a tick box carries: two sentences at most, and never the service's "pay for what was done".
      expect(line.length, locale).toBeLessThan(400);
    }
    expect(EARLY_ACCESS_DIGITAL['de-DE']).toContain('ausdrücklich zu');
    expect(EARLY_ACCESS_DIGITAL['de-DE']).toContain('digitalen Inhalte');
    expect(EARLY_ACCESS_DIGITAL['de-DE']).toContain('Widerrufsrecht verliere');
    expect(EARLY_ACCESS_DIGITAL['en-US']).not.toMatch(/pay/i);
    expect(EARLY_ACCESS_DIGITAL['de-DE']).not.toMatch(/Wertersatz/);
  });

  it('give the German button the statute’s words, and the withdrawal buttons theirs', () => {
    expect(buttonWords('order', 'de-DE')).toBe('Zahlungspflichtig bestellen');
    expect(buttonWords('book', 'de-DE')).toBe('Zahlungspflichtig buchen');
    expect(buttonWords('buy', 'de-DE')).toBe('Zahlungspflichtig bestellen');
    expect(buttonWords('acceptQuote', 'de-DE')).toBe('Angebot zahlungspflichtig annehmen');
    for (const kind of CONTRACT_KINDS) expect(buttonWords(kind, 'de-DE').toLowerCase()).toContain('zahlungspflichtig');
    expect(buttonWords('bookPrepaid', 'de-DE')).toBe('Buchen');
    expect(WITHDRAWAL_BUTTONS['de-DE']).toEqual({ start: 'Vertrag widerrufen', confirm: 'Widerruf bestätigen' });
    expect([buttonWords('order', 'en-US'), buttonWords('book', 'en-US'), buttonWords('acceptQuote', 'en-US')]).toEqual(['Order and pay', 'Book and pay', 'Accept and pay']);
  });

  it('call a withdrawal by its own word in Arabic, never "cancel"', () => {
    // الانسحاب is the withdrawal of the law; إلغاء and إنهاء are a cancellation, which is another right.
    expect(WITHDRAWAL_BUTTONS['ar-EG']).toEqual({ start: 'الانسحاب من العقد', confirm: 'تأكيد الانسحاب' });
    expect(JSON.stringify([WITHDRAWAL_BUTTONS['ar-EG'], NO_WITHDRAWAL['ar-EG'], EARLY_START_REQUEST['ar-EG'], EARLY_ACCESS_DIGITAL['ar-EG'], LEGAL_EMAIL_WORDS['ar-EG'], MODEL_FORM['ar-EG']])).not.toMatch(/إلغاء|إنهاء/);
    expect(JSON.stringify(CANCEL_PAGE_WORDS['ar-EG'])).not.toContain('انسحاب');
  });

  it('never put an amount or a placeholder in a button', () => {
    for (const locale of LOCALES) {
      for (const words of strings(BUTTON_WORDS[locale])) expect(words).not.toMatch(/[{}\d]/);
    }
  });

  it('say there is no right of withdrawal, never that a piece cannot be returned', () => {
    for (const reason of NO_WITHDRAWAL_REASONS) {
      expect(noWithdrawalLine(reason, 'en-US').toLowerCase()).toContain('no right of withdrawal');
      expect(noWithdrawalLine(reason, 'de-DE').toLowerCase()).toContain('widerrufsrecht');
    }
    for (const line of strings(NO_WITHDRAWAL)) expect(line).not.toMatch(/return|zurückgegeben|Rückgabe|retourn|returner|vrátit|إرجاع|退货|退貨/i);
    expect(noWithdrawalLine('madeToDesign', 'de-DE')).toBe('Nach Ihren Vorgaben gefertigt: Für diesen Artikel besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 1 BGB)');
    expect(NO_WITHDRAWAL_BASIS.lodgingSetDates).toBe('§ 312g Abs. 2 Nr. 9 BGB');
  });

  it('tell the steps to the contract with the kind’s own button and the app’s languages', () => {
    for (const locale of LOCALES) {
      for (const kind of CONTRACT_KINDS) {
        const info = ecommerceSteps(kind, locale, 'English, Deutsch');
        expect(info.paras[0]).toContain(buttonWords(kind, locale));
        expect(info.paras[3]).toContain('English, Deutsch');
        for (const para of [info.title, ...info.paras]) expect(para).not.toMatch(/[{}]/);
      }
    }
    expect(ecommerceSteps('acceptQuoteAndSign', 'de-DE', 'Deutsch').paras[0]).toContain('„Angebot zahlungspflichtig annehmen und unterschreiben“');
  });

  it('head the summary above the button by what the press does', () => {
    expect(summaryHeading('order', 'en-US')).toBe('What you’re ordering');
    expect(summaryHeading('acceptQuoteAndSign', 'de-DE')).toBe('Was Sie annehmen');
    expect(CHECKOUT_WORDS['de-DE'].deliversTo.replace('{countries}', 'Deutschland')).toBe('Wir liefern nach Deutschland.');
  });
});

describe('the full stop and the page names on the main entry', () => {
  it('ends a no-withdrawal line as a sentence in each language, the lines themselves carrying none', () => {
    expect(Object.keys(FULL_STOP)).toEqual([...LOCALES]);
    expect([FULL_STOP['zh-CN'], FULL_STOP['zh-TW'], FULL_STOP['de-DE']]).toEqual(['。', '。', '.']);
    for (const locale of LOCALES) for (const line of Object.values(NO_WITHDRAWAL[locale])) expect(line.endsWith(FULL_STOP[locale]), line).toBe(false);
  });

  it('names the legal pages from the main entry as the manifest entry does', () => {
    expect(labels).toBe(manifestLabels);
    expect(labels('legalNotice')['de-DE']).toBe('Impressum');
  });
});
