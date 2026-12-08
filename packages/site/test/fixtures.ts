// SPDX-License-Identifier: MIT
/** Documents the tests start from: each valid in its profile. */
import type { SiteDocument, SiteTheme } from '../src/document.js';

export const theme: SiteTheme = {
  colors: {
    light: {
      bg: '#ffffff',
      surface: '#f7f5f2',
      'surface-2': '#efebe6',
      fg: '#1d1b18',
      'fg-muted': '#5c5750',
      border: '#d9d3cb',
      accent: '#b3261e',
      'accent-fg': '#ffffff',
      'accent-2': '#1f4e3d',
      'accent-2-fg': '#ffffff',
    },
    dark: {
      bg: '#161412',
      surface: '#201d1a',
      'surface-2': '#2a2622',
      fg: '#f4f1ec',
      'fg-muted': '#bdb6ad',
      border: '#4a443d',
      accent: '#ff8a80',
      'accent-fg': '#1d1b18',
      'accent-2': '#8fd1b4',
      'accent-2-fg': '#10201a',
    },
  },
  fonts: { faces: [{ family: 'Fraunces', weights: [400, 700] }], heading: 'Fraunces', body: 'system-sans' },
  radius: 'm',
  shadow: 'soft',
  density: 'm',
  scale: 'm',
};

/** A two-page pizza site: a menu from a table, a contact form, a header with a menu of pages. */
export function site(): SiteDocument {
  return {
    v: 2,
    rev: 3,
    name: 'site.name',
    defaultLanguage: 'en',
    languages: ['en', 'ar'],
    home: 'home',
    notFound: 'missing',
    header: {
      id: 'hdr',
      kind: 'section',
      style: { sticky: true, padding: 's' },
      children: [
        { id: 'hdr-name', kind: 'text', as: 'heading', level: 2, text: 'site.name' },
        { id: 'hdr-nav', kind: 'nav' },
      ],
    },
    footer: { id: 'ftr', kind: 'section', children: [{ id: 'ftr-mail', kind: 'link', label: 'footer.mail', link: { kind: 'mail', setting: 'contact.email' } }] },
    pages: [
      {
        id: 'home',
        address: 'home',
        title: 'home.title',
        description: 'home.description',
        picture: { src: 'hero', alt: 'home.hero.alt' },
        sections: [
          {
            id: 'hero',
            kind: 'section',
            ai: true,
            motion: { appear: 'fade' },
            style: { padding: 'xl', background: 'surface' },
            phone: { padding: 'l' },
            children: [
              { id: 'hero-h', kind: 'text', as: 'heading', level: 1, text: 'home.hero.heading' },
              { id: 'hero-p', kind: 'text', as: 'paragraph', text: 'home.hero.text' },
              { id: 'hero-pic', kind: 'picture', picture: { src: 'hero', alt: 'home.hero.alt', credit: 'home.hero.credit' } },
              { id: 'hero-b', kind: 'button', label: 'home.hero.button', link: { kind: 'form', form: 'contact' }, look: 'primary' },
            ],
          },
          {
            id: 'menu',
            kind: 'section',
            children: [
              {
                id: 'menu-list',
                kind: 'groups',
                entry: 'menu',
                by: 'category',
                empty: 'menu.empty',
                children: [
                  { id: 'menu-name', kind: 'field', column: 'name' },
                  { id: 'menu-price', kind: 'field', column: 'price', as: 'money' },
                  { id: 'menu-more', kind: 'link', label: 'menu.more', link: { kind: 'row', page: 'dish' } },
                ],
              },
              { id: 'hours', kind: 'part', part: 'opening-hours', settings: { hours: 'shop.hours', title: 'hours.title' } },
            ],
          },
          {
            id: 'faq',
            kind: 'section',
            children: [{ id: 'faq-1', kind: 'disclosure', summary: 'faq.q1', children: [{ id: 'faq-1a', kind: 'text', as: 'paragraph', text: 'faq.a1' }] }],
          },
          {
            id: 'contact-s',
            kind: 'section',
            children: [
              {
                id: 'contact',
                kind: 'form',
                entry: 'messages',
                fields: [
                  { column: 'name', label: 'form.name', kind: 'text', required: true },
                  { column: 'email', label: 'form.email', kind: 'email', required: true },
                  { column: 'message', label: 'form.message', kind: 'long' },
                ],
                submit: 'form.submit',
                done: 'form.done',
              },
            ],
          },
        ],
      },
      {
        id: 'dish',
        address: 'dish',
        title: 'dish.title',
        description: 'dish.description',
        sections: [{ id: 'dish-s', kind: 'section', children: [{ id: 'dish-row', kind: 'row', entry: 'menu', children: [{ id: 'dish-name', kind: 'field', column: 'name' }] }] }],
      },
      { id: 'missing', address: 'not-found', title: 'missing.title', description: 'missing.description', sections: [] },
    ],
    theme,
    words: {
      en: {
        'site.name': 'Forno Nove',
        'footer.mail': 'Write to us',
        'home.title': 'Forno Nove',
        'home.description': 'Wood-fired pizza in the old town.',
        'home.hero.heading': 'Pizza from a wood fire',
        'home.hero.text': [{ text: 'Open ' }, { text: 'every evening', strong: true }, { text: '.\nBook a table below.' }],
        'home.hero.alt': 'A pizza on a wooden peel',
        'home.hero.credit': 'Photo: A. Baker, CC0',
        'home.hero.button': 'Book a table',
        'menu.empty': 'The menu is on its way.',
        'menu.more': 'More',
        'hours.title': 'Opening hours',
        'faq.q1': 'Do you deliver?',
        'faq.a1': 'Not yet.',
        'form.name': 'Name',
        'form.email': 'E-mail',
        'form.message': 'Message',
        'form.submit': 'Send',
        'form.done': 'Thank you, we will write back.',
        'dish.title': 'A dish',
        'dish.description': 'One of our pizzas.',
        'missing.title': 'Not found',
        'missing.description': 'This page is not here.',
      },
      ar: { 'site.name': 'فورنو نوفي' },
    },
  };
}

/** One Landing page, as a Pages row's draft holds it. */
export function landing(): SiteDocument {
  return {
    v: 2,
    rev: 0,
    defaultLanguage: 'de',
    languages: ['de'],
    pages: [
      {
        id: 'p',
        title: 'title',
        description: 'description',
        picture: { src: 'file01', decorative: true },
        sections: [
          {
            id: 's1',
            kind: 'section',
            ai: true,
            children: [
              { id: 'h', kind: 'text', as: 'heading', level: 1, text: 'h' },
              { id: 'b', kind: 'button', label: 'b', link: { kind: 'form' } },
              { id: 'b2', kind: 'button', label: 'b', link: { kind: 'page', page: 'row_key-1' } },
              { id: 'f', kind: 'form', addOn: 'forms', form: 'contact' },
            ],
          },
        ],
      },
    ],
    words: { de: { title: 'Willkommen', description: 'Eine Seite', h: 'Hallo', b: 'Los' } },
  } as SiteDocument;
}

/** One page of a shop, as `_pages/<address>` serves it. */
export function served(): SiteDocument {
  return {
    v: 2,
    rev: 0,
    defaultLanguage: 'en',
    languages: ['en'],
    pages: [
      {
        id: 'p',
        title: 't',
        description: 'd',
        sections: [
          {
            id: 's',
            kind: 'section',
            children: [
              { id: 'pic', kind: 'picture', picture: { src: '/apps/shop/customer/_pages/story/pictures/a.jpg', alt: 'alt' } },
              { id: 'l', kind: 'link', label: 't', link: { kind: 'page', page: 'about-us' } },
            ],
          },
        ],
      },
    ],
    words: { en: { t: 'Our story', d: 'How it began', alt: 'The first shop' } },
  } as SiteDocument;
}
