// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SiteDocument, SiteElement } from '../src/document.js';
import { bookingForm, SiteView, type SiteSlots, type SiteViewProps } from '../src/render/index.js';
import { picturesOf } from '../src/walk.js';
import { site } from './fixtures.js';

const ROWS = [
  { id: 'a', values: { name: 'Ada', photo: 'p1', born: '1815-12-10', tags: ['x'], blank: '', stage: 'todo' } },
  { id: 'b', values: { name: 'Bea', photo: 'p2', born: '1906-12-09', tags: null, blank: null, stage: null } },
];

/** A document whose home page holds the given elements, with words for every key they use. */
function holding(children: SiteElement[], words: Record<string, string> = {}): SiteDocument {
  const doc = site();
  doc.pages[0]!.sections = [{ id: 'only', kind: 'section', children }];
  Object.assign(doc.words['en']!, { 'w.a': 'Alpha', 'w.b': 'Beta', 'w.c': 'Gamma', ...words });
  return doc;
}

const base: SiteSlots = {
  pageHref: (page) => `/${page}`,
  rowHref: (page, row) => `/${page}/${row.id}`,
  routeHref: (route) => (route === 'shop' ? '/shop' : 'https://evil.example/'),
  setting: (key) => ({ phone: '+39 (06) 555-0100', mail: 'hi@x.example', addr: 'Via Roma 1\nRoma', hours: ' \n ' })[key] ?? null,
  rows: () => ROWS,
  row: () => ROWS[0]!,
  rowPicture: (entry, row, column) => <img src={`/${entry}/${row.id}/${column}`} alt="" />,
  date: (value) => `on ${String(value)}`,
  icon: (name) => <svg data-icon={name} />,
  form: () => <form />,
};

const draw = (doc: SiteDocument, props: Partial<SiteViewProps> = {}) =>
  renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" slots={base} {...props} />).replace(/^(<link [^>]*\/>)+/, '');

describe('every element kind', () => {
  it('draws a link’s logo in the page’s scheme, and its words where there is no picture', () => {
    const doc = holding([{ id: 'l', kind: 'link', label: 'w.a', link: { kind: 'url', href: 'https://example.com' }, logo: { src: 'logo', dark: 'logo-white' } }]);
    const slots = { ...base, picture: (picture: { src: string }, { alt }: { alt: string }) => <img src={`/${picture.src}`} alt={alt} /> };
    expect(draw(doc, { slots })).toContain('<span class="site-logo"><img src="/logo" alt="Alpha"/></span></a>');
    expect(draw(doc, { slots, scheme: 'dark' })).toContain('<img src="/logo-white" alt="Alpha"/>');
    expect(draw(doc, { slots: { ...base, picture: () => null } })).toMatch(/<a class="site-link"[^>]*>Alpha<\/a>/);
    expect(picturesOf(doc).map((picture) => picture.src)).toEqual(expect.arrayContaining(['logo', 'logo-white']));
  });
  it('draws the layout and text kinds', () => {
    const html = draw(
      holding([
        { id: 'st', kind: 'stack', children: [{ id: 'g', kind: 'grid', children: [{ id: 'd', kind: 'divider' }] }] },
        { id: 'sp', kind: 'spacer', size: 'l' },
        { id: 'ul', kind: 'text', as: 'list', items: ['w.a', 'w.b'] },
        { id: 'ol', kind: 'text', as: 'list', ordered: true, items: ['w.c'] },
        { id: 'q', kind: 'quote', text: 'w.a', who: 'w.b' },
        { id: 'q2', kind: 'quote', text: 'w.c' },
        { id: 'i1', kind: 'icon', icon: 'star' },
        { id: 'i2', kind: 'icon', icon: 'heart', label: 'w.a' },
        { id: 'pd', kind: 'picture', picture: { src: 'x', decorative: true } },
      ]),
      { slots: { ...base, picture: undefined } },
    );
    expect(html).toContain('<div class="site-stack"><div class="site-grid"><hr class="site-divider"/></div></div>');
    expect(html).toContain('<div class="site-spacer site-spacer-l" aria-hidden="true"></div>');
    expect(html).toContain('<ul class="site-list"><li>Alpha</li><li>Beta</li></ul>');
    expect(html).toContain('<ol class="site-list"><li>Gamma</li></ol>');
    expect(html).toContain('<blockquote><p>Alpha</p></blockquote><figcaption>Beta</figcaption>');
    expect(html).toContain('<blockquote><p>Gamma</p></blockquote></figure>');
    expect(html).toContain('<span class="site-icon" aria-hidden="true"><svg data-icon="star"></svg></span>');
    expect(html).toContain('<span class="site-icon" role="img" aria-label="Alpha"><svg data-icon="heart"></svg></span>');
    expect(html).toContain('<span class="site-picture-empty"></span>');
  });

  it('makes every kind of link, and drops the ones that go nowhere', () => {
    const html = draw(
      holding([
        { id: 'l1', kind: 'link', label: 'w.a', link: { kind: 'url', href: 'https://example.org/a' } },
        { id: 'l2', kind: 'link', label: 'w.b', link: { kind: 'route', route: 'shop' } },
        { id: 'l3', kind: 'link', label: 'w.c', link: { kind: 'route', route: 'away' } },
        { id: 'l4', kind: 'button', label: 'w.a', look: 'secondary', icon: 'phone', link: { kind: 'tel', setting: 'phone' } },
        { id: 'l5', kind: 'link', label: 'w.b', link: { kind: 'tel', setting: 'mail' } },
        { id: 'l6', kind: 'link', label: 'w.c', link: { kind: 'row', page: 'dish' } },
        { id: 'l7', kind: 'link', label: 'w.a', link: { kind: 'form' } },
        { id: 'p', kind: 'text', as: 'paragraph', text: 'w.r' },
        { id: 'f', kind: 'form', entry: 'messages', fields: [], submit: 'w.a', done: 'w.b' },
      ]),
    ).replace(/^/, '');
    expect(html).toContain('<a class="site-link" href="https://example.org/a" rel="noopener noreferrer">Alpha</a>');
    expect(html).toContain('<a class="site-link" href="/shop">Beta</a>');
    expect(html).not.toContain('evil.example');
    expect(html).toContain('href="tel:+39065550100"');
    expect(html).toContain('<span class="site-icon" aria-hidden="true"><svg data-icon="phone"></svg></span>');
    expect(html).toContain('site-button-secondary');
    // Gamma (a row link outside a row) and Beta-as-tel (not a phone number) are left out.
    expect(html).not.toContain('>Gamma<');
    expect(html.match(/>Beta</g)).toHaveLength(1);
    expect(html).toContain('<a class="site-link" href="#site-form-f">Alpha</a>');
  });

  it('draws links inside a word, inert on the canvas', () => {
    const doc = holding([{ id: 'p', kind: 'text', as: 'paragraph', text: 'w.r' }]);
    doc.words['en']!['w.r'] = [
      { text: 'See ' },
      { text: 'this', em: true, link: { kind: 'url', href: 'https://example.org/' } },
      { text: ' or ' },
      { text: 'that', link: { kind: 'page', page: 'nowhere' } },
    ];
    const html = draw(doc, { slots: { ...base, pageHref: () => null } });
    expect(html).toContain('<p class="site-paragraph">See <a href="https://example.org/" rel="noopener noreferrer"><em>this</em></a> or that</p>');
    const canvas = draw(doc, { mode: 'canvas' });
    expect(canvas).toContain('<a rel="noopener noreferrer"><em>this</em></a> or <a>that</a>');
  });

  it('draws rows, a board, a limit, and fields of every kind', () => {
    const doc = holding([
      {
        id: 'r',
        kind: 'rows',
        entry: 'people',
        limit: 1,
        children: [
          { id: 'f1', kind: 'field', column: 'photo', as: 'picture' },
          { id: 'f2', kind: 'field', column: 'born', as: 'date' },
          { id: 'f3', kind: 'field', column: 'tags' },
          { id: 'f4', kind: 'field', column: 'blank' },
        ],
      },
      { id: 'b', kind: 'board', entry: 'people', by: 'stage', children: [{ id: 'bn', kind: 'field', column: 'name' }] },
      { id: 'e', kind: 'rows', entry: 'people', children: [] },
      { id: 'out', kind: 'field', column: 'name' },
    ]);
    const html = draw(doc);
    expect(html).toContain('<img src="/people/a/photo" alt=""/>');
    expect(html).not.toContain('/people/b/photo');
    expect(html).toContain('<span class="site-field">on 1815-12-10</span>');
    expect(html).toContain('<span class="site-field"></span>');
    expect(html.match(/<span class="site-field">/g)).toHaveLength(5);
    expect(html).toContain('<h3 class="site-group-title">todo</h3>');
    expect(html).toContain('<h3 class="site-group-title"></h3>');
    // A field outside a row draws nothing for a visitor, its column on the canvas.
    expect(html).not.toContain('>name<');
    const canvas = draw(doc, { mode: 'canvas', slots: { ...base, rows: () => null, row: () => null } });
    expect(canvas).toContain('<div class="site-rows" data-node-id="r" data-loading="true"></div>');
    expect(canvas).toContain('<span class="site-field" data-node-id="out">name</span>');
    // An empty list with no empty word is left out; no rows at all, too.
    expect(draw(doc, { slots: { ...base, rows: () => [] } })).not.toContain('site-rows');
    expect(draw(doc, { slots: { ...base, rows: () => null, date: undefined } })).not.toContain('site-rows');
    expect(draw(doc, { slots: { ...base, date: undefined } })).toContain('<span class="site-field">1815-12-10</span>');
  });

  it('draws one row only when the host has it', () => {
    const doc = site();
    const visitor = renderToStaticMarkup(<SiteView document={doc} page="dish" language="en" mode="visitor" slots={{ ...base, row: () => null }} />);
    expect(visitor).not.toContain('site-row');
    const canvas = renderToStaticMarkup(<SiteView document={doc} page="dish" language="en" mode="canvas" slots={{}} />);
    expect(canvas).toContain('data-node-id="dish-row" data-loading="true"');
  });

  it('draws a form only through the host, or as a stand-in on the canvas', () => {
    const doc = holding([{ id: 'af', kind: 'form', addOn: 'crm', form: 'lead' }]);
    expect(draw(doc, { slots: { ...base, form: () => null } })).not.toContain('site-form');
    expect(draw(doc, { mode: 'canvas', slots: { ...base, form: undefined } })).not.toContain('site-form');
  });
});

describe('the parts, edge cases', () => {
  it('draws empty parts on the canvas and leaves them out for a visitor', () => {
    const doc = holding([
      { id: 'h', kind: 'part', part: 'opening-hours', settings: { hours: 'hours', note: 'w.a' } },
      { id: 'h2', kind: 'part', part: 'opening-hours', settings: {} },
      { id: 'pl', kind: 'part', part: 'price-list', settings: { entry: 'menu', title: 'w.b' } },
      { id: 'pl2', kind: 'part', part: 'price-list', settings: {} },
      { id: 'w', kind: 'part', part: 'where-we-are', settings: { address: 'nothing' } },
      { id: 'w2', kind: 'part', part: 'where-we-are', settings: {} },
      { id: 'bk', kind: 'part', part: 'booking-request', settings: { entry: 'b', submit: 'w.a', done: 'w.b', title: 'w.c' } },
      { id: 'u', kind: 'part', part: 'weather' as 'opening-hours', settings: {} },
    ]);
    const visitor = draw(doc, { slots: { ...base, rows: () => [], form: undefined } });
    expect(visitor).toBe(draw(holding([]), { slots: base }));
    const canvas = draw(doc, { mode: 'canvas', slots: { ...base, rows: () => [], form: undefined } });
    expect(canvas).toContain('<div class="site-part site-part-opening-hours" data-node-id="h"><ul class="site-hours"></ul><p class="site-part-note">Alpha</p></div>');
    expect(canvas).toContain('<div class="site-part site-part-price-list" data-node-id="pl"><h2 class="site-heading site-part-title">Beta</h2></div>');
    expect(canvas).toContain('<div class="site-part site-part-where-we-are" data-node-id="w"><address class="site-address"></address></div>');
    expect(canvas).toContain('<div class="site-part site-part-booking-request" data-node-id="bk"><h2 class="site-heading site-part-title">Gamma</h2></div>');
    expect(canvas).toContain('data-unknown="weather"');
  });

  it('draws a price list without groups or a currency, and a part the host draws', () => {
    const doc = holding([
      { id: 'pl', kind: 'part', part: 'price-list', settings: { entry: 'menu', description: 'photo' } },
      { id: 'w', kind: 'part', part: 'where-we-are', settings: { address: 'addr' } },
    ]);
    const html = draw(doc, { slots: { ...base, rows: () => [{ id: 'z', values: { name: 'Tea', photo: 'hot', price: null } }] } });
    expect(html).toContain('<dt>Tea</dt>');
    expect(html).toContain('hot');
    expect(html).toContain('<address class="site-address">Via Roma 1<br/>Roma</address>');
    const hosted = draw(doc, { slots: { ...base, part: (node) => (node.part === 'price-list' ? <b>hosted</b> : undefined) } });
    expect(hosted).toContain('<b>hosted</b>');
  });

  it('asks the host for a price list by its groups and order, and draws the groups as the rows come', () => {
    const asked: unknown[] = [];
    const doc = holding([{ id: 'pl', kind: 'part', part: 'price-list', settings: { entry: 'menu', name: 'name', price: 'price', group: 'section', order: 'position', currency: 'EUR' } }]);
    const rows = [
      { id: '1', values: { name: 'Bruschetta', price: '6.5', section: 'Antipasti' } },
      { id: '2', values: { name: 'Marinara', price: 9, section: 'Pizze rosse' } },
    ];
    const html = draw(doc, { slots: { ...base, rows: (element) => (asked.push(element), rows), money: (value, currency) => `${String(currency)} ${Number(value).toFixed(2)}` } });
    expect(asked).toEqual([{ kind: 'price-list', entry: 'menu', by: 'section', order: 'position' }]);
    expect(html.indexOf('Antipasti')).toBeLessThan(html.indexOf('Pizze rosse'));
    expect(html).toContain('<dd class="site-price-value">EUR 6.50</dd>');
  });

  it('says a row\'s texts in the page\'s language: a price list, a group, a field and a form\'s choices', () => {
    const doc = holding(
      [
        { id: 'pl', kind: 'part', part: 'price-list', settings: { entry: 'menu', name: 'name', description: 'about', price: 'price', group: 'section' } },
        { id: 'g', kind: 'groups', entry: 'menu', by: 'section', children: [{ id: 'f', kind: 'field', column: 'name' }] },
        { id: 'fm', kind: 'form', entry: 'ask', fields: [{ column: 'dish', kind: 'choice', label: 'w.a' }], submit: 'w.b', done: 'w.c' },
      ],
      { 'rows.red': 'Red', 'rows.lemonade': 'Lemonade', 'rows.cold': 'Cold' },
    );
    doc.words['ar'] = { 'rows.red': 'أحمر', 'rows.lemonade': 'ليموناضة', 'rows.cold': 'بارد' };
    const slots: SiteSlots = { ...base, rows: () => [{ id: '1', values: { name: 'Lemonade', about: 'Cold', price: 3, section: 'Red' } }, { id: '2', values: { name: 'Tea', about: 'Hot', price: 2, section: 'Red' } }], form: (_form, _words, rowWords) => <i>{rowWords('Lemonade')}</i> };
    const html = draw(doc, { language: 'ar', slots });
    expect(html.match(/<h3 class="site-group-title">أحمر<\/h3>/g)).toHaveLength(2);
    expect(html).toContain('<dt>ليموناضة</dt>');
    expect(html).toContain('<dd class="site-price-note">بارد</dd>');
    expect(html).toContain('<dt>Tea</dt>');
    expect(html).toContain('<span class="site-field">ليموناضة</span>');
    expect(html).toContain('<i>ليموناضة</i>');
    expect(draw(doc, { slots })).toContain('<dt>Lemonade</dt>');
  });

  it('asks a booking request\'s way back by the kind the part says', () => {
    const settings = { entry: 'bookings', name: 'name', contact: 'phone', date: 'day', time: 'at', submit: 'w.a', done: 'w.b' };
    expect(bookingForm({ id: 'bk', kind: 'part', part: 'booking-request', settings: { ...settings, contactAs: 'tel' } })?.fields.map((field) => `${field.column}:${field.kind}:${field.label}`)).toEqual([
      'name:text:booking.name',
      'phone:tel:booking.contact',
      'day:date:booking.date',
      'at:time:booking.time',
    ]);
    expect(bookingForm({ id: 'bk', kind: 'part', part: 'booking-request', settings })?.fields[1]?.kind).toBe('text');
  });
});

describe('the root', () => {
  it('hides the header and footer a page asks to, and takes a scheme and a class', () => {
    const doc = site();
    doc.pages[0]!.hideHeader = true;
    doc.pages[0]!.hideFooter = true;
    const html = draw(doc, { scheme: 'dark', className: 'mine' });
    expect(html).toMatch(/^<div class="site-root site-mode-visitor mine" lang="en" dir="ltr" data-scheme="dark" style="--site-bg:#161412;/);
    expect(html).not.toContain('<header');
    expect(html).not.toContain('<footer');
    const plain = site();
    delete plain.theme;
    expect(draw(plain)).not.toContain('style=');
  });
});
