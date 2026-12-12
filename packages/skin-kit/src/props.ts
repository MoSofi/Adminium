// SPDX-License-Identifier: MIT
/**
 * THE PROP PRIMITIVES a slot is given, as types every app shares: a picture,
 * a figure, a link, rich text. An app's own slot props are built from these,
 * so a skin author reads the same shapes in every app's contract.
 *
 * Pure.
 */

/** A picture: drawn only through its address, with its words for a reader. */
export interface Picture {
  url: string;
  alt: string;
}

/** A picture prop: a picture, or none. */
export type Image = Picture | null;

/** Words in the app's own mono face: a price, a size, a count. Already formatted for the shopper's language. */
export type Figure = string;

/** A link a slot may follow: its words and a route id of the app (`shop`, `product:<code>`). */
export interface Link<Route extends string = string> {
  label: string;
  to: Route;
}

/** One run of rich text: plain words, strong or emphasised, or a link (a route id, or an address the app checked). */
export interface RichRun {
  text: string;
  strong?: boolean;
  em?: boolean;
  to?: string;
}

/**
 * One block of rich text, as the kit draws it: a paragraph or a list. A
 * paragraph marked `heading` is a sub-heading in the text: an app's own
 * looks may draw it as one; the kit's renderer draws it as a paragraph.
 */
export type RichBlock = { p: RichRun[]; heading?: true } | { ul: RichRun[][] } | { ol: RichRun[][] };

/** Rich text: blocks, in order. */
export type Rich = RichBlock[];

/**
 * Plain words as rich text: a paragraph for each run of lines between blank
 * lines. By default the white space inside a paragraph is one space each
 * (`lines: 'join'`); `lines: 'keep'` keeps its line breaks as typed. Empty
 * text is no blocks.
 */
export function richOf(plain: string | null | undefined, options: { lines?: 'join' | 'keep' } = {}): Rich {
  const keep = options.lines === 'keep';
  return (typeof plain === 'string' ? plain : '')
    .split(/\n\s*\n/)
    .map((part) => (keep ? part.trim() : part.replace(/\s+/g, ' ').trim()))
    .filter((part) => part !== '')
    .map((text) => ({ p: [{ text }] }));
}
