// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE LANDING ADAPTER'S DOCUMENT.
 *
 * A landing page's row holds its working copy in `draft` (and what visitors
 * see in `published`). The canvas opens it as a one-page site document in the
 * `landing` profile:
 *
 * - a version 2 document is read as it is (lenient read: a kind this build
 *   doesn't know is kept, never dropped);
 * - a version 1 page (every page made before the switch) is converted by the version 1
 *   converter, and the canvas says once that it was made in the older editor;
 *   visitors see no change until it is published;
 * - an unreadable draft opens the published copy, else an empty page, and says
 *   the stored copy could not be read.
 *
 * Milo's draft comes back as a version 1 page with every block marked; it is
 * converted the same way and put in as the site format's operations, so Undo takes it back
 * and its marks stay on until a person says "Looks right" (the seal refuses
 * to publish a marked page).
 */
import { isLandingSlug, parseLandingPage } from '@adminium/add-on-contracts/landing';
import { aiMarked, parseSite, siteFromV1, type SiteDocument, type SiteOp, type V1Page } from '@adminium/site';

export type Opened = { document: SiteDocument; from: 'v2' | 'v1' | 'empty'; unreadable: boolean };

function jsonOf(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

/** One stored copy as a landing document, or null when it is neither version. */
function readCopy(stored: unknown, row: { name: string; slug: string; language: string }): { document: SiteDocument; from: 'v1' | 'v2' } | null {
  const value = jsonOf(stored);
  if (!isRecord(value)) return null;
  if (value['v'] === 2) {
    const parsed = parseSite(value, { profile: 'landing', mode: 'read' });
    return parsed.ok ? { document: parsed.document, from: 'v2' } : null;
  }
  const v1 = parseLandingPage(value);
  if (!v1.ok) return null;
  return { document: siteFromV1(v1.page as unknown as V1Page, { profile: 'landing', language: row.language || 'en', ...(isLandingSlug(row.slug) ? { address: row.slug } : {}) }), from: 'v1' };
}

/** An empty page with the row's name as its title. */
export function emptyLanding(row: { name: string; language: string }): SiteDocument {
  return siteFromV1({ v: 1, title: row.name.trim() === '' ? '-' : row.name.slice(0, 120), description: '', blocks: [] }, { profile: 'landing', language: row.language || 'en' });
}

export function openLanding(row: { name: string; slug: string; language: string; draft: unknown; published: unknown }): Opened {
  const draft = row.draft === null || row.draft === undefined ? null : readCopy(row.draft, row);
  if (draft !== null) return { ...draft, unreadable: false };
  const published = row.published === null || row.published === undefined ? null : readCopy(row.published, row);
  const unreadable = row.draft !== null && row.draft !== undefined;
  if (published !== null) return { ...published, unreadable };
  return { document: emptyLanding(row), from: 'empty', unreadable };
}

/**
 * Milo's draft (a version 1 page, every block marked) as operations on the
 * open document: its sections in place of the page's, its words added. Ids
 * the page still uses are left to the converter's own (`b.<block>`), so a
 * second draft replaces the first section by section.
 */
export function draftOps(document: SiteDocument, draft: unknown, language: string): SiteOp[] | null {
  const page = document.pages[0];
  if (page === undefined) return null;
  // A format 2 install is answered the site format already (its marks on its sections); a format 1 install, version 1.
  const value = jsonOf(draft);
  let next: SiteDocument;
  if ((value as { v?: unknown } | null)?.v === 2) {
    const read = parseSite(value, { profile: 'landing', mode: 'read' });
    if (!read.ok) return null;
    next = read.document;
  } else {
    const parsed = parseLandingPage(value);
    if (!parsed.ok) return null;
    next = siteFromV1(parsed.page as unknown as V1Page, { profile: 'landing', language, pageId: page.id });
  }
  const sections = next.pages[0]?.sections ?? [];
  const ops: SiteOp[] = page.sections.map((section) => ({ op: 'remove', target: { node: section.id } }));
  sections.forEach((section, index) => ops.push({ op: 'insert', into: { page: page.id }, index, item: section }));
  for (const [lang, words] of Object.entries(next.words)) for (const [key, value] of Object.entries(words)) ops.push({ op: 'word', language: lang, key, value });
  return ops;
}

export type PublishProblem = 'marked' | 'slug' | 'unreadable';

/** What stops a Publish before it is sent (the seal says the same, after). */
export function publishProblems(document: SiteDocument, slug: string, unreadable: boolean): PublishProblem[] {
  const out: PublishProblem[] = [];
  if (aiMarked(document).length > 0) out.push('marked');
  if (!isLandingSlug(slug)) out.push('slug');
  if (unreadable) out.push('unreadable');
  return out;
}

/** The seal's refusal (`details.reason`) as the problem it names. */
export function sealProblem(reason: unknown): PublishProblem | null {
  if (reason === 'landing-marked') return 'marked';
  if (reason === 'landing-slug') return 'slug';
  if (reason === 'landing-unparsable') return 'unreadable';
  return null;
}

