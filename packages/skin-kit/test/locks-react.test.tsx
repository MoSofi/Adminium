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
import { groundOf, hostReadable, hostReadings, htmlState, moving, parseCssColor, readCssColor, whenSettled, wordsRead } from '../src/reads.js';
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

  it('can’t be pressed twice while a press is under way, and keeps its place in the tab order', () => {
    const onClick = vi.fn();
    draw(<ContractButton type="button" busy onClick={onClick}>Book and pay</ContractButton>);
    const button = el.querySelector('button')!;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.className).toBe('kit-contract');
    act(() => button.click());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('stays focusable while unavailable, says why, and sends no form', () => {
    const onClick = vi.fn();
    const sent = vi.fn((event: Event) => event.preventDefault());
    const form = document.createElement('form');
    form.addEventListener('submit', sent);
    document.body.append(form);
    try {
      el = document.createElement('div');
      form.append(el);
      root = createRoot(el);
      act(() => root!.render(<><p id="why">Add your artwork first.</p><ContractButton unavailable reasonId="why" aria-describedby="total" onClick={onClick}>Order and pay</ContractButton></>));
      const button = el.querySelector('button')!;
      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.hasAttribute('aria-busy')).toBe(false);
      expect(button.getAttribute('aria-describedby')).toBe('total why');
      button.focus();
      act(() => button.click());
      expect(onClick).not.toHaveBeenCalled();
      expect(sent).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(button);
      // Available again: pressed, and the reason is no longer its description.
      act(() => root!.render(<><p id="why">Add your artwork first.</p><ContractButton reasonId="why" onClick={onClick} type="button">Order and pay</ContractButton></>));
      expect(button.hasAttribute('aria-disabled')).toBe(false);
      expect(button.hasAttribute('aria-describedby')).toBe(false);
      act(() => button.click());
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      form.remove();
    }
  });

  it('reads `disabled` as unavailable, never as the native attribute', () => {
    draw(<ContractButton disabled reasonId="why">Order and pay</ContractButton>);
    const button = el.querySelector('button')!;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-describedby')).toBe('why');
  });

  it('draws a decorative icon before its words, hidden from screen readers and from the page check', () => {
    draw(<ContractButton icon={<svg width="12" height="12"><text>9</text></svg>}>Order and pay</ContractButton>);
    const button = el.querySelector('button')!;
    const icon = button.querySelector('.kit-contract-icon')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(button.firstElementChild).toBe(icon);
    expect(contractButtonProblems(el)).toEqual([]);
    for (const none of [null, false, undefined]) {
      act(() => root!.render(<ContractButton icon={none}>Order and pay</ContractButton>));
      expect(el.querySelector('.kit-contract-icon')).toBeNull();
    }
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

/** Let the page settle: the frames a re-check waits for, drawn. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 80)));

describe('a slot measured again', () => {
  beforeEach(measured);
  afterEach(() => {
    delete (HTMLElement.prototype as unknown as { checkVisibility?: unknown }).checkVisibility;
    delete (Element.prototype as unknown as { getAnimations?: unknown }).getAnimations;
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-drawer');
  });

  // A basket drawn in dark words on no ground of its own: it reads only on a light ground.
  const plainBasket = () => {
    const runtime = legalRuntime();
    runtime.hosts = { ...runtime.hosts, basket: () => <button style={{ color: '#232323' }}>Basket</button> };
    return runtime;
  };
  const onGround = (runtime: SkinRuntime, ground: string) => {
    draw(
      <div id="ground" style={{ backgroundColor: ground }}>
        <SkinProvider runtime={runtime} viewKey="home">
          <Footer />
        </SkinProvider>
      </div>,
    );
    return el.querySelector<HTMLElement>('#ground')!;
  };
  const slot = () => el.querySelector('[data-kit-slot="footer"]');

  it('after a theme change, only once the page settles; and comes back when it reads again', async () => {
    const ground = onGround(plainBasket(), '#ffffff');
    expect(slot()).not.toBeNull();
    act(() => {
      ground.style.backgroundColor = '#222222';
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    // Not measured mid-change.
    expect(slot()).not.toBeNull();
    await settle();
    expect(slot()).toBeNull();
    expect(el.textContent).toBe('own footer');
    act(() => {
      ground.style.backgroundColor = '#ffffff';
      document.documentElement.removeAttribute('data-theme');
    });
    await settle();
    expect(slot()).not.toBeNull();
    expect(hostReadings.shown('basket')).toBe(true);
  });

  it('never on a reading between two changes', async () => {
    const ground = onGround(plainBasket(), '#ffffff');
    act(() => {
      ground.style.backgroundColor = '#222222';
      document.documentElement.setAttribute('data-drawer', '');
    });
    act(() => {
      ground.style.backgroundColor = '#ffffff';
    });
    await settle();
    expect(slot()).not.toBeNull();
  });

  it('that fell back in an <html> state is not drawn again in it, nor while nothing changes', async () => {
    const runtime = plainBasket();
    let drawn = 0;
    const basket = runtime.hosts['basket']!;
    runtime.hosts = { ...runtime.hosts, basket: () => (drawn++, basket()) };
    onGround(runtime, '#222222');
    expect(slot()).toBeNull();
    await settle();
    expect(drawn).toBe(1);
    // A new state is tried once; going back to one already tried is not.
    act(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await settle();
    expect(drawn).toBe(2);
    act(() => document.documentElement.removeAttribute('data-theme'));
    await settle();
    expect(drawn).toBe(2);
    expect(slot()).toBeNull();
  });

  it('that fell back while its ground kept moving is measured again a few times at most', async () => {
    const runtime = plainBasket();
    let drawn = 0;
    const basket = runtime.hosts['basket']!;
    runtime.hosts = { ...runtime.hosts, basket: () => (drawn++, basket()) };
    const fading = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 300 }) }, finished: Promise.resolve() };
    (Element.prototype as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [fading];
    onGround(runtime, '#222222');
    expect(slot()).toBeNull();
    for (let i = 0; i < 4; i += 1) await settle();
    // Measured on mount, then again twice while the ground still moved: then it waits for a change.
    expect(drawn).toBe(3);
    expect(slot()).toBeNull();
  });

  it('that fell back while its ground was moving comes back once the ground settles readable', async () => {
    const fading = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 300 }) }, finished: Promise.resolve() };
    let moving = true;
    (Element.prototype as unknown as { getAnimations: () => unknown[] }).getAnimations = () => (moving ? [fading] : []);
    const ground = onGround(plainBasket(), '#222222');
    expect(slot()).toBeNull();
    moving = false;
    ground.style.backgroundColor = '#ffffff';
    await settle();
    expect(slot()).not.toBeNull();
  });

  it('that fell back under a never-ending animation waits for a change', async () => {
    const spinner = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: Infinity }) }, finished: new Promise(() => undefined) };
    (Element.prototype as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [spinner];
    const ground = onGround(plainBasket(), '#222222');
    ground.style.backgroundColor = '#ffffff';
    await settle();
    expect(slot()).toBeNull();
    act(() => document.documentElement.setAttribute('data-theme', 'light'));
    await settle();
    expect(slot()).not.toBeNull();
  });

  it('with no required host keeps one set of watchers across draws', () => {
    const runtime = legalRuntime();
    runtime.contract = { ...LEGAL_CONTRACT, slots: { ...LEGAL_CONTRACT.slots, footer: { props: {}, hosts: ['legal', 'basket'] } } };
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    const tree = (n: number) => (
      <SkinProvider runtime={runtime} viewKey="home">
        <SLOT.SkinSlot name="footer" props={{ n }} fallback={<p>own footer</p>} />
      </SkinProvider>
    );
    draw(tree(0));
    const after = observe.mock.calls.length;
    for (let n = 1; n < 4; n += 1) act(() => root!.render(tree(n)));
    expect(observe.mock.calls.length).toBe(after);
    expect(slot()).not.toBeNull();
  });
});

describe('waiting for the page to settle', () => {
  afterEach(() => {
    delete (document as unknown as { getAnimations?: unknown }).getAnimations;
  });

  it('ties a reading to the <html> attributes, in any order', () => {
    document.documentElement.setAttribute('data-b', '2');
    document.documentElement.setAttribute('data-a', '1');
    expect(htmlState(document)).toContain('data-a=1\ndata-b=2');
    document.documentElement.removeAttribute('data-a');
    document.documentElement.removeAttribute('data-b');
  });

  it('counts what will end, under an element and above it, and nothing where none is known', () => {
    const outer = document.createElement('div');
    const inner = document.createElement('span');
    outer.append(inner);
    document.body.append(outer);
    expect(moving(inner)).toEqual([]);
    expect(moving(document)).toEqual([]);
    const ends = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 200 }) } };
    const done = { playState: 'finished', effect: { getComputedTiming: () => ({ endTime: 200 }) } };
    const forever = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: Infinity }) } };
    (inner as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [done, forever];
    (outer as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [ends];
    expect(moving(inner)).toEqual([ends]);
    (document as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [ends, forever];
    expect(moving(document)).toEqual([ends]);
    outer.remove();
  });

  it('waits for what is running to end, at most a second, and can be called off', async () => {
    let end: () => void = () => undefined;
    const running = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 500 }) }, finished: new Promise<void>((resolve) => (end = resolve)) };
    let live = true;
    (document as unknown as { getAnimations: () => unknown[] }).getAnimations = () => (live ? [running] : []);
    const done = vi.fn();
    whenSettled(document, done);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(done).not.toHaveBeenCalled();
    live = false;
    end();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(done).toHaveBeenCalledTimes(1);
    const off = vi.fn();
    whenSettled(document, off)();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(off).not.toHaveBeenCalled();
  });

  it('gives up waiting on what never ends after a second', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      const stuck = { playState: 'running', effect: { getComputedTiming: () => ({ endTime: 99_999 }) }, finished: new Promise(() => undefined) };
      (document as unknown as { getAnimations: () => unknown[] }).getAnimations = () => [stuck];
      const done = vi.fn();
      whenSettled(document, done);
      await vi.advanceTimersByTimeAsync(500);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(800);
      expect(done).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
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
    expect(parseCssColor('color(srgb 1 0 0)')).toEqual([255, 0, 0, 1]);
    expect(parseCssColor('color(srgb 0 0.5 1.2 / 25%)')).toEqual([0, 127.5, 255, 0.25]);
    expect(parseCssColor('oklch(0.2 0 0)')).toBeNull();
  });

  it('reads any other colour the browser computes by painting it, and can’t tell without a canvas', () => {
    // A canvas that takes what `accept` says, paints `pixel`, as a browser's would.
    const painted = (accept: (value: string) => boolean, pixel = [26, 26, 26, 255], fail?: 'create' | 'read') => {
      let fill = '#000000';
      const context = {
        get fillStyle() {
          return fill;
        },
        set fillStyle(value: string) {
          if (value.startsWith('#') || accept(value)) fill = value;
        },
        clearRect: () => undefined,
        fillRect: () => undefined,
        getImageData: () => {
          if (fail === 'read') throw new Error('tainted');
          return { data: Uint8ClampedArray.from(pixel) };
        },
      };
      return {
        createElement: () => {
          if (fail === 'create') throw new Error('no canvas');
          return { width: 0, height: 0, getContext: () => context };
        },
      } as unknown as Document;
    };
    expect(readCssColor('oklch(0.2 0 0)', painted((v) => v.startsWith('oklch')))).toEqual([26, 26, 26, 1]);
    expect(readCssColor('lab(50 0 0 / 0.5)', painted((v) => v.startsWith('lab'), [119, 119, 119, 128]))).toEqual([119, 119, 119, 128 / 255]);
    // The plain forms never reach the canvas.
    expect(readCssColor('rgb(1, 2, 3)', painted(() => false))).toEqual([1, 2, 3, 1]);
    expect(readCssColor('nonsense(1)', painted(() => false))).toBeNull();
    expect(readCssColor('', painted(() => true))).toBeNull();
    expect(readCssColor('oklch(0.2 0 0)', painted(() => true, undefined, 'create'))).toBeNull();
    expect(readCssColor('oklch(0.2 0 0)', painted(() => true, undefined, 'read'))).toBeNull();
    // This DOM has no canvas: can't tell.
    expect(readCssColor('oklch(0.2 0 0)', document)).toBeNull();
  });

  it('can’t tell a ground with a colour it can’t read, and holds no words against the skin for it', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div data-bg="oklch(0.2 0 0)"><span id="dark" style="color:#1a1a1a">hi</span></div><span id="words" data-color="oklch(0.95 0 0)">hi</span>';
    document.body.append(page);
    // This DOM computes no oklch(); a browser gives it back as written.
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element: Element) => {
      const style = computed(element);
      const bg = element.getAttribute('data-bg');
      const color = element.getAttribute('data-color');
      return bg === null && color === null ? style : ({ ...style, backgroundColor: bg ?? style.backgroundColor, color: color ?? style.color } as CSSStyleDeclaration);
    });
    expect(groundOf(page.querySelector('#dark')!)).toBeNull();
    expect(wordsRead(page.querySelector('#dark')!)).toBe(true);
    expect(wordsRead(page.querySelector('#words')!)).toBe(true);
    page.remove();
  });

  it('judges only the words a shopper sees: never a hidden, disabled or screen-reader-only part', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div style="background-color:#ffffff"><nav id="host"><a style="color:#222222">Terms</a><button disabled style="color:#eeeeee">Later</button><span aria-disabled="true" style="color:#eeeeee">Off</span><span class="gone" style="color:#eeeeee">Hidden</span><span class="sr" style="color:#eeeeee">For readers</span></nav></div>';
    document.body.append(page);
    const host = page.querySelector('#host')!;
    (HTMLElement.prototype as unknown as { checkVisibility: (this: Element) => boolean }).checkVisibility = function (this: Element) {
      return !this.classList.contains('gone');
    };
    const rect = (w: number, h: number) => ({ left: 0, top: 0, right: w, bottom: h, width: w, height: h, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('sr') ? rect(1, 1) : rect(80, 20);
    });
    expect(wordsRead(host)).toBe(true);
    // The same pale words, shown and enabled, fail it.
    page.querySelector('.gone')!.classList.remove('gone');
    expect(wordsRead(host)).toBe(false);
    delete (HTMLElement.prototype as unknown as { checkVisibility?: unknown }).checkVisibility;
    page.remove();
  });

  it('lays see-through grounds over the first opaque one, white past the root', () => {
    const page = document.createElement('div');
    page.innerHTML = '<div style="background-color:#000000"><div style="background-color:rgba(255, 255, 255, 0.5)"><span id="w" style="color:#ffffff">hi</span></div></div><span id="bare" style="color:#595959">hi</span>';
    document.body.append(page);
    expect(groundOf(page.querySelector('#w')!)?.map(Math.round)).toEqual([128, 128, 128]);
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
