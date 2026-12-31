// SPDX-License-Identifier: MIT
/**
 * THE STYLE PANEL'S KEYS and the values each takes: tokens and closed lists
 * only. A node's `style` holds its Desktop values; `tablet` and `phone`
 * override them key by key (`resolve.ts` turns the three into classes per
 * frame, drawn by container queries).
 *
 * Pure.
 */
import { SITE_APPEARS, SITE_COLOR_TOKENS, SITE_FOCUSES, SITE_PLACES, SITE_RADII, SITE_RATIOS, SITE_SHADES, SITE_SHADOWS, SITE_SPACES, SITE_SPLITS, SITE_TEXT_SIZES, type SiteStyle, type SiteStyleKey } from './document.js';

/** Every value a key takes (a number range for `columns`, booleans for the switches). */
export const STYLE_VALUES: Readonly<Record<SiteStyleKey, readonly (string | boolean | number)[]>> = {
  // Written first in the stylesheet, so an element's own shape, ground and colour win over them.
  layer: ['flow', 'behind', 'front'],
  shade: SITE_SHADES,
  direction: ['row', 'column'],
  wrap: [true, false],
  columns: [1, 2, 3, 4, 5, 6],
  split: SITE_SPLITS,
  order: ['auto', 'first', 'last'],
  gap: SITE_SPACES,
  padding: SITE_SPACES,
  paddingBlock: SITE_SPACES,
  align: ['start', 'center', 'end', 'stretch'],
  justify: ['start', 'center', 'end', 'between'],
  self: ['auto', 'start', 'center', 'end', 'stretch'],
  width: ['auto', 'full', 'narrow', 'medium', 'wide'],
  content: ['page', 'wide', 'full'],
  height: ['auto', 'screen', 'half'],
  textSize: SITE_TEXT_SIZES,
  textAlign: ['start', 'center', 'end'],
  weight: ['regular', 'medium', 'bold'],
  font: ['heading', 'body'],
  color: SITE_COLOR_TOKENS,
  background: [...SITE_COLOR_TOKENS, 'none'],
  radius: SITE_RADII,
  shadow: SITE_SHADOWS,
  border: [true, false],
  visible: [true, false],
  sticky: [true, false],
  place: SITE_PLACES,
  ratio: SITE_RATIOS,
  fit: ['cover', 'contain'],
  focus: SITE_FOCUSES,
  mirror: [true, false],
  appear: [...SITE_APPEARS, 'none'],
};
export const STYLE_KEYS = Object.keys(STYLE_VALUES) as SiteStyleKey[];

/** The frames a site is drawn in, and their widths in the canvas. */
export const SITE_FRAMES = ['desktop', 'tablet', 'phone'] as const;
export type SiteFrame = (typeof SITE_FRAMES)[number];
export const FRAME_WIDTHS: Readonly<Record<SiteFrame, number>> = { desktop: 1280, tablet: 834, phone: 390 };

export interface StyleCheck {
  problems: { path: string; message: string }[];
  unknown: string[];
}

/**
 * Every reason a value is not a style, with its place. Unknown keys and
 * values are noted instead of refused when `lenient` (a newer engine's
 * document read by an older one: skipped when drawn, kept on save).
 */
export function styleProblems(value: unknown, at: string, lenient: boolean, check: StyleCheck): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    check.problems.push({ path: at, message: 'a style is { key: value }' });
    return;
  }
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const allowed = (STYLE_VALUES as Record<string, readonly unknown[] | undefined>)[key];
    if (allowed === undefined) {
      if (lenient) check.unknown.push(`${at}.${key}`);
      else check.problems.push({ path: `${at}.${key}`, message: 'unknown style key' });
    } else if (!allowed.includes(v)) {
      if (lenient && typeof v === 'string') check.unknown.push(`${at}.${key}`);
      else check.problems.push({ path: `${at}.${key}`, message: `${key} is one of ${allowed.map(String).join(', ')}` });
    }
  }
}

/**
 * A node's values on one frame: Desktop's, then the frame's overrides (Phone over Tablet over Desktop).
 * A header at a side leaves a phone no room for the words, so a phone takes a side only as a place of its own: else it stands at the top.
 */
export function styleOn(node: { style?: SiteStyle; tablet?: SiteStyle; phone?: SiteStyle }, frame: SiteFrame): SiteStyle {
  if (frame === 'desktop') return { ...node.style };
  if (frame === 'tablet') return { ...node.style, ...node.tablet };
  const wider = { ...node.style, ...node.tablet };
  if (wider.place === 'start' || wider.place === 'end') wider.place = 'top';
  return { ...wider, ...node.phone };
}
