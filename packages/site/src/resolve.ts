// SPDX-License-Identifier: MIT
/**
 * RESPONSIVE, BY CLASSES. A node's Desktop values, and its Tablet and Phone
 * overrides, become class names; `site.css` draws each class under a
 * container query on the site's root, never a JS width and never `@media`.
 * So the canvas (three frames side by side, each a container of its frame's
 * width) and a visitor's browser run the very same rules.
 *
 * Desktop classes are `s-<key>-<value>`; Tablet's `st-…` sit in a
 * `max-width: 1023px` query and Phone's `sp-…` in `max-width: 599px`, later
 * in the sheet, so Phone wins over Tablet wins over Desktop, as `styleOn`
 * reads them. Visibility is resolved per frame into `s-hide-d|t|p`, each in
 * its own width range, since a hidden element can't be "un-hidden" by a
 * cascade without knowing its display.
 *
 * Pure.
 */
import type { SiteMotion, SiteStyle, SiteStyleKey } from './document.js';
import { STYLE_VALUES, styleOn } from './style.js';

/** The container widths the frames switch at: Tablet at or under the first, Phone at or under the second. */
export const FRAME_BREAKS = { tablet: 1023, phone: 599 } as const;

const PREFIX = { style: 's', tablet: 'st', phone: 'sp' } as const;

/** A value as a class name's last part. */
function token(value: string | number | boolean): string {
  return typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value);
}

/** The keys drawn by plain classes (visibility is drawn per frame instead). */
const CLASS_KEYS = (Object.keys(STYLE_VALUES) as SiteStyleKey[]).filter((key) => key !== 'visible');

function classesOf(style: SiteStyle | undefined, prefix: string): string[] {
  if (style === undefined) return [];
  const out: string[] = [];
  for (const key of CLASS_KEYS) {
    const value = style[key];
    // A value this version doesn't know (kept from a newer engine) draws nothing.
    if (value === undefined || !(STYLE_VALUES[key] as readonly unknown[]).includes(value)) continue;
    out.push(`${prefix}-${key}-${token(value)}`);
  }
  return out;
}

/** The classes a node's motion draws (none under "reduce motion": `site.css` says so). */
export function motionClasses(motion: SiteMotion | undefined): string[] {
  if (motion === undefined) return [];
  const out: string[] = [];
  if (motion.appear !== undefined) out.push(`m-appear-${motion.appear}`);
  if (motion.stagger === true) out.push('m-stagger');
  if (motion.hover !== undefined) out.push(`m-hover-${motion.hover}`);
  if (motion.press !== undefined) out.push(`m-press-${motion.press}`);
  if (motion.transition !== undefined) out.push(`m-transition-${motion.transition}`);
  return out;
}

/** Every class a node's style and motion draw, Desktop first. */
export function styleClasses(node: { style?: SiteStyle; tablet?: SiteStyle; phone?: SiteStyle; motion?: SiteMotion }): string[] {
  const out = [...classesOf(node.style, PREFIX.style), ...classesOf(node.tablet, PREFIX.tablet), ...classesOf(node.phone, PREFIX.phone)];
  if (styleOn(node, 'desktop').visible === false) out.push('s-hide-d');
  if (styleOn(node, 'tablet').visible === false) out.push('s-hide-t');
  if (styleOn(node, 'phone').visible === false) out.push('s-hide-p');
  out.push(...motionClasses(node.motion));
  return out;
}

// ── the sheet ────────────────────────────────────────────────────────────────

const SPACE: Record<string, string> = { none: '0', xs: '0.25rem', s: '0.5rem', m: '1rem', l: '1.75rem', xl: '3rem', '2xl': '5rem' };
const TEXT: Record<string, string> = { xs: '0.75rem', s: '0.875rem', m: '1rem', l: '1.25rem', xl: '1.5rem', '2xl': '2rem', '3xl': '2.75rem', '4xl': '3.75rem' };
const WIDTH: Record<string, string> = { auto: 'none', full: '100%', narrow: '40rem', medium: '60rem', wide: '80rem' };
const RADIUS: Record<string, string> = { none: '0', s: '4px', m: '10px', l: '20px', full: '999px' };
const ALIGN: Record<string, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', between: 'space-between', auto: 'auto' };

/** The declarations one key's value draws. */
function declarations(key: SiteStyleKey, value: string | number | boolean): string {
  const v = String(value);
  switch (key) {
    case 'direction':
      return `flex-direction:${v}`;
    case 'wrap':
      return `flex-wrap:${value === true ? 'wrap' : 'nowrap'}`;
    case 'columns':
      return `grid-template-columns:repeat(${v},minmax(0,1fr))`;
    case 'gap':
      return `gap:calc(${SPACE[v]!} * var(--site-density, 1))`;
    case 'padding':
      return `padding:calc(${SPACE[v]!} * var(--site-density, 1))`;
    case 'paddingBlock':
      return `padding-block:calc(${SPACE[v]!} * var(--site-density, 1))`;
    case 'align':
      return `align-items:${ALIGN[v]!}`;
    case 'justify':
      return `justify-content:${ALIGN[v]!}`;
    case 'self':
      return `align-self:${ALIGN[v]!}`;
    case 'width':
      return v === 'auto' ? 'max-width:none' : `max-width:${WIDTH[v]!};width:100%;margin-inline:auto`;
    case 'height':
      return v === 'auto' ? 'min-height:0' : `min-height:calc(var(--site-screen, 100svh) * ${v === 'screen' ? '1' : '0.5'})`;
    case 'textSize':
      return `font-size:calc(${TEXT[v]!} * var(--site-scale, 1))`;
    case 'textAlign':
      // A paragraph's measure goes with its words: centred words in a centred box (it inherits, as text-align does).
      return `text-align:${v};--site-measure-start:${v === 'start' ? '0' : 'auto'};--site-measure-end:${v === 'center' ? 'auto' : '0'}`;
    case 'weight':
      return `font-weight:${v === 'bold' ? '700' : v === 'medium' ? '500' : '400'}`;
    case 'font':
      return `font-family:var(--site-font-${v})`;
    case 'color':
      return `color:var(--site-${v})`;
    case 'background':
      return v === 'none' ? 'background-color:transparent' : `background-color:var(--site-${v})`;
    case 'radius':
      return `border-radius:${RADIUS[v]!}`;
    case 'shadow':
      return v === 'none' ? 'box-shadow:none' : `box-shadow:var(--site-shadow${v === 'lifted' ? '-lg' : ''})`;
    case 'border':
      return value === true ? 'border:1px solid var(--site-border)' : 'border:0';
    case 'sticky':
      return value === true ? 'position:sticky;top:0;z-index:20' : 'position:static';
    case 'ratio':
      return `aspect-ratio:${v === 'square' ? '1 / 1' : v === 'wide' ? '16 / 9' : v === 'tall' ? '3 / 4' : 'auto'}`;
    case 'fit':
      return `--site-fit:${v}`;
    case 'appear':
      return v === 'none' ? 'animation:none' : `animation-name:site-${v}`;
    default:
      return '';
  }
}

/** The utility rules `site.css` carries: every key's every value, for Desktop, then Tablet, then Phone. */
export function utilityCss(): string {
  const rules = (prefix: string) =>
    CLASS_KEYS.flatMap((key) => STYLE_VALUES[key].map((value) => `.site-root .${prefix}-${key}-${token(value)}{${declarations(key, value)}}`)).join('\n');
  return [
    rules(PREFIX.style),
    `@container site (max-width: ${String(FRAME_BREAKS.tablet)}px) {\n${rules(PREFIX.tablet)}\n}`,
    `@container site (max-width: ${String(FRAME_BREAKS.phone)}px) {\n${rules(PREFIX.phone)}\n}`,
    `@container site (min-width: ${String(FRAME_BREAKS.tablet + 1)}px) {\n.site-root .s-hide-d{display:none}\n}`,
    `@container site (min-width: ${String(FRAME_BREAKS.phone + 1)}px) and (max-width: ${String(FRAME_BREAKS.tablet)}px) {\n.site-root .s-hide-t{display:none}\n}`,
    `@container site (max-width: ${String(FRAME_BREAKS.phone)}px) {\n.site-root .s-hide-p{display:none}\n}`,
  ].join('\n');
}
