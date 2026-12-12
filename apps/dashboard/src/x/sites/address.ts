// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's addresses: which site this page is and where its addresses start
 * (the two metas the server writes in its head, `sites/serve.ts`), the
 * address after that base, the page an address shows (the home page at the
 * site's root and at its own address; a page holding one row, at its own
 * address and the row's id after it; the "not found" page, or none, for any
 * other), and the path of a page or of a row's page (after the base, each
 * part encoded).
 *
 * The `/x/` entry only notices the first meta (`../route.ts`): all of this is
 * the site's chunk, so a form's page carries none of it.
 */
import { nodesOf, type SiteDocument } from '@adminium/site';

/** What the server wrote in a site page's head: which site, and where its addresses start. */
export interface SiteHead {
  app: string;
  base: string;
}

/** The site head of this document, or null when either meta is missing or out of shape. */
export function siteHeadOf(doc: Pick<Document, 'querySelector'>): SiteHead | null {
  const app = doc.querySelector('meta[name="adminium-site"]')?.getAttribute('content');
  const base = doc.querySelector('meta[name="adminium-site-base"]')?.getAttribute('content');
  return typeof app === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(app) && typeof base === 'string' && /^(\/[a-z0-9-]+)*$/.test(base) ? { app, base } : null;
}

/** The address after the site's base, decoded, without its end slashes; null for a path outside the base or one that does not decode. */
export function addressOf(head: SiteHead, path: string): string | null {
  if (head.base !== '' && path !== head.base && !path.startsWith(`${head.base}/`)) return null;
  try {
    return decodeURIComponent(path.slice(head.base.length).replace(/^\/+|\/+$/g, ''));
  } catch {
    return null;
  }
}

/** Whether a page draws one row, by the id at the end of its address. */
function holdsRow(document: SiteDocument, page: string): boolean {
  for (const place of nodesOf(document)) if ('page' in place.home && place.home.page === page && place.node.kind === 'row') return true;
  return false;
}

/**
 * The page this address shows, and the row's id when it is a row's page
 * (`<page>/<id>`); null when no page and no "not found" page answers it.
 */
export function placeAt(document: SiteDocument, address: string): { page: string; row: string | null } | null {
  const home = document.home ?? document.pages[0]?.id ?? null;
  if (address === '') return home === null ? null : { page: home, row: null };
  const exact = document.pages.find((page) => page.address === address);
  if (exact !== undefined) return { page: exact.id, row: null };
  const cut = address.lastIndexOf('/');
  const owner = cut <= 0 ? undefined : document.pages.find((page) => page.address === address.slice(0, cut) && holdsRow(document, page.id));
  if (owner !== undefined && cut < address.length - 1) return { page: owner.id, row: address.slice(cut + 1) };
  return document.notFound === undefined ? null : { page: document.notFound, row: null };
}

/** The id of the page this address shows, or null when no page and no "not found" page answers it. */
export function pageAt(document: SiteDocument, address: string): string | null {
  return placeAt(document, address)?.page ?? null;
}

/** The path of a page of the site, by its id; null for an id the site has not. */
export function pagePath(document: SiteDocument, base: string, id: string): string | null {
  if (id === (document.home ?? document.pages[0]?.id)) return base === '' ? '/' : base;
  const page = document.pages.find((one) => one.id === id);
  if (page === undefined) return null;
  return `${base}/${page.address.split('/').map(encodeURIComponent).join('/')}`;
}

/** The path of a row's page: the page's own, then the row's id. */
export function rowPath(document: SiteDocument, base: string, id: string, row: string): string | null {
  const page = document.pages.find((one) => one.id === id);
  if (page === undefined) return null;
  return `${base}/${page.address.split('/').map(encodeURIComponent).join('/')}/${encodeURIComponent(row)}`;
}
