// SPDX-License-Identifier: MIT
/**
 * WHAT NO SKIN REACHES: an unlisted screen is a rules screen, the app's faces
 * are literal and locked, and the contract button is pinned to the app's own
 * face and colours by the guard, the same declarations its stylesheet gives
 * it with no skin on.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guardCss } from '../src/css.js';
import { appFaceProblem, appFacesCss, CONTRACT_BUTTON, contractButtonCss, contractLabelProblem, lockedFace } from '../src/locks.js';
import { screenKindOf, screenListProblems } from '../src/screens.js';
import { SKIN_TOKENS, tokenValueProblem } from '../src/tokens.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

describe('the screens, failing closed', () => {
  const contract = { screens: { rules: ['checkout-pay', 'terms'], bare: ['checkout'] } };

  it('are free only when the app says so; any other unlisted view is a rules screen', () => {
    expect(screenKindOf(contract, 'checkout', ['home'])).toBe('bare');
    expect(screenKindOf(contract, 'terms', ['home'])).toBe('rules');
    expect(screenKindOf(contract, 'home', ['home'])).toBe('free');
    expect(screenKindOf(contract, 'earlier-times', ['home'])).toBe('rules');
  });

  it('fail the app’s test for a view in none, or more than one, of the lists', () => {
    expect(screenListProblems(contract, ['home', 'checkout', 'terms', 'checkout-pay'], ['home'])).toEqual([]);
    expect(screenListProblems(contract, ['home', 'checkout', 'terms', 'checkout-pay', 'earlier-times'], ['home', 'terms', 'ghost'])).toEqual([
      '"terms" is in rules and free',
      '"earlier-times" is in none of rules, bare and free',
      '"ghost" is listed free but the app has no such view',
    ]);
    expect(screenListProblems(SHOP_CONTRACT, [...SHOP_CONTRACT.screens.rules, ...SHOP_CONTRACT.screens.bare], [])).toEqual([]);
  });
});

describe('the locked faces', () => {
  it('are tokens no skin may set', () => {
    for (const kind of ['text', 'mono', 'heading'] as const) {
      const name = /var\((--[a-z-]+)/.exec(lockedFace(kind))?.[1] ?? '';
      expect((SKIN_TOKENS as readonly string[]).includes(name), name).toBe(false);
      expect(tokenValueProblem(name, "'Inter', sans-serif")).toBe('is not a token a skin may set');
    }
    expect(lockedFace('heading')).toBe('var(--app-font-heading, var(--app-font-text))');
    expect(lockedFace('mono')).toBe('var(--app-font-mono)');
  });

  it('are literal family lists, declared in one rule', () => {
    expect(appFacesCss({ text: '"Manrope", system-ui, sans-serif', mono: '"JetBrains Mono", ui-monospace, monospace' })).toBe(':root { --app-font-text: "Manrope", system-ui, sans-serif; --app-font-mono: "JetBrains Mono", ui-monospace, monospace; }');
    expect(appFacesCss({ text: 'serif', mono: 'monospace', heading: "'Fraunces', serif" }, '.app')).toContain("--app-font-heading: 'Fraunces', serif;");
    expect(appFaceProblem('var(--font-mono)')).toMatch(/never another token/);
    expect(appFaceProblem('"A"; } body { x')).toMatch(/a family is/);
    expect(appFaceProblem('')).toMatch(/list of font families/);
    expect(appFaceProblem(Array.from({ length: 13 }, () => 'serif').join(','))).toMatch(/twelve/);
    expect(() => appFacesCss({ text: 'var(--font-text)', mono: 'monospace' })).toThrow(/--app-font-text/);
    expect(() => appFacesCss({ text: 'serif', mono: 'monospace' }, ':root { } body')).toThrow(/plain selector/);
  });
});

describe('the contract button', () => {
  it('never carries the amount', () => {
    expect(contractLabelProblem('Order and pay')).toBeNull();
    expect(contractLabelProblem('Jetzt kaufen')).toBeNull();
    for (const bad of ['Order at $217.00', 'Pay 20 €', 'Book and pay £', 'Pay ٣٠', '', '  ', 7]) expect(contractLabelProblem(bad), String(bad)).not.toBeNull();
  });

  it('is drawn in the app’s face and colours, with no skin token anywhere in its rules', () => {
    const css = contractButtonCss();
    expect(css).toContain('font-family: var(--app-font-text)');
    expect(css).toContain('font-variant-caps: normal');
    expect(css).toContain('text-transform: none');
    for (const token of SKIN_TOKENS) expect(css, token).not.toContain(`var(${token})`);
    expect(css.startsWith(`.${CONTRACT_BUTTON.className}, .${CONTRACT_BUTTON.className} *`)).toBe(true);
  });

  it('never rounds or fills what is inside it, so its corners never clip its icon', () => {
    for (const important of [false, true]) {
      const inner = contractButtonCss(important).split('\n').find((line) => line.startsWith(`.${CONTRACT_BUTTON.className} * {`));
      const bang = important ? ' !important' : '';
      expect(inner).toBe(`.${CONTRACT_BUTTON.className} * { border-radius: 0${bang}; background-color: transparent${bang}; }`);
    }
  });

  it('is pinned by the skin guard, last, with the same declarations its stylesheet gives it', () => {
    const guard = guardCss();
    expect(guard.endsWith(contractButtonCss(true))).toBe(true);
    for (const line of contractButtonCss(true).split('\n')) expect(line.match(/;/g)?.length).toBe(line.match(/!important;/g)?.length);
    const file = readFileSync(new URL('../src/contract.css', import.meta.url), 'utf8');
    expect(file.replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe(contractButtonCss(false));
  });

  it("goes under an app's own selector for a built-in look, every rule of it, and refuses anything but a selector", () => {
    const scoped = contractButtonCss(true, ':root[data-skin]');
    const sel = `.${CONTRACT_BUTTON.className}`;
    expect(scoped).toBe(contractButtonCss(true).split(sel).join(`:root[data-skin] ${sel}`));
    for (const line of scoped.split('\n')) expect(line.split('{')[0]!.split(',').every((part) => part.trim().startsWith(':root[data-skin] '))).toBe(true);
    expect(() => contractButtonCss(true, 'a{}')).toThrow(/no selector/);
    expect(contractButtonCss(false, '  ')).toBe(contractButtonCss(false));
  });
});
