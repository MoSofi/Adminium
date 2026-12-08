// SPDX-License-Identifier: MIT
/**
 * THE PROFILES: which part of the grammar each kind of document may hold.
 *
 * - `site`: a whole site of a `site` app: many pages and languages, a theme,
 *   a header and a footer, data elements, forms through the app's `forms`
 *   entries, code parts; a page link names a page id; a picture names a
 *   picture spot of the app.
 * - `landing`: one page of the Pages add-on (a row holds one page, and the
 *   row's own `slug` and `language` columns win over the page's): one page,
 *   one language, no theme, no data, no parts; a page link names a Pages row
 *   key; a form is one of the forms add-on's forms; a picture names the
 *   add-on's file id; the assistant's marks live in drafts.
 * - `served`: what an app's `_pages/<address>` sends: one page, one
 *   language, pictures and page links as addresses on the shop, no form, no
 *   mark.
 * - `skin`: one page a skin package carries: pictures are package files, a
 *   link may name a route of the app, direction overrides are refused.
 *
 * Pure.
 */
import type { SiteLinkKind } from './document.js';

export const SITE_PROFILES = ['site', 'landing', 'served', 'skin'] as const;
export type SiteProfile = (typeof SITE_PROFILES)[number];

/** What a picture's `src` names, by profile. */
export type PictureSource = 'spot' | 'file' | 'address' | 'package';

export interface ProfileRules {
  /** How many pages, at least and at most. */
  pages: readonly [number, number];
  /** How many languages. */
  languages: readonly [number, number];
  /** A theme: required, or refused. */
  theme: boolean;
  /** A site-wide header and footer, a name, a home page, an icon and a logo. */
  site: boolean;
  /** Data elements (`rows`, `row`, `groups`, `board`, `field`) and `nav`. */
  data: boolean;
  /** Code parts. */
  parts: boolean;
  /** Forms: through the app's `forms` entries, one of the forms add-on's forms, or none. */
  form: 'entry' | 'add-on' | null;
  /** The link kinds a document may hold. */
  links: readonly SiteLinkKind[];
  picture: PictureSource;
  /** `ai: true` and `origin: "template"` marks. */
  marks: boolean;
  /** Direction overrides and isolates refused in words. */
  noBidi: boolean;
  /** A page's address may be left out: the row's slug, or the address it is served at, wins. */
  addressOptional: boolean;
}

export const PROFILE_RULES: Readonly<Record<SiteProfile, ProfileRules>> = {
  site: {
    pages: [1, 40],
    languages: [1, 16],
    theme: true,
    site: true,
    data: true,
    parts: true,
    form: 'entry',
    links: ['url', 'page', 'row', 'form', 'mail', 'tel'],
    picture: 'spot',
    marks: true,
    noBidi: true,
    addressOptional: false,
  },
  landing: {
    pages: [1, 1],
    languages: [1, 1],
    theme: false,
    site: false,
    data: false,
    parts: false,
    form: 'add-on',
    links: ['url', 'page', 'form'],
    picture: 'file',
    marks: true,
    noBidi: false,
    addressOptional: true,
  },
  served: {
    pages: [1, 1],
    languages: [1, 1],
    theme: false,
    site: false,
    data: false,
    parts: false,
    form: null,
    links: ['url', 'page'],
    picture: 'address',
    marks: false,
    noBidi: false,
    addressOptional: true,
  },
  skin: {
    pages: [1, 1],
    languages: [1, 1],
    theme: false,
    site: false,
    data: false,
    parts: false,
    form: null,
    links: ['url', 'page', 'route'],
    picture: 'package',
    marks: false,
    noBidi: true,
    addressOptional: true,
  },
};
