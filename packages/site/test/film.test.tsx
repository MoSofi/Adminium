// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SiteElement } from '../src/document.js';
import { siteProblems } from '../src/parse.js';
import { SiteView } from '../src/render/index.js';
import { utilityCss } from '../src/resolve.js';
import { site } from './fixtures.js';

const page = (film: unknown, scroll?: string) => {
  const doc = site();
  const picture = { id: 'film', kind: 'picture', picture: { src: 'hero', decorative: true }, style: { ratio: 'photo' }, film, motion: { scroll: 'play' } } as unknown as SiteElement;
  doc.pages[0]!.sections = [{ id: 'only', kind: 'section', ...(scroll === undefined ? {} : { motion: { scroll: 'hold' } }), children: [picture] }];
  return doc;
};
const codes = (film: unknown) => siteProblems(page(film), { profile: 'site' }).map((p) => `${p.path.split('.').at(-1)!} ${p.code}`);

describe('a picture that is a film', () => {
  it('says how many frames it has and how they lie', () => {
    expect(codes({ columns: 6, count: 30 })).toEqual([]);
    expect(codes({ columns: 4, count: 16, spill: true })).toEqual([]);
    expect(codes({ columns: 12, count: 72 })).toEqual([]);
  });
  it('is refused with too many frames, with none, or with anything else said about it', () => {
    expect(codes({ columns: 13, count: 30 })).toEqual(['columns film']);
    expect(codes({ columns: 6, count: 73 })).toEqual(['count film']);
    expect(codes({ columns: 6, count: 1 })).toEqual(['count film']);
    expect(codes({ columns: 6.5, count: 12 })).toEqual(['columns film']);
    expect(codes({ columns: 6, count: 12, spill: false })).toEqual(['spill value']);
    expect(codes('fast')).toEqual(['film film']);
    expect(codes({ columns: 6, count: 12, speed: 2 })).toHaveLength(1);
  });
  it('is drawn as one sheet, its frames named by class, and the stylesheet has a class for each number', () => {
    const doc = page({ columns: 6, count: 30, spill: true });
    const html = renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" />);
    expect(html).toMatch(/class="[^"]*\bsite-film site-film-columns-6 site-film-count-30 site-film-spill\b[^"]*"/);
    expect(html).toContain('m-scroll-play');
    const css = utilityCss();
    for (const name of ['site-film-columns-1', 'site-film-columns-12', 'site-film-count-2', 'site-film-count-72']) expect(css).toContain(name);
  });
  it('plays in a section that waits', () => {
    const doc = page({ columns: 6, count: 30 }, 'hold');
    expect(siteProblems(doc, { profile: 'site' })).toEqual([]);
    expect(renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" />)).toContain('m-scroll-hold');
  });
});
