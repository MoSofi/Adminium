// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { HOST_OFF, pageHeadTitle, PageView, SkinPage, SkinProvider, skinPages, type PageViewProps, type SkinLinkProps, type SkinRuntime, usePageHead } from '../src/react.js';
import type { SkinPackage } from '../src/validate.js';
import { FERNLIGHT } from './fixtures/fernlight.js';
import { SERVED_PICTURES, SERVED_STORY, SHOP_CONTRACT_PAGES, SKIN_STORY, SKIN_VISITING } from './fixtures/our-story.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- documents built freely
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Every link the kit asked the app to draw. */
let links: SkinLinkProps[] = [];
const renderLink = (props: SkinLinkProps): ReactNode => {
  links.push(props);
  return (
    <a href={props.external ? props.to : `/shop/${props.to}`} className={props.className} {...(props.external ? { rel: 'noopener noreferrer' } : {})}>
      {props.children}
    </a>
  );
};
const renderIcon = (name: string, className: string | undefined): ReactNode => <i data-icon={name} className={className} />;

let root: Root | null = null;
let host: HTMLElement;
function draw(node: ReactNode): HTMLElement {
  // One drawing at a time: the one before is taken down first.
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
  host?.remove();
  links = [];
});

/** A served page passed in as the shop's `_pages/` read answers it: no picture or page mapping of the app's. */
const served = (over: Partial<PageViewProps> = {}) => (
  <PageView
    page={SERVED_STORY}
    kind="served"
    renderLink={renderLink}
    renderIcon={renderIcon}
    fallback={<p data-fallback="">This page isn’t available.</p>}
    {...over}
  />
);

describe('PageView', () => {
  it('draws a served page: one h1, text as text, the app\'s links, pictures from the served map', () => {
    const el = draw(served());
    const article = el.querySelector('article.kit-page')!;
    expect(article.getAttribute('lang')).toBe('en-GB');
    expect(article.getAttribute('dir')).toBe('ltr');
    expect(article.getAttribute('data-kit-page')).toBe('served');
    expect([...el.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Our story']);
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['It started with a house sign', 'Ada', 'Nell', 'How we work', 'Questions people ask']);
    expect(el.querySelectorAll('h3').length).toBe(3);
    expect(article.getAttribute('data-format')).toBe('1');
    expect([...el.querySelectorAll('.site-paragraphs p')].map((p) => p.textContent)).toHaveLength(2);
    expect([...el.querySelectorAll('img')].map((img) => [img.getAttribute('src'), img.getAttribute('alt')])).toEqual([
      [SERVED_PICTURES[0], 'A book nook from the studio, standing between linen-bound books'],
      [SERVED_PICTURES[1], 'A slate house sign, lettering filled white'],
    ]);
    expect(links.map((l) => [l.to, l.external, l.className?.split(' ').includes('kit-page-button')])).toEqual([
      ['page:the-pieces', false, true],
      ['https://kilns.example/about', true, true],
    ]);
    expect(el.querySelectorAll('[data-icon]').length).toBe(3);
    expect(el.querySelectorAll('details summary').length).toBe(2);
    expect(el.querySelector('[style]')).toBeNull();
  });

  it('draws markup typed into a text as the characters it is', () => {
    const page = clone(SERVED_STORY) as Doc;
    page.blocks[1].text = '<img src=x onerror=alert(1)>';
    page.blocks[2].text = '<script>alert(1)</script>';
    const el = draw(served({ page }));
    expect(el.querySelector('script')).toBeNull();
    expect(el.querySelectorAll('img').length).toBe(2);
    expect(el.querySelector('h2')?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect([...el.querySelectorAll('p')].map((p) => p.textContent)).toContain('<script>alert(1)</script>');
  });

  it('leaves out a button to a page that is not there, and a picture with no address on this site', () => {
    const el = draw(served({ pageRoute: () => null, pictureUrl: (file) => (file === SERVED_PICTURES[0] ? 'https://evil.example/x.png' : file === SERVED_PICTURES[1] ? '//evil.example/y.png' : null) }));
    expect(links.map((l) => l.to)).toEqual(['https://kilns.example/about']);
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('figure.site-picture')).toBeNull();
    // The Hero keeps its words.
    expect(el.querySelector('h1')?.textContent).toBe('Our story');
    // A route the app gives that is no page's leaves the link out too.
    draw(served({ pageRoute: () => 'checkout' }));
    expect(links.filter((l) => !l.external).length).toBe(0);
    expect(draw(served({ pictureUrl: () => '/\\evil.example/x.png' })).querySelectorAll('img').length).toBe(0);
  });

  it('draws the app\'s fallback for a page that fails the checks, and for a renderer that throws', () => {
    const page = clone(SERVED_STORY) as Doc;
    page.blocks[10].link.href = 'javascript:alert(1)';
    expect(draw(served({ page })).querySelector('[data-fallback]')).not.toBeNull();
    expect(draw(served({ page: { ...clone(SERVED_STORY), blocks: [{ id: 'f', kind: 'form', form: 'x', addOn: 'forms' }] } })).querySelector('[data-fallback]')).not.toBeNull();
    // A route link is a skin's only.
    expect(draw(served({ page: SKIN_STORY })).querySelector('[data-fallback]')).not.toBeNull();
    const errors = console.error;
    console.error = () => undefined;
    try {
      const el = draw(served({ renderIcon: () => { throw new Error('icon'); } }));
      expect(el.querySelector('[data-fallback]')).not.toBeNull();
      expect(el.querySelector('article')).toBeNull();
    } finally {
      console.error = errors;
    }
  });

  it('draws the title for screen readers when no block is a heading, and right to left', () => {
    const el = draw(served({ page: { ...clone(SERVED_STORY), blocks: [{ id: 't', kind: 'text', text: 'Just words.' }] }, dir: 'rtl', language: 'not a tag!' }));
    expect(el.querySelector('h1.kit-page-hidden')?.textContent).toBe('Our story');
    expect(el.querySelector('article')?.getAttribute('dir')).toBe('rtl');
    expect(el.querySelector('article')?.hasAttribute('lang')).toBe(false);
    // A served page's own language gives its `lang` and its direction.
    const arabic = draw(served({ page: { ...clone(SERVED_STORY), language: 'ar-EG' } })).querySelector('article');
    expect([arabic?.getAttribute('lang'), arabic?.getAttribute('dir')]).toEqual(['ar-EG', 'rtl']);
  });
});

function runtime(over: Partial<SkinRuntime> = {}, skin: Doc = { ...(clone(FERNLIGHT) as Doc), kit: '1.1', pages: { 'our-story': clone(SKIN_STORY), visiting: clone(SKIN_VISITING) } }): SkinRuntime {
  return {
    skin: skin as SkinPackage,
    contract: SHOP_CONTRACT_PAGES,
    base: '/apps/demo-shop/customer/_skin/1.1.0-abc/',
    language: 'en',
    screen: 'free',
    words: () => ({}),
    renderLink,
    renderIcon,
    hosts: { search: () => <input aria-label="Search" />, basket: () => <button>Basket</button>, menu: () => HOST_OFF, nav: () => <nav>Cats</nav> },
    ...over,
  };
}

describe('PageView inside an app\'s main', () => {
  it('leaves the app\'s main the only one, for a served page and a skin\'s own', () => {
    // One drawing at a time: each is checked before the next takes it down.
    for (const page of [served(), <SkinProvider key="skin" runtime={runtime()} viewKey="page:our-story"><SkinPage address="our-story" fallback={<p />} /></SkinProvider>]) {
      const el = draw(<main id="main">{page}</main>);
      expect(el.querySelectorAll('main')).toHaveLength(1);
      expect(el.querySelector('main')?.id).toBe('main');
      // The page's sections keep their box and its styles.
      expect(el.querySelector('div.site-main')).not.toBeNull();
    }
  });
});

describe('SkinPage', () => {
  const fallback = <p data-fallback="">This page isn’t available.</p>;
  it('draws a skin\'s own page through the same renderer: pictures from its folder, its routes and pages', () => {
    const el = draw(<SkinProvider runtime={runtime()} viewKey="page:our-story"><SkinPage address="our-story" fallback={fallback} /></SkinProvider>);
    expect(el.querySelector('article')?.getAttribute('data-kit-page')).toBe('skin');
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/apps/demo-shop/customer/_skin/1.1.0-abc/img/nook.webp');
    expect(links.map((l) => l.to)).toEqual(['shop', 'page:visiting']);
  });

  it('draws the app\'s fallback with no skin, off a free screen, for an app without pages, or no such page', () => {
    const at = (rt: SkinRuntime | null, address = 'our-story') => draw(<SkinProvider runtime={rt} viewKey="p"><SkinPage address={address} fallback={fallback} /></SkinProvider>).querySelector('[data-fallback]');
    expect(at(null)).not.toBeNull();
    expect(at(runtime({ screen: 'rules' }))).not.toBeNull();
    const { pages: _pages, ...noPages } = SHOP_CONTRACT_PAGES;
    expect(at(runtime({ contract: noPages }))).not.toBeNull();
    expect(at(runtime(), 'nowhere')).not.toBeNull();
    expect(at(runtime(), 'constructor')).not.toBeNull();
  });

  it('lists the skin\'s pages for the app\'s nav', () => {
    expect(skinPages(runtime())).toEqual([{ address: 'our-story', title: 'Our story' }, { address: 'visiting', title: 'Visiting' }]);
    expect(skinPages(null)).toEqual([]);
    const { pages: _pages, ...noPages } = SHOP_CONTRACT_PAGES;
    expect(skinPages(runtime({ contract: noPages }))).toEqual([]);
  });
});

describe('the page head', () => {
  function Head({ page, site }: { page: { title: string; description?: string } | null; site?: string | null }) {
    usePageHead(page, site);
    return null;
  }

  it('sets the title and description while a page is drawn, and puts back what was there', () => {
    document.title = 'Birch Row';
    const meta = document.createElement('meta');
    meta.name = 'description';
    meta.content = 'A shop';
    document.head.append(meta);
    draw(<Head page={{ title: 'Our story', description: 'How it began.' }} site="Birch Row" />);
    expect(document.title).toBe('Our story — Birch Row');
    expect(meta.content).toBe('How it began.');
    act(() => root?.render(<Head page={{ title: 'Visiting', description: 'Find us.' }} site="Birch Row" />));
    expect([document.title, meta.content]).toEqual(['Visiting — Birch Row', 'Find us.']);
    act(() => root?.unmount());
    root = null;
    expect([document.title, meta.content]).toEqual(['Birch Row', 'A shop']);
    meta.remove();
  });

  it('adds a description meta where none was and takes it away after; a page not there yet leaves the head', () => {
    document.title = 'Shop';
    draw(<Head page={null} />);
    expect(document.title).toBe('Shop');
    act(() => root?.render(<Head page={{ title: 'Menu', description: 'Today.' }} />));
    expect(document.title).toBe('Menu');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Today.');
    act(() => root?.unmount());
    root = null;
    expect(document.head.querySelector('meta[name="description"]')).toBeNull();
    expect(document.title).toBe('Shop');
    expect([pageHeadTitle('Menu', '  '), pageHeadTitle('Menu', 'Menu'), pageHeadTitle('Menu', null)]).toEqual(['Menu', 'Menu', 'Menu']);
  });
});
