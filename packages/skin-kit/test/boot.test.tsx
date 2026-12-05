// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * AN APP'S SKIN START-UP, SHARED: it loads and applies the served skin or
 * draws the app's own look, drops a skin taken away, waits for the next
 * screen with a newer one, fails closed on a screen nobody listed, and links
 * route ids through the app's router.
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SkinSlot } from '../src/react.js';
import type { SkinPackage } from '../src/validate.js';
import { FERNLIGHT } from './fixtures/fernlight.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

const calls = vi.hoisted(() => ({ load: [] as unknown[], apply: [] as unknown[], off: 0, visible: null as null | (() => void), skinOff: false, outcome: null as unknown }));

vi.mock('../src/loader.js', async (original) => ({
  ...(await original<typeof import('../src/loader.js')>()),
  skinOff: () => calls.skinOff,
  loadSkin: (entry: unknown) => {
    calls.load.push(entry);
    return Promise.resolve(calls.outcome);
  },
  applySkin: (_loaded: unknown, options: unknown) => {
    calls.apply.push(options);
    return () => {
      calls.off += 1;
    };
  },
  onVisibleAgain: (check: () => void) => {
    calls.visible = check;
    return () => undefined;
  },
}));

const { createSkinBoot, HOST_OFF, kebabView } = await import('../src/boot.js');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CONFIG = { key: 'fernlight', version: '1.0.0', contract: '1.0', kit: '1.0', base: '/apps/demo-shop/customer/_skin/1.0.0-abc/', files: {}, data: { path: 'skin.json', integrity: 'sha256-AAAA' } };
const loaded = () => ({ loaded: { config: CONFIG, skin: JSON.parse(JSON.stringify(FERNLIGHT)) as SkinPackage, tokens: { light: {}, dark: {} }, sheet: {} as CSSStyleSheet, report: { css: [{ slot: 'header', where: '.x', reason: 'r' }], problems: [] } } });

const FREE = ['home', 'shop', 'product-list'];
const log = vi.fn();
const follow = vi.fn();
const make = (over: Partial<Parameters<typeof createSkinBoot>[1]> = {}) =>
  createSkinBoot(SHOP_CONTRACT, {
    hosts: { search: () => <input aria-label="Search" />, basket: () => <button>Basket</button>, account: () => <button>Sign in</button>, menu: () => HOST_OFF, nav: () => <nav>Cats</nav> },
    icon: (name, className) => <i data-icon={name} className={className} />,
    free: FREE,
    href: (route) => (route === 'nowhere' ? null : `/shop/${route}`),
    follow,
    log,
    ...over,
  });

let root: Root | null = null;
let el: HTMLElement;
const draw = (node: React.ReactNode) => {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(node));
  return el;
};

beforeEach(() => {
  calls.load = [];
  calls.apply = [];
  calls.off = 0;
  calls.visible = null;
  calls.skinOff = false;
  calls.outcome = loaded();
  log.mockReset();
  follow.mockReset();
});
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
});

describe('the boot', () => {
  it('loads and applies the served skin, holding headings on rules screens to the app’s faces', async () => {
    const boot = make();
    await boot.boot(CONFIG);
    expect(calls.load).toEqual([CONFIG]);
    expect(calls.apply).toEqual([{ themeAttribute: 'data-theme', contract: SHOP_CONTRACT, lockRulesHeadings: true }]);
    expect(boot.getState().skin?.config.key).toBe('fernlight');
    expect(log).toHaveBeenCalledWith("[skin] left out of the skin's CSS:", expect.any(Array));
  });

  it('draws the app’s own look with no entry, with ?skin=off, or when the loader says no', async () => {
    const boot = make({ lockRulesHeadings: false, themeAttribute: 'data-mode' });
    await boot.boot(null);
    await boot.boot(undefined);
    calls.skinOff = true;
    await boot.boot(CONFIG);
    expect(calls.load).toEqual([]);
    calls.skinOff = false;
    calls.outcome = { loaded: null, reason: 'no skin' };
    await boot.boot(CONFIG);
    expect(boot.getState().skin).toBeNull();
    expect(log).toHaveBeenCalledWith("[skin] the app's own look: no skin", undefined);
    calls.outcome = loaded();
    await boot.boot(CONFIG);
    expect(calls.apply).toEqual([{ themeAttribute: 'data-mode', contract: SHOP_CONTRACT, lockRulesHeadings: false }]);
  });

  it('drops a skin taken away at once, and waits for the next screen with a newer one', async () => {
    const boot = make();
    const seen: boolean[] = [];
    const stop = boot.subscribe(() => seen.push(boot.getState().newer));
    let next: unknown = CONFIG;
    await boot.boot(CONFIG, () => Promise.resolve(next));
    next = { ...CONFIG, base: '/apps/demo-shop/customer/_skin/1.1.0-def/' };
    calls.visible?.();
    await vi.waitFor(() => expect(boot.getState().newer).toBe(true));
    next = null;
    calls.visible?.();
    await vi.waitFor(() => expect(boot.getState().skin).toBeNull());
    expect(calls.off).toBe(1);
    stop();
    expect(seen).toContain(true);
    // Drop with nothing on is harmless.
    boot.drop();
  });

  it('fails closed: a view the contract and the app both left out is a rules screen', () => {
    const boot = make();
    expect(boot.screenOf('home')).toBe('free');
    expect(boot.screenOf('productList')).toBe('free');
    expect(boot.screenOf('checkout')).toBe('bare');
    expect(boot.screenOf('product')).toBe('rules');
    expect(boot.screenOf('earlierTimes')).toBe('rules');
    expect(boot.isRulesScreen('earlierTimes')).toBe(true);
    expect(boot.isRulesScreen('home')).toBe(false);
    expect(kebabView('giftBalance')).toBe('gift-balance');
    expect(make({ viewName: (v) => v }).screenOf('productList')).toBe('rules');
  });

  it('gives the slots below the loaded skin for this screen, and the app’s own on a rules one', async () => {
    const boot = make();
    await boot.boot(CONFIG);
    const words = () => ({ home: ', home' });
    let pages: readonly unknown[] = [{}];
    function Pages() {
      pages = boot.usePages();
      return null;
    }
    function Skin() {
      return <p data-skin={boot.useSkin()?.config.key ?? 'none'} data-newer={String(boot.useNewer())} />;
    }
    draw(
      <boot.Provider view="home" language="en" words={words}>
        <SkinSlot name="header" props={{ brand: { name: 'Fernlight', logo: null, tagline: null } }} fallback={<p>own</p>} />
        <Pages />
        <Skin />
      </boot.Provider>,
    );
    expect(el.querySelector('[data-kit-slot="header"]')).not.toBeNull();
    expect(pages).toEqual([]);
    expect(el.querySelector('[data-skin]')?.getAttribute('data-skin')).toBe('fernlight');
    act(() => root?.unmount());
    draw(
      <boot.Provider view="earlierTimes" language="en" words={words}>
        <SkinSlot name="home.story" props={{}} fallback={<p>own story</p>} />
      </boot.Provider>,
    );
    expect(el.textContent).toBe('own story');
  });

  it('reads hosts handed as a function when a screen is drawn, never when the boot is made', async () => {
    const HOSTS = { search: () => <input aria-label="Search" />, basket: () => <button>Basket</button>, account: () => <button>Sign in</button>, menu: () => HOST_OFF, nav: () => <nav>Cats</nav> };
    let read = 0;
    const boot = make({
      hosts: () => {
        read += 1;
        return HOSTS;
      },
    });
    await boot.boot(CONFIG);
    expect(read).toBe(0);
    const words = () => ({ home: ', home' });
    draw(
      <boot.Provider view="home" language="en" words={words}>
        <SkinSlot name="header" props={{ brand: { name: 'Fernlight', logo: null, tagline: null } }} fallback={<p>own</p>} />
      </boot.Provider>,
    );
    expect(read).toBeGreaterThan(0);
    const drawn = el.innerHTML;
    act(() => root?.unmount());
    const plain = make();
    await plain.boot(CONFIG);
    draw(
      <plain.Provider view="home" language="en" words={words}>
        <SkinSlot name="header" props={{ brand: { name: 'Fernlight', logo: null, tagline: null } }} fallback={<p>own</p>} />
      </plain.Provider>,
    );
    expect(el.innerHTML).toBe(drawn);
    expect(drawn).toContain('Basket');
  });

  it('takes a newer skin on the next screen, never in the middle of one', async () => {
    const onNewer = vi.fn();
    const boot = make({ onNewer });
    await boot.boot(CONFIG, () => Promise.resolve({ ...CONFIG, base: '/apps/demo-shop/customer/_skin/2.0.0-x/' }));
    const words = () => ({});
    draw(<boot.Provider view="home" language="en" words={words}><p>x</p></boot.Provider>);
    await act(async () => {
      calls.visible?.();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(boot.getState().newer).toBe(true);
    expect(onNewer).not.toHaveBeenCalled();
    act(() => root!.render(<boot.Provider view="shop" language="en" words={words}><p>x</p></boot.Provider>));
    expect(onNewer).toHaveBeenCalledTimes(1);
  });
});

describe('the default link', () => {
  it('follows a route id through the app’s router on a plain click, and leaves an address as it is', () => {
    const boot = make();
    draw(
      <div>
        {boot.renderLink({ to: 'shop', external: false, className: 'sk-a', children: 'Shop' })}
        {boot.renderLink({ to: 'https://example.com/', external: true, label: 'Out', children: 'Out' })}
        {boot.renderLink({ to: '#sk-story', external: false, children: 'Story' })}
        {boot.renderLink({ to: 'nowhere', external: false, children: 'None' })}
      </div>,
    );
    const [shop, out, anchor, none] = Array.from(el.querySelectorAll('a'));
    expect(shop?.getAttribute('href')).toBe('/shop/shop');
    expect(out?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(anchor?.getAttribute('href')).toBe('#sk-story');
    expect(none?.hasAttribute('href')).toBe(false);
    act(() => shop?.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 })));
    expect(follow).toHaveBeenCalledWith('shop');
    act(() => shop?.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0, metaKey: true })));
    act(() => none?.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 })));
    expect(follow).toHaveBeenCalledTimes(1);
  });

  it('is the app’s own when it gives one', () => {
    const renderLink = vi.fn(() => null);
    expect(make({ renderLink }).renderLink).toBe(renderLink);
  });
});
