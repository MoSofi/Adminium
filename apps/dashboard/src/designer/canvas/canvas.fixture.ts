// SPDX-License-Identifier: AGPL-3.0-only
/** A small landing page for the canvas's tests and stories, through the version 1 converter as an opened v1 row is. */
import { siteFromV1, type SiteDocument, type V1Page } from '@adminium/site';

export const SAMPLE_V1: V1Page = {
  v: 1,
  title: 'Pepperwell Pizza',
  description: 'Wood-fired pizza on the corner.',
  blocks: [
    { id: 'hero', kind: 'hero', heading: 'Wood-fired since this spring', text: 'Slow dough, hot oven, a table for you on Sundays.', button: { label: 'Book a table', link: { kind: 'url', href: 'https://example.com/book' } } },
    { id: 'menu', kind: 'heading', text: 'Our menu' },
    { id: 'about', kind: 'text', text: 'Margherita, Marinara and Funghi, every day.' },
    { id: 'faq', kind: 'questions', title: 'Questions', items: [{ question: 'Do you deliver?', answer: 'Not yet.' }], milo: true },
  ],
};

export function sampleLanding(): SiteDocument {
  return siteFromV1(SAMPLE_V1, { profile: 'landing', language: 'en' });
}

/** A small three-page site with a header and a footer, in English and German (German missing two words). */
export function sampleSite(): SiteDocument {
  return {
    v: 2,
    rev: 1,
    name: 'site.name',
    defaultLanguage: 'en',
    languages: ['en', 'de'],
    home: 'home',
    notFound: 'missing',
    theme: {
      colors: {
        light: { bg: '#ffffff', surface: '#f7f5f2', 'surface-2': '#efebe6', fg: '#1d1b18', 'fg-muted': '#5c5750', border: '#d9d3cb', accent: '#b3261e', 'accent-fg': '#ffffff', 'accent-2': '#1f4e3d', 'accent-2-fg': '#ffffff' },
      },
      fonts: { faces: [{ family: 'Fraunces', weights: [400, 700] }], heading: 'Fraunces', body: 'system-sans' },
      radius: 'm',
      shadow: 'soft',
      density: 'm',
      scale: 'm',
    },
    header: { id: 'hdr', kind: 'section', children: [{ id: 'hdr-name', kind: 'text', as: 'heading', level: 2, text: 'site.name' }, { id: 'hdr-nav', kind: 'nav' }] },
    footer: { id: 'ftr', kind: 'section', children: [{ id: 'ftr-text', kind: 'text', as: 'paragraph', text: 'footer.text' }] },
    pages: [
      {
        id: 'home',
        address: 'home',
        title: 'home.title',
        description: 'home.description',
        sections: [
          {
            id: 'hero',
            kind: 'section',
            ai: true,
            children: [
              { id: 'hero-h', kind: 'text', as: 'heading', level: 1, text: 'home.hero.heading' },
              { id: 'hero-p', kind: 'text', as: 'paragraph', text: 'home.hero.text', phone: { visible: false } },
            ],
          },
          { id: 'about', kind: 'section', children: [{ id: 'about-p', kind: 'text', as: 'paragraph', text: 'home.about' }] },
        ],
      },
      { id: 'contact', address: 'contact', title: 'contact.title', description: 'contact.description', sections: [{ id: 'contact-s', kind: 'section', children: [{ id: 'contact-p', kind: 'text', as: 'paragraph', text: 'contact.text' }] }] },
      { id: 'missing', address: 'not-found', title: 'missing.title', description: 'missing.description', sections: [] },
    ],
    words: {
      en: {
        'site.name': 'Pepperwell Pizza',
        'footer.text': 'Open every evening.',
        'home.title': 'Home',
        'home.description': 'Wood-fired pizza on the corner.',
        'home.hero.heading': 'Wood-fired since this spring',
        'home.hero.text': 'Slow dough, hot oven.',
        'home.about': 'Margherita, Marinara and Funghi.',
        'contact.title': 'Contact',
        'contact.description': 'Find us.',
        'contact.text': 'Via Roma 1.',
        'missing.title': 'Not found',
        'missing.description': 'No page here.',
      },
      de: {
        'site.name': 'Pepperwell Pizza',
        'footer.text': 'Jeden Abend geöffnet.',
        'home.title': 'Start',
        'home.description': 'Holzofenpizza an der Ecke.',
        'home.hero.heading': 'Holzofen seit diesem Frühling',
        'home.hero.text': 'Langsamer Teig, heißer Ofen.',
        'home.about': 'Margherita, Marinara und Funghi.',
        'contact.title': 'Kontakt',
        'contact.description': 'So finden Sie uns.',
        'contact.text': 'Via Roma 1.',
      },
    },
  };
}
