// SPDX-License-Identifier: MIT
/**
 * "Our story", the comp's page (Birch Row, P4 section J), written twice: as a
 * Landing page the shop reads from its `_pages/` folder (pictures by file id,
 * another page by its row key) and as a skin's own page (pictures are the
 * package's files, a button goes to one of the app's routes).
 */
import type { SkinContract } from '../../src/contract.js';
import { SHOP_CONTRACT } from './shop-contract.js';

const blocks = (pic: (name: string) => string, shopLink: Record<string, unknown>) => [
  { id: 'hero', kind: 'hero', heading: 'Our story', text: 'How two people, a laser and a kiln ended up in a yard behind the station.', picture: { file: pic('nook'), alt: 'A book nook from the studio, standing between linen-bound books' } },
  { id: 'started', kind: 'heading', text: 'It started with a house sign' },
  {
    id: 'words',
    kind: 'text',
    text: 'Ada cut the first one for her own front door, from a slate offcut a roofer was throwing out.\n\nNell had a wheel and a kiln in a shed two streets away.',
  },
  { id: 'sign', kind: 'picture', picture: { file: pic('sign-house'), alt: 'A slate house sign, lettering filled white' } },
  {
    id: 'who',
    kind: 'columns',
    columns: [
      { heading: 'Ada', text: 'Joinery first, then the laser.' },
      { heading: 'Nell', text: 'Throws and letters the mugs, runs the kiln.' },
    ],
  },
  {
    id: 'how',
    kind: 'features',
    title: 'How we work',
    items: [
      { icon: 'wrench', heading: 'Made after you order', text: 'Nothing waits on a shelf.' },
      { icon: 'mail', heading: 'A picture first', text: 'You approve a proof before we start.' },
      { icon: 'calendar', heading: 'Studio days', text: 'We work Tuesday to Saturday.' },
    ],
  },
  { id: 'said', kind: 'quote', text: 'The sign has been on the gate for three winters.', who: 'Hana W., Bramley' },
  {
    id: 'asked',
    kind: 'questions',
    title: 'Questions people ask',
    items: [
      { question: 'Can I visit the studio?', answer: 'Write first and you are welcome on a Saturday morning.' },
      { question: 'Why does a mug take ten days?', answer: 'It is thrown, dried, fired once, glazed and fired again.' },
    ],
  },
  { id: 'gap', kind: 'spacer', size: 'm' },
  { id: 'shop', kind: 'button', label: 'Shop the pieces', link: shopLink },
];

/** As the shop's `_pages/our-story` read answers it: each picture at its address there, another page by its address. */
export const SERVED_STORY = {
  v: 1,
  title: 'Our story',
  description: 'How Birch Row began.',
  language: 'en-GB',
  blocks: [
    ...blocks((name) => `/apps/maker/customer/_pages/our-story/pictures/f_${name.replace('-', '_')}`, { kind: 'page', key: 'the-pieces' }),
    { id: 'out', kind: 'button', label: 'Our kiln maker', link: { kind: 'url', href: 'https://kilns.example/about' } },
  ],
};
export const SERVED_PICTURES = ['/apps/maker/customer/_pages/our-story/pictures/f_nook', '/apps/maker/customer/_pages/our-story/pictures/f_sign_house'];

/** As a skin package carries it under `pages.our-story`. */
export const SKIN_STORY = {
  v: 1,
  title: 'Our story',
  description: 'How Birch Row began.',
  blocks: [...blocks((name) => `img/${name}.webp`, { kind: 'route', to: 'shop' }), { id: 'more', kind: 'button', label: 'Visiting', link: { kind: 'page', key: 'visiting' } }],
};
export const SKIN_VISITING = { v: 1, title: 'Visiting', description: 'Saturday mornings.', blocks: [{ id: 'h', kind: 'heading', text: 'Come on a Saturday' }] };
export const STORY_FILES = ['img/nook.webp', 'img/sign-house.webp'];

/** The demo shop's contract at 1.1: kit 1.1, pages at `/p/`. */
export const SHOP_CONTRACT_PAGES: SkinContract = { ...SHOP_CONTRACT, contract: '1.1', kit: '1.1', pages: { prefix: '/p/' } };
