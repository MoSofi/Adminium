// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Every Landing page this vocabulary accepts converts into the site format
 * and reads there, in the landing profile: the generator's pages are held to
 * this vocabulary's own schema first, so the property covers real pages.
 */
import { parseSite, siteFromV1, type V1Page } from '@adminium/site';
import { describe, expect, it } from 'vitest';

import { v1Generator } from '../../site/test/v1-generator.js';
import { landingPageSchema } from '../src/landing/index.js';

describe('a Landing page in the site format', () => {
  it('converts and reads, for every page the schema accepts', () => {
    for (let seed = 1; seed <= 80; seed += 1) {
      const page = v1Generator(seed, 'landing');
      const checked = landingPageSchema.safeParse(page);
      expect(checked.success ? [] : checked.error.issues.slice(0, 3), `seed ${String(seed)}`).toEqual([]);
      const doc = siteFromV1(checked.data as V1Page, { profile: 'landing', language: 'en' });
      const read = parseSite(doc, { profile: 'landing' });
      expect(read.ok ? [] : read.problems.slice(0, 3), `seed ${String(seed)}`).toEqual([]);
    }
  });

  it('carries the assistant\'s marks onto the sections', () => {
    const page = landingPageSchema.parse({
      v: 1,
      title: 'T',
      description: 'D',
      blocks: [
        { id: 'a', kind: 'heading', text: 'Hi', milo: true },
        { id: 'b', kind: 'text', text: 'There' },
      ],
    });
    const doc = siteFromV1(page as V1Page, { profile: 'landing' });
    expect(doc.pages[0]!.sections.map((section) => section.ai ?? false)).toEqual([true, false]);
  });
});
