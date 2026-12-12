// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LANDING PAGE IN EITHER FORMAT.
 *
 * A landing page is stored in the version 1 vocabulary
 * (`@adminium/add-on-contracts/landing`) or, from the switch, in the site
 * format's landing profile (`@adminium/site`). Which one an install writes is
 * decided per install by its manifest (`addOn.landing.format: 2`), and only
 * on a server that has sites (`ADMINIUM_EXPERIMENTAL_SITES`, on by default);
 * where the host turned them off every install is format 1 and nothing here
 * reads the site format.
 *
 * Version 1 is read as input for good: a format 2 install still receives v1
 * writes (an open old editor, a file brought in, a rule, a restore), and the
 * seal converts each by rule (`siteFromV1`). A visitor is never sent v1 on a
 * server with sites: what the catalog serves is a site document, converted
 * when the row holds v1.
 *
 * Pure but for the switch it reads.
 */
import { hasMiloMarks, parseLandingPage, type LandingPage } from '@adminium/add-on-contracts/landing';
import { landingOf, type AddOnManifest } from '@adminium/manifest';
import { childrenOf, hasAiMarks, linksOf, nodesOf, pageHead, parseSite, picturesOf, siteFromV1, type SiteDocument, type SiteElement, type SiteLink, type SitePicture, type SiteSection } from '@adminium/site';

import { sitesEnabled } from '../sites/document.js';

/** The format an install writes its pages in. */
export type LandingFormat = 1 | 2;

/** An install's format: 2 only where the server has sites and its manifest asks for the site format. */
export function landingFormatOf(manifest: AddOnManifest): LandingFormat {
  return sitesEnabled() && landingOf(manifest)?.format === 2 ? 2 : 1;
}

/** A page as stored: a version 1 page, or (on a server with sites) a site document in the landing profile. */
export type StoredPage = { format: 1; page: LandingPage } | { format: 2; site: SiteDocument };

/** A JSON column's value as stored: an object, or its text on SQLite. */
function jsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

/** Whether a stored value claims the site format (`v: 2`), whatever else it holds. */
export function claimsSiteFormat(value: unknown): boolean {
  const parsed = jsonValue(value);
  return typeof parsed === 'object' && parsed !== null && (parsed as { v?: unknown }).v === 2;
}

/**
 * A stored page read whole: version 1 always; the site format only on a
 * server with sites, strictly (`write`, as the seal holds a publish) or
 * leniently (`read`, as a visitor's page is drawn: what a newer engine wrote
 * is kept). Null for anything else.
 */
export function readStoredPage(value: unknown, mode: 'read' | 'write' = 'read'): StoredPage | null {
  const v1 = parseLandingPage(value);
  if (v1.ok) return { format: 1, page: v1.page };
  if (!sitesEnabled() || !claimsSiteFormat(value)) return null;
  const site = parseSite(jsonValue(value), { profile: 'landing', mode });
  return site.ok ? { format: 2, site: site.document } : null;
}

/** A version 1 page in the site format's landing profile (its marks carried onto its sections). */
export function landingSiteOf(page: LandingPage, language: string): SiteDocument {
  return siteFromV1(page as never, { profile: 'landing', language });
}

/** A stored page as the site format, converting version 1. */
export function siteOfStored(stored: StoredPage, language: string): SiteDocument {
  return stored.format === 2 ? stored.site : landingSiteOf(stored.page, language);
}

/** Whether a stored page still carries the assistant's mark: such a page is never published or served. */
export function storedHasMarks(stored: StoredPage): boolean {
  return stored.format === 1 ? hasMiloMarks(stored.page) : hasAiMarks(stored.site);
}

/** A page the engine serves: version 1 on a server without sites, the site format on one with them. */
export type ServedLanding = LandingPage | SiteDocument;

/** Whether a served page is in the site format. */
export function isSitePage(page: ServedLanding): page is SiteDocument {
  return (page as { v?: unknown }).v === 2;
}

/** What the engine reads of a page, in either format. */
export interface PageFacts {
  title: string;
  description: string;
  /** The sharing picture's file, if any. */
  picture: string | undefined;
  /** Every file the page names, once each, the sharing picture first. */
  pictures: string[];
  /** The keys of the pages its links name, once each, in order. */
  pageKeys: string[];
  /** Its links as the operator's scan lists them: `https:` addresses, `page:<key>`, `form`. */
  links: string[];
  /** Its forms, by forms add-on and form key, in order. */
  forms: { addOn: string; form: string }[];
}

const once = (items: string[]): string[] => [...new Set(items)];

/** What the engine reads of a served page, in its own language. */
export function factsOf(page: ServedLanding, language: string): PageFacts {
  if (!isSitePage(page)) {
    const pictures: string[] = [];
    const add = (file: string | undefined) => {
      if (file !== undefined && !pictures.includes(file)) pictures.push(file);
    };
    add(page.picture?.file);
    const links: { kind: string; href?: string; key?: string }[] = [];
    const forms: { addOn: string; form: string }[] = [];
    for (const block of page.blocks) {
      if (block.kind === 'hero') add(block.picture?.file);
      if (block.kind === 'picture') add(block.picture.file);
      if (block.kind === 'columns') for (const one of block.columns) add(one.picture?.file);
      if (block.kind === 'hero' && block.button !== undefined) links.push(block.button.link);
      if (block.kind === 'button') links.push(block.link);
      if (block.kind === 'form') forms.push({ addOn: block.addOn, form: block.form });
    }
    return {
      title: page.title,
      description: page.description,
      picture: page.picture?.file,
      pictures,
      pageKeys: once(links.flatMap((link) => (link.kind === 'page' && link.key !== undefined ? [link.key] : []))),
      links: once(links.map((link) => (link.kind === 'url' ? (link.href ?? '') : link.kind === 'page' ? `page:${link.key ?? ''}` : 'form'))),
      forms,
    };
  }
  const first = page.pages[0];
  const head = first === undefined ? { title: '', description: '' } : pageHead(page, first, language);
  const forms: { addOn: string; form: string }[] = [];
  for (const { node } of nodesOf(page)) if (node.kind === 'form' && 'addOn' in node) forms.push({ addOn: node.addOn, form: node.form });
  const links = linksOf(page).map(({ link }) => link);
  return {
    title: head.title,
    description: head.description,
    picture: first?.picture?.src,
    pictures: picturesOf(page).map((one) => one.src),
    pageKeys: once(links.flatMap((link) => (link.kind === 'page' ? [link.page] : []))),
    links: once(links.flatMap((link) => (link.kind === 'url' ? [link.href] : link.kind === 'page' ? [`page:${link.page}`] : link.kind === 'form' ? ['form'] : []))),
    forms,
  };
}

/**
 * A landing site document as a shop draws it inside itself (the kit's served
 * profile): no form and no button or link to one, no mark, each link to
 * another page that page's address (`addressOf`; one with none left out), and
 * each picture its address (`pictureOf`).
 */
export function servedSiteOf(site: SiteDocument, pictureOf: (file: string) => string, addressOf: (key: string) => string | null): SiteDocument {
  const picture = (one: SitePicture): SitePicture => ({ ...one, src: pictureOf(one.src) });
  const link = (to: SiteLink): SiteLink | null => {
    if (to.kind === 'url') return to;
    if (to.kind === 'page') {
      const address = addressOf(to.page);
      return address === null ? null : { kind: 'page', page: address };
    }
    return null;
  };
  const element = (node: SiteElement): SiteElement | null => {
    const { ai: _ai, ...rest } = node as SiteElement & { ai?: true };
    const out = rest as SiteElement;
    if (out.kind === 'form') return null;
    if (out.kind === 'button' || out.kind === 'link') {
      const to = link(out.link);
      return to === null ? null : ({ ...out, link: to } as SiteElement);
    }
    if (out.kind === 'picture') return { ...out, picture: picture(out.picture) } as SiteElement;
    const children = childrenOf(out);
    return children === null ? out : ({ ...out, children: children.map(element).filter((one): one is SiteElement => one !== null) } as SiteElement);
  };
  const section = (one: SiteSection): SiteSection => {
    const { ai: _ai, ...rest } = one as SiteSection & { ai?: true };
    return { ...rest, children: one.children.map(element).filter((child): child is SiteElement => child !== null) } as SiteSection;
  };
  return {
    ...site,
    pages: site.pages.map((page) => ({ ...page, ...(page.picture === undefined ? {} : { picture: picture(page.picture) }), sections: page.sections.map(section) })),
    ...(site.header === undefined ? {} : { header: section(site.header) }),
    ...(site.footer === undefined ? {} : { footer: section(site.footer) }),
  };
}
