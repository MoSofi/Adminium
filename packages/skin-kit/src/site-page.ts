// SPDX-License-Identifier: MIT
/**
 * A PAGE IN THE SHOP, READ (kit 1.3): whichever format it arrives in, a
 * one-page site document the site renderer draws.
 *
 *  - A site-format page (`v: 2`, kit 1.3): read leniently in its profile
 *    (`served` from the shop's `_pages/`, `skin` from a skin package), so an
 *    element a newer engine wrote is skipped when drawn, never a reason to
 *    lose the page.
 *  - A version 1 page (a skin written for kit 1.1 or 1.2, or a shop still
 *    served version 1): checked by the version 1 checker, then converted in
 *    the browser (`siteFromV1`). A skin's stored file is never rewritten: the
 *    engine serves its bytes under their integrity, so the conversion happens
 *    here, every time it is drawn.
 *
 * Pure.
 */
import { directionOf, parseSite, siteFromV1, wordText, type SiteDocument, type SitePage } from '@adminium/site';

import { validatePage, type PageProblem } from './page.js';

export interface ShopPageOptions {
  /** A page the shop serves from `_pages/`, or a page of a skin package. */
  kind: 'served' | 'skin';
  /** The language to draw in; by default the page's own. */
  language?: string;
  /** `skin`: the app's route ids a `route` link may name. */
  routes?: readonly string[];
  /** `skin`: the package's picture files. */
  files?: ReadonlySet<string> | readonly string[];
  /** `skin`: the skin's page addresses a `page` link may name. */
  addresses?: readonly string[];
}

export type ShopPage =
  | {
      ok: true;
      /** The format it arrived in: 1 was converted here. */
      format: 1 | 2;
      document: SiteDocument;
      page: SitePage;
      /** The language it is drawn in, and its direction. */
      language: string;
      dir: 'ltr' | 'rtl';
      title: string;
      description: string;
    }
  | { ok: false; problems: PageProblem[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A page as it arrived, read into a one-page site document; every reason it can't be, otherwise. */
export function readShopPage(input: unknown, options: ShopPageOptions): ShopPage {
  const checks = { ...(options.routes === undefined ? {} : { routes: options.routes }), ...(options.files === undefined ? {} : { files: options.files }), ...(options.addresses === undefined ? {} : { addresses: options.addresses }) };
  let document: SiteDocument;
  let format: 1 | 2;
  if (isRecord(input) && input['v'] === 2) {
    const parsed = parseSite(input, { profile: options.kind, mode: 'read', ...checks });
    if (!parsed.ok) return { ok: false, problems: parsed.problems.map((p) => ({ path: p.path, message: p.message })) };
    document = parsed.document;
    format = 2;
  } else {
    const checked = validatePage(input, { kind: options.kind, ...checks });
    if (!checked.ok) return checked;
    document = siteFromV1(checked.page, { profile: options.kind, ...(options.language === undefined ? {} : { language: options.language }) });
    format = 1;
  }
  const page = document.pages[0];
  if (page === undefined) return { ok: false, problems: [{ path: 'pages', message: 'a page in the shop is one page' }] };
  const language = options.language ?? page.language ?? document.defaultLanguage;
  return {
    ok: true,
    format,
    document,
    page,
    language,
    dir: directionOf(language),
    title: wordText(document, page.title, language),
    description: wordText(document, page.description, language),
  };
}

/**
 * A page's title and description in a language, from either format, without
 * checking the rest of it (for a menu, or the document's `<head>`); null when
 * it is neither.
 */
export function shopPageHead(input: unknown, language?: string): { title: string; description: string } | null {
  if (!isRecord(input)) return null;
  if (input['v'] === 2) {
    const pages = input['pages'];
    const first = Array.isArray(pages) ? (pages[0] as unknown) : undefined;
    const words = input['words'];
    const languages = input['languages'];
    const defaultLanguage = input['defaultLanguage'];
    if (!isRecord(first) || !isRecord(words) || !Array.isArray(languages) || typeof defaultLanguage !== 'string') return null;
    const doc = { words, languages, defaultLanguage } as Pick<SiteDocument, 'words' | 'languages' | 'defaultLanguage'>;
    const lang = typeof first['language'] === 'string' ? first['language'] : (language ?? defaultLanguage);
    const key = (value: unknown) => (typeof value === 'string' ? value : undefined);
    const title = wordText(doc, key(first['title']), lang);
    return title === '' ? null : { title, description: wordText(doc, key(first['description']), lang) };
  }
  return typeof input['title'] === 'string' ? { title: input['title'], description: typeof input['description'] === 'string' ? input['description'] : '' } : null;
}
