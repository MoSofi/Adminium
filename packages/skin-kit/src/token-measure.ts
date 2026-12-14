// SPDX-License-Identifier: MIT
/**
 * A stylesheet's colour tokens, measured as text, for the tests an app runs over
 * its own `tokens.css` and its skins' blocks: each colour resolved through its
 * `var()`s, `color-mix()`es and `hsl()`s, flattened onto its ground, and the
 * WCAG 2 contrast ratio taken.
 *
 * Pure: the app reads its own files and decides which blocks layer over which
 * (its page's light and dark blocks, then a skin's, or a built-in look's). Only
 * the arithmetic is shared, so every app measures a colour the same way.
 */

export type Rgba = { r: number; g: number; b: number; a: number };

export const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

/** CSS comments taken out, so a commented-out declaration is not read. */
export const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The custom properties declared in one block's body. */
export function declarationsIn(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.replace(/\s+/g, ' ').trim());
  return out;
}

/**
 * The declarations of every block whose selector matches `selector` exactly,
 * at the start of a line. `:root` does not match `:root[data-theme="dark"]`.
 */
export function blocksIn(css: string, selector: string): Map<string, string>[] {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...css.matchAll(new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g'))].map((m) => declarationsIn(m[1]!));
}

/** Later layers win, as the cascade does for equally specific blocks. */
export function layered(...layers: readonly (readonly Map<string, string>[])[]): Map<string, string> {
  const table = new Map<string, string>();
  for (const layer of layers) for (const block of layer) for (const [k, v] of block) table.set(k, v);
  return table;
}

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/**
 * One colour, as sRGB with alpha. Throws on what it cannot read, so a test
 * never passes on a colour it did not measure.
 */
export function resolveColour(expr: string, tokens: ReadonlyMap<string, string>, seen: ReadonlySet<string> = new Set()): Rgba {
  const value = expr.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex !== null) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((c) => c + c).join('') : hex[1]!;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgba !== null) return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: rgba[4] === undefined ? 1 : Number(rgba[4]) };
  const hs = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(value);
  if (hs !== null) {
    const [r, g, b] = hsl(Number(hs[1]), Number(hs[2]) / 100, Number(hs[3]) / 100);
    return { r, g, b, a: hs[4] === undefined ? 1 : Number(hs[4]) };
  }
  const mix = /^color-mix\(\s*in\s+srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)\s*\)$/i.exec(value);
  if (mix !== null) {
    const a = resolveColour(mix[1]!, tokens, seen);
    const p = Number(mix[2]) / 100;
    const b = resolveColour(mix[3]!, tokens, seen);
    const alpha = a.a * p + b.a * (1 - p);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const ch = (x: number, y: number) => (x * a.a * p + y * b.a * (1 - p)) / alpha;
    return { r: ch(a.r, b.r), g: ch(a.g, b.g), b: ch(a.b, b.b), a: alpha };
  }
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(value);
  if (ref !== null) {
    const name = ref[1]!;
    if (seen.has(name)) throw new Error(`${name} refers to itself`);
    const next = tokens.get(name);
    if (next !== undefined) return resolveColour(next, tokens, new Set([...seen, name]));
    if (ref[2] !== undefined) return resolveColour(ref[2], tokens, seen);
    throw new Error(`no value for ${name}`);
  }
  throw new Error(`this test cannot resolve the colour “${value}”`);
}

/** `over` painted on `under`, which must be opaque. */
export function flattenOnto(over: Rgba, under: Rgba): Rgba {
  return { r: over.r * over.a + under.r * (1 - over.a), g: over.g * over.a + under.g * (1 - over.a), b: over.b * over.a + under.b * (1 - over.a), a: 1 };
}

function luminance({ r, g, b }: Rgba): number {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

/** The WCAG 2 contrast ratio of two opaque colours, 1 to 21. */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** A value split at its top-level commas (a font stack, a shadow list). */
export function topLevel(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let item = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(item.trim());
      item = '';
    } else item += ch;
  }
  return [...out, item.trim()];
}

/** `#rrggbb` of an opaque colour, each channel rounded and clamped. */
export const hexOf = (c: Rgba): string =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
