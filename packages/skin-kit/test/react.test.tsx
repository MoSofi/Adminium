// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { HOST_OFF, screenKind, SkinProvider, SkinSlot, type SkinRuntime } from '../src/react.js';
import type { SkinPackage } from '../src/validate.js';
import { FERNLIGHT } from './fixtures/fernlight.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const card = (name: string, price: string, extra: Record<string, unknown> = {}) => ({ name, to: `product:${name}`, category: 'Packs', price, isNew: false, picture: null, icon: 'backpack', stock: null, stockLabel: null, variants: null, ...extra });

function runtime(over: Partial<SkinRuntime> = {}): SkinRuntime {
  return {
    skin: JSON.parse(JSON.stringify(FERNLIGHT)) as SkinPackage,
    contract: SHOP_CONTRACT,
    base: '/apps/demo-shop/customer/_skin/1.0.0-abc/',
    language: 'en',
    screen: 'free',
    words: (slot) => ({ header: { home: ', home' }, 'home.featured': { title: 'Featured', seeAll: 'See all' }, 'product.card': { new: 'New' } } as Record<string, Record<string, string>>)[slot] ?? {},
    renderLink: ({ to, className, label, children }) => <a href={`/${to}`} className={className} aria-label={label}>{children}</a>,
    renderIcon: (name, className) => <i data-icon={name} className={className} />,
    hosts: { search: () => <input aria-label="Search" />, basket: () => <button>Basket</button>, account: () => <button>Sign in</button>, menu: () => HOST_OFF, nav: () => <nav>Cats</nav> },
    ...over,
  };
}

let root: Root | null = null;
let host: HTMLElement;
function draw(node: React.ReactNode): HTMLElement {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('the renderer', () => {
  it('draws a slot from the skin, with its classes prefixed and its hosts wrapped', () => {
    const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="header" props={{ brand: { name: 'Fernlight', logo: null, tagline: 'CUT TO ORDER' } }} fallback={<p>own</p>} /></SkinProvider>);
    const frame = el.querySelector('[data-kit-slot="header"]')!;
    expect(frame).not.toBeNull();
    expect(frame.querySelector('header.sk-header-wrap')).not.toBeNull();
    expect(frame.querySelector('a.sk-header-brand')?.getAttribute('aria-label')).toBe('Fernlight, home');
    expect(frame.querySelector('[data-kit-host="search"] input')).not.toBeNull();
    expect(frame.querySelector('[data-kit-host="menu"]')?.hasAttribute('data-kit-host-off')).toBe(true);
    expect(frame.querySelector('[data-kit-host="search"]')?.getAttribute('style')).toContain('--kit-area: search');
    // Every block above a host is marked, so the guard keeps it whole.
    expect(frame.querySelector('header')?.hasAttribute('data-kit-hostpath')).toBe(true);
    expect(frame.querySelector('.sk-header-navwrap')?.hasAttribute('data-kit-hostpath')).toBe(true);
    expect(frame.querySelector('a.sk-header-brand')?.hasAttribute('data-kit-hostpath')).toBe(false);
    expect(el.textContent).not.toContain('own');
  });

  it('draws a figure in the app\'s own face, and reuses the card for each item', () => {
    const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="home.featured" props={{ items: [card('Ridge pack', '$129.00'), card('Trail cap', '$24.00', { isNew: true })], seeAll: 'shop' }} fallback={null} /></SkinProvider>);
    const cards = el.querySelectorAll('[data-kit-slot="product.card"]');
    expect(cards).toHaveLength(2);
    expect(cards[0]?.querySelector('.kit-figure')?.textContent).toBe('$129.00');
    expect(cards[0]?.querySelector('.sk-product-card-mark')).toBeNull();
    expect(cards[1]?.querySelector('.sk-product-card-mark')?.textContent).toBe('New');
    expect(cards[0]?.textContent).toContain('from $129.00');
  });

  it('draws text as text: markup in a prop stays characters', () => {
    const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="announcement" props={{ text: '<img src=x onerror=alert(1)>', link: null }} fallback={null} /></SkinProvider>);
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it("isolates a prop's text from the words around it; a value with no letter runs left to right", () => {
    const named = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="announcement" props={{ text: 'Fernlight', link: null }} fallback={null} /></SkinProvider>);
    const word = named.querySelector('bdi');
    expect(word?.textContent).toBe('Fernlight');
    expect(word?.hasAttribute('dir')).toBe(false);
    act(() => root?.unmount());
    const phone = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="announcement" props={{ text: '+44 20 7946 0142', link: null }} fallback={null} /></SkinProvider>);
    expect(phone.querySelector('bdi')?.getAttribute('dir')).toBe('ltr');
    expect(phone.querySelector('bdi')?.textContent).toBe('+44 20 7946 0142');
  });

  it('never links a target off the allowed schemes, in any case or dress', () => {
    for (const to of ['javascript:alert(1)', 'JavaScript:alert(1)', '\x01javascript:alert(1)', 'DATA:text/html,x', '//evil.example', '/\\evil.example', 'https:evil.example', 'mailto:a@b.example%0aBcc:c']) {
      const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="announcement" props={{ text: 'Hi', link: { label: 'Go', to } }} fallback={null} /></SkinProvider>);
      expect(el.querySelector('a'), JSON.stringify(to)).toBeNull();
      act(() => root?.unmount());
      host.remove();
    }
    const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="announcement" props={{ text: 'Hi', link: { label: 'Go', to: 'https://example.com/sale' } }} fallback={null} /></SkinProvider>);
    expect(el.querySelector('a')?.getAttribute('href')).toBe('/https://example.com/sale');
  });

  it('draws a rich run’s words but not its link when the link is off the allowed shapes', () => {
    const text = [{ p: [{ text: 'Read ' }, { text: 'this', to: 'JAVASCRIPT:alert(1)' }, { text: ' and ' }, { text: 'that', to: 'HTTPS://example.com/' }, { text: ' or ' }, { text: 'ours', to: 'about' }] }];
    const el = draw(<SkinProvider runtime={runtime()} viewKey="home"><SkinSlot name="home.story" props={{ text, more: 'about', picture: null }} fallback={null} /></SkinProvider>);
    const p = el.querySelector('.sk-home-story-p')!;
    expect(p.textContent).toBe('Read this and that or ours');
    expect(Array.from(p.querySelectorAll('a'), (a) => a.textContent)).toEqual(['that', 'ours']);
  });

  it('draws the app\'s own part on a bare screen, and only the rules slots on a rules screen', () => {
    const bare = draw(<SkinProvider runtime={runtime({ screen: 'bare' })} viewKey="checkout"><SkinSlot name="header" props={{ brand: { name: 'F' } }} fallback={<p>own header</p>} /></SkinProvider>);
    expect(bare.textContent).toBe('own header');
    act(() => root?.unmount());
    const rules = draw(<SkinProvider runtime={runtime({ screen: 'rules' })} viewKey="product"><SkinSlot name="home.story" props={{}} fallback={<p>own story</p>} /><SkinSlot name="announcement" props={{ text: 'Hi', link: null }} fallback={<p>own</p>} /></SkinProvider>);
    expect(rules.textContent).toContain('own story');
    expect(rules.querySelector('[data-kit-slot="announcement"]')).not.toBeNull();
    expect(screenKind(SHOP_CONTRACT, 'checkout')).toBe('bare');
    expect(screenKind(SHOP_CONTRACT, 'product')).toBe('rules');
    expect(screenKind(SHOP_CONTRACT, 'home')).toBe('free');
  });

  it('falls back on a block outside the vocabulary, at render, and drops the view on a second', () => {
    const r = runtime();
    (r.skin.slots as Record<string, unknown>)['home.hero'] = { t: 'iframe' };
    (r.skin.slots as Record<string, unknown>)['home.story'] = { t: 'stack', tag: 'script' };
    const el = draw(
      <SkinProvider runtime={r} viewKey="home">
        <SkinSlot name="home.hero" props={{}} fallback={<p>own hero</p>} />
        <SkinSlot name="home.story" props={{}} fallback={<p>own story</p>} />
        <SkinSlot name="announcement" props={{ text: 'Hi', link: null }} fallback={<p>own announcement</p>} />
      </SkinProvider>,
    );
    expect(el.textContent).toContain('own hero');
    expect(el.textContent).toContain('own story');
    expect(el.textContent).toContain('own announcement');
  });

  it('draws the app\'s own look with no skin', () => {
    const el = draw(<SkinProvider runtime={null} viewKey="home"><SkinSlot name="header" props={{}} fallback={<p>own</p>} /></SkinProvider>);
    expect(el.textContent).toBe('own');
  });
});
