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
import { SITE_FILM_COLUMNS_MAX, SITE_FILM_COUNT_MAX, SITE_FILM_SPILL_MAX, SITE_FILM_SPILL_MIN } from './document.js';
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
  if (motion.idle !== undefined) out.push(`m-idle-${motion.idle}`);
  if (motion.pointer !== undefined) out.push(`m-pointer-${motion.pointer}`);
  if (motion.scroll !== undefined) out.push(`m-scroll-${motion.scroll}`);
  if (motion.ticker === true) out.push('m-ticker');
  return out;
}

/** Every class a node's style and motion draw, Desktop first. */
export function styleClasses(node: { style?: SiteStyle; tablet?: SiteStyle; phone?: SiteStyle; motion?: SiteMotion }): string[] {
  const place = styleOn(node, 'phone').place;
  const phone = place === undefined || place === styleOn(node, 'tablet').place ? node.phone : { ...node.phone, place };
  const out = [...classesOf(node.style, PREFIX.style), ...classesOf(node.tablet, PREFIX.tablet), ...classesOf(phone, PREFIX.phone)];
  if (styleOn(node, 'desktop').visible === false) out.push('s-hide-d');
  if (styleOn(node, 'tablet').visible === false) out.push('s-hide-t');
  if (styleOn(node, 'phone').visible === false) out.push('s-hide-p');
  out.push(...motionClasses(node.motion));
  return out;
}

// ── the sheet ────────────────────────────────────────────────────────────────

const SPACE: Record<string, string> = { none: '0', xs: '0.25rem', s: '0.5rem', m: '1rem', l: '1.75rem', xl: '3rem', '2xl': '5rem' };
const TEXT: Record<string, string> = { xs: '0.75rem', s: '0.875rem', m: '1rem', l: '1.25rem', xl: '1.5rem', '2xl': '2rem', '3xl': '2.75rem', '4xl': '3.75rem' };
/** The display sizes follow the page's width, so a long word still fits a phone: the size, and its share of the width at most. */
const DISPLAY: Record<string, [string, string]> = { '5xl': ['5rem', '13cqi'], '6xl': ['7rem', '15cqi'], '7xl': ['10rem', '19cqi'] };
const RATIO: Record<string, string> = { auto: 'auto', square: '1 / 1', wide: '16 / 9', tall: '3 / 4', photo: '3 / 2', portrait: '4 / 5', panorama: '21 / 9' };
const FOCUS: Record<string, string> = { center: '50% 50%', top: '50% 0%', bottom: '50% 100%' };
/** A shade's black, from nothing to the most, over a photograph. */
const SHADE: Record<string, string> = {
  none: 'none',
  soft: 'linear-gradient(rgb(0 0 0 / 0.4), rgb(0 0 0 / 0.4))',
  medium: 'linear-gradient(rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.55))',
  strong: 'linear-gradient(rgb(0 0 0 / 0.7), rgb(0 0 0 / 0.7))',
  start: 'linear-gradient(var(--site-to-end, 90deg), rgb(0 0 0 / 0.78), rgb(0 0 0 / 0.6) 40%, rgb(0 0 0 / 0) 85%)',
  end: 'linear-gradient(var(--site-to-start, 270deg), rgb(0 0 0 / 0.78), rgb(0 0 0 / 0.6) 40%, rgb(0 0 0 / 0) 85%)',
  bottom: 'linear-gradient(0deg, rgb(0 0 0 / 0.8), rgb(0 0 0 / 0.55) 45%, rgb(0 0 0 / 0) 90%)',
};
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
      // Rows draw their list inside the element: the columns ride down to it.
      return `grid-template-columns:repeat(${v},minmax(0,1fr));--site-columns:repeat(${v},minmax(0,1fr))`;
    case 'split': {
      const [a, b] = v.split('-');
      return `grid-template-columns:minmax(0,${a!}fr) minmax(0,${b!}fr)`;
    }
    case 'order':
      return `order:${v === 'first' ? '-1' : v === 'last' ? '1' : '0'}`;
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
    case 'content':
      return v === 'full' ? '--site-content:none;padding-inline:0' : v === 'wide' ? '--site-content:90rem;padding-inline:max(var(--site-gutter), 3cqi)' : '--site-content:72rem;padding-inline:var(--site-gutter)';
    case 'height':
      return v === 'auto' ? 'min-height:0' : `min-height:calc((var(--site-screen, 100svh) - var(--site-foot, 0px)) * ${v === 'screen' ? '1' : '0.5'})`;
    case 'textSize':
      if (DISPLAY[v] !== undefined) return `font-size:calc(min(${DISPLAY[v][0]}, ${DISPLAY[v][1]}) * var(--site-scale, 1));line-height:var(--site-display-line, 1);letter-spacing:var(--site-display-track, -0.015em)`;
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
    case 'place':
      // Drawn with the parts of the page beside it: see `places`.
      return `--site-place:${v}`;
    case 'ratio':
      return v === 'fill' ? 'aspect-ratio:auto;align-self:stretch;width:100%;--site-frame:absolute' : v === 'auto' ? 'aspect-ratio:auto;--site-frame:relative' : `aspect-ratio:${RATIO[v]!};--site-shape:${RATIO[v]!};width:100%;--site-frame:absolute`;
    case 'fit':
      return `--site-fit:${v}`;
    case 'focus':
      return `--site-focus:${FOCUS[v] ?? `var(--site-at-${v}) 50%`}`;
    case 'mirror':
      // A picture turned over keeps the part it shows: its start is where it is from the left.
      return value === true ? '--site-turn:-1;--site-at-start:0%;--site-at-end:100%' : '--site-turn:1;--site-at-start:inherit;--site-at-end:inherit';
    case 'layer':
      if (v === 'front') return 'position:absolute;inset:0;width:100%;height:100%;z-index:2;max-width:none;border-radius:0;pointer-events:none;--site-frame:absolute';
      return v === 'behind' ? 'position:absolute;inset:0;width:100%;height:100%;z-index:0;max-width:none;border-radius:0;--site-frame:absolute' : 'position:relative;inset:auto;width:auto;height:auto;--site-frame:relative';
    case 'shade':
      return v === 'none' ? '--site-shade:none;--site-fg:inherit;--site-fg-muted:inherit;--site-border:inherit;color:inherit' : `--site-shade:${SHADE[v]!};--site-fg:#ffffff;--site-fg-muted:#e8e8e8;--site-border:rgb(255 255 255 / 0.45);color:#ffffff`;
    case 'appear':
      // A headline's words come in one by one, each on its own: the node itself does not move.
      return v === 'none' ? 'animation:none;--site-word:none' : v === 'words' ? 'animation:none' : `animation-name:site-${v}`;
    default:
      return '';
  }
}

/**
 * A headline in a grid has a column's width, not the page's: between a phone,
 * where columns stack, and a wide page its size follows the column, so a long
 * word is never cut in two. A frame's own size still wins.
 */
function inColumns(): string {
  const sizes: [string, string, string][] = [['3xl', TEXT['3xl']!, '5cqi'], ['4xl', TEXT['4xl']!, '5.5cqi'], ['5xl', DISPLAY['5xl']![0], '6cqi'], ['6xl', DISPLAY['6xl']![0], '7cqi'], ['7xl', DISPLAY['7xl']![0], '9cqi']];
  const rules = sizes.map(([size, rem, share]) => `.site-grid .s-textSize-${size}{font-size:calc(min(${rem}, ${share}) * var(--site-scale, 1))}`).join('\n');
  return `@container site (min-width: ${String(FRAME_BREAKS.phone + 1)}px) and (max-width: 1279px) {\n${rules}\n}`;
}

/** A film's sheet: how many frames stand side by side, and how many there are; and how tall one stands that spills over its neighbours. */
function films(): string {
  const upTo = (key: string, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `.site-film-${key}-${String(from + i)}{--film-${key}:${String(from + i)}}`).join('\n');
  return `${upTo('columns', 1, SITE_FILM_COLUMNS_MAX)}\n${upTo('count', 2, SITE_FILM_COUNT_MAX)}\n${upTo('spill', SITE_FILM_SPILL_MIN, SITE_FILM_SPILL_MAX)}`;
}

/**
 * Where the header stands on one frame. At a side it is a rail as high as the
 * window with the page beside it; at the foot a bar over the page's lower
 * edge. It takes no room of its own in either, so it stays while the page
 * scrolls (a part as high as the window ends above the bar). With `width: narrow` it lies over the page: a rail
 * becomes a thing of its own beside which the words start, while pictures behind them run to the window's edge; a bar
 * becomes a card in the lower corner. A frame that puts it back at the top undoes all of it.
 */
function places(prefix: string): string {
  const at = (place: string) => `.site-root > header.site-section.${prefix}-place-${place}`;
  // The inner box's shape is no stronger with a width than without, so on a smaller frame another place ends it.
  const narrow = `:where(.${prefix}-width-narrow)`;
  const off = 'position:sticky;top:0;block-size:0;min-height:0;padding:0;z-index:30;border:0';
  const inner = 'position:absolute;margin:0;max-inline-size:none;overflow:auto;background-color:inherit;color:inherit';
  const rail = (place: 'start' | 'end') =>
    [
      `${at(place)}{${off}}`,
      `${at(place)} > .site-section-inner{${inner};inset:0 auto auto auto;inset-inline-${place}:0;inline-size:var(--site-rail);max-block-size:none;block-size:var(--site-screen, 100svh);translate:none;flex-flow:column nowrap;align-items:stretch;justify-content:space-between;padding:var(--site-rail-pad)}`,
      `${at(place)} ~ *{--site-foot:0px;--site-side-start:0px;--site-side-end:0px;margin-inline:0;margin-inline-${place}:var(--site-rail)}`,
      `${at(place)} .site-nav-pads ul{flex-flow:column nowrap}`,
      `${at(place)} ~ footer{padding-block-end:calc(1rem * var(--site-density))}`,
      `${at(place)}.${prefix}-width-narrow{max-width:none;margin-inline:0}`,
      `${at(place)}.${prefix}-width-narrow > .site-section-inner{justify-content:flex-start}`,
      `${at(place)}${narrow} > .site-section-inner{inline-size:var(--site-side);padding:0;overflow:clip;pointer-events:none}`,
      `${at(place)}.${prefix}-width-narrow > .site-section-inner > *{pointer-events:auto}`,
      `${at(place)}.${prefix}-width-narrow ~ *{margin-inline:0;--site-side-${place}:var(--site-side)}`,
    ].join('\n');
  return [
    `${at('top')}{position:sticky;top:0;block-size:auto;z-index:30}`,
    `${at('top')} > .site-section-inner{position:static;inline-size:auto;block-size:auto;translate:none;overflow:visible;flex-flow:row wrap;align-items:center;justify-content:space-between;gap:0.5rem 1.75rem;margin-block:0;min-block-size:0;padding:0.75rem var(--site-gutter);border-radius:0;box-shadow:none}`,
    `${at('top')} ~ *{--site-foot:0px;margin-inline:0}`,
    rail('start'),
    rail('end'),
    `${at('bottom')}{${off}}`,
    `${at('bottom')} > .site-section-inner{${inner};inset:var(--site-screen, 100svh) 0 auto 0;inline-size:auto;block-size:auto;translate:0 -100%;flex-flow:row nowrap;align-items:center;justify-content:space-between;box-sizing:border-box;min-block-size:5.5rem;padding:0.35rem var(--site-gutter)}`,
    `${at('bottom')} ~ *{--site-foot:5.5rem;margin-inline:0}`,
    `${at('bottom')} ~ footer{padding-block-end:7rem}`,
    `:is(${at('top')}, ${at('bottom')}) .site-nav-pads ul{flex-flow:row wrap}`,
    // What a rail over the page set on a wider frame.
    ...['top', 'bottom'].flatMap((place) => [
      `${at(place)}.site-section ~ *{--site-side-start:0px;--site-side-end:0px}`,
      `${at(place)}.site-section > .site-section-inner{overflow:visible;pointer-events:auto}`,
    ]),
    `${at('top')}.site-section > .site-section-inner{justify-content:space-between}`,
    // As a card of its own in the lower corner, over the page: the page keeps the whole window.
    `${at('bottom')}.${prefix}-width-narrow{max-width:none;margin-inline:0}`,
    `${at('bottom')}${narrow} > .site-section-inner{inset-inline:var(--site-gutter) auto;inline-size:max-content;min-block-size:0;margin-block-start:calc(-1 * var(--site-gutter));flex-flow:column nowrap;align-items:flex-start;gap:1rem;padding:1.25rem 1.5rem;border-radius:var(--site-radius);box-shadow:var(--site-shadow-lg)}`,
    `${at('bottom')}.${prefix}-width-narrow ~ *{--site-foot:0px}`,
    `${at('bottom')}:where(.${prefix}-width-full) > .site-section-inner{inset-inline:0;inline-size:auto;min-block-size:5.5rem;margin-block-start:0;flex-flow:row nowrap;align-items:center;gap:1.75rem;padding:0.35rem var(--site-gutter);border-radius:0}`,
    `${at('bottom')}.${prefix}-width-full ~ *{--site-foot:5.5rem}`,
  ].join('\n');
}

/** The utility rules `site.css` carries: every key's every value, for Desktop, then Tablet, then Phone. */
export function utilityCss(): string {
  const rules = (prefix: string) =>
    CLASS_KEYS.flatMap((key) => STYLE_VALUES[key].map((value) => `.site-root .${prefix}-${key}-${token(value)}{${declarations(key, value)}}`)).join('\n');
  return [
    rules(PREFIX.style),
    places(PREFIX.style),
    films(),
    inColumns(),
    `@container site (max-width: ${String(FRAME_BREAKS.tablet)}px) {\n${rules(PREFIX.tablet)}\n${places(PREFIX.tablet)}\n}`,
    `@container site (max-width: ${String(FRAME_BREAKS.phone)}px) {\n${rules(PREFIX.phone)}\n${places(PREFIX.phone)}\n}`,
    `@container site (min-width: ${String(FRAME_BREAKS.tablet + 1)}px) {\n.site-root .s-hide-d{display:none}\n}`,
    `@container site (min-width: ${String(FRAME_BREAKS.phone + 1)}px) and (max-width: ${String(FRAME_BREAKS.tablet)}px) {\n.site-root .s-hide-t{display:none}\n}`,
    `@container site (max-width: ${String(FRAME_BREAKS.phone)}px) {\n.site-root .s-hide-p{display:none}\n}`,
  ].join('\n');
}
