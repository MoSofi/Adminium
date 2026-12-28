// SPDX-License-Identifier: MIT
/**
 * What the renderer is handed, and what it carries down the tree.
 *
 * Pure.
 */
import type { ReactNode } from 'react';

import type { FormElement, PartElement, SiteDocument, SiteElementOf, SiteIcon, SiteLink, SitePicture } from '../document.js';

/** A row a data element shows: its id and the values its entry selects. */
export interface SiteRow {
  id: string;
  values: Record<string, unknown>;
}

/**
 * What a price list asks the host for: its entry's rows, grouped by `by` in
 * the order that column's values are declared, and in each group by `order`
 * (else in the order they were added). The host gives them in that order.
 */
export interface PriceListRows {
  kind: 'price-list';
  entry: string;
  by?: string;
  order?: string;
}

/** What the host draws or reads for the renderer. Every one is optional: without it the part is left out. */
export interface SiteSlots {
  /** A picture by its `src`, inside the frame the renderer draws. Without it, the frame shows the description; null leaves the picture out for a visitor. */
  picture?: (picture: SitePicture, opts: { alt: string; decorative: boolean }) => ReactNode;
  /** A row's picture column, read through the site door. */
  rowPicture?: (entry: string, row: SiteRow, column: string, alt: string) => ReactNode;
  /** The address of a page of the site, by its id; null when it has none. A path on this site only. */
  pageHref?: (page: string) => string | null;
  /** The address of the page showing one row. A path on this site only. */
  rowHref?: (page: string, row: SiteRow) => string | null;
  /** A route of the app (skin pages). A path on this site only. */
  routeHref?: (route: string) => string | null;
  /**
   * A link drawn by the host itself (an app's own router), given the link and
   * what the renderer would put inside it. Null leaves the link out (a link
   * inside a sentence keeps its words as text); undefined keeps the
   * renderer's own `<a>`. `current`: a menu's link to the page drawn. Never
   * asked on the canvas.
   */
  link?: (link: SiteLink, props: { className: string | undefined; external: boolean; children: ReactNode; current?: boolean }) => ReactNode | null | undefined;
  /** A site setting's value (a mail address, a phone number, opening hours, an address). */
  setting?: (key: string) => string | null;
  /** The rows a data element reaches; null while they load or when there are none to show. */
  rows?: (element: SiteElementOf<'rows'> | SiteElementOf<'groups'> | SiteElementOf<'board'> | PriceListRows) => SiteRow[] | null;
  /** The one row a `row` element shows (by the id at the end of the address). */
  row?: (element: SiteElementOf<'row'>) => SiteRow | null;
  /** The form a form element shows: the real one for a visitor, a stand-in on the canvas, a dead one in a demo. `rowWords` says a choice in the page's language; what is sent stays the choice itself. */
  form?: (element: FormElement, words: (key: string) => string, rowWords: (value: string) => string) => ReactNode;
  /** A part drawn by the host instead of the renderer's own. Undefined keeps the renderer's. */
  part?: (element: PartElement) => ReactNode | undefined;
  /** An icon from the closed list. */
  icon?: (name: SiteIcon) => ReactNode;
  /** The visitor banner (cookies, the privacy notice), docked under the page. */
  banner?: () => ReactNode;
  /** A money value as text (`price-list`, a money field). */
  money?: (value: unknown, currency: string | undefined) => string;
  /** A date value as text. */
  date?: (value: unknown) => string;
}

export interface SiteViewProps {
  document: SiteDocument;
  /** The page to draw, by id. */
  page: string;
  /** The language asked for; words fall back per key. */
  language: string;
  /** For a visitor, on the canvas, or as a static demo. */
  mode: 'visitor' | 'canvas' | 'demo';
  /** The page's direction, when the host knows better than its language (default: the language's). */
  dir?: 'ltr' | 'rtl';
  /** Light or dark: the theme's colours for it. */
  scheme?: 'light' | 'dark';
  /**
   * Set the theme's custom properties on the root through React (the CSSOM:
   * allowed under the `/x/` policy). A static build leaves it off and ships
   * `themeCss()` as a stylesheet, since a style attribute in markup is refused.
   */
  inlineTheme?: boolean;
  slots?: SiteSlots;
  /** Classes the host adds on the root (the canvas's frame). */
  className?: string;
  /**
   * Put in front of every element id the page writes (a form's anchor, and
   * the links to it), so a host drawing the page more than once (the canvas's
   * Desktop, Tablet and Phone frames) never repeats an id. Default '': a
   * visitor's page is unchanged.
   */
  idPrefix?: string;
  /**
   * Draw the page's sections in a `<main>` landmark (default true). A host
   * that has its own `main` round the page (an app's page, a skin's, the
   * canvas's frames) passes false: the same `site-main` box, as a `div`, so a
   * page never has two.
   */
  landmark?: boolean;
}

/** What every part of the tree reads. */
export interface Ctx {
  props: SiteViewProps;
  doc: SiteDocument;
  /** The language words are read in (a one-language page's own). */
  language: string;
  /** A word as plain text; '' when no language has it. */
  text: (key: string | undefined) => string;
  canvas: boolean;
  /** The row a data element's item is drawn for. */
  row: SiteRow | null;
  /** The entry of the data element above. */
  entry: string | null;
}

/** A form's anchor id, with the host's `idPrefix` when it gives one. */
export const formAnchor = (id: string, prefix = ''): string => `${prefix}site-form-${id}`;
