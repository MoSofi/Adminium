// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
import { siteFromV1, type SiteDocument } from '@adminium/site';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { assertAdditive, diffContracts } from '../src/diff.js';
import { contractProblems, KIT_1_3, type SkinContract } from '../src/contract.js';
import { HOST_OFF, PageView, SkinPage, SkinProvider, skinPages, usePageHead, type SkinLinkProps, type SkinRuntime } from '../src/react.js';
import { readShopPage, shopPageHead } from '../src/site-page.js';
import { validateSkin, type SkinPackage } from '../src/validate.js';
import { KIT_VERSION } from '../src/version.js';
import { FERNLIGHT, FERNLIGHT_FILES } from './fixtures/fernlight.js';
import { SERVED_STORY, SHOP_CONTRACT_PAGES, SKIN_STORY, SKIN_VISITING, STORY_FILES } from './fixtures/our-story.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- documents built freely
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The demo shop's contract with pages, at kit 1.3. */
const CONTRACT_13: SkinContract = { ...SHOP_CONTRACT_PAGES, contract: '1.2', kit: '1.3', pages: { prefix: '/p/', format: 2 } };

/** The skin's pages in the site format, as a skin written after the switch carries them. */
const SITE_STORY = siteFromV1(SKIN_STORY as never, { profile: 'skin', language: 'en' });
const SITE_VISITING = siteFromV1(SKIN_VISITING as never, { profile: 'skin', language: 'de' });

/** A served page in the site format, as `_pages/<address>?v=2` answers it. */
const SERVED_SITE: SiteDocument = siteFromV1(SERVED_STORY as never, { profile: 'served' });

let links: SkinLinkProps[] = [];
const renderLink = (props: SkinLinkProps): ReactNode => {
  links.push(props);
  return (
    <a href={props.external ? props.to : `/shop/${props.to}`} className={props.className}>
      {props.children}
    </a>
  );
};
let root: Root | null = null;
let host: HTMLElement;
function draw(node: ReactNode): HTMLElement {
  act(() => root?.unmount());
  host?.remove();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  links = [];
});

const skin13 = (pages: Record<string, unknown>, kit = '1.3'): Doc => ({ ...(clone(FERNLIGHT) as Doc), kit, pages });
const said = (input: unknown, contract: SkinContract = CONTRACT_13, lenient = false) =>
  validateSkin(input, contract, { files: [...FERNLIGHT_FILES, ...STORY_FILES], skipAa: true, lenient }).problems.map((p) => `${p.path}: ${p.message}`);

describe('kit 1.3', () => {
  it('is the kit this package speaks', () => {
    expect(KIT_VERSION).toBe('1.3');
    expect(KIT_1_3).toBe('1.3');
    expect(contractProblems(CONTRACT_13)).toEqual([]);
  });

  it('takes a contract\'s pages in the site format only from kit 1.3', () => {
    expect(contractProblems({ ...CONTRACT_13, kit: '1.2' })).toEqual([{ path: 'pages.format', message: 'the site format needs kit 1.3: the contract says kit 1.2' }]);
    expect(contractProblems({ ...CONTRACT_13, pages: { prefix: '/p/', format: 1 } as never })).toEqual([{ path: 'pages.format', message: 'is 2 (the site format), or absent' }]);
    expect(contractProblems({ ...CONTRACT_13, pages: { prefix: '/p/' } })).toEqual([]);
  });

  it('moves a contract onto kit 1.3, and to the site format, as a minor: every skin that fitted still fits', () => {
    const before: SkinContract = { ...SHOP_CONTRACT_PAGES, kit: '1.2' };
    const moved: SkinContract = { ...before, kit: '1.3' };
    expect(diffContracts(before, moved)).toEqual([]);
    const changes = assertAdditive(before, { ...moved, contract: '1.2', pages: { prefix: '/p/', format: 2 } });
    expect(changes).toEqual([{ kind: 'additive', path: 'pages.format', what: 'takes its pages in the site format' }]);
    expect(diffContracts(CONTRACT_13, { ...CONTRACT_13, pages: { prefix: '/p/' } })).toEqual([{ kind: 'additive', path: 'pages.format', what: 'takes its pages in version 1' }]);
    // A catalog skin (no pages) written for kit 1.1 or 1.2 fits the moved contract as it is.
    for (const kit of ['1.1', '1.2']) expect(validateSkin({ ...clone(FERNLIGHT), kit }, CONTRACT_13, { files: FERNLIGHT_FILES }).problems).toEqual([]);
    // And a private skin's version 1 pages still fit.
    expect(said(skin13({ 'our-story': clone(SKIN_STORY), visiting: clone(SKIN_VISITING) }, '1.1'))).toEqual([]);
  });

  it('takes a skin\'s pages in the site format at kit 1.3, checked in the skin profile', () => {
    expect(said(skin13({ 'our-story': SITE_STORY, visiting: SITE_VISITING }))).toEqual([]);
    // Both formats side by side.
    expect(said(skin13({ 'our-story': SITE_STORY, visiting: clone(SKIN_VISITING) }))).toEqual([]);
    expect(said(skin13({ 'our-story': SITE_STORY }, '1.2'))).toEqual(['skin.json › pages › our-story: a site-format page needs kit 1.3: say "kit": "1.3"']);
    const routed = clone(SITE_STORY) as Doc;
    routed.pages[0].sections.push({ id: 'go', kind: 'section', children: [{ id: 'go-b', kind: 'button', label: 'b.hero.heading', link: { kind: 'route', route: 'checkout' } }] });
    expect(said(skin13({ 'our-story': routed }))[0]).toContain('skin.json › pages › our-story › pages.0.sections');
  });

  it('refuses an element it doesn\'t know when a skin is written, and keeps it when a shopper\'s browser reads it', () => {
    const newer = clone(SITE_STORY) as Doc;
    newer.pages[0].sections[0].children.push({ id: 'shiny', kind: 'carousel' });
    expect(said(skin13({ 'our-story': newer })).length).toBeGreaterThan(0);
    expect(said(skin13({ 'our-story': newer, visiting: SITE_VISITING }), CONTRACT_13, true)).toEqual([]);
  });
});

describe('a page in the shop, read', () => {
  it('reads both formats into one page of the site format', () => {
    const one = readShopPage(SERVED_STORY, { kind: 'served' });
    const two = readShopPage(SERVED_SITE, { kind: 'served' });
    expect(one.ok && [one.format, one.title, one.language, one.dir]).toEqual([1, 'Our story', 'en-GB', 'ltr']);
    expect(two.ok && [two.format, two.title, two.description]).toEqual([2, 'Our story', SERVED_STORY.description]);
    expect(readShopPage({ v: 3 }, { kind: 'served' }).ok).toBe(false);
    expect(readShopPage({ ...SERVED_SITE, pages: [] }, { kind: 'served' }).ok).toBe(false);
    const arabic = readShopPage(SERVED_STORY, { kind: 'served', language: 'ar' });
    expect(arabic.ok && arabic.dir).toBe('rtl');
  });

  it('gives a page\'s title from either format, or nothing', () => {
    expect(shopPageHead(SERVED_STORY)).toEqual({ title: 'Our story', description: SERVED_STORY.description });
    expect(shopPageHead(SITE_VISITING)).toEqual({ title: 'Visiting', description: 'Saturday mornings.' });
    expect(shopPageHead({ title: 'Only a title' })).toEqual({ title: 'Only a title', description: '' });
    for (const bad of [null, 'x', { v: 2 }, { v: 2, pages: [{ title: 'k' }], words: {}, languages: ['en'], defaultLanguage: 'en' }, { title: 3 }]) expect(shopPageHead(bad)).toBeNull();
  });

  it('draws a site-format served page through the app\'s links and pictures', () => {
    const el = draw(<PageView page={SERVED_SITE} kind="served" renderLink={renderLink} fallback={<p data-fallback="" />} />);
    const article = el.querySelector('article.kit-page')!;
    expect([article.getAttribute('data-format'), article.getAttribute('data-kit-page')]).toEqual(['2', 'served']);
    expect([...el.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Our story']);
    expect(links.map((l) => l.to)).toEqual(['page:the-pieces', 'https://kilns.example/about']);
    expect(el.querySelectorAll('img').length).toBe(2);
    expect(el.querySelector('[style]')).toBeNull();
    // A newer element is skipped, the page still drawn.
    const newer = clone(SERVED_SITE) as Doc;
    newer.pages[0].sections[0].children.push({ id: 'shiny', kind: 'carousel' });
    expect(draw(<PageView page={newer} kind="served" renderLink={renderLink} fallback={<p data-fallback="" />} />).querySelector('[data-fallback]')).toBeNull();
    // A skin's route link is no served page's.
    expect(draw(<PageView page={SITE_STORY} kind="served" renderLink={renderLink} fallback={<p data-fallback="" />} />).querySelector('[data-fallback]')).not.toBeNull();
  });

  it('draws a skin\'s site-format page and lists its pages by their titles', () => {
    const runtime: SkinRuntime = {
      skin: skin13({ 'our-story': SITE_STORY, visiting: SITE_VISITING }) as SkinPackage,
      contract: CONTRACT_13,
      base: '/apps/demo-shop/customer/_skin/1.3.0-abc/',
      language: 'en',
      screen: 'free',
      words: () => ({}),
      renderLink,
      hosts: { search: () => <input aria-label="Search" />, basket: () => <button>Basket</button>, menu: () => HOST_OFF, nav: () => <nav>Cats</nav> },
    };
    expect(skinPages(runtime)).toEqual([{ address: 'our-story', title: 'Our story' }, { address: 'visiting', title: 'Visiting' }]);
    const el = draw(<SkinProvider runtime={runtime} viewKey="page:visiting"><SkinPage address="visiting" fallback={<p data-fallback="" />} /></SkinProvider>);
    expect(el.querySelector('article')?.getAttribute('lang')).toBe('de');
    const story = draw(<SkinProvider runtime={runtime} viewKey="page:our-story"><SkinPage address="our-story" fallback={<p data-fallback="" />} /></SkinProvider>);
    expect(story.querySelector('img')?.getAttribute('src')).toBe('/apps/demo-shop/customer/_skin/1.3.0-abc/img/nook.webp');
    expect(links.map((l) => l.to)).toEqual(['shop', 'page:visiting']);
  });

  it('sets the head from a site-format page', () => {
    function Head({ page }: { page: Parameters<typeof usePageHead>[0] }) {
      usePageHead(page, 'Birch Row');
      return null;
    }
    document.title = 'Shop';
    draw(<Head page={SERVED_SITE as never} />);
    expect(document.title).toBe('Our story — Birch Row');
    act(() => root?.unmount());
    root = null;
    expect(document.title).toBe('Shop');
  });
});
