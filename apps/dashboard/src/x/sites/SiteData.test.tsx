// SPDX-License-Identifier: MIT
/**
 * A site's data and forms as a visitor sees them, against a pretend site
 * door: a list reads its entry's rows and links each to its own page
 * (`<page>/<id>`), a row's page reads that one row, groups read in their
 * column's order, a price list reads its entry (grouped, by its own order)
 * and draws prices as money, with the settings and icons a page reads; a form offers the values the
 * door says a choice takes, checks a required field before anything is sent,
 * solves the human check at Send, says a refusal by its field, and gives way
 * to the site's "done" words once sent.
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@adminium/i18n/react';
import type { SiteDocument } from '@adminium/site';

import { routeOf } from '../route.js';
import { initXWords, languageOfTag } from '../words.js';
import { placeAt, rowPath } from './address.js';
import { needsOf } from './data.js';
import { SiteApp } from './SiteApp.js';
import { SiteForm } from './SiteForm.js';

const field = (id: string, column: string) => ({ id, kind: 'field', column });

const SITE = {
  v: 2,
  rev: 1,
  name: 'name',
  defaultLanguage: 'en',
  languages: ['en'],
  home: 'home',
  pages: [
    {
      id: 'home',
      address: 'home',
      title: 't',
      description: 'd',
      sections: [
        {
          id: 's1',
          kind: 'section',
          children: [
            { id: 'list', kind: 'rows', entry: 'products', children: [{ id: 'go', kind: 'link', label: 'more', link: { kind: 'row', page: 'product' } }, field('n1', 'name')] },
            { id: 'kinds', kind: 'groups', entry: 'products', by: 'category', children: [field('n2', 'name')] },
          ],
        },
      ],
    },
    {
      id: 'menu',
      address: 'menu',
      title: 't',
      description: 'd',
      sections: [
        {
          id: 's4',
          kind: 'section',
          children: [
            { id: 'prices', kind: 'part', part: 'price-list', settings: { entry: 'products', name: 'name', price: 'price', group: 'category', order: 'name.desc' } },
            { id: 'euro', kind: 'part', part: 'price-list', settings: { entry: 'products', name: 'name', price: 'price', currency: 'EUR' } },
            { id: 'hours', kind: 'part', part: 'opening-hours', settings: { hours: 'shop_hours' } },
            { id: 'where', kind: 'part', part: 'where-we-are', settings: { address: 'shop_address' } },
            { id: 'call', kind: 'button', label: 'more', icon: 'phone', link: { kind: 'tel', setting: 'shop_phone' } },
          ],
        },
      ],
    },
    { id: 'product', address: 'products', title: 't', description: 'd', sections: [{ id: 's2', kind: 'section', children: [{ id: 'one', kind: 'row', entry: 'products', children: [{ id: 'h', kind: 'text', as: 'heading', level: 1, text: 'shown' }, field('n3', 'name')] }] }] },
    {
      id: 'contact',
      address: 'contact',
      title: 't',
      description: 'd',
      sections: [
        {
          id: 's3',
          kind: 'section',
          children: [
            {
              id: 'ask',
              kind: 'form',
              entry: 'enquiries',
              fields: [
                { column: 'name', label: 'fn', kind: 'text', required: true },
                { column: 'topic', label: 'ft', kind: 'choice' },
                { column: 'call', label: 'fc', kind: 'yes-no' },
              ],
              submit: 'fs',
              done: 'fd',
            },
          ],
        },
      ],
    },
  ],
  words: { en: { name: 'Bakery', t: 'Title', d: 'Description', more: 'More', shown: 'One product', fn: 'Your name', ft: 'Topic', fc: 'Call me back', fs: 'Send it', fd: 'Thanks, we will write soon.' } },
} as unknown as SiteDocument;

const ROWS = [
  { id: 1, name: 'Rye loaf', category: 'bread', price: 4.5 },
  { id: 2, name: 'Apple cake', category: 'cake', price: 12 },
];

let posts: { body: unknown; proof: string | null }[] = [];
let replies: { status: number; body: unknown }[] = [];

function stubFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (url === '/x/sites/api/bakery/forms/ask' && init?.method === 'POST') {
        posts.push({ body: JSON.parse(String(init.body)), proof: new Headers(init.headers).get('x-adminium-proof') });
        const next = replies.shift() ?? { status: 200, body: { state: 'sent' } };
        return json(next.body, next.status);
      }
      if (url.split('?')[0] === '/x/sites/api/bakery/site') return json({ state: 'live', document: SITE, settings: { shop_hours: 'Mon–Fri 7:00–18:00\nSat 8:00–13:00', shop_address: '1 Mill Lane\nBrookfield', shop_phone: '+44 20 7946 0000' }, currency: 'GBP' });
      // Grouped, its groups in the app's order and each by the part's own order.
      if (url === '/x/sites/api/bakery/groups/products?by=category&order=name.desc') return json({ state: 'live', by: 'category', groups: [{ value: 'cake', rows: [ROWS[1]] }, { value: 'bread', rows: [ROWS[0]] }] });
      if (url === '/x/sites/api/bakery/rows/products') return json({ state: 'live', rows: ROWS, next: null });
      if (url === '/x/sites/api/bakery/groups/products?by=category') return json({ state: 'live', by: 'category', groups: [{ value: 'bread', rows: [ROWS[0]] }, { value: 'cake', rows: [ROWS[1]] }] });
      if (url === '/x/sites/api/bakery/row/products/2') return json({ state: 'live', row: ROWS[1] });
      if (url.startsWith('/x/sites/api/bakery/row/')) return json({ state: 'unavailable' }, 404);
      if (url === '/x/sites/api/bakery/forms/ask') return json({ state: 'live', choices: { topic: ['order', 'other'] } });
      if (url === '/x/sites/api/bakery/forms/ask/challenge') return json({ id: 'c1', salt: 'salt', difficulty: 1, expiresAt: Date.now() + 60_000 });
      return new Response('{}', { status: 500 });
    }),
  );
}

/** The head the server writes for a site: its two metas, as plain elements. */
function setSiteHead(metas: Record<string, string>): void {
  document.head.replaceChildren(
    ...Object.entries(metas).map(([name, content]) => {
      const meta = document.createElement('meta');
      meta.name = name;
      meta.content = content;
      return meta;
    }),
  );
}

async function show(path: string): Promise<void> {
  setSiteHead({ 'adminium-site': 'bakery', 'adminium-site-base': '/shop' });
  const route = routeOf(path, '', true);
  if (route.kind !== 'site') throw new Error(`${path} is not a site page`);
  stubFetch();
  const i18n = await initXWords(languageOfTag('en-US').id);
  await act(async () => {
    render(
      <I18nProvider i18n={i18n}>
        <SiteApp route={route} />
      </I18nProvider>,
    );
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.head.replaceChildren();
  posts = [];
  replies = [];
});

describe('a site\'s addresses for rows', () => {
  it('reads a row\'s page as its page\'s address with the row\'s id after it', () => {
    expect(placeAt(SITE, 'products/2')).toEqual({ page: 'product', row: '2' });
    expect(placeAt(SITE, 'products')).toEqual({ page: 'product', row: null });
    // Only a page that draws one row takes an id after its address.
    expect(placeAt(SITE, 'contact/2')).toBeNull();
    expect(placeAt(SITE, 'products/')).toBeNull();
    expect(rowPath(SITE, '/shop', 'product', 'a b')).toBe('/shop/products/a%20b');
  });

  it('reads each data element of the page once, its header and footer too', () => {
    expect(needsOf(SITE, 'home')).toEqual([
      { key: 'list', kind: 'rows', entry: 'products' },
      { key: 'kinds', kind: 'groups', entry: 'products', by: 'category' },
    ]);
    expect(needsOf(SITE, 'product')).toEqual([{ key: 'one', kind: 'row', entry: 'products' }]);
    expect(needsOf(SITE, 'contact')).toEqual([]);
    // A price list with a group is read grouped, by its own order; one without, as the entry's rows.
    expect(needsOf(SITE, 'menu')).toEqual([
      { key: 'price-list:products:category:name.desc', kind: 'groups', entry: 'products', by: 'category', order: 'name.desc' },
      { key: 'price-list:products::', kind: 'rows', entry: 'products' },
    ]);
  });
});

describe('a site\'s data, for a visitor', () => {
  it('lists the rows, each linked to its own page, and groups them by a column', async () => {
    await show('/shop');
    const list = document.querySelector('.site-rows')!;
    expect(within(list as HTMLElement).getAllByText(/Rye loaf|Apple cake/).map((one) => one.textContent)).toEqual(['Rye loaf', 'Apple cake']);
    expect(within(list as HTMLElement).getAllByRole('link', { name: 'More' }).map((one) => one.getAttribute('href'))).toEqual(['/shop/products/1', '/shop/products/2']);
    expect([...document.querySelectorAll('.site-group-title')].map((one) => one.textContent)).toEqual(['bread', 'cake']);
  });

  it('draws a price list in its groups\' order with prices as money, and the settings and icons the page reads', async () => {
    await show('/shop/menu');
    const [grouped, euro] = [...document.querySelectorAll<HTMLElement>('.site-part-price-list')];
    expect([...grouped!.querySelectorAll('.site-group-title')].map((one) => one.textContent)).toEqual(['cake', 'bread']);
    // The install's currency, in the page's language; a part's own currency wins.
    expect([...grouped!.querySelectorAll('.site-price-value')].map((one) => one.textContent)).toEqual(['£12.00', '£4.50']);
    expect([...euro!.querySelectorAll('.site-price-value')].map((one) => one.textContent)).toEqual(['€4.50', '€12.00']);
    expect([...document.querySelectorAll('.site-hours li')].map((one) => one.textContent)).toEqual(['Mon–Fri 7:00–18:00', 'Sat 8:00–13:00']);
    expect(document.querySelector('.site-address')?.textContent).toBe('1 Mill LaneBrookfield');
    const call = screen.getByRole('link', { name: 'More' });
    expect(call.getAttribute('href')).toBe('tel:+442079460000');
    expect(call.querySelector('.site-icon svg')).not.toBeNull();
  });

  it('draws one row on its page, and nothing for a row the door does not have', async () => {
    await show('/shop/products/2');
    expect(await screen.findByText('Apple cake')).toBeTruthy();
    cleanup();
    await show('/shop/products/99');
    expect(screen.queryByRole('heading', { name: 'One product' })).toBeNull();
  });
});

describe('a site\'s form, for a visitor', () => {
  it('says a choice in the page\'s language and sends the choice itself', async () => {
    const element = { id: 'ask', kind: 'form' as const, entry: 'ask', fields: [{ column: 'topic', label: 'ft', kind: 'choice' as const }], submit: 'fs', done: 'fd' };
    stubFetch();
    const i18n = await initXWords(languageOfTag('en-US').id);
    render(
      <I18nProvider i18n={i18n}>
        <SiteForm app="bakery" element={element} words={(key) => key} rowWords={(value) => (value === 'order' ? 'Bestellung' : value)} language="de" />
      </I18nProvider>,
    );
    const topic = (await screen.findByLabelText(/ft/)) as HTMLSelectElement;
    expect([...topic.options].map((one) => [one.value, one.textContent])).toEqual([['', ''], ['order', 'Bestellung'], ['other', 'other']]);
  });

  it('lays the choices of a tiles form side by side, and marks the gap of a sentence', async () => {
    const element = { id: 'ask', kind: 'form' as const, entry: 'ask', fields: [{ column: 'topic', label: 'ft', kind: 'choice' as const, required: true as const }], submit: 'fs', done: 'fd' };
    stubFetch();
    const i18n = await initXWords(languageOfTag('en-US').id);
    const show = (look: 'tiles' | 'sentence') =>
      render(
        <I18nProvider i18n={i18n}>
          <SiteForm app="bakery" element={{ ...element, look }} words={(key) => key} rowWords={(value) => value} language="en" />
        </I18nProvider>,
      );
    show('tiles');
    const group = await screen.findByRole('radiogroup', { name: 'ft' });
    // Nothing picked: refused, the first tile focused, the group marked.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'fs' }));
    });
    const [first, second] = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(first);
    expect(posts).toEqual([]);
    fireEvent.click(screen.getByLabelText('other'));
    expect([first!.checked, second!.checked]).toEqual([false, true]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'fs' }));
    });
    expect(await screen.findByText('fd')).toBeTruthy();
    expect(posts[0]?.body).toEqual({ values: { topic: 'other' }, website: '' });
    cleanup();
    show('sentence');
    expect(((await screen.findByLabelText('ft')) as HTMLSelectElement).options[0]!.textContent).toBe('…');
  });

  it('offers the door\'s choices, checks a required field first, and sends the rest with a solved check', async () => {
    await show('/shop/contact');
    const name = await screen.findByLabelText('Your name');
    const topic = screen.getByLabelText(/Topic/) as HTMLSelectElement;
    expect([...topic.options].map((one) => one.value)).toEqual(['', 'order', 'other']);
    // Nothing typed: refused here, the field focused, nothing sent.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    });
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Answer this question.')).toBeTruthy();
    expect(document.activeElement).toBe(name);
    expect(posts).toEqual([]);
    // The door refuses the name: said by the field.
    replies = [{ status: 400, body: { state: 'refused', errors: { name: 'text' } } }];
    fireEvent.change(name, { target: { value: 'see https://spam.example' } });
    fireEvent.change(topic, { target: { value: 'order' } });
    fireEvent.click(screen.getByLabelText(/Call me back/));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    });
    expect(await screen.findByText('Something in the answers was not taken. Check them and send again.')).toBeTruthy();
    expect(posts[0]).toEqual({ body: { values: { name: 'see https://spam.example', topic: 'order', call: true }, website: '' }, proof: expect.stringMatching(/^c1\./) });
    // Sent: the form gives way to the site's own words.
    fireEvent.change(name, { target: { value: 'Ada' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    });
    expect(await screen.findByText('Thanks, we will write soon.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send it' })).toBeNull();
    expect(posts).toHaveLength(2);
  });

  it('says a full limit as "too many", and solves a fresh check once when one has run out', async () => {
    await show('/shop/contact');
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Ada' } });
    replies = [
      { status: 403, body: { state: 'proof' } },
      { status: 429, body: { state: 'too-many' } },
    ];
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send it' }));
    });
    expect(posts).toHaveLength(2);
    expect(await screen.findByText(/Too many sends from here/)).toBeTruthy();
  });
});
