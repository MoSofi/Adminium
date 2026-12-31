// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { describe, expect, it } from 'vitest';

import type { SiteDocument, SiteElement } from '../src/document.js';
import { utilityCss } from '../src/resolve.js';
import { SiteView, bookingForm, mapLinkOf, pageToDraw, themeCss, type SiteSlots, type SiteViewProps } from '../src/render/index.js';
import { site } from './fixtures.js';

const MENU = [
  { id: '1', values: { name: 'Margherita', price: 900, category: 'Pizza' } },
  { id: '2', values: { name: 'Tiramisu', price: 600, category: 'Dolci' } },
  { id: '3', values: { name: 'Diavola', price: 1100, category: 'Pizza' } },
];

const slots: SiteSlots = {
  pageHref: (page) => (page === 'home' ? '/' : `/${page}`),
  rowHref: (page, row) => `/${page}/${encodeURIComponent(row.id)}`,
  setting: (key) => ({ 'contact.email': 'hello@forno.example', 'shop.hours': 'Mon–Fri 12–22\nSat 12–23', 'shop.address': 'Via Roma 1\n00100 Roma', 'shop.phone': '+39 06 555 0100' })[key] ?? null,
  rows: () => MENU,
  row: () => MENU[0]!,
  picture: (picture, { alt }) => <img src={`/pictures/${picture.src}`} alt={alt} />,
  money: (value) => `€${(Number(value) / 100).toFixed(2)}`,
  form: (form, words) => <form aria-label={'submit' in form ? words(form.submit) : ''} />,
};

// React hoists a preload for each picture ahead of the root; the tests read the root.
const draw = (props: Partial<SiteViewProps> & { document?: SiteDocument } = {}) =>
  renderToStaticMarkup(<SiteView document={props.document ?? site()} page="home" language="en" mode="visitor" slots={slots} {...props} />).replace(
    /^(<link [^>]*\/>)+/,
    '',
  );

describe('SiteView for a visitor', () => {
  it('draws the header, the page, the footer and the theme on the root', () => {
    const html = draw();
    expect(html).toMatch(/^<div class="site-root site-mode-visitor" lang="en" dir="ltr" data-scheme="light" style="--site-bg:#ffffff;/);
    expect(html).toContain('<header class="site-section s-padding-s s-sticky-on">');
    expect(html).toContain('<main class="site-main">');
    // A host with its own main round the page draws the same box, no second landmark.
    const inside = draw({ landmark: false });
    expect(inside).not.toContain('<main');
    expect(inside).toContain('<div class="site-main">');
    expect(html).toContain('<footer class="site-section">');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('<p class="site-paragraph">Open <strong>every evening</strong>.<br/>Book a table below.</p>');
    expect(html).toContain('Book a table below.');
    expect(html).toContain('<br/>');
  });

  it('marks where the header stands, and how the menu and the form look', () => {
    const doc = site();
    doc.header!.style = { place: 'end' };
    doc.header!.phone = { place: 'bottom' };
    Object.assign(doc.header!.children[1]!, { look: 'keys' });
    Object.assign(doc.pages[0]!.sections[3]!.children[0]!, { look: 'lines' });
    const html = draw({ document: doc });
    expect(html).toContain('<header class="site-section s-place-end sp-place-bottom">');
    expect(html).toContain('<nav class="site-nav site-nav-keys"');
    expect(html).toContain('class="site-form site-form-lines"');
  });

  it('stands a header from a side at the top on a phone that has no place of its own', () => {
    const doc = site();
    const bare = { ...doc.header! };
    delete bare.style;
    delete bare.tablet;
    delete bare.phone;
    for (const [set, classes] of [
      [{ style: { place: 'start' } }, 's-place-start sp-place-top'],
      [{ style: { place: 'end', width: 'narrow' }, phone: { width: 'full' } }, 's-width-narrow s-place-end sp-width-full sp-place-top'],
      [{ tablet: { place: 'end' } }, 'st-place-end sp-place-top'],
      [{ style: { place: 'end' }, tablet: { place: 'top' } }, 's-place-end st-place-top'],
      // A place of its own is kept, also a side; and what is not at a side is taken over as it is.
      [{ style: { place: 'start' }, phone: { place: 'start' } }, 's-place-start sp-place-start'],
      [{ style: { place: 'start' }, tablet: { place: 'bottom' } }, 's-place-start st-place-bottom'],
      [{ style: { place: 'bottom' } }, 's-place-bottom'],
    ] as const) {
      const header = { ...bare, ...set };
      expect(draw({ document: { ...doc, header } })).toContain(`<header class="site-section ${classes}">`);
    }
    // A narrow rail or card is no stronger than a place by itself: another place on a smaller frame ends it.
    const css = utilityCss();
    for (const place of ['start', 'end', 'bottom']) expect(css).toContain(`.site-root > header.site-section.s-place-${place}:where(.s-width-narrow) > .site-section-inner{`);
  });

  it('lays a rail over the page when it is narrow, with a menu of pads', () => {
    const doc = site();
    doc.header!.style = { place: 'start', width: 'narrow' };
    doc.header!.tablet = { place: 'bottom', width: 'full' };
    Object.assign(doc.header!.children[1]!, { look: 'pads' });
    const html = draw({ document: doc });
    expect(html).toContain('<nav class="site-nav site-nav-pads"');
    const css = utilityCss();
    // The page keeps the whole window; only its words start beside the rail, and a wider frame's rail ends where a bar begins.
    expect(css).toMatch(/s-place-start\.s-width-narrow ~ \*\{margin-inline:0;--site-side-start:var\(--site-side\)\}/);
    expect(css).toMatch(/st-place-bottom\.site-section ~ \*\{--site-side-start:0px;--site-side-end:0px\}/);
  });

  it('marks a box that keeps its places in a language written from the right', () => {
    const doc = site();
    const box: SiteElement = { id: 'kept', kind: 'stack', style: { mirror: false }, children: [{ id: 'kept-t', kind: 'text', as: 'paragraph', text: 'home.hero.button' }] };
    doc.pages[0]!.sections[0]!.children.push(box);
    expect(draw({ document: doc })).toContain('class="site-stack s-mirror-off"');
    const css = readFileSync(new URL('../src/site-base.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\[dir='rtl'\] :is\(\.site-section, \.site-stack, \.site-grid\)\.s-mirror-off \{ direction: ltr;/);
  });

  it('keeps a price, a time or a size of the words on one line, and leaves a sentence alone', () => {
    const doc = site();
    doc.words.en = { ...doc.words.en, 'f.price': '€48,000', 'f.size': '4,1\u00a0g', 'f.said': 'From 10', 'f.han': '2024年新品上市' };
    doc.pages[0]!.sections[0]!.children.push(
      { id: 'f1', kind: 'text', as: 'paragraph', text: 'f.price' },
      { id: 'f2', kind: 'text', as: 'heading', level: 3, text: 'f.size' },
      { id: 'f3', kind: 'text', as: 'paragraph', text: 'f.said' },
      { id: 'f4', kind: 'text', as: 'heading', level: 3, text: 'f.han' },
    );
    const html = draw({ document: doc });
    expect(html).toContain('<p class="site-paragraph site-figure">€48,000</p>');
    expect(html).toContain('<h3 class="site-heading site-h3 site-figure">4,1\u00a0g</h3>');
    expect(html).toContain('<p class="site-paragraph">From 10</p>');
    // Chinese parts no words by a space: a whole heading with a year in it is no figure.
    expect(html).toContain('<h3 class="site-heading site-h3">2024年新品上市</h3>');
  });

  it('makes every address through the one function', () => {
    const html = draw();
    expect(html).toContain('href="mailto:hello@forno.example"');
    expect(html).toContain('href="#site-form-contact"');
    expect(html).toContain('href="/dish/1"');
    expect(html).toContain('<a href="/" aria-current="page">Forno Nove</a>');
    const bad = site();
    bad.pages[0]!.sections[0]!.children.push(
      { id: 'evil', kind: 'button', label: 'home.hero.button', link: { kind: 'url', href: 'javascript:alert(1)' } },
      { id: 'evil2', kind: 'link', label: 'home.hero.button', link: { kind: 'page', page: 'dish' } },
    );
    const sly = draw({ document: bad, slots: { ...slots, pageHref: () => '//evil.example/x', setting: (key) => (key === 'contact.email' ? 'a@b.example?bcc=c@d.example' : null) } });
    expect(sly).not.toContain('javascript:');
    expect(sly).not.toContain('evil.example');
    expect(sly).not.toContain('mailto:');
    expect(sly).not.toContain('bcc');
  });

  it('prefixes its ids when drawn more than once, and leaves a visitor page as it was', () => {
    const plain = draw();
    expect(draw({ idPrefix: '' })).toBe(plain);
    const frames = [draw({ mode: 'canvas', idPrefix: 'desktop-' }), draw({ mode: 'canvas', idPrefix: 'phone-' })].join('');
    const ids = [...frames.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids).toContain('desktop-site-form-contact');
    expect(ids).toContain('phone-site-form-contact');
    expect(new Set(ids).size).toBe(ids.length);
    // A visitor's link goes to the form under the same prefix.
    const prefixed = draw({ idPrefix: 'p-' });
    expect(prefixed).toContain('href="#p-site-form-contact"');
    expect(prefixed).toContain('id="p-site-form-contact"');
  });

  it('draws rows, groups and one row with their fields', () => {
    const html = draw();
    expect(html).toContain('<h3 class="site-group-title">Pizza</h3>');
    expect(html.indexOf('Margherita')).toBeLessThan(html.indexOf('Diavola'));
    expect(html).toContain('€9.00');
    // An amount never breaks over two lines: half a price reads as another price.
    expect(html).toMatch(/<span class="site-field[^"]* site-money">€9\.00/);
    const dish = draw({ page: 'dish' });
    expect(dish).toContain('<span class="site-field">Margherita</span>');
    const empty = draw({ slots: { ...slots, rows: () => [] } });
    expect(empty).toContain('The menu is on its way.');
  });

  it('draws the parts', () => {
    const doc = site();
    doc.pages[0]!.sections[1]!.children.push(
      { id: 'prices', kind: 'part', part: 'price-list', settings: { entry: 'menu', name: 'name', price: 'price', group: 'category', currency: 'EUR' } },
      { id: 'where', kind: 'part', part: 'where-we-are', settings: { address: 'shop.address', mapLink: true } },
      { id: 'book', kind: 'part', part: 'booking-request', settings: { entry: 'bookings', date: 'day', time: 'at', name: 'name', contact: 'phone', submit: 'form.submit', done: 'form.done' } },
    );
    const html = draw({ document: doc });
    expect(html).toContain('<li>Mon–Fri 12–22</li><li>Sat 12–23</li>');
    expect(html).toContain('<dt>Margherita</dt><dd class="site-price-value">€9.00</dd>');
    expect(html).toContain(`href="${mapLinkOf('Via Roma 1 00100 Roma').replace(/&/g, '&amp;')}"`);
    expect(mapLinkOf('A & B?x=1')).toBe('https://www.openstreetmap.org/search?query=A+%26+B%3Fx%3D1');
    expect(html).toContain('<form aria-label="Send"></form>');
    expect(bookingForm({ id: 'b', kind: 'part', part: 'booking-request', settings: { entry: 'e' } })).toBeNull();
  });

  it('leaves out what has nowhere to go, and kinds it does not know', () => {
    const doc = site();
    doc.pages[0]!.sections[0]!.children.push({ id: 'new', kind: 'carousel' } as unknown as SiteElement);
    const html = draw({ document: doc, slots: { ...slots, pageHref: () => null, form: undefined } });
    expect(html).not.toContain('carousel');
    expect(html).not.toContain('Forno Nove</a>');
    expect(html).not.toContain('site-form');
  });

  it('lets the host draw a link itself, or leave it out, and never on the canvas', () => {
    const doc = site();
    doc.words['en']!['home.hero.text'] = [{ text: 'See ' }, { text: 'the menu', link: { kind: 'page', page: 'home' } }, { text: '.' }];
    const routed = draw({
      document: doc,
      slots: {
        ...slots,
        link: (link, props) => (link.kind === 'mail' ? null : link.kind === 'page' ? <b data-to={link.page} className={props.className} aria-current={props.current === true ? 'page' : undefined}>{props.children}</b> : undefined),
      },
    });
    expect(routed).toContain('<b data-to="home">the menu</b>');
    expect(routed).toContain('<li><b data-to="home" aria-current="page">Forno Nove</b></li>');
    expect(routed).not.toContain('mailto:');
    expect(routed).toContain('href="#site-form-contact"');
    const left = draw({ document: doc, slots: { ...slots, link: () => null } });
    expect(left).toContain('See the menu.');
    expect(left).not.toContain('href="#site-form-contact"');
    expect(left).not.toContain('<nav class="site-nav" aria-label="Forno Nove"><ul><li>');
    const canvas = draw({ document: doc, mode: 'canvas', slots: { ...slots, link: () => <b>never</b> } });
    expect(canvas).not.toContain('never');
  });

  it('leaves out a picture the host has none for', () => {
    const html = draw({ slots: { ...slots, picture: () => null } });
    expect(html).not.toContain('site-picture');
    expect(draw({ mode: 'canvas', slots: { ...slots, picture: () => null } })).toContain('site-picture-empty');
  });

  it('takes the direction from the host when it gives one', () => {
    expect(draw({ dir: 'rtl' })).toContain('lang="en" dir="rtl"');
  });

  it('draws a one-language page in its own language, and right to left', () => {
    const doc = site();
    doc.words['ar'] = { ...doc.words['ar'], 'dish.title': 'طبق', 'dish.description': 'بيتزا' };
    doc.pages[1]!.language = 'ar';
    const html = draw({ document: doc, page: 'dish' });
    expect(html).toContain('lang="ar" dir="rtl"');
  });

  it('falls back to the not-found page, then to nothing', () => {
    expect(draw({ page: 'nope' })).toContain('<main class="site-main"></main>');
    const doc = site();
    delete doc.notFound;
    expect(pageToDraw(doc, 'nope')).toBeNull();
    expect(draw({ document: doc, page: 'nope' })).toBe('');
  });

  it('draws the banner last', () => {
    expect(draw({ slots: { ...slots, banner: () => <aside id="b" /> } })).toMatch(/<aside id="b"><\/aside><\/div>$/);
  });
});

describe('SiteView on the canvas', () => {
  it('marks every node and gives nothing an address', () => {
    const html = draw({ mode: 'canvas', slots: { ...slots, form: undefined } });
    expect(html).toContain('data-node-id="hero" data-ai="true"');
    expect(html).toContain('data-node-id="hero-h"');
    expect(html).not.toMatch(/href="/);
    // The form drawn as a stand-in of its fields.
    expect(html).toContain('site-form-input-email');
    expect(html).toContain('<details class="site-disclosure" data-node-id="faq-1" open="">');
  });

  it('marks a word that fell back, and an unknown kind', () => {
    const doc = site();
    doc.pages[0]!.sections[0]!.children.push({ id: 'new', kind: 'carousel' } as unknown as SiteElement);
    const html = draw({ document: doc, mode: 'canvas', language: 'ar' });
    expect(html).toContain('<span data-fallback="en">');
    expect(html).toContain('data-unknown="carousel"');
    expect(html).toContain('lang="ar" dir="rtl"');
  });
});

describe('static rendering', () => {
  it('prerenders whole with no style attribute when the theme ships as a stylesheet', async () => {
    const { prelude } = await prerender(<SiteView document={site()} page="home" language="en" mode="demo" inlineTheme={false} slots={slots} />);
    const html = await new Response(prelude).text();
    expect(html).toContain('<h1');
    expect(html).not.toContain('style=');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<!--$?-->');
    const css = themeCss(site());
    expect(css).toMatch(/^\.site-root\{--site-bg:#ffffff;/);
    expect(css).toContain('.site-root[data-scheme="dark"]{--site-bg:#161412');
    expect(css).not.toMatch(/url\(|@import/);
    const noTheme = site();
    delete noTheme.theme;
    expect(themeCss(noTheme)).toBe('');
  });
});

describe('a counted button or link', () => {
  const counted = (): SiteDocument => {
    const doc = site();
    doc.pages[0]!.sections[0]!.children.push({ id: 'cta', kind: 'button', label: 'home.hero.button', link: { kind: 'url', href: 'https://maps.example.com/' }, measure: 'Our map' } as SiteElement);
    return doc;
  };

  it('carries its name for the page to count, for a visitor only', () => {
    expect(draw({ document: counted() })).toContain('data-measure="Our map"');
    expect(draw({ document: counted(), mode: 'canvas' })).not.toContain('data-measure');
  });

  it('carries it on a box round a link the host draws', () => {
    const html = draw({ document: counted(), slots: { ...slots, link: (_link, { className, children }) => <i className={className}>{children}</i> } });
    expect(html).toContain('<span class="site-measure" data-measure="Our map"><i class="site-button');
  });
});
