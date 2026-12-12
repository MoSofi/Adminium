// SPDX-License-Identifier: MIT
/**
 * "HOW YOUR CONTRACT IS MADE". Every kind of contract is worded in every
 * language, with no placeholder left; the press names the kind's own button;
 * a fact the app leaves out is never said, and is named as missing; the
 * blocks are exactly what the small Markdown reads from the block's text.
 */
import { describe, expect, it } from 'vitest';

import {
  buttonWords,
  CONTRACT_KINDS,
  CONTRACT_POINTS,
  CONTRACT_STEP_WORDS,
  CONTRACT_STEPS_MAX,
  contractSteps,
  LANGUAGE_NAMES_IN,
  LOCALES,
  parse,
  type Block,
  type ContractFacts,
  type ContractSteps,
  type Locale,
} from '../src/index.js';

/** Every string in a value, however deep. */
const strings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : value !== null && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

/** Every plain string the block hands an app. */
const said = (block: ContractSteps): string[] => [block.title, ...block.steps, block.stored, block.correct, block.languages, block.codes, block.markdown].filter((line): line is string => line !== null);

const ALL: ContractFacts = {
  stored: true,
  email: true,
  page: { name: 'Your orders', href: 'https://shop.example/orders' },
  languages: ['en-US', 'de-DE'],
  codes: [{ name: 'Trusted Shops', href: 'https://www.trustedshops.de/' }],
};

/** The placeholders each line of the words may hold: none elsewhere. */
const PLACEHOLDERS: Record<string, string> = { press: 'button', correct: 'button', correctQuote: 'button', page: 'page', languages: 'languages', code: 'codes', codes: 'codes' };

describe('the words', () => {
  it('are written in every language for every kind and every line, none empty', () => {
    const keys = Object.keys(CONTRACT_STEP_WORDS['en-US']).sort();
    for (const locale of LOCALES) {
      const words = CONTRACT_STEP_WORDS[locale];
      expect(Object.keys(words).sort(), locale).toEqual(keys);
      expect(Object.keys(words.steps).sort(), locale).toEqual([...CONTRACT_KINDS].sort());
      for (const kind of CONTRACT_KINDS) expect(words.steps[kind].length, `${locale} ${kind}`).toBeGreaterThan(0);
      expect(Object.keys(words.press).sort()).toEqual(['acceptQuote', 'book', 'buy', 'order']);
      expect(Object.keys(words.confirm).sort()).toEqual(['acceptQuote', 'book', 'buy', 'order']);
      for (const [key, value] of Object.entries(words)) {
        if (key === 'separator' || key === 'and') expect(value, `${locale} ${key}`).not.toBe('');
        else for (const line of strings(value)) expect(line.trim(), `${locale} ${key}`).not.toBe('');
      }
    }
  });

  it('hold only their own placeholder, each in balanced braces', () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(CONTRACT_STEP_WORDS[locale])) {
        for (const line of strings(value)) {
          const names = [...line.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]);
          const own = PLACEHOLDERS[key];
          expect(names, `${locale} ${key}: ${line}`).toEqual(own === undefined ? [] : [own]);
          expect(line.replace(/\{[a-z]+\}/g, ''), `${locale} ${key}`).not.toMatch(/[{}]/);
        }
      }
    }
  });

  it('name every shipped language in every page language', () => {
    for (const page of LOCALES) {
      expect(Object.keys(LANGUAGE_NAMES_IN[page]).sort()).toEqual([...LOCALES].sort());
      for (const name of Object.values(LANGUAGE_NAMES_IN[page])) expect(name.trim()).not.toBe('');
      expect(new Set(Object.values(LANGUAGE_NAMES_IN[page])).size, page).toBe(LOCALES.length);
    }
    expect(LANGUAGE_NAMES_IN['de-DE']['en-US']).toBe('Englisch');
    expect(LANGUAGE_NAMES_IN['en-US']['de-DE']).toBe('German');
  });
});

describe('contractSteps', () => {
  it('fills every placeholder for every kind in every language, with and without facts', () => {
    for (const locale of LOCALES) {
      for (const kind of CONTRACT_KINDS) {
        for (const facts of [{}, ALL, { stored: false, email: false, languages: LOCALES, codes: [{ name: 'A' }, { name: 'B' }] } satisfies ContractFacts]) {
          const block = contractSteps(kind, locale, facts);
          for (const line of said(block)) expect(line, `${locale} ${kind}`).not.toMatch(/[{}]/);
          expect(block.steps.some((step) => step.includes(buttonWords(kind, locale))), `${locale} ${kind}`).toBe(true);
          expect(block.correct).toContain(buttonWords(kind, locale));
          expect(parse(block.markdown), `${locale} ${kind}`).toEqual(block.blocks);
        }
      }
    }
  });

  it('words a shop order from all its facts', () => {
    const en = contractSteps('order', 'en-US', { ...ALL, steps: ['Basket', 'Delivery', 'Payment', 'Check'] });
    expect(en.title).toBe('How your contract is made');
    expect(en.steps).toEqual(['Basket', 'Delivery', 'Payment', 'Check', 'Press “Order and pay”. This places your binding order.', 'We confirm your order by e-mail.']);
    expect(en.stored).toBe(
      'We keep the text of your contract after it is made. Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail. You can see your contract at any time on the page “Your orders”.',
    );
    expect(en.correct).toBe('Until you press “Order and pay”, you can check every entry in the summary and correct it: change it in its field, or go back a step.');
    expect(en.languages).toBe('The contract can be made in English and German.');
    expect(en.codes).toBe('We subscribe to this code of conduct: Trusted Shops.');
    expect(en.missing).toEqual([]);
    expect(en.markdown).toBe(
      [
        '1. Basket\n2. Delivery\n3. Payment\n4. Check\n5. Press “Order and pay”. This places your binding order.\n6. We confirm your order by e-mail.',
        'We keep the text of your contract after it is made. Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail. You can see your contract at any time on the page “[Your orders](https://shop.example/orders)”.',
        'Until you press “Order and pay”, you can check every entry in the summary and correct it: change it in its field, or go back a step.',
        'The contract can be made in English and German.',
        'We subscribe to this code of conduct: [Trusted Shops](https://www.trustedshops.de/).',
      ].join('\n\n'),
    );
    const de = contractSteps('order', 'de-DE', ALL);
    expect(de.title).toBe('So kommt Ihr Vertrag zustande');
    expect(de.steps.at(-2)).toBe('Klicken Sie auf „Zahlungspflichtig bestellen“. Damit geben Sie eine verbindliche Bestellung ab.');
    expect(de.languages).toBe('Der Vertrag kann in folgenden Sprachen geschlossen werden: Englisch und Deutsch.');
    expect(de.codes).toBe('Wir haben uns diesem Verhaltenskodex unterworfen: Trusted Shops.');
  });

  it('links the page and the code in the blocks, as the legal texts link', () => {
    const block = contractSteps('book', 'en-US', ALL);
    const [list, stored, , , codes] = block.blocks as [Block, Block, Block, Block, Block];
    expect(list).toMatchObject({ kind: 'list', ordered: true });
    expect(stored).toEqual({
      kind: 'para',
      text: [
        { kind: 'text', text: 'We keep the text of your contract after it is made. Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail. You can see your contract at any time on the page “' },
        { kind: 'link', text: 'Your orders', href: 'https://shop.example/orders' },
        { kind: 'text', text: '”.' },
      ],
    });
    expect(codes).toEqual({
      kind: 'para',
      text: [
        { kind: 'text', text: 'We subscribe to this code of conduct: ' },
        { kind: 'link', text: 'Trusted Shops', href: 'https://www.trustedshops.de/' },
        { kind: 'text', text: '.' },
      ],
    });
    expect(parse(`## ${block.title}\n\n${block.markdown}`)).toEqual([{ kind: 'heading', level: 2, text: block.title }, ...block.blocks]);
  });

  it('says only what the facts state, and names the rest as missing', () => {
    const none = contractSteps('order', 'en-US');
    expect(none.steps).toEqual(['Choose what you want.', 'Give your details.', 'Check the summary of your order.', 'Press “Order and pay”. This places your binding order.']);
    expect([none.stored, none.languages, none.codes]).toEqual([null, null, null]);
    expect(none.blocks.map((block) => block.kind)).toEqual(['list', 'para']);
    expect(none.missing).toEqual(['stored', 'access', 'languages', 'codes']);

    const kept = contractSteps('order', 'en-US', { stored: true });
    expect(kept.stored).toBe('We keep the text of your contract after it is made.');
    expect(kept.missing).toEqual(['access', 'languages', 'codes']);

    const mailed = contractSteps('order', 'en-US', { email: true });
    expect(mailed.stored).toBe('Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail.');
    expect(mailed.missing).toEqual(['stored', 'languages', 'codes']);

    const page = contractSteps('order', 'en-US', { page: { name: 'Your orders' } });
    expect(page.stored).toBe('You can see your contract at any time on the page “Your orders”.');
    expect(page.markdown).not.toContain('](');
    expect(page.missing).toEqual(['stored', 'languages', 'codes']);

    expect(contractSteps('order', 'en-US', { stored: true, email: false }).stored).toBe('We keep the text of your contract after it is made. The text is not available to you online.');
    expect(contractSteps('order', 'en-US', { stored: false, email: true }).stored).toBe(
      'We do not keep the text of your contract after it is made. Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail.',
    );
    expect(contractSteps('order', 'en-US', { email: false }).stored).toBe('The text is not available to you online.');
    expect(contractSteps('order', 'en-US', { stored: true, email: false, page: { name: 'Your orders' } }).stored).not.toContain('not available');
  });

  it('adds the confirmation as the last step only while the e-mail carries the contract', () => {
    expect(contractSteps('buy', 'en-US', { email: true }).steps.at(-1)).toBe('We confirm your purchase by e-mail.');
    expect(contractSteps('buy', 'en-US', { email: false }).steps.at(-1)).toBe('Press “Buy and pay”. This makes your purchase binding.');
  });

  it('refuses a page with a text the business does not keep, and reads a page with no name as none', () => {
    expect(() => contractSteps('order', 'en-US', { stored: false, page: { name: 'Your orders' } })).toThrow(RangeError);
    const blank = contractSteps('order', 'en-US', { stored: false, page: { name: '  ' } });
    expect(blank.stored).toBe('We do not keep the text of your contract after it is made.');
    expect(blank.missing).toContain('access');
  });

  it('keeps the app’s steps on one line each, drops empty ones and caps them', () => {
    const block = contractSteps('order', 'en-US', { steps: ['  Basket\n\nand  delivery ', '', '# Pay', '- Check {languages}'] });
    expect(block.steps.slice(0, 3)).toEqual(['Basket and delivery', '# Pay', '- Check {languages}']);
    expect(block.blocks).toHaveLength(2);
    expect(parse(block.markdown)).toEqual(block.blocks);
    expect(contractSteps('order', 'en-US', { steps: [' ', '\n'] }).steps[0]).toBe('Choose what you want.');
    const many = Array.from({ length: CONTRACT_STEPS_MAX }, (_, i) => `Step ${String(i + 1)}`);
    expect(contractSteps('order', 'en-US', { steps: many }).steps).toHaveLength(CONTRACT_STEPS_MAX + 1);
    expect(() => contractSteps('order', 'en-US', { steps: [...many, 'One more'] })).toThrow(/at most 12 steps/);
  });

  it('names the languages once each, in the page’s language and list', () => {
    const facts: ContractFacts = { languages: ['en-US', 'de-DE', 'fr-FR', 'de-DE', 'xx-XX' as Locale] };
    expect(contractSteps('order', 'en-US', facts).languages).toBe('The contract can be made in English, German and French.');
    expect(contractSteps('order', 'fr-FR', facts).languages).toBe('Le contrat peut être conclu dans les langues suivantes : anglais, allemand et français.');
    expect(contractSteps('order', 'ar-EG', { languages: ['ar-EG', 'en-US'] }).languages).toBe('يمكن إبرام العقد باللغات التالية: العربية والإنجليزية.');
    expect(contractSteps('order', 'zh-CN', facts).languages).toBe('可用以下语言订立合同：英语、德语和法语。');
    expect(contractSteps('order', 'en-US', { languages: ['de-DE'] }).languages).toBe('The contract can be made in German.');
    const unknown = contractSteps('order', 'en-US', { languages: ['xx-XX' as Locale] });
    expect(unknown.languages).toBeNull();
    expect(unknown.missing).toContain('languages');
  });

  it('lists the codes of conduct, links only safe addresses, and says nothing for none', () => {
    const none = contractSteps('order', 'en-US', { codes: [] });
    expect(none.codes).toBeNull();
    expect(none.missing).not.toContain('codes');
    const two = contractSteps('order', 'de-DE', {
      codes: [{ name: 'Kodex [A]', href: 'https://example.org/kodex (2026)' }, { name: 'Kodex B', href: 'javascript:alert(1)' }, { name: ' ' }],
    });
    expect(two.codes).toBe('Wir haben uns diesen Verhaltenskodizes unterworfen: Kodex (A) und Kodex B.');
    expect(two.markdown).toContain('[Kodex (A)](https://example.org/kodex%20%282026%29) und Kodex B.');
    expect(two.markdown).not.toContain('javascript');
    expect(parse(two.markdown)).toEqual(two.blocks);
  });

  it('never lets a name without a safe address make a link of its own', () => {
    const forged = contractSteps('order', 'en-US', {
      stored: true,
      page: { name: '[Orders](https://evil.example/x)' },
      codes: [{ name: '[Trusted](https://evil.example)' }, { name: '[Code](https://evil.example/c)', href: 'javascript:alert(1)' }],
    });
    const links = forged.blocks.flatMap((block) => (block.kind === 'para' ? block.text : block.kind === 'list' ? block.items.flat() : [])).filter((part) => part.kind === 'link');
    expect(links).toEqual([]);
    expect(forged.markdown).not.toContain('](');
    expect(forged.codes).toBe('We subscribe to these codes of conduct: (Trusted)(https://evil.example) and (Code)(https://evil.example/c).');
    expect(parse(forged.markdown)).toEqual(forged.blocks);
  });

  it('counts codes as not said when every name given is blank', () => {
    const blank = contractSteps('order', 'en-US', { codes: [{ name: '  ' }] });
    expect(blank.codes).toBeNull();
    expect(blank.missing).toContain('codes');
  });

  it('words a quote by its own steps, press and correction, a signed one with its signature', () => {
    const quote = contractSteps('acceptQuote', 'en-US');
    expect(quote.steps).toEqual(['Read the quote and its terms.', 'Check your details.', 'Press “Accept and pay”. This accepts the quote and makes the contract binding.']);
    expect(quote.correct).toBe('Until you press “Accept and pay”, you can check your details and correct them in their fields.');
    const signed = contractSteps('acceptQuoteAndSign', 'de-DE', { email: true });
    expect(signed.steps).toEqual([
      'Lesen Sie das Angebot und seine Bedingungen.',
      'Prüfen Sie Ihre Daten.',
      'Unterschreiben Sie.',
      'Klicken Sie auf „Angebot zahlungspflichtig annehmen und unterschreiben“. Damit nehmen Sie das Angebot verbindlich an.',
      'Wir bestätigen den Vertrag per E-Mail.',
    ]);
  });

  it('refuses a kind that makes no paid contract, and falls back to US English for an unknown language', () => {
    expect(() => contractSteps('bookPrepaid' as 'book', 'en-US')).toThrow(RangeError);
    expect(contractSteps('book', 'xx-XX' as Locale).title).toBe('How your contract is made');
    expect(CONTRACT_POINTS).toEqual(['steps', 'stored', 'access', 'correct', 'languages', 'codes']);
  });
});
