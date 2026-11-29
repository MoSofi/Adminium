// SPDX-License-Identifier: MIT
/**
 * A contract shaped like the Online Shop's 1.0 (its header, announcement, five
 * home sections plus "New this season", the product card, footer and About),
 * for the kit's own tests. The app's real contract lives in the app.
 */
import type { PropSpec, SkinContract } from '../../src/contract.js';

const text: PropSpec = { kind: 'text' };
const optText: PropSpec = { kind: 'text', optional: true };
const route: PropSpec = { kind: 'route' };
const picture: PropSpec = { kind: 'image', optional: true };
const link: PropSpec = { kind: 'object', props: { label: text, to: route } };

export const CARD_ITEM: PropSpec = {
  kind: 'object',
  props: {
    name: text,
    to: route,
    category: optText,
    price: { kind: 'figure' },
    isNew: { kind: 'bool' },
    picture,
    icon: { kind: 'icon' },
    stock: { kind: 'enum', values: ['in', 'low', 'out'], optional: true },
    stockLabel: optText,
    variants: { kind: 'figure', optional: true },
  },
};

export const SHOP_CONTRACT: SkinContract = {
  app: 'demo-shop',
  contract: '1.0',
  kit: '1.0',
  container: 'shop',
  reservedFaces: ['Manrope', 'JetBrains Mono', 'Noto Sans Arabic', '-apple-system', 'Segoe UI', 'Roboto', 'SFMono-Regular', 'SF Mono', 'Menlo', 'Consolas'],
  derived: { '--accent-soft': ['--accent', '--surface', 12], '--accent-hover': ['--accent', '--fg', 86] },
  aaPairs: [{ fg: '--accent', on: '--accent-soft', need: 4.5 }],
  routes: ['home', 'shop', 'new', 'search', 'basket', 'find', 'sign-in', 'account', 'gift-cards', 'gift-balance', 'help-shipping', 'help-sizes', 'help-contact', 'about', 'privacy', 'terms'],
  icons: ['backpack', 'shirt', 'footprints', 'tent', 'mountain', 'compass', 'flame', 'sun', 'truck', 'package-check', 'rotate-ccw', 'store'],
  hosts: { search: {}, basket: {}, account: {}, menu: {}, nav: {}, theme: {}, language: {}, news: { mayBeOff: true } },
  slots: {
    header: {
      props: { brand: { kind: 'object', props: { name: text, logo: picture, tagline: optText } } },
      words: ['home'],
      hosts: ['search', 'basket', 'account', 'menu', 'nav'],
      requiredHosts: [['basket'], ['search', 'menu'], ['nav', 'menu']],
    },
    announcement: { props: { text, link: { kind: 'object', optional: true, props: { label: text, to: { kind: 'target' } } } } },
    'home.hero': { props: { title: text, sub: optText, logo: picture, picture, cta: link } },
    'home.new': { props: { items: { kind: 'list', of: CARD_ITEM }, seeAll: route }, words: ['title', 'seeAll'] },
    'home.featured': { props: { items: { kind: 'list', of: CARD_ITEM }, seeAll: route }, words: ['title', 'seeAll'] },
    'home.categories': {
      props: { items: { kind: 'list', of: { kind: 'object', props: { name: text, to: route, icon: { kind: 'icon' }, count: { kind: 'figure' }, countLabel: text, picture } } } },
      words: ['title'],
    },
    'home.benefits': { props: { items: { kind: 'list', of: { kind: 'object', props: { label: text, icon: { kind: 'icon' } } } } }, words: ['title'] },
    'home.story': { props: { text: { kind: 'rich' }, more: route, picture }, words: ['title', 'readMore'] },
    'product.card': { props: { item: CARD_ITEM }, words: ['new'], reusable: true },
    footer: {
      props: {
        brand: { kind: 'object', props: { name: text, logo: picture } },
        address: { kind: 'list', of: text },
        email: { kind: 'object', optional: true, props: { label: text, to: { kind: 'target' } } },
        shop: { kind: 'list', of: link },
        help: { kind: 'list', of: link },
        about: { kind: 'list', of: link },
      },
      words: ['shop', 'help', 'about', 'getInTouch'],
      hosts: ['news', 'language', 'theme'],
      requiredHosts: [['language'], ['theme']],
    },
    'page.text': { props: { title: text, body: { kind: 'rich' } } },
  },
  screens: {
    rules: ['product', 'basket', 'order', 'order-return', 'find', 'sign-in', 'account', 'gift-cards', 'gift-balance', 'help-shipping', 'help-sizes', 'help-contact', 'privacy', 'terms', 'news-thanks'],
    bare: ['checkout'],
  },
  rulesSlots: ['header', 'announcement', 'footer'],
  guards: ['[data-kit-band]', 'main#main'],
};
