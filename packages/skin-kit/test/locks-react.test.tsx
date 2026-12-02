// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * THE LOCKED PARTS, DRAWN: the contract button, the slot point every app
 * makes, and the hosts a skin can't make unreadable (the app's own band
 * draws whenever a skin's legal host would not read). The page checks an
 * app's CI runs (no slot on a rules screen, the contract button outside every
 * slot and never carrying the amount, no token value inline) find what they
 * should.
 */
import { act, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SkinContract } from '../src/contract.js';
import { groundOf, hostReadable, hostReadings, parseCssColor, wordsRead } from '../src/reads.js';
import { ContractButton, makeSlot, SkinProvider, useHostShown, type SkinRuntime } from '../src/react.js';
import { contractButtonProblems, contractConformance, inlineTokenProblems, rulesScreenProblems } from '../src/conformance.js';
import type { SkinPackage } from '../src/validate.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let el: HTMLElement;
const draw = (node: React.ReactNode) => {
  el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  act(() => root!.render(node));
  return el;
};
afterEach(() => {
  act(() => root?.unmount());
  el?.remove();
  document.head.querySelectorAll('style[data-test]').forEach((s) => s.remove());
  vi.restoreAllMocks();
});

describe('the contract button', () => {
  it('carries the class and the mark, the app’s own classes, and never a skin class', () => {
    const onClick = vi.fn();
    draw(<ContractButton className="sh-button sk-footer-cta kit-contract" onClick={onClick} id="pay" aria-describedby="total" form="f" name="n" value="v">Order and pay</ContractButton>);
    const button = el.querySelector('button')!;
    expect(button.className).toBe('kit-contract sh-button');
    expect(button.hasAttribute('data-kit-contract')).toBe(true);
    expect(button.getAttribute('type')).toBe('submit');
    expect(button.getAttribute('aria-describedby')).toBe('total');
    expect(button.hasAttribute('style')).toBe(false);
    act(() => button.click());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(contractButtonProblems(el)).toEqual([]);
  });

  it('can’t be pressed twice while a press is under way', () => {
    draw(<ContractButton type="button" busy>Book and pay</ContractButton>);
    const button = el.querySelector('button')!;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.className).toBe('kit-contract');
  });

  it('is found by the page check when inside a slot, carrying a skin class, or the amount', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div data-slot="footer"><button class="kit-contract" data-kit-contract>Order and pay</button></div><button class="kit-contract sk-x-y" data-kit-contract>Pay $20.00</button><button data-kit-contract>Pay</button>';
    expect(contractButtonProblems(page)).toEqual([
      '"Order and pay": a contract button is drawn inside a slot',
      '"Pay $20.00": a contract button carries a skin class',
      '"Pay $20.00": a contract button never carries the amount: show the total above the button',
      '"Pay": a contract button carries both the class and the mark',
    ]);
  });
});

describe('the page checks', () => {
  it('find a slot on a rules screen', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div data-slot="header"></div><main><div data-kit-rules-main><div data-slot="home.story"></div><div data-kit-slot="footer"></div></div></main>';
    expect(rulesScreenProblems(page)).toEqual(['a rules screen carries the slot "home.story"', 'a rules screen carries the slot "footer"']);
  });

  it('find a kit token declared inline, and leave the app’s own names alone', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div style="--mono: monospace; --app-font-mono: var(--font-mono)"></div><div style="--accent:#ff0000"></div><div style="--kit-area: search; color: red"></div>';
    expect(inlineTokenProblems(page)).toEqual(['<div> declares --app-font-mono inline', '<div> declares --accent inline']);
  });

  it('hold an app’s contract to its own code, and every view to one list', () => {
    const app = {
      slots: Object.keys(SHOP_CONTRACT.slots),
      hosts: Object.keys(SHOP_CONTRACT.hosts),
      slotHosts: Object.fromEntries(Object.entries(SHOP_CONTRACT.slots).map(([id, s]) => [id, s.hosts ?? []])),
      rulesSlots: SHOP_CONTRACT.rulesSlots,
      routes: SHOP_CONTRACT.routes,
      icons: SHOP_CONTRACT.icons ?? [],
      words: Object.fromEntries(Object.entries(SHOP_CONTRACT.slots).map(([id, s]) => [id, s.words ?? []])),
      views: ['home', ...SHOP_CONTRACT.screens.rules, ...SHOP_CONTRACT.screens.bare],
      free: ['home'],
    };
    expect(contractConformance(SHOP_CONTRACT, app)).toEqual([]);
    const off = contractConformance(SHOP_CONTRACT, { ...app, slots: ['header'], hosts: ['search'], slotHosts: {}, rulesSlots: [], routes: ['home'], icons: ['dragon'], words: {}, views: [...app.views, 'earlier-times'] });
    expect(off.some((p) => p.startsWith('slots: '))).toBe(true);
    expect(off.some((p) => p.startsWith('hosts: '))).toBe(true);
    expect(off.some((p) => p.startsWith('slots.header.hosts'))).toBe(true);
    expect(off.some((p) => p.startsWith('rulesSlots'))).toBe(true);
    expect(off.some((p) => p.startsWith('routes'))).toBe(true);
    expect(off).toContain('icons: "dragon" is drawn by the app but not in the contract');
    expect(off.some((p) => p.startsWith('slots.header.words'))).toBe(true);
    expect(off).toContain('screens: "earlier-times" is in none of rules, bare and free');
    expect(contractConformance({ ...SHOP_CONTRACT, app: 'Bad Key' } as SkinContract, {})[0]).toMatch(/^contract app/);
  });
});

describe('makeSlot', () => {
  type Props = { header: { title: string; t: { home: string } } };
  const Own: ComponentType<Props['header']> = ({ title, t }) => <p>{`${title}${t.home}`}</p>;
  const Slot = makeSlot<Props, (key: string) => string>({ className: 'app-slot', words: { header: (t) => ({ home: t('home') }) }, useT: () => (key) => `:${key}`, useDrawing: () => Own });

  it('wraps the app’s drawing in its own wrapper, with the slot’s words', () => {
    draw(<Slot id="header" props={{ title: 'Birch' }} />);
    const wrapper = el.querySelector('.app-slot')!;
    expect(wrapper.getAttribute('data-slot')).toBe('header');
    expect(wrapper.textContent).toBe('Birch:home');
  });
});

// ── the hosts, measured ─────────────────────────────────────────────────────

const LEGAL_CONTRACT: SkinContract = {
  ...SHOP_CONTRACT,
  hosts: { ...SHOP_CONTRACT.hosts, legal: {} },
  slots: { ...SHOP_CONTRACT.slots, footer: { props: {}, hosts: ['legal', 'basket'], requiredHosts: [['basket']] } },
};
const SKIN = { kit: '1.0', of: { app: 'demo-shop', contract: '1.0' }, tokens: { light: {}, dark: {} }, slots: { footer: { t: 'stack', cls: 'wrap', c: [{ t: 'host', name: 'legal' }, { t: 'host', name: 'basket' }] } } } as unknown as SkinPackage;

function legalRuntime(): SkinRuntime {
  return {
    skin: SKIN,
    contract: LEGAL_CONTRACT,
    base: '/apps/demo-shop/customer/_skin/1.0.0-abc/',
    language: 'en',
    screen: 'free',
    words: () => ({}),
    renderLink: ({ to, children }) => <a href={to}>{children}</a>,
    renderIcon: () => null,
    hosts: { legal: () => <nav style={{ color: '#222222' }}>Terms</nav>, basket: () => <button style={{ color: '#ffffff', backgroundColor: '#0b5cad' }}>Basket</button> },
  };
}

function Band() {
  return useHostShown('legal') ? null : <nav data-kit-band="">Terms (the app’s band)</nav>;
}

function measured(): void {
  // happy-dom draws nothing: every element is drawn, 200 × 40, at the top left, and nothing covers it.
  (HTMLElement.prototype as unknown as { checkVisibility: () => boolean }).checkVisibility = () => true;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 200, bottom: 40, width: 200, height: 40, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  vi.spyOn(document, 'elementFromPoint').mockReturnValue(null);
}

describe('a placed host', () => {
  beforeEach(measured);
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as { checkVisibility?: unknown }).checkVisibility;
  });

  it('that reads lets the app’s band step aside', () => {
    draw(
      <div style={{ backgroundColor: '#ffffff' }}>
        <SkinProvider runtime={legalRuntime()} viewKey="home">
          <Footer />
        </SkinProvider>
        <Band />
      </div>,
    );
    expect(el.querySelector('[data-kit-slot="footer"]')).not.toBeNull();
    expect(el.querySelector('[data-kit-band]')).toBeNull();
    expect(hostReadings.shown('legal')).toBe(true);
  });

  it('drawn words-on-their-own-colour leaves the band in place, and a required one drops the slot', () => {
    draw(
      <div style={{ backgroundColor: '#222222' }}>
        <SkinProvider runtime={legalRuntime()} viewKey="home">
          <Footer />
        </SkinProvider>
        <Band />
      </div>,
    );
    // The legal host can't be read: the app's band draws.
    expect(el.querySelector('[data-kit-band]')).not.toBeNull();
    const runtime = legalRuntime();
    runtime.hosts = { ...runtime.hosts, basket: () => <button style={{ color: '#232323' }}>Basket</button> };
    act(() => root?.unmount());
    draw(<div style={{ backgroundColor: '#222222' }}><SkinProvider runtime={runtime} viewKey="shop"><Footer /></SkinProvider></div>);
    expect(el.querySelector('[data-kit-slot="footer"]')).toBeNull();
    expect(el.textContent).toBe('own footer');
  });

  it('in a frame drawn as display: contents is the app’s own drawing', () => {
    const style = document.createElement('style');
    style.dataset['test'] = '';
    style.textContent = '[data-kit-slot] { display: contents; }';
    document.head.append(style);
    draw(<SkinProvider runtime={legalRuntime()} viewKey="home"><Footer /></SkinProvider>);
    expect(el.textContent).toBe('own footer');
  });
});

function Footer() {
  const { SkinSlot } = SLOT;
  return <SkinSlot name="footer" props={{}} fallback={<p>own footer</p>} />;
}
const SLOT = await import('../src/react.js');

describe('reading a host', () => {
  it('reads computed colours in each form', () => {
    expect(parseCssColor('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
    expect(parseCssColor('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3, 0.5]);
    expect(parseCssColor('rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]);
    expect(parseCssColor('#abc')).toEqual([170, 187, 204, 1]);
    expect(parseCssColor('transparent')).toEqual([0, 0, 0, 0]);
    expect(parseCssColor('color(srgb 1 0 0)')).toBeNull();
  });

  it('lays see-through grounds over the first opaque one, white past the root', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div style="background-color:#000000"><div style="background-color:rgba(255, 255, 255, 0.5)"><span id="w" style="color:#ffffff">hi</span></div></div><span id="bare" style="color:#595959">hi</span>';
    document.body.append(page);
    expect(groundOf(page.querySelector('#w')!).map(Math.round)).toEqual([128, 128, 128]);
    expect(groundOf(page.querySelector('#bare')!)).toEqual([255, 255, 255]);
    expect(wordsRead(page.querySelector('#w')!)).toBe(false);
    expect(wordsRead(page.querySelector('#bare')!)).toBe(true);
    page.remove();
  });

  it('counts a host the app draws as off, and refuses one hidden, half see-through, small, outside or covered', () => {
    measured();
    const frame = { left: 0, top: 0, right: 200, bottom: 40 } as DOMRect;
    const host = document.createElement('span');
    document.body.append(host);
    host.textContent = 'x';
    expect(hostReadable(host, frame)).toBe(true);
    host.setAttribute('data-kit-host-off', '');
    (HTMLElement.prototype as unknown as { checkVisibility: () => boolean }).checkVisibility = () => false;
    expect(hostReadable(host, frame)).toBe(true);
    host.removeAttribute('data-kit-host-off');
    expect(hostReadable(host, frame)).toBe(false);
    (HTMLElement.prototype as unknown as { checkVisibility: () => boolean }).checkVisibility = () => true;
    host.style.opacity = '0.3';
    expect(hostReadable(host, frame)).toBe(false);
    host.style.opacity = '1';
    expect(hostReadable(host, { left: 0, top: 0, right: 100, bottom: 40 } as DOMRect)).toBe(false);
    const cover = document.createElement('div');
    vi.spyOn(document, 'elementFromPoint').mockReturnValue(cover);
    expect(hostReadable(host, frame)).toBe(false);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    expect(hostReadable(host, frame)).toBe(false);
    host.remove();
    delete (HTMLElement.prototype as unknown as { checkVisibility?: unknown }).checkVisibility;
  });

  it('keeps each reading until it is forgotten, and tells whoever listens', () => {
    const a = document.createElement('i');
    document.body.append(a);
    const heard = vi.fn();
    const stop = hostReadings.subscribe(heard);
    const before = hostReadings.version();
    hostReadings.set(a, { name: 'basket', reads: true });
    hostReadings.set(a, { name: 'basket', reads: true });
    expect(hostReadings.version()).toBe(before + 1);
    expect(hostReadings.shown('basket')).toBe(true);
    hostReadings.set(a, null);
    hostReadings.set(a, null);
    expect(hostReadings.shown('basket')).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    a.remove();
  });
});
