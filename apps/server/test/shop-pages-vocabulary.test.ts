// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE PAGE VOCABULARY, WRITTEN TWICE: the Landing pages' own (AGPL, the
 * editor's and the pages door's) and the skin kit's page (MIT, what an app's
 * customer side draws in the shop). The shop is answered a Landing page with
 * its form left out (`landing/shop-pages.ts` `shopPageOf`), so the two must
 * agree on everything else: the kinds, the limits, the icons, the reserved
 * addresses, and the verdict on each document.
 */
import {
  LANDING_BLOCK_KINDS,
  LANDING_BLOCKS_MAX,
  LANDING_COLUMNS_MAX,
  LANDING_COLUMNS_MIN,
  LANDING_FEATURE_ICONS,
  LANDING_FEATURES_MAX,
  LANDING_QUESTIONS_MAX,
  LANDING_SLUG,
  LANDING_SLUGS_RESERVED,
  LANDING_SPACER_SIZES,
  LANDING_TEXT_MAX,
  LANDING_VOCABULARY_VERSION,
  isLandingHref,
  parseLandingPage,
  type LandingPage,
} from '@adminium/add-on-contracts/landing';
import {
  PAGE_ADDRESS_RE,
  PAGE_ADDRESSES_RESERVED,
  PAGE_BLOCK_KINDS,
  PAGE_BLOCKS_MAX,
  PAGE_COLUMNS_MAX,
  PAGE_COLUMNS_MIN,
  PAGE_FEATURE_ICONS,
  PAGE_FEATURES_MAX,
  PAGE_QUESTIONS_MAX,
  PAGE_SPACER_SIZES,
  PAGE_TEXT_MAX,
  PAGE_VOCABULARY_VERSION,
  isPageHref,
  pageProblems,
} from '@adminium/skin-kit';
import { describe, expect, it } from 'vitest';

import { servedDocumentOf, shopPageOf } from '../src/landing/shop-pages.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- documents built freely

const PAGE: Doc = {
  v: 1,
  title: 'Our story',
  description: 'How the studio began.',
  picture: { file: 'f_share', decorative: true },
  blocks: [
    { id: 'hero', kind: 'hero', heading: 'Our story', text: 'A laser and a kiln.', picture: { file: 'f_nook', alt: 'A nook' }, button: { label: 'Ask', link: { kind: 'form' } } },
    { id: 'h', kind: 'heading', text: 'It started with a sign' },
    { id: 't', kind: 'text', text: 'One.\n\nTwo.' },
    { id: 'p', kind: 'picture', picture: { file: 'f_sign', alt: 'A sign' } },
    { id: 'b', kind: 'button', label: 'Visiting', link: { kind: 'page', key: '12' } },
    { id: 'u', kind: 'button', label: 'Kilns', link: { kind: 'url', href: 'https://kilns.example/' } },
    { id: 'c', kind: 'columns', columns: [{ heading: 'Ada', text: 'Wood.' }, { text: 'Clay.', picture: { file: 'f_c', decorative: true } }] },
    { id: 'f', kind: 'features', title: 'How we work', items: [{ icon: 'calendar', heading: 'Studio days', text: 'Tuesday to Saturday.' }] },
    { id: 'q', kind: 'quote', text: 'Three winters.', who: 'Hana' },
    { id: 'a', kind: 'questions', title: 'Questions', items: [{ question: 'Visit?', answer: 'On Saturdays.' }] },
    { id: 's', kind: 'spacer', size: 'l' },
    { id: 'form', kind: 'form', form: 'frm_ask', addOn: 'forms' },
    { id: 'to-form', kind: 'button', label: 'Ask', link: { kind: 'form' } },
  ],
};
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe('the page vocabulary, written twice', () => {
  it('has the same kinds (the form aside), limits, icons and sizes', () => {
    expect(PAGE_VOCABULARY_VERSION).toBe(LANDING_VOCABULARY_VERSION);
    expect([...PAGE_BLOCK_KINDS, 'form'].sort()).toEqual([...LANDING_BLOCK_KINDS].sort());
    expect(PAGE_TEXT_MAX).toEqual(LANDING_TEXT_MAX);
    expect([PAGE_BLOCKS_MAX, PAGE_COLUMNS_MIN, PAGE_COLUMNS_MAX, PAGE_FEATURES_MAX, PAGE_QUESTIONS_MAX]).toEqual([LANDING_BLOCKS_MAX, LANDING_COLUMNS_MIN, LANDING_COLUMNS_MAX, LANDING_FEATURES_MAX, LANDING_QUESTIONS_MAX]);
    expect([...PAGE_FEATURE_ICONS]).toEqual([...LANDING_FEATURE_ICONS]);
    expect([...PAGE_SPACER_SIZES]).toEqual([...LANDING_SPACER_SIZES]);
  });

  it('takes every Landing address the shop is answered, and refuses every reserved one', () => {
    expect(PAGE_ADDRESS_RE.source).toBe(LANDING_SLUG.source);
    for (const word of LANDING_SLUGS_RESERVED) expect(PAGE_ADDRESSES_RESERVED, word).toContain(word);
  });

  it('agrees on links', () => {
    for (const href of ['https://a.example/x', 'http://a.example', 'javascript:alert(1)', 'JavaScript:x', ' https://a.example', 'https://u:p@a.example', '//a.example', 'https://', 'data:,x']) {
      expect(isPageHref(href), href).toBe(isLandingHref(href));
    }
  });

  it('answers the shop a Landing page the kit takes whole, its form left out', () => {
    const parsed = parseLandingPage(PAGE);
    expect(parsed.ok).toBe(true);
    const shown = shopPageOf((parsed as { page: LandingPage }).page);
    expect(shown.blocks.map((b) => b.id)).toEqual(['hero', 'h', 't', 'p', 'b', 'u', 'c', 'f', 'q', 'a', 's']);
    expect(shown.blocks[0]).not.toHaveProperty('button');
    const served = servedDocumentOf(shown, 'en-GB', (file) => `/apps/maker/customer/_pages/our-story/pictures/${file}`, (key) => (key === '12' ? 'visiting' : null));
    expect(pageProblems(served, { kind: 'served' })).toEqual([]);
    expect(served.picture).toEqual({ file: '/apps/maker/customer/_pages/our-story/pictures/f_share', decorative: true });
    expect(served.blocks.find((b) => b.id === 'b')).toEqual({ id: 'b', kind: 'button', label: 'Visiting', link: { kind: 'page', key: 'visiting' } });
    // A button to a page that isn't live here is left out.
    expect(servedDocumentOf(shown, 'en-GB', (file) => `/p/${file}`, () => null).blocks.map((b) => b.id)).not.toContain('b');
  });

  it('refuses a picture or a link the shop is never answered', () => {
    const page = clone(PAGE);
    page.blocks = [{ id: 'p', kind: 'picture', picture: { file: 'f_sign', alt: 'A sign' } }];
    // A file id is the Landing page's; the shop is answered an address, so the kit refuses the id.
    expect(parseLandingPage(page).ok).toBe(true);
    expect(pageProblems(page, { kind: 'served' }).map((p) => p.path)).toEqual(['picture.file', 'blocks.0.picture.file']);
  });

  it('judges each changed page alike', () => {
    const changes: ((p: Doc) => void)[] = [
      (p) => { p.title = 'x'.repeat(71); },
      (p) => { p.blocks[2].text = 'tab\there'; },
      (p) => { p.blocks[2].text = 'bell\u0007'; },
      (p) => { p.blocks[1].text = 'two\nlines'; },
      (p) => { p.blocks[1].text = '   '; },
      (p) => { p.blocks[1].text = '<b>markup is text</b>'; },
      (p) => { p.blocks[3].picture = { file: 'f', alt: 'x', decorative: true }; },
      (p) => { p.blocks[5].link.href = 'http://kilns.example'; },
      (p) => { p.blocks[6].columns = [p.blocks[6].columns[0]]; },
      (p) => { p.blocks[7].items[0].icon = 'skull'; },
      (p) => { p.blocks[9].items = []; },
      (p) => { p.blocks[10].size = 'xl'; },
      (p) => { p.blocks[1].id = 'hero'; },
      (p) => { p.blocks[1].style = 'color:red'; },
      (p) => { p.blocks[1].kind = 'html'; },
      (p) => { p.v = 2; },
      (p) => { p.script = 'x'; },
    ];
    for (const change of changes) {
      const page = clone(PAGE);
      // The kit's page has no form: judge both without one.
      page.blocks = page.blocks.filter((b: Doc) => b.kind !== 'form' && b.link?.kind !== 'form');
      delete page.blocks[0].button;
      change(page);
      const landing = parseLandingPage(page).ok;
      // As the shop is answered it: each picture at its address, a link by the page's address.
      const served = clone(page);
      const at = (ref: Doc | undefined) => {
        if (ref !== undefined && typeof ref === 'object' && typeof ref.file === 'string') ref.file = `/p/${ref.file}`;
      };
      at(served.picture);
      for (const b of served.blocks ?? []) {
        at(b?.picture);
        for (const c of b?.columns ?? []) at(c?.picture);
        if (b?.link?.kind === 'page') b.link.key = 'visiting';
      }
      const kit = pageProblems(served, { kind: 'served' }).length === 0;
      expect(kit, change.toString()).toBe(landing);
    }
  });
});
