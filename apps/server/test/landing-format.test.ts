// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A landing page in either format (`landing/format.ts`) and the seal of a
 * format 2 install (`landing/seal.ts`): an install writes the site format only
 * on a server with sites and when its manifest asks; version 1 is read for
 * good and converted by rule as it is written; a published copy is held to
 * the site format's landing profile, and a section still marked by the
 * assistant is never published. The shop's served copy leaves the form out.
 */
import { siteFromV1, type SiteDocument } from '@adminium/site';
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';

import { claimsSiteFormat, factsOf, landingFormatOf, readStoredPage, servedSiteOf, siteOfStored, storedHasMarks } from '../src/landing/format.js';
import { landingPagesFormat, markedSiteDraft, sealLandingWrite, type LandingSealInput } from '../src/landing/seal.js';
import { useSites } from '../src/sites/document.js';

const V1 = {
  v: 1,
  title: 'Open day',
  description: 'Sit in the new booths.',
  picture: { file: 'share', alt: 'The showroom' },
  blocks: [
    { id: 'hero', kind: 'hero', heading: 'Open day', text: 'In Leeds.', picture: { file: 'room', alt: 'The room' }, button: { label: 'Book', link: { kind: 'form' } } },
    { id: 'more', kind: 'button', label: 'Our story', link: { kind: 'page', key: '7' } },
    { id: 'away', kind: 'button', label: 'Map', link: { kind: 'url', href: 'https://maps.example/leeds' } },
    { id: 'form', kind: 'form', addOn: 'forms', form: '3' },
  ],
};
const SITE = siteFromV1(V1 as never, { profile: 'landing', language: 'en' });
const NOW = '2026-12-09T10:00:00.000Z';

function sites(on: boolean): void {
  useSites(on);
  onTestFinished(() => useSites(false));
}
afterEach(() => useSites(false));

const manifest = (format?: 1 | 2) => ({ kind: 'add-on', addOn: { landing: { pages: 'pages', funnels: 'funnels', ...(format === undefined ? {} : { format }) } } }) as never;

describe('the format of an install', () => {
  it('is 2 only where the server has sites and the manifest asks for it', () => {
    expect(landingFormatOf(manifest(2))).toBe(1);
    sites(true);
    expect([landingFormatOf(manifest(2)), landingFormatOf(manifest(1)), landingFormatOf(manifest())]).toEqual([2, 1, 1]);
    const installs = { keys: () => ['pages-a'], installed: () => ({ manifest: manifest(2) }), tableOf: () => 't1' } as never;
    expect([landingPagesFormat(installs, 'c', 't1'), landingPagesFormat(installs, 'c', 't2')]).toEqual([2, 1]);
  });

  it('reads version 1 always and the site format only with sites, as text or an object', () => {
    expect(readStoredPage(V1)?.format).toBe(1);
    expect(readStoredPage(SITE)).toBeNull();
    sites(true);
    expect(readStoredPage(JSON.stringify(SITE))?.format).toBe(2);
    expect(readStoredPage('{"v":2,')).toBeNull();
    expect(readStoredPage({ v: 2, pages: [] })).toBeNull();
    expect([claimsSiteFormat(SITE), claimsSiteFormat(V1), claimsSiteFormat('x')]).toEqual([true, false, false]);
    const v1 = readStoredPage(V1)!;
    expect(siteOfStored(v1, 'en').v).toBe(2);
    expect(storedHasMarks(v1)).toBe(false);
    const marked = readStoredPage({ ...SITE, pages: [{ ...SITE.pages[0]!, sections: SITE.pages[0]!.sections.map((one) => ({ ...one, ai: true })) }] })!;
    expect(storedHasMarks(marked)).toBe(true);
  });

  it('reads the same facts of a page in either format', () => {
    const one = factsOf(V1 as never, 'en');
    const two = factsOf(SITE, 'en');
    expect(one).toEqual({ title: 'Open day', description: 'Sit in the new booths.', picture: 'share', pictures: ['share', 'room'], pageKeys: ['7'], links: ['form', 'page:7', 'https://maps.example/leeds'], forms: [{ addOn: 'forms', form: '3' }] });
    expect({ ...two, links: [...two.links].sort(), pictures: [...two.pictures].sort() }).toEqual({ ...one, links: [...one.links].sort(), pictures: [...one.pictures].sort() });
  });

  it('serves the shop the site format without its form, its links and pictures at their addresses', () => {
    const served = servedSiteOf({ ...SITE, pages: [{ ...SITE.pages[0]!, sections: SITE.pages[0]!.sections.map((one) => ({ ...one, ai: true as const })) }] }, (file) => `/_pages/open-day/pictures/${file}`, (key) => (key === '7' ? 'our-story' : null));
    const facts = factsOf(served, 'en');
    expect(facts.forms).toEqual([]);
    expect(facts.links).toEqual(['page:our-story', 'https://maps.example/leeds']);
    expect(facts.pictures).toContain('/_pages/open-day/pictures/room');
    expect(JSON.stringify(served)).not.toContain('"ai"');
    const gone = factsOf(servedSiteOf(SITE, (file) => file, () => null), 'en');
    expect(gone.pageKeys).toEqual([]);
  });
});

const STORED = { id: 1, slug: 'open-day', state: 'draft', language: 'de', draft: null, published: null, published_at: null, updated_at: '2026-12-01T00:00:00Z' };
const seal = (values: Record<string, unknown>, more: Partial<LandingSealInput> = {}) =>
  sealLandingWrite({ action: 'update', table: 'main.pages', values, stored: async () => STORED, assistant: false, now: () => NOW, slugTaken: async () => false, format: 2, ...more });
const reasonOf = async (promise: Promise<unknown>): Promise<unknown> => {
  try {
    await promise;
    return 'written';
  } catch (error) {
    return (error as { details?: { reason?: unknown } }).details?.reason;
  }
};

describe('the seal of a format 2 install', () => {
  it('publishes a clean site-format page, and the engine says when', async () => {
    sites(true);
    expect(await seal({ state: 'live', published: SITE })).toEqual({ state: 'live', published: SITE, published_at: NOW });
  });

  it('converts a version 1 draft or published copy as it is written, in the row\'s language and the column\'s encoding', async () => {
    sites(true);
    const out = await seal({ draft: JSON.stringify(V1), state: 'live', published: V1 });
    expect(typeof out['draft']).toBe('string');
    expect(JSON.parse(out['draft'] as string)).toMatchObject({ v: 2, defaultLanguage: 'de' });
    expect(out['published']).toMatchObject({ v: 2, defaultLanguage: 'de' });
    expect(out['published_at']).toBe(NOW);
  });

  it('refuses a copy that is no page, or still marked (a marked version 1 copy too)', async () => {
    sites(true);
    expect(await reasonOf(seal({ state: 'live', published: { ...SITE, pages: [{ ...SITE.pages[0]!, sections: [{ id: 'x', kind: 'section', children: [{ id: 'y', kind: 'carousel' }] }] }] } }))).toBe('landing-unparsable');
    const marked = { ...SITE, pages: [{ ...SITE.pages[0]!, sections: SITE.pages[0]!.sections.map((one, i) => (i === 0 ? { ...one, ai: true } : one)) }] };
    expect(await reasonOf(seal({ state: 'live', published: marked }))).toBe('landing-marked');
    expect(await reasonOf(seal({ state: 'live', published: { ...V1, blocks: [{ ...V1.blocks[1], milo: true }] } }))).toBe('landing-marked');
    expect(await reasonOf(seal({ state: 'live', published: SITE, slug: 'api' }))).toBe('landing-slug');
  });

  it('lets the assistant write a draft only, marking each section it adds or changes', async () => {
    sites(true);
    expect(await reasonOf(seal({ state: 'live' }, { assistant: true }))).toBe('landing-assistant');
    // A version 1 draft (Milo drafts in it) is converted; with nothing stored every section is new.
    const fresh = (await seal({ draft: V1 }, { assistant: true }))['draft'] as SiteDocument;
    expect(fresh.pages[0]!.sections.every((one) => one.ai === true)).toBe(true);
    // Against a stored draft, only what changed is marked; a word changed changes its section.
    const before = { ...STORED, draft: SITE };
    const words = structuredClone(SITE);
    const key = Object.keys(words.words['en']!).find((one) => one.startsWith('b.away'))!;
    words.words['en']![key] = 'The map';
    const after = (await seal({ draft: words }, { assistant: true, stored: async () => before }))['draft'] as SiteDocument;
    expect(after.pages[0]!.sections.filter((one) => one.ai === true).map((one) => one.id)).toEqual(['away']);
    // A mark already there is never taken off.
    const kept = markedSiteDraft(SITE, { ...SITE, pages: [{ ...SITE.pages[0]!, sections: SITE.pages[0]!.sections.map((one) => (one.id === 'hero' ? { ...one, ai: true } : one)) }] });
    expect(kept.pages[0]!.sections.filter((one) => one.ai === true).map((one) => one.id)).toEqual(['hero']);
  });

  it('switches a page off without reading it', async () => {
    sites(true);
    expect(await seal({ state: 'off' }, { stored: async () => Promise.reject(new Error('not read')) })).toEqual({ state: 'off' });
  });
});
