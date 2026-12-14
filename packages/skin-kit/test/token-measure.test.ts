// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { blocksIn, contrastRatio, declarationsIn, flattenOnto, hexOf, layered, resolveColour, topLevel, WHITE, withoutComments } from '../src/testing.js';

const CSS = withoutComments(`
:root { --bg: #ffffff; --fg: #111; --accent: hsl(210 50% 40%); --soft: color-mix(in srgb, var(--accent) 50%, transparent); }
:root[data-theme="dark"] { --bg: #101010; /* --fg: #000; */ --fg: rgb(240, 240, 240); }
:root[data-skin="sea"] { --accent: var(--sea, #006699); }
`);

describe('token measure', () => {
  it('reads a block exactly, never a longer selector', () => {
    expect(blocksIn(CSS, ':root')).toHaveLength(1);
    expect(blocksIn(CSS, ':root[data-theme="dark"]')[0]?.get('--fg')).toBe('rgb(240, 240, 240)');
    expect(declarationsIn('--a: 1 2\n  3; --b:x;')).toEqual(new Map([['--a', '1 2 3'], ['--b', 'x']]));
  });

  it('layers later blocks over earlier ones', () => {
    const dark = layered(blocksIn(CSS, ':root'), blocksIn(CSS, ':root[data-theme="dark"]'));
    expect(dark.get('--bg')).toBe('#101010');
    expect(dark.get('--accent')).toBe('hsl(210 50% 40%)');
  });

  it('resolves hex, rgb, hsl, var with a fallback and color-mix', () => {
    const tokens = layered(blocksIn(CSS, ':root'), blocksIn(CSS, ':root[data-skin="sea"]'));
    expect(hexOf(resolveColour('var(--fg)', tokens))).toBe('#111111');
    expect(hexOf(resolveColour('var(--accent)', tokens))).toBe('#006699');
    expect(hexOf(resolveColour('hsl(210 50% 40%)', tokens))).toBe('#336699');
    expect(resolveColour('rgba(0, 0, 0, 0.5)', tokens).a).toBe(0.5);
    const soft = resolveColour('var(--soft)', tokens);
    expect(soft.a).toBeCloseTo(0.5);
    expect(hexOf(flattenOnto(soft, WHITE))).toBe('#80b3cc');
    expect(resolveColour('color-mix(in srgb, transparent 50%, transparent)', tokens).a).toBe(0);
  });

  it('refuses what it cannot measure', () => {
    expect(() => resolveColour('var(--nope)', new Map())).toThrow('no value for --nope');
    expect(() => resolveColour('var(--a)', new Map([['--a', 'var(--a)']]))).toThrow('refers to itself');
    expect(() => resolveColour('oklch(0.5 0.1 200)', new Map())).toThrow('cannot resolve');
  });

  it('takes the WCAG 2 ratio', () => {
    expect(contrastRatio(WHITE, { r: 0, g: 0, b: 0, a: 1 })).toBeCloseTo(21);
    expect(contrastRatio(WHITE, WHITE)).toBe(1);
    expect(contrastRatio({ r: 0x76, g: 0x76, b: 0x76, a: 1 }, WHITE)).toBeCloseTo(4.54, 2);
  });

  it('splits at top-level commas only', () => {
    expect(topLevel('"A B", rgb(1, 2, 3), serif')).toEqual(['"A B"', 'rgb(1, 2, 3)', 'serif']);
  });
});
