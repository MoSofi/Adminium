// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { FRAME_BREAKS, motionClasses, styleClasses, utilityCss } from '../src/resolve.js';
import { completeLanguages, fallbackChain, missingWords, nodeWordKeys, pageHead, pickLanguage, plainText, renameNodeWordKeys, resolveWord, usedWordKeys, wordText } from '../src/words.js';
import { site } from './fixtures.js';

describe('words', () => {
  it('falls back per key: exact, base, the default', () => {
    const doc = { defaultLanguage: 'en', languages: ['en', 'pt-BR', 'ar'], words: { en: { a: 'A', b: 'B' }, 'pt-BR': { a: 'Á' }, ar: {} } };
    expect(fallbackChain(doc, 'pt-BR')).toEqual(['pt-BR', 'en']);
    expect(fallbackChain(doc, 'pt')).toEqual(['pt-BR', 'en']);
    expect(resolveWord(doc, 'a', 'pt')).toEqual({ word: 'Á', language: 'pt-BR' });
    expect(resolveWord(doc, 'b', 'pt-BR')).toEqual({ word: 'B', language: 'en' });
    expect(resolveWord(doc, 'c', 'ar')).toBeNull();
    expect(wordText(doc, 'c', 'ar')).toBe('');
    expect(wordText(doc, undefined, 'ar')).toBe('');
    expect(plainText([{ text: 'a ' }, { text: 'b', strong: true }])).toBe('a b');
  });

  it('counts a language only when it has every word', () => {
    const doc = site();
    expect(completeLanguages(doc)).toEqual(['en']);
    expect(missingWords(doc, 'ar')).toContain('home.title');
    expect(missingWords(doc, 'ar')).not.toContain('site.name');
    doc.words['ar'] = Object.fromEntries(Object.keys(doc.words['en']!).map((key) => [key, 'ع']));
    expect(completeLanguages(doc)).toEqual(['en', 'ar']);
    expect(pickLanguage(doc, ['ar-EG', 'en'])).toBe('ar');
    expect(pickLanguage(doc, ['EN'])).toBe('en');
    expect(pickLanguage(doc, ['fr'])).toBe('en');
  });

  it('lists the keys a document uses, a one-language page\'s in its language', () => {
    const doc = site();
    doc.pages[1]!.language = 'ar';
    doc.pages[0]!.sections[1]!.children.push({ id: 'bk', kind: 'part', part: 'booking-request', settings: { entry: 'b', note: 'col', submit: 'form.submit', done: 'form.done' } });
    const used = usedWordKeys(doc);
    expect(used).toContainEqual({ key: 'dish.title', language: 'ar' });
    expect(used).toContainEqual({ key: 'home.hero.alt', language: null });
    expect(used).toContainEqual({ key: 'form.message', language: null });
    expect(used).toContainEqual({ key: 'hours.title', language: null });
    expect(used.some((one) => one.key === 'col')).toBe(false);
    expect(pageHead(doc, doc.pages[0]!, 'en')).toEqual({ title: 'Forno Nove', description: 'Wood-fired pizza in the old town.', language: 'en' });
    expect(pageHead(doc, doc.pages[1]!, 'en').language).toBe('ar');
  });
});

describe('renaming a node\'s words', () => {
  it('renames every place nodeWordKeys reads, and nothing else', () => {
    const map = { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', f: 'F', g: 'G' };
    const list: Record<string, unknown> = { kind: 'text', as: 'list', items: ['a', 'z', 3] };
    const picture: Record<string, unknown> = { kind: 'picture', picture: { src: 's', alt: 'b', credit: 'c' } };
    const form: Record<string, unknown> = { kind: 'form', fields: [{ column: 'a', label: 'd', help: 'e' }], submit: 'f', done: 'g' };
    const part: Record<string, unknown> = { kind: 'part', part: 'opening-hours', settings: { hours: 'a', title: 'b', note: 'c' } };
    const booking: Record<string, unknown> = { kind: 'part', part: 'booking-request', settings: { note: 'a', submit: 'f' } };
    for (const node of [list, picture, form, part, booking]) renameNodeWordKeys(node, map);
    expect(list['items']).toEqual(['A', 'z', 3]);
    expect(picture['picture']).toEqual({ src: 's', alt: 'B', credit: 'C' });
    expect(form).toMatchObject({ fields: [{ column: 'a', label: 'D', help: 'E' }], submit: 'F', done: 'G' });
    expect(part['settings']).toEqual({ hours: 'a', title: 'B', note: 'C' });
    expect(booking['settings']).toEqual({ note: 'a', submit: 'F' });
    expect(nodeWordKeys(form)).toEqual(['F', 'G', 'D', 'E']);
  });
});

describe('resolve', () => {
  it('turns Desktop values and overrides into classes', () => {
    expect(styleClasses({ style: { padding: 'xl', visible: false, border: true }, tablet: { padding: 'l', visible: true }, phone: { appear: 'none' }, motion: { appear: 'fade', stagger: true } })).toEqual([
      's-padding-xl',
      's-border-on',
      'st-padding-l',
      'sp-appear-none',
      's-hide-d',
      'm-appear-fade',
      'm-stagger',
    ]);
    expect(styleClasses({ phone: { visible: false } })).toEqual(['s-hide-p']);
    // A value a newer engine wrote draws nothing.
    expect(styleClasses({ style: { textSize: '9xl' as 'xl' } })).toEqual([]);
    expect(motionClasses({ hover: 'lift', press: 'shrink', transition: 'colour' })).toEqual(['m-hover-lift', 'm-press-shrink', 'm-transition-colour']);
  });

  it('draws the classes under container queries, never @media', () => {
    const css = utilityCss();
    expect(css).not.toContain('@media');
    expect(css).toContain(`@container site (max-width: ${String(FRAME_BREAKS.tablet)}px)`);
    expect(css).toContain('.site-root .s-padding-xl{padding:calc(3rem * var(--site-density, 1))}');
    expect(css).toContain('.site-root .sp-columns-1{grid-template-columns:repeat(1,minmax(0,1fr))}');
    expect(css).toContain('.site-root .s-background-none{background-color:transparent}');
    expect(css).toContain('.site-root .s-hide-t{display:none}');
    // Centred words keep their paragraph's measure centred too; a phone's own alignment takes it back.
    expect(css).toContain('.site-root .s-textAlign-center{text-align:center;--site-measure-start:auto;--site-measure-end:auto}');
    expect(css).toContain('.site-root .sp-textAlign-start{text-align:start;--site-measure-start:0;--site-measure-end:0}');
    expect(css).toContain('.site-root .s-textAlign-end{text-align:end;--site-measure-start:auto;--site-measure-end:0}');
    // Phone's rules come after Tablet's, so Phone wins where both apply.
    expect(css.indexOf('.sp-padding-xl')).toBeGreaterThan(css.indexOf('.st-padding-xl'));
    expect(css).not.toMatch(/undefined|NaN/);
  });
});
