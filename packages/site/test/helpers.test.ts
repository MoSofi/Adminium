// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { directionOf, isMailAddress, isPhoneNumber, isSiteAddress, isSiteHref } from '../src/links.js';
import { bookingLabelKeys, partProblems, partWordSettings } from '../src/parts.js';
import { styleOn, styleProblems, type StyleCheck } from '../src/style.js';
import { contrast, familyStack, themeContrastMisses, themeFamilies, themeProblems, themeVariables } from '../src/theme.js';
import { aiMarked, findNode, hasAiMarks, linksOf, nodesOf, picturesOf, sectionsOf, settingsNamed } from '../src/walk.js';
import { missingWords } from '../src/words.js';
import { site, theme } from './fixtures.js';

describe('theme', () => {
  it('sets only built values, on the site root', () => {
    const light = themeVariables(theme);
    expect(light['--site-accent']).toBe('#b3261e');
    expect(light['--site-font-heading']).toBe('"Fraunces", system-ui, sans-serif');
    expect(light['--site-font-body']).toContain('system-ui');
    expect(light['--site-radius-card']).toBe('12px');
    expect(themeVariables(theme, 'dark')['--site-bg']).toBe('#161412');
    // No dark set: the light one stands.
    expect(themeVariables({ ...theme, colors: { light: theme.colors.light } }, 'dark')['--site-bg']).toBe('#ffffff');
    for (const value of Object.values(light)) expect(value).not.toMatch(/[;{}]|url\(/);
  });

  it('names its families and stacks', () => {
    expect(themeFamilies(theme)).toEqual(['Fraunces', 'system-sans', 'system-serif', 'system-mono']);
    expect(familyStack('system-serif')).toContain('serif');
    expect(familyStack('system-mono')).toContain('monospace');
  });

  it('measures contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(themeContrastMisses(theme)).toEqual([]);
    const weak = { ...theme, colors: { light: { ...theme.colors.light, 'fg-muted': '#bbbbbb' } } };
    expect(themeContrastMisses(weak).map((m) => `${m.scheme} ${m.fg}/${m.bg}`)).toEqual(['light fg-muted/bg', 'light fg-muted/surface']);
  });

  it('lists what a theme is missing', () => {
    expect(themeProblems('x').problems).toHaveLength(1);
    const broken = themeProblems({ colors: { light: [] }, fonts: { faces: 'x', heading: 'a', body: 'b' }, radius: 'm', shadow: 'soft', density: 'm', scale: 'xl' }).problems.map((p) => p.path);
    expect(broken).toEqual(['theme.colors.light', 'theme.fonts.faces', 'theme.fonts.heading', 'theme.fonts.body', 'theme.scale']);
    const faces = themeProblems({ ...theme, fonts: { faces: [{ family: 'A', weights: [450] }, { family: 'A', weights: [400], italic: 1 }, 'x'], heading: 'A', body: 'A' } }).problems.map((p) => p.path);
    expect(faces).toEqual(['theme.fonts.faces.0.weights', 'theme.fonts.faces.1.family', 'theme.fonts.faces.1.italic', 'theme.fonts.faces.2']);
    expect(themeProblems({ ...theme, colors: 'x', fonts: 'y', glow: 1 }).problems.map((p) => p.path)).toEqual(['theme.glow', 'theme.colors', 'theme.fonts']);
    expect(themeProblems({ ...theme, glow: 1 }, 'theme', true)).toEqual({ problems: [], unknown: ['theme.glow'] });
  });
});

describe('style', () => {
  it('overrides Desktop key by key on smaller frames', () => {
    const node = { style: { padding: 'xl' as const, gap: 'm' as const }, tablet: { padding: 'l' as const }, phone: { gap: 's' as const } };
    expect(styleOn(node, 'desktop')).toEqual({ padding: 'xl', gap: 'm' });
    expect(styleOn(node, 'tablet')).toEqual({ padding: 'l', gap: 'm' });
    expect(styleOn(node, 'phone')).toEqual({ padding: 'l', gap: 's' });
  });

  it('refuses what is not a style', () => {
    const check: StyleCheck = { problems: [], unknown: [] };
    styleProblems([], 'style', false, check);
    styleProblems({ columns: 9, visible: 'yes' }, 's', true, check);
    expect(check.problems.map((p) => p.path)).toEqual(['style', 's.columns']);
    expect(check.unknown).toEqual(['s.visible']);
  });
});

describe('links', () => {
  it('reads addresses, mail and phone numbers', () => {
    expect(isSiteHref('https://example.com')).toBe(true);
    expect(isSiteHref(42)).toBe(false);
    expect(isSiteHref('https://')).toBe(false);
    expect(isSiteAddress('menu')).toBe(true);
    expect(isSiteAddress('terms')).toBe(false);
    expect(isMailAddress('hello@forno.example')).toBe(true);
    expect(isMailAddress('a@b.example?cc=x@y.example')).toBe(false);
    expect(isMailAddress('a@b.example\r\nBcc: x')).toBe(false);
    expect(isPhoneNumber('+49 (30) 555-0100')).toBe(true);
    expect(isPhoneNumber('call me')).toBe(false);
    expect(isPhoneNumber('+1')).toBe(false);
    expect(directionOf('ar-EG')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
    expect(directionOf(undefined)).toBe('ltr');
  });
});

describe('parts', () => {
  it('checks each part\'s settings', () => {
    expect(partProblems('price-list', { entry: 'menu', name: 'name', price: 'price', currency: 'EUR' }, 's', false)).toEqual([]);
    expect(partProblems('price-list', { entry: 'Menu!', name: 'n', price: 'p', currency: 'euro' }, 's', false).map((p) => p.path)).toEqual(['s.entry', 's.currency']);
    expect(partProblems('where-we-are', { address: 'shop.address', mapLink: 'yes' }, 's', false).map((p) => p.message)).toEqual(['is true or false']);
    expect(partProblems('opening-hours', { hours: 'Bad Key', layout: 'grid', title: 'x y' }, 's', false).map((p) => p.path)).toEqual(['s.hours', 's.layout', 's.title']);
    expect(partProblems('booking-request', { entry: 'bookings', date: 'day', time: 9 }, 's', false).map((p) => p.path)).toEqual(['s.time', 's.name', 's.contact', 's.submit', 's.done']);
    expect(partProblems('opening-hours', { hours: 'h', glow: 1 }, 's', true)).toEqual([{ path: 's.glow', message: 'unknown setting', unknown: true }]);
    expect(partWordSettings('booking-request').map((w) => `${w.key}:${w.use}`)).toEqual(['title:heading', 'submit:label', 'done:short']);
  });
});

describe('walk', () => {
  it('visits every node in order, with its place', () => {
    const doc = site();
    const ids = [...nodesOf(doc)].map((p) => p.node.id);
    expect(ids.slice(0, 3)).toEqual(['hdr', 'hdr-name', 'hdr-nav']);
    expect(ids.at(-1)).toBe('ftr-mail');
    const place = findNode(doc, 'menu-price');
    expect(place).toMatchObject({ parent: { id: 'menu-list' }, index: 1, home: { page: 'home' }, depth: 3 });
    expect(findNode(doc, 'nope')).toBeNull();
    expect(sectionsOf(doc, { chrome: 'header' })?.[0]?.id).toBe('hdr');
    expect(sectionsOf(doc, { page: 'dish' })?.[0]?.id).toBe('dish-s');
    expect(sectionsOf({ ...doc, footer: undefined }, { chrome: 'footer' })).toBeNull();
  });

  it('finds marks, pictures and links', () => {
    const doc = site();
    expect(hasAiMarks(doc)).toBe(true);
    expect(aiMarked(doc)).toEqual(['hero']);
    delete doc.pages[0]!.sections[0]!.ai;
    expect(hasAiMarks(doc)).toBe(false);
    expect(picturesOf(doc).map((p) => p.src)).toEqual(['hero']);
    expect(linksOf(doc).map((l) => l.node)).toEqual(['hero-b', 'menu-more', 'ftr-mail']);
  });

  it('names the settings a document reads: its parts\', its links\' and its words\' links\'', () => {
    const doc = site();
    doc.pages[0]!.sections[0]!.children.push(
      { id: 'hrs', kind: 'part', part: 'opening-hours', settings: { hours: 'hours', title: 'faq.a1' } },
      { id: 'adr', kind: 'part', part: 'where-we-are', settings: { address: 'shop_address' } },
      { id: 'bk', kind: 'part', part: 'booking-request', settings: { entry: 'b', name: 'name', contact: 'c', date: 'd', time: 't', submit: 'faq.a1', done: 'faq.a1' } },
    );
    doc.words['en']!['call'] = [{ text: 'Call us', link: { kind: 'tel', setting: 'phone' } }, { text: ' or mail', link: { kind: 'mail', setting: 'mail' } }];
    const named = settingsNamed(doc);
    expect(named).toEqual(expect.arrayContaining(['hours', 'shop_address', 'phone']));
    expect(named.filter((key) => key === 'mail')).toHaveLength(1);
    expect(named).not.toContain('b');
  });
});

describe('booking labels', () => {
  it('are words the site uses, one for each field the part draws, in every language', () => {
    const doc = site();
    doc.pages[0]!.sections[0]!.children.push({ id: 'bk', kind: 'part', part: 'booking-request', settings: { entry: 'b', name: 'name', contact: 'c', date: 'd', time: 't', people: 'p', submit: 'faq.a1', done: 'faq.a1' } });
    expect(bookingLabelKeys({ name: 'n', date: 'd', note: 'x' })).toEqual(['booking.name', 'booking.date', 'booking.note']);
    expect(missingWords(doc, 'en')).toEqual(['booking.name', 'booking.contact', 'booking.date', 'booking.time', 'booking.people']);
    Object.assign(doc.words['en']!, { 'booking.name': 'Name', 'booking.contact': 'E-mail', 'booking.date': 'Day', 'booking.time': 'Time', 'booking.people': 'People' });
    expect(missingWords(doc, 'en')).toEqual([]);
    expect(missingWords(doc, 'ar')).toEqual(expect.arrayContaining(['booking.name', 'booking.people']));
  });
});
