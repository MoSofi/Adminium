// SPDX-License-Identifier: MIT
/**
 * A SKIN'S CSS, HELD TO ITS SLOTS BY THE BROWSER'S OWN PARSER.
 *
 * The skin's text is parsed by the browser (`CSSStyleSheet.replaceSync`, which
 * drops `@import`), then REBUILT: nothing the parser produced is copied as
 * text. Each rule is kept only when every selector is the skin's own classes
 * (joined by a space or `>`, with a short list of pseudos), and each
 * declaration only when its property is on the list and its value reads,
 * token by token, as numbers, lengths, listed keywords, listed functions and
 * `var()` of listed tokens. The result is built through CSSOM (`insertRule`,
 * `setProperty`) into `@layer skin`, under `@layer kit-guard`, whose
 * `!important` rules keep every slot contained, every host whole, the focus
 * ring and the app's figure faces.
 *
 * Every rule or declaration left out is reported with its reason, so an author
 * (and Studio's preview) can see why.
 *
 * Browser only: it needs `CSSStyleSheet`, `CSS.supports` and a document.
 */
import { contractButtonCss } from './locks.js';
import { APP_TOKENS, COLOR_TOKENS, DERIVED_TOKENS, FACE_TOKENS, RADIUS_TOKENS, SHADOW_TOKENS } from './tokens.js';

export interface Dropped {
  slot: string;
  /** The selector, or the at-rule, it was in. */
  where: string;
  /** The property, for a declaration. */
  property?: string;
  reason: string;
}

export interface KeptRule {
  /** `@media`/`@container` around it, rebuilt from its parts. */
  condition: { kind: 'media' | 'container'; text: string } | null;
  /** The rewritten selector list. */
  selector: string;
  declarations: [string, string][];
}

export interface FilterContext {
  /** The app's container name (the contract's). */
  container: string;
  /** Extra tokens the app derives (its contract's `derived`), usable as colours. */
  appColors?: readonly string[];
}

/** The class prefix for a slot's own classes: `sk-<slot with dots as dashes>-`. */
export function classPrefix(slot: string): string {
  return `sk-${slot.replace(/\./g, '-')}-`;
}

// ── selectors ────────────────────────────────────────────────────────────────

const CLASS = '\\.[a-z][a-z0-9-]{0,31}';
const NTH = '(?:odd|even|[+-]?\\d{0,3}n(?:\\s*[+-]\\s*\\d{1,3})?|[+-]?\\d{1,3})';
const PSEUDO = `(?::(?:hover|active|focus-visible|focus-within|first-child|last-child|only-child|empty)|:(?:nth-child|nth-of-type)\\(\\s*${NTH}\\s*\\))`;
const COMPOUND = `(?:${CLASS})+${PSEUDO}*`;
const SELECTOR_RE = new RegExp(`^${COMPOUND}(?:\\s*>\\s*${COMPOUND}|\\s+${COMPOUND})*(?:::(?:before|after))?$`);
const HOVERISH_RE = /:(hover|active|focus-visible|focus-within)/;

/** The skin's selector, rewritten into its slot; null when it reaches outside. */
export function rewriteSelector(slot: string, selector: string): string | null {
  const s = selector.trim();
  if (!SELECTOR_RE.test(s)) return null;
  const prefix = classPrefix(slot);
  return `[data-kit-slot="${slot}"] ${s.replace(/\.([a-z][a-z0-9-]{0,31})/g, (_m, name: string) => `.${prefix}${name}`)}`;
}

/** Split a selector list on its top-level commas (only `nth-*()` holds parentheses). */
function splitSelectors(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) {
      out.push(current);
      current = '';
    } else current += ch;
  }
  out.push(current);
  return out;
}

/** Why a selector the kit doesn't keep is left out, in words that say what to write instead. */
export function selectorHint(selector: string): string {
  if (/:visited\b/.test(selector)) return ':visited is never kept: it would tell which pages a shopper has seen';
  if (/:(lang|dir)\(/.test(selector)) return ':lang() and :dir() are not kept: write logical properties (margin-inline-start…), which follow the page\'s direction by themselves';
  return 'a selector reaches outside the skin\'s own classes';
}

/** Properties a maker reaches for that the kit never keeps, with why. */
const PROPERTY_HINTS: Readonly<Record<string, string>> = {
  'clip-path': 'clip-path is not kept: it could hide the shop\'s own parts (round corners with border-radius tokens)',
  mask: 'a mask is not kept: it could hide the shop\'s own parts',
  'mask-image': 'a mask is not kept: it could hide the shop\'s own parts',
};

// ── conditions ───────────────────────────────────────────────────────────────

/** A width a condition may ask: whole pixels, or `rem`/`em` (read at 16px each, as the kit writes it back). */
const WIDTH = '\\d{1,4}px|\\d{1,3}(?:\\.\\d{1,3})?r?em';
const FEATURE = `\\((?:(?:min|max)-width:\\s*(?:${WIDTH})|prefers-reduced-motion:\\s*(?:reduce|no-preference))\\)`;
const CONDITION_RE = new RegExp(`^${FEATURE}(?:\\s+and\\s+${FEATURE})*$`);
const WIDTH_FEATURE = `\\((?:min|max)-width:\\s*(?:${WIDTH})\\)`;
const WIDTH_CONDITION_RE = new RegExp(`^${WIDTH_FEATURE}(?:\\s+and\\s+${WIDTH_FEATURE})*$`);

/** A condition with every `rem`/`em` width written in pixels, at 16px each: the sheet the kit builds speaks pixels only. */
export function conditionInPixels(text: string): string {
  return text.replace(/(\d{1,3}(?:\.\d{1,3})?)r?em\b/g, (_m, n: string) => `${String(Math.round(Number(n) * 16 * 1000) / 1000)}px`);
}

// ── properties and values ────────────────────────────────────────────────────

type Category = 'color' | 'length' | 'radius' | 'shadow' | 'face' | 'textSize' | 'weight' | 'motion' | 'grid' | 'plain' | 'content' | 'transform' | 'pattern' | 'opacity';

/** Every property a skin may set, longhand or shorthand, and what its value may hold. */
const PROPERTIES: Readonly<Record<string, Category>> = {
  display: 'plain',
  position: 'plain',
  'inset-block-start': 'length',
  'inset-block-end': 'length',
  'inset-inline-start': 'length',
  'inset-inline-end': 'length',
  inset: 'length',
  'inset-block': 'length',
  'inset-inline': 'length',
  'z-index': 'plain',
  'box-sizing': 'plain',
  width: 'length',
  height: 'length',
  'min-width': 'length',
  'min-height': 'length',
  'max-width': 'length',
  'max-height': 'length',
  'inline-size': 'length',
  'block-size': 'length',
  'min-inline-size': 'length',
  'min-block-size': 'length',
  'max-inline-size': 'length',
  'max-block-size': 'length',
  'aspect-ratio': 'plain',
  margin: 'length',
  'margin-block': 'length',
  'margin-inline': 'length',
  'margin-block-start': 'length',
  'margin-block-end': 'length',
  'margin-inline-start': 'length',
  'margin-inline-end': 'length',
  padding: 'length',
  'padding-block': 'length',
  'padding-inline': 'length',
  'padding-block-start': 'length',
  'padding-block-end': 'length',
  'padding-inline-start': 'length',
  'padding-inline-end': 'length',
  gap: 'length',
  'row-gap': 'length',
  'column-gap': 'length',
  border: 'color',
  'border-width': 'length',
  'border-style': 'plain',
  'border-color': 'color',
  'border-block': 'color',
  'border-inline': 'color',
  'border-block-start': 'color',
  'border-block-end': 'color',
  'border-inline-start': 'color',
  'border-inline-end': 'color',
  'border-block-width': 'length',
  'border-inline-width': 'length',
  'border-block-style': 'plain',
  'border-inline-style': 'plain',
  'border-block-color': 'color',
  'border-inline-color': 'color',
  'border-block-start-width': 'length',
  'border-block-end-width': 'length',
  'border-inline-start-width': 'length',
  'border-inline-end-width': 'length',
  'border-block-start-style': 'plain',
  'border-block-end-style': 'plain',
  'border-inline-start-style': 'plain',
  'border-inline-end-style': 'plain',
  'border-block-start-color': 'color',
  'border-block-end-color': 'color',
  'border-inline-start-color': 'color',
  'border-inline-end-color': 'color',
  'border-radius': 'radius',
  'border-start-start-radius': 'radius',
  'border-start-end-radius': 'radius',
  'border-end-start-radius': 'radius',
  'border-end-end-radius': 'radius',
  outline: 'color',
  'outline-width': 'length',
  'outline-style': 'plain',
  'outline-color': 'color',
  'outline-offset': 'length',
  'scroll-margin-block': 'length',
  'scroll-margin-block-start': 'length',
  'scroll-margin-block-end': 'length',
  'scroll-margin-inline': 'length',
  'scroll-margin-inline-start': 'length',
  'scroll-margin-inline-end': 'length',
  color: 'color',
  background: 'color',
  'background-color': 'color',
  'background-image': 'pattern',
  opacity: 'opacity',
  'background-size': 'length',
  'background-position': 'length',
  'background-repeat': 'plain',
  'background-clip': 'plain',
  'font-family': 'face',
  'font-size': 'textSize',
  'font-weight': 'weight',
  'font-style': 'plain',
  'font-variant-numeric': 'plain',
  'line-height': 'length',
  'letter-spacing': 'length',
  'word-spacing': 'length',
  'text-transform': 'plain',
  'text-decoration': 'color',
  'text-decoration-line': 'plain',
  'text-decoration-style': 'plain',
  'text-decoration-color': 'color',
  'text-decoration-thickness': 'length',
  'text-underline-offset': 'length',
  'text-align': 'plain',
  'text-wrap': 'plain',
  'text-wrap-mode': 'plain',
  'text-wrap-style': 'plain',
  'white-space': 'plain',
  'white-space-collapse': 'plain',
  hyphens: 'plain',
  'vertical-align': 'length',
  'overflow-wrap': 'plain',
  'word-break': 'plain',
  'text-overflow': 'plain',
  'text-shadow': 'shadow',
  'box-shadow': 'shadow',
  flex: 'length',
  'flex-flow': 'plain',
  'flex-direction': 'plain',
  'flex-wrap': 'plain',
  'flex-grow': 'plain',
  'flex-shrink': 'plain',
  'flex-basis': 'length',
  order: 'plain',
  'align-items': 'plain',
  'align-self': 'plain',
  'align-content': 'plain',
  'justify-content': 'plain',
  'justify-items': 'plain',
  'justify-self': 'plain',
  'place-items': 'plain',
  'place-content': 'plain',
  'place-self': 'plain',
  'grid-template-columns': 'length',
  'grid-template-rows': 'length',
  'grid-template-areas': 'grid',
  'grid-auto-flow': 'plain',
  'grid-auto-columns': 'length',
  'grid-auto-rows': 'length',
  'grid-area': 'grid',
  'grid-row': 'grid',
  'grid-column': 'grid',
  'grid-row-start': 'grid',
  'grid-row-end': 'grid',
  'grid-column-start': 'grid',
  'grid-column-end': 'grid',
  overflow: 'plain',
  'overflow-x': 'plain',
  'overflow-y': 'plain',
  'object-fit': 'plain',
  'object-position': 'length',
  transform: 'transform',
  translate: 'length',
  scale: 'plain',
  rotate: 'plain',
  'transform-origin': 'length',
  transition: 'motion',
  'transition-property': 'motion',
  'transition-duration': 'motion',
  'transition-timing-function': 'motion',
  'transition-delay': 'motion',
  'transition-behavior': 'motion',
  'list-style-type': 'plain',
  'list-style': 'plain',
  cursor: 'plain',
  content: 'content',
};

/** Shorthands, biggest first: each is read whole so a `var()` inside it survives. */
const SHORTHANDS = [
  'border',
  'margin',
  'padding',
  'inset',
  'border-width',
  'border-style',
  'border-color',
  'border-radius',
  'border-block',
  'border-inline',
  'border-block-start',
  'border-block-end',
  'border-inline-start',
  'border-inline-end',
  'border-block-width',
  'border-inline-width',
  'border-block-style',
  'border-inline-style',
  'border-block-color',
  'border-inline-color',
  'margin-block',
  'margin-inline',
  'padding-block',
  'padding-inline',
  'inset-block',
  'inset-inline',
  'gap',
  'outline',
  'background',
  'text-decoration',
  'flex',
  'flex-flow',
  'place-items',
  'place-content',
  'place-self',
  'grid-area',
  'grid-row',
  'grid-column',
  'overflow',
  'transition',
  'list-style',
  'white-space',
  'text-wrap',
] as const;

/** Shorthands whose four values run top, right, bottom, left: right and left must agree (logical only, CD9). */
const SIDED = new Set(['margin', 'padding', 'inset', 'border-width', 'border-style', 'border-color']);

/** Keywords a value may hold. No colour names, no physical sides. */
const KEYWORDS = new Set(
  (
    'auto none normal inherit initial unset revert solid dashed dotted double groove ridge inset outset hidden visible clip scroll ' +
    'center start end self-start self-end flex-start flex-end space-between space-around space-evenly stretch baseline first last safe unsafe ' +
    'row column row-reverse column-reverse wrap nowrap wrap-reverse dense ' +
    'block inline inline-block flex inline-flex grid inline-grid contents flow-root list-item ' +
    'static relative absolute sticky border-box content-box padding-box ' +
    'ease ease-in ease-out ease-in-out linear step-start step-end jump-start jump-end jump-none jump-both allow-discrete ' +
    'uppercase lowercase capitalize underline overline line-through from-font wavy ' +
    'italic oblique bold bolder lighter tabular-nums proportional-nums lining-nums oldstyle-nums slashed-zero ' +
    'cover contain fill scale-down no-repeat repeat repeat-x repeat-y round space ' +
    'balance pretty stable break-word break-all keep-all anywhere ellipsis pre pre-line pre-wrap break-spaces collapse preserve preserve-breaks manual ' +
    'top bottom middle text-top text-bottom sub super ' +
    'currentcolor transparent min-content max-content fit-content span ' +
    'disc decimal square circle pointer default justify all'
  ).split(' '),
);
/** Keywords no skin may write, though a property elsewhere may know them. */
const FORBIDDEN_VALUES: Readonly<Record<string, ReadonlySet<string>>> = {
  position: new Set(['fixed']),
  'text-align': new Set(['left', 'right']),
};

const FUNCTIONS = new Set(['var', 'calc', 'min', 'max', 'clamp', 'minmax', 'repeat', 'fit-content', 'cubic-bezier', 'steps', 'translate', 'translatex', 'translatey', 'scale', 'rotate']);
const NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(px|%|em|rem|ch|ex|lh|vw|vh|svh|lvh|dvh|vmin|vmax|cqi|cqb|cqw|cqh|fr|deg|turn|rad|s|ms)?$/i;
const IDENT_RE = /^-?[a-zA-Z][a-zA-Z0-9-]*$/;
const AREA_IDENT_RE = /^[a-z][a-z0-9-]{0,23}$/;
const AREAS_STRING_RE = /^"(?:[a-z][a-z0-9-]{0,23}|\.)(?: (?:[a-z][a-z0-9-]{0,23}|\.))*"$/;

const COLOR_VARS = new Set<string>([...COLOR_TOKENS, ...DERIVED_TOKENS, '--scrim-photo', '--scrim-fg']);
const VARS_BY_CATEGORY: Readonly<Record<string, ReadonlySet<string>>> = {
  radius: new Set(RADIUS_TOKENS),
  shadow: new Set(SHADOW_TOKENS),
  face: new Set(FACE_TOKENS),
  textSize: new Set(APP_TOKENS.filter((t) => t.startsWith('--text-'))),
  weight: new Set(APP_TOKENS.filter((t) => t.startsWith('--weight-'))),
};

/** The value's tokens: a crude CSS tokenizer, enough to refuse what isn't listed. */
function tokens(value: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < value.length) {
    const ch = value[i] ?? '';
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('(),/'.includes(ch)) {
      out.push(ch);
      i++;
      continue;
    }
    if (ch === '"') {
      const end = value.indexOf('"', i + 1);
      if (end < 0) return null;
      out.push(value.slice(i, end + 1));
      i = end + 1;
      continue;
    }
    const m = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?[a-zA-Z%]*|^-{0,2}[a-zA-Z][a-zA-Z0-9-]*|^[+*-]/.exec(value.slice(i));
    if (m === null) return null; // a `#`, a `\`, a `!`, a `;`, an `@`, a `'`…
    out.push(m[0]);
    i += m[0].length;
  }
  return out;
}

/** The longest a length may be (kit 1.2): a skin's box can't grow past what any screen shows. */
export const LENGTH_CAPS = { px: 4000, em: 250, rem: 250, ch: 500, ex: 500, lh: 250, vw: 400, vh: 400, svh: 400, lvh: 400, dvh: 400, vmin: 400, vmax: 400, cqi: 400, cqb: 400, cqw: 400, cqh: 400 } as const;
/** The most a `repeat()` may repeat (kit 1.2). */
export const REPEAT_CAP = 24;
/** The most layers and colour stops a pattern may have (kit 1.2). */
export const PATTERN_CAPS = { layers: 4, stops: 12 } as const;
/** The least opacity a skin may give a box (kit 1.2): a pattern softened, never a host hidden. */
export const OPACITY_MIN = 0.6;

const GRADIENTS = new Set(['linear-gradient', 'radial-gradient', 'repeating-linear-gradient', 'repeating-radial-gradient']);
const GRADIENT_WORDS = new Set(['to', 'top', 'bottom', 'left', 'right', 'center', 'at', 'circle', 'ellipse', 'closest-side', 'closest-corner', 'farthest-side', 'farthest-corner', 'transparent']);

/** Why a lengths or repeats run past their caps, or null. */
function capProblem(list: readonly string[]): string | null {
  for (let i = 0; i < list.length; i++) {
    const tok = list[i] ?? '';
    if (tok.toLowerCase() === 'repeat' && list[i + 1] === '(') {
      const count = list[i + 2] ?? '';
      if (/^\d+$/.test(count) && Number(count) > REPEAT_CAP) return `repeat() repeats at most ${String(REPEAT_CAP)} times`;
    }
    const m = /^[+-]?((?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([a-z]+)$/i.exec(tok);
    if (m === null) continue;
    const cap = (LENGTH_CAPS as Readonly<Record<string, number>>)[(m[2] ?? '').toLowerCase()];
    if (cap !== undefined && Math.abs(Number(m[1])) > cap) return `a length is at most ${String(cap)}${(m[2] ?? '').toLowerCase()}`;
  }
  return null;
}

/** A colour inside a pattern: a colour token, transparent, or `color-mix()` of those. */
function patternColorEnd(list: readonly string[], i: number, context: FilterContext): number | string {
  const tok = (list[i] ?? '').toLowerCase();
  const isToken = (name: string) => COLOR_VARS.has(name) || (context.appColors ?? []).includes(name);
  if (tok === 'transparent') return i + 1;
  if (tok === 'var' && list[i + 1] === '(') {
    if (list[i + 3] !== ')') return 'var() takes one token and no fallback';
    if (!isToken(list[i + 2] ?? '')) return `var(${list[i + 2] ?? ''}) is not a colour token`;
    return i + 4;
  }
  if (tok === 'color-mix' && list[i + 1] === '(') {
    if ((list[i + 2] ?? '').toLowerCase() !== 'in' || !['srgb', 'oklab', 'oklch'].includes((list[i + 3] ?? '').toLowerCase()) || list[i + 4] !== ',') return 'color-mix() is "in srgb|oklab|oklch, colour [share], colour [share]"';
    let j = i + 5;
    for (let side = 0; side < 2; side++) {
      const end = patternColorEnd(list, j, context);
      if (typeof end === 'string') return end;
      j = end;
      if (/^\d+(\.\d+)?%$/.test(list[j] ?? '')) j++;
      if (side === 0) {
        if (list[j] !== ',') return 'color-mix() mixes two colours';
        j++;
      }
    }
    if (list[j] !== ')') return 'color-mix() mixes two colours';
    return j + 1;
  }
  return `"${list[i] ?? ''}" is not a colour token`;
}

/**
 * Why a `background-image` isn't a token-only pattern (kit 1.2), or null: up
 * to four linear or radial gradients (repeating ones too), each colour stop a
 * colour token, `transparent` or a `color-mix()` of those, its positions in
 * lengths, percentages or angles. No picture, no address.
 */
export function patternProblem(value: string, context: FilterContext): string | null {
  if (value.trim() === 'none') return null;
  const list = tokens(value);
  if (list === null) return 'holds a character no pattern has';
  let i = 0;
  let layers = 0;
  while (i < list.length) {
    const fn = (list[i] ?? '').toLowerCase();
    if (!GRADIENTS.has(fn) || list[i + 1] !== '(') return `a pattern is made of ${[...GRADIENTS].join(', ')}`;
    if (++layers > PATTERN_CAPS.layers) return `a pattern has at most ${String(PATTERN_CAPS.layers)} layers`;
    i += 2;
    let stops = 0;
    while (i < list.length && list[i] !== ')') {
      const tok = list[i] ?? '';
      const word = tok.toLowerCase();
      if (tok === ',') {
        i++;
        continue;
      }
      if (word === 'var' || word === 'color-mix' || word === 'transparent') {
        const end = patternColorEnd(list, i, context);
        if (typeof end === 'string') return end;
        if (++stops > PATTERN_CAPS.stops) return `a gradient has at most ${String(PATTERN_CAPS.stops)} colour stops`;
        i = end;
        continue;
      }
      if (NUMBER_RE.test(tok) || GRADIENT_WORDS.has(word)) {
        i++;
        continue;
      }
      return `"${tok}" is not a value a pattern may hold`;
    }
    if (list[i] !== ')') return 'has an unmatched "("';
    if (stops < 2) return 'a gradient needs two colour stops';
    i++;
    if (i < list.length) {
      if (list[i] !== ',') return 'pattern layers are separated by commas';
      i++;
    }
  }
  return capProblem(list);
}

/** Why a value can't stand for its property, or null when it reads. */
export function valueProblem(property: string, value: string, context: FilterContext, selector: string): string | null {
  const category = PROPERTIES[property];
  if (category === undefined) return 'is not a property a skin may set';
  const v = value.trim();
  if (v === '') return 'is empty';
  if (/[\\;{}!@<>]|url\(|image|attr\(|env\(|src\(|expression|element\(/i.test(v)) return 'holds something a skin may not load or write';
  if (category === 'pattern') return patternProblem(v, context);
  if (category === 'opacity') {
    const m = /^(\d*\.?\d+)(%?)$/.exec(v);
    const n = m === null ? NaN : Number(m[1]) / (m[2] === '%' ? 100 : 1);
    return Number.isFinite(n) && n >= OPACITY_MIN && n <= 1 ? null : `opacity is ${String(OPACITY_MIN)} to 1`;
  }
  if (category === 'content') return v === '""' || v === 'none' || v === "''" ? (/::(before|after)$/.test(selector.trim()) ? null : 'content is only for ::before and ::after') : 'content is only ""';
  if (category === 'face') return /^var\(--font-(display|heading|text|mono)\)$/.test(v) ? null : 'font-family is var(--font-display|heading|text|mono)';
  if (category === 'shadow') return v === 'none' || /^var\(--shadow(-md|-lg)?\)$/.test(v) ? null : `${property} is none or var(--shadow), var(--shadow-md), var(--shadow-lg): a shadow of the skin's own is left out (a focus ring is the kit's own, an outline in var(--focus-ring))`;
  if (property === 'z-index') return v === 'auto' || (/^\d{1,2}$/.test(v) && Number(v) <= 10) ? null : 'z-index is 0 to 10';
  const forbidden = FORBIDDEN_VALUES[property];
  if (forbidden !== undefined && forbidden.has(v.toLowerCase())) return `${property}: ${v} isn't allowed`;
  if (property === 'background' && !(/^var\(--[a-z0-9-]+\)$/.test(v) || v === 'transparent' || v === 'none')) return 'background is one colour token: a gradient goes in background-image, made of tokens, and text is never painted with one';
  if (category === 'grid' && property === 'grid-template-areas') {
    const strings = v.match(/"[^"]*"/g) ?? [];
    if (v !== 'none' && (strings.length === 0 || strings.join(' ') !== v.replace(/\s+/g, ' ') || strings.some((s) => !AREAS_STRING_RE.test(s)))) return 'grid-template-areas is rows of area names';
    return null;
  }
  const list = tokens(v);
  if (list === null) return 'holds a character no skin value has';
  let depth = 0;
  const callStack: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const tok = list[i] ?? '';
    const next = list[i + 1];
    if (tok === '(') {
      depth++;
      continue;
    }
    if (tok === ')') {
      depth--;
      callStack.pop();
      if (depth < 0) return 'has an unmatched ")"';
      continue;
    }
    if (tok === ',' || tok === '/' || tok === '+' || tok === '-' || tok === '*') continue;
    if (tok.startsWith('"')) return 'holds a string';
    if (next === '(') {
      const fn = tok.toLowerCase();
      if (!FUNCTIONS.has(fn)) return `uses ${tok}(), which a skin may not`;
      if (fn === 'var') {
        const name = list[i + 2] ?? '';
        if (list[i + 3] !== ')') return 'var() takes one token and no fallback';
        const allowed =
          category === 'color' || property === 'color'
            ? COLOR_VARS.has(name) || (context.appColors ?? []).includes(name)
            : (VARS_BY_CATEGORY[category]?.has(name) ?? false) || (category === 'length' && (RADIUS_TOKENS as readonly string[]).includes(name));
        if (!allowed) return `var(${name}) is not a token ${property} may read`;
        i += 3;
        continue;
      }
      if ((fn === 'translate' || fn.startsWith('translate') || fn === 'scale' || fn === 'rotate') && category !== 'transform') return `${tok}() belongs in transform`;
      callStack.push(fn);
      continue;
    }
    if (NUMBER_RE.test(tok)) continue;
    if (IDENT_RE.test(tok)) {
      const word = tok.toLowerCase();
      if (KEYWORDS.has(word)) continue;
      if (category === 'grid' && AREA_IDENT_RE.test(tok)) continue;
      if (category === 'motion' && (PROPERTIES[word] !== undefined || word === 'all')) continue;
      return `"${tok}" is not a value a skin may write here`;
    }
    return `"${tok}" is not a value a skin may write`;
  }
  if (depth !== 0) return 'has an unmatched "("';
  const capped = capProblem(list);
  if (capped !== null) return capped;
  if (SIDED.has(property)) {
    const parts = v.split(/\s+(?![^(]*\))/);
    if (parts.length === 4 && parts[1] !== parts[3]) return `${property} with four values sets right and left apart; use the logical properties`;
  }
  if (property === 'border-radius' && v.split(/\s+(?![^(]*\))/).length > 1) return 'border-radius takes one value; use the logical corners';
  return lineProblem(property, v);
}

/** Line widths in px, at most: a skin's outline or border can't become a cover. */
const LINE_CAPS: Readonly<Record<string, number>> = {
  outline: 8,
  'outline-width': 8,
  'outline-offset': 16,
  border: 16,
  'border-width': 16,
  'border-block': 16,
  'border-inline': 16,
  'border-block-start': 16,
  'border-block-end': 16,
  'border-inline-start': 16,
  'border-inline-end': 16,
  'border-block-width': 16,
  'border-inline-width': 16,
  'border-block-start-width': 16,
  'border-block-end-width': 16,
  'border-inline-start-width': 16,
  'border-inline-end-width': 16,
};

/** Why a line width is too wide, or null. */
function lineProblem(property: string, value: string): string | null {
  const cap = LINE_CAPS[property];
  if (cap === undefined) return null;
  for (const word of value.split(/[\s,()]+/)) {
    const m = /^-?(\d+\.?\d*|\.\d+)([a-z%]*)$/i.exec(word);
    if (m === null) continue;
    if (m[2] !== '' && m[2]?.toLowerCase() !== 'px') return `${property} is written in px`;
    if (Math.abs(Number(m[1])) > cap) return `${property} is at most ${String(cap)}px`;
  }
  return null;
}

/** Which colour a ground (background) needs on it. */
const PARTNERS: Readonly<Record<string, ReadonlySet<string>>> = {
  '--bg': new Set(['--fg', '--fg-muted', '--fg-subtle', '--accent', '--pos', '--warn', '--danger', '--info']),
  '--surface': new Set(['--fg', '--fg-muted', '--fg-subtle', '--accent', '--pos', '--warn', '--danger', '--info']),
  '--surface-2': new Set(['--fg', '--fg-muted', '--fg-subtle', '--accent', '--pos', '--warn', '--danger', '--info']),
  '--surface-3': new Set(['--fg', '--fg-muted', '--fg-subtle', '--accent', '--pos', '--warn', '--danger', '--info']),
  '--accent': new Set(['--accent-fg']),
  '--accent-2': new Set(['--accent-2-fg']),
  '--scrim-photo': new Set(['--scrim-fg']),
  '--pos-soft': new Set(['--pos', '--fg']),
  '--warn-soft': new Set(['--warn', '--fg']),
  '--danger-soft': new Set(['--danger', '--fg']),
  '--info-soft': new Set(['--info', '--fg']),
};

const varName = (value: string): string | null => /^var\((--[a-z0-9-]+)\)$/.exec(value.trim())?.[1] ?? null;

// ── the browser part ─────────────────────────────────────────────────────────

/** The longhands the browser expands a shorthand into, asked of the browser itself. */
const longhandCache = new Map<string, string[]>();
function longhandsOf(shorthand: string): string[] {
  const cached = longhandCache.get(shorthand);
  if (cached !== undefined) return cached;
  const style = document.createElement('div').style;
  style.setProperty(shorthand, 'inherit');
  const out: string[] = [];
  for (let i = 0; i < style.length; i++) out.push(style.item(i));
  longhandCache.set(shorthand, out);
  return out;
}

/** The declarations of one parsed style rule, read through the allow-list. */
function readDeclarations(style: CSSStyleDeclaration, slot: string, where: string, context: FilterContext, dropped: Dropped[], selector: string, motionWelcome: boolean): [string, string][] {
  const kept: [string, string][] = [];
  const covered = new Set<string>();
  const take = (property: string, value: string) => {
    const problem = valueProblem(property, value, context, selector);
    if (problem !== null) {
      dropped.push({ slot, where, property, reason: problem });
      return false;
    }
    if (['transform', 'translate', 'scale', 'rotate'].includes(property) && HOVERISH_RE.test(selector) && !motionWelcome) {
      dropped.push({ slot, where, property, reason: 'a hover movement goes inside @media (prefers-reduced-motion: no-preference)' });
      return false;
    }
    kept.push([property, value.trim()]);
    return true;
  };
  for (const shorthand of SHORTHANDS) {
    const value = style.getPropertyValue(shorthand);
    if (value === '') continue;
    const longhands = longhandsOf(shorthand);
    if (longhands.every((l) => covered.has(l))) continue;
    take(shorthand, value);
    for (const l of longhands) covered.add(l);
  }
  for (let i = 0; i < style.length; i++) {
    const property = style.item(i);
    if (covered.has(property)) continue;
    covered.add(property);
    if (property.startsWith('--')) {
      dropped.push({ slot, where, property, reason: 'a skin may not set a custom property' });
      continue;
    }
    if (PROPERTIES[property] === undefined) {
      dropped.push({ slot, where, property, reason: /left|right|top|bottom|float|clear/.test(property) ? 'a physical side: use the logical property' : (PROPERTY_HINTS[property] ?? 'is not a property a skin may set') });
      continue;
    }
    const value = style.getPropertyValue(property);
    if (value === '') {
      dropped.push({ slot, where, property, reason: 'only readable through its shorthand, which this rule mixes' });
      continue;
    }
    take(property, value);
  }
  // A ground needs its partner colour in the same rule.
  const ground = kept.find(([p]) => p === 'background-color' || p === 'background');
  if (ground !== undefined) {
    const name = varName(ground[1]);
    if (name !== null) {
      const color = kept.find(([p]) => p === 'color');
      const partners = PARTNERS[name];
      const ok = partners === undefined ? color !== undefined : color !== undefined && partners.has(varName(color[1]) ?? '');
      if (!ok) {
        dropped.push({ slot, where, property: ground[0], reason: `a ground of ${name} needs its text colour (${[...(partners ?? new Set(['a colour']))].join(' or ')}) in the same rule` });
        return kept.filter((d) => d !== ground);
      }
    }
  }
  return kept;
}

/** One slot's CSS, parsed by the browser and read back through the allow-list. */
export function filterSlotCss(slot: string, text: string, context: FilterContext): { rules: KeptRule[]; dropped: Dropped[] } {
  const dropped: Dropped[] = [];
  const rules: KeptRule[] = [];
  const sheet = new CSSStyleSheet();
  try {
    sheet.replaceSync(text);
  } catch {
    return { rules, dropped: [{ slot, where: '(sheet)', reason: 'the browser could not read it' }] };
  }
  const visit = (list: CSSRuleList, condition: KeptRule['condition'], motionWelcome: boolean) => {
    for (const rule of Array.from(list)) {
      if (rule instanceof CSSStyleRule) {
        const where = rule.selectorText;
        if ((rule as CSSStyleRule & { cssRules?: CSSRuleList }).cssRules?.length) {
          dropped.push({ slot, where, reason: 'a nested rule: write each rule on its own' });
          continue;
        }
        const selectors = splitSelectors(rule.selectorText).map((s) => rewriteSelector(slot, s));
        if (selectors.some((s) => s === null)) {
          dropped.push({ slot, where, reason: selectorHint(rule.selectorText) });
          continue;
        }
        const declarations = readDeclarations(rule.style, slot, where, context, dropped, rule.selectorText, motionWelcome);
        if (declarations.length > 0) rules.push({ condition, selector: selectors.join(', '), declarations });
        continue;
      }
      if (rule instanceof CSSMediaRule && condition === null) {
        const text = rule.media.mediaText.trim();
        if (!CONDITION_RE.test(text)) {
          dropped.push({ slot, where: `@media ${text}`, reason: 'a media query asks only for width or reduced motion' });
          continue;
        }
        visit(rule.cssRules, { kind: 'media', text: conditionInPixels(text) }, /prefers-reduced-motion:\s*no-preference/.test(text));
        continue;
      }
      const container = globalThis.CSSContainerRule !== undefined && rule instanceof CSSContainerRule ? rule : null;
      if (container !== null && condition === null) {
        const name = container.containerName;
        const query = container.containerQuery.trim();
        if (name !== context.container || !WIDTH_CONDITION_RE.test(query)) {
          dropped.push({ slot, where: `@container ${container.conditionText}`, reason: `a container query asks ${context.container} for its width only` });
          continue;
        }
        visit(container.cssRules, { kind: "container", text: `${name} ${conditionInPixels(query)}` }, false);
        continue;
      }
      dropped.push({ slot, where: rule.cssText.slice(0, 60), reason: 'only style rules, @media and @container are kept' });
    }
  };
  visit(sheet.cssRules, null, false);
  return { rules, dropped };
}

/**
 * The guard: the kit's own rules, above the skin. `!important` in the first
 * layer wins over any skin rule, layered or not. No skin selector can name
 * the contract button (a skin's selectors are its own `sk-` classes inside a
 * slot frame, and the button never carries one); the guard pins its face and
 * colours all the same, so not even an inherited value reaches it.
 */
export function guardCss(): string {
  const ring = 'outline: 2px solid var(--focus-ring) !important; outline-offset: 2px !important;';
  return [
    '[data-kit-slot] { contain: paint !important; isolation: isolate !important; position: relative !important; }',
    '[data-kit-hostpath] { opacity: 1 !important; transform: none !important; translate: none !important; scale: none !important; rotate: none !important; filter: none !important; clip-path: none !important; visibility: visible !important; overflow: visible !important; z-index: auto !important; }',
    '.kit-host { display: block !important; position: relative !important; z-index: 20 !important; visibility: visible !important; opacity: 1 !important; font-size: var(--text-md, 14px) !important; font-family: var(--font-text) !important; font-weight: var(--weight-normal, 400) !important; font-style: normal !important; letter-spacing: normal !important; word-spacing: normal !important; text-transform: none !important; text-indent: 0 !important; line-height: normal !important; color: var(--fg) !important; }',
    '[data-kit-on="accent"] .kit-host, .kit-host[data-kit-on="accent"] { color: var(--accent-fg) !important; }',
    '[data-kit-on="accent-2"] .kit-host, .kit-host[data-kit-on="accent-2"] { color: var(--accent-2-fg) !important; }',
    `[data-kit-slot] :focus-visible { ${ring} }`,
    '[data-kit-on="accent"] :focus-visible { outline-color: var(--accent-fg) !important; }',
    '[data-kit-on="accent-2"] :focus-visible { outline-color: var(--accent-2-fg) !important; }',
    '.kit-host { grid-area: var(--kit-area, auto); }',
    '.kit-mono { font-family: var(--font-mono); }',
    '.kit-figure { font-family: var(--app-font-mono) !important; font-variant-numeric: tabular-nums !important; font-weight: 500 !important; }',
    '@media (prefers-reduced-motion: reduce) { [data-kit-slot] *, [data-kit-slot] *::before, [data-kit-slot] *::after { transition: none !important; animation: none !important; } }',
    // The contract button, last so it wins every rule above: the app's face and colours, pinned wherever it is drawn.
    contractButtonCss(true),
  ].join('\n');
}

/**
 * The skin's sheet: `@layer kit-guard, skin;`, the guard, then every kept rule
 * built through CSSOM, so no value can leave its declaration.
 */
export function buildSheet(kept: readonly KeptRule[]): { sheet: CSSStyleSheet; dropped: Dropped[] } {
  const dropped: Dropped[] = [];
  const sheet = new CSSStyleSheet();
  sheet.insertRule('@layer kit-guard, skin;', 0);
  sheet.insertRule(`@layer kit-guard { ${guardCss()} }`, sheet.cssRules.length);
  const layerIndex = sheet.insertRule('@layer skin {}', sheet.cssRules.length);
  const layer = sheet.cssRules[layerIndex] as CSSLayerBlockRule;
  for (const rule of kept) {
    let target: CSSGroupingRule = layer;
    if (rule.condition !== null) {
      const index = layer.insertRule(`@${rule.condition.kind} ${rule.condition.text} {}`, layer.cssRules.length);
      target = layer.cssRules[index] as CSSGroupingRule;
    }
    const index = target.insertRule(`${rule.selector} {}`, target.cssRules.length);
    const style = (target.cssRules[index] as CSSStyleRule).style;
    for (const [property, value] of rule.declarations) {
      style.setProperty(property, value);
      if (style.getPropertyValue(property) === '' && !longhandsOf(property).some((l) => style.getPropertyValue(l) !== '')) {
        dropped.push({ slot: '(build)', where: rule.selector, property, reason: 'the browser refused the value' });
      }
    }
  }
  return { sheet, dropped };
}

/** Whether this browser has what the filter and the guard rely on; with any missing, the shop draws its own skin. */
export function browserCanSkin(): boolean {
  try {
    return (
      typeof CSSStyleSheet === 'function' &&
      typeof CSSStyleSheet.prototype.replaceSync === 'function' &&
      typeof globalThis.CSSLayerBlockRule === 'function' &&
      typeof CSS !== 'undefined' &&
      CSS.supports('contain', 'paint') &&
      CSS.supports('isolation', 'isolate') &&
      typeof Element.prototype.checkVisibility === 'function'
    );
  } catch {
    return false;
  }
}
