// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { SiteElement } from '../src/document.js';
import { siteProblems } from '../src/parse.js';
import { picturesOf } from '../src/walk.js';
import { SiteView } from '../src/render/index.js';
import { framesAt, sheetsAt } from '../src/render/films.js';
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
    expect(codes({ columns: 4, count: 16, spill: 44 })).toEqual([]);
    expect(codes({ columns: 12, count: 72 })).toEqual([]);
  });
  it('is refused with too many frames, with none, or with anything else said about it', () => {
    expect(codes({ columns: 13, count: 30 })).toEqual(['columns film']);
    expect(codes({ columns: 6, count: 73 })).toEqual(['count film']);
    expect(codes({ columns: 6, count: 1 })).toEqual(['count film']);
    expect(codes({ columns: 6.5, count: 12 })).toEqual(['columns film']);
    expect(codes({ columns: 6, count: 12, spill: true })).toEqual(['spill film']);
    expect(codes({ columns: 6, count: 12, spill: 61 })).toEqual(['spill film']);
    expect(codes('fast')).toEqual(['film film']);
    expect(codes({ columns: 6, count: 12, speed: 2 })).toHaveLength(1);
  });
  it('is drawn as one sheet, its frames named by class, and the stylesheet has a class for each number', () => {
    const doc = page({ columns: 6, count: 30, spill: 44 });
    const html = renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" />);
    expect(html).toMatch(/class="[^"]*\bsite-film site-film-columns-6 site-film-count-30 site-film-spill site-film-spill-44\b[^"]*"/);
    expect(html).toContain('m-scroll-play');
    const css = utilityCss();
    for (const name of ['site-film-columns-1', 'site-film-columns-12', 'site-film-count-2', 'site-film-count-72', 'site-film-spill-10', 'site-film-spill-60']) expect(css).toContain(name);
  });
  it('may lie on several sheets, each a picture of the site, its first frame alone on the canvas', () => {
    const long = { columns: 4, count: 64, sheets: ['turn-2', 'turn-3'] };
    expect(codes(long)).toEqual([]);
    expect(codes({ ...long, count: 144 })).toEqual([]);
    expect(codes({ ...long, count: 145 })).toEqual(['count film']);
    expect(codes({ ...long, sheets: [] })).toEqual(['sheets film']);
    expect(codes({ ...long, sheets: Array.from({ length: 12 }, (_, i) => `turn-${i}`) })).toEqual(['sheets film']);
    const doc = page(long);
    expect(picturesOf(doc).map((one) => one.src)).toEqual(expect.arrayContaining(['hero', 'turn-2', 'turn-3']));
    const picture = (one: { src: string }) => <img src={`/${one.src}`} alt="" />;
    const html = renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" slots={{ picture }} />);
    expect(html).toContain('data-film="64 4 22"');
    expect(html).toMatch(/site-film-count-22 site-film-long/);
    expect(html).toMatch(/<span class="site-film-sheets" hidden="">.*turn-2.*turn-3.*<\/span>/);
    expect(renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="canvas" slots={{ picture }} />)).not.toContain('turn-2');
  });
  it('may say how its things travel, with a picture for every sheet', () => {
    const film = { columns: 4, count: 8, sheets: ['turn-2'], moves: { pictures: ['turn-m', 'turn-2-m'], reach: 0.08 } };
    expect(codes(film)).toEqual([]);
    expect(codes({ columns: 4, count: 8, moves: { pictures: ['turn-m'], reach: 0.08 } })).toEqual([]);
    expect(codes({ ...film, moves: { pictures: ['turn-m'], reach: 0.08 } })).toEqual(['moves film']);
    expect(codes({ ...film, moves: 'far' })).toEqual(['moves film']);
    expect(codes({ ...film, moves: { ...film.moves, reach: 0 } })).toEqual(['reach film']);
    expect(codes({ ...film, moves: { ...film.moves, reach: 1.1 } })).toEqual(['reach film']);
    expect(codes({ ...film, moves: { ...film.moves, pictures: ['turn-m', '../m'] } })).toHaveLength(1);
    const doc = page(film);
    expect(picturesOf(doc).map((one) => one.src)).toEqual(expect.arrayContaining(['turn-2', 'turn-m', 'turn-2-m']));
    const picture = (one: { src: string }) => <img src={`/${one.src}`} alt="" />;
    const html = renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" slots={{ picture }} />);
    expect(html).toContain('data-film="8 4 4 0.08"');
    expect(html).toMatch(/<span class="site-film-sheets" hidden="">.*turn-2.*turn-m.*turn-2-m.*<\/span>/);
  });
  it('glides between two frames and stands on one', () => {
    expect(framesAt(3, 30)).toEqual({ from: 3, to: 3, share: 0 });
    expect(framesAt(3.5, 30)).toEqual({ from: 3, to: 4, share: 0.5 });
    expect(framesAt(40, 30)).toEqual({ from: 29, to: 29, share: 0 });
    expect(framesAt(-1, 30)).toEqual({ from: 0, to: 0, share: 0 });
  });
  it('holds its own sheet and the ones beside it', () => {
    expect(sheetsAt(0, 8, 8)).toEqual([0, 1]);
    expect(sheetsAt(17, 8, 8)).toEqual([2, 1, 3]);
    expect(sheetsAt(23, 8, 8)).toEqual([2, 3, 1]);
    expect(sheetsAt(63, 8, 8)).toEqual([7, 6]);
    expect(sheetsAt(5, 30, 1)).toEqual([0]);
  });
  it('plays in a section that waits', () => {
    const doc = page({ columns: 6, count: 30 }, 'hold');
    expect(siteProblems(doc, { profile: 'site' })).toEqual([]);
    expect(renderToStaticMarkup(<SiteView document={doc} page="home" language="en" mode="visitor" />)).toContain('m-scroll-hold');
  });
});
