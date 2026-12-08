// SPDX-License-Identifier: MIT
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { siteFromV1, type FromV1Options, type V1Block, type V1Page } from '../src/convert.js';
import { SITE_CAPS } from '../src/document.js';
import { parseSite } from '../src/parse.js';
import { SiteView } from '../src/render/index.js';
import { findNode, nodesOf } from '../src/walk.js';
import { paragraphsOf } from '../src/words.js';
import { pageProblems } from '../../skin-kit/src/page.js';
import { SERVED_STORY, SKIN_STORY, SKIN_VISITING, STORY_FILES } from '../../skin-kit/test/fixtures/our-story.js';
import { v1Generator } from './v1-generator.js';

const reads = (page: V1Page, options: FromV1Options) => {
  const doc = siteFromV1(page, options);
  const parsed = parseSite(doc, { profile: options.profile });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems.slice(0, 5)));
  return doc;
};

const ALL: V1Page = {
  v: 1,
  title: 'Garden Club',
  description: 'Weekly walks and a seed swap.',
  picture: { file: 'share', alt: 'A garden path' },
  blocks: [
    { id: 'hero', kind: 'hero', heading: 'Walk with us', text: 'Every Saturday.\nAll welcome.\n\nBring boots.', button: { label: 'Join', link: { kind: 'form' } }, picture: { file: 'path', decorative: true }, milo: true },
    { id: 'h', kind: 'heading', text: 'What we do' },
    { id: 't', kind: 'text', text: 'One.\n\nTwo.\n  \nThree.' },
    { id: 'p', kind: 'picture', picture: { file: 'map', alt: 'A map' } },
    { id: 'b', kind: 'button', label: 'Read more', link: { kind: 'url', href: 'https://example.org/club' } },
    { id: 'c', kind: 'columns', columns: [{ heading: 'Walks', text: 'Ten miles.' }, { text: 'Seeds.', picture: { file: 'seeds', alt: 'Seeds' } }] },
    { id: 'f', kind: 'features', items: [{ icon: 'leaf', heading: 'Green', text: 'Lots.' }, { heading: 'Kind', text: 'Very.' }] },
    { id: 'f2', kind: 'features', title: 'More', items: [{ heading: 'Under', text: 'A title.' }] },
    { id: 'q', kind: 'quote', text: 'Best club.', who: 'A member' },
    { id: 'qa', kind: 'questions', title: 'Questions', items: [{ question: 'Dogs?', answer: 'Yes.\n\nOn a lead.' }] },
    { id: 's', kind: 'spacer', size: 'l' },
    { id: 'form', kind: 'form', addOn: 'forms', form: 'join' },
    { id: 'b2', kind: 'button', label: 'Other page', link: { kind: 'page', key: 'about' } },
  ],
};

describe('siteFromV1', () => {
  it('makes a section a block, keeping ids, levels, marks and words', () => {
    const doc = reads(ALL, { profile: 'landing', language: 'de' });
    expect(doc.languages).toEqual(['de']);
    const page = doc.pages[0]!;
    expect(page.sections.map((s) => s.id)).toEqual(ALL.blocks.map((b) => b.id));
    expect(page.picture).toEqual({ src: 'share', alt: 'page.picture.alt' });
    const words = doc.words['de']!;
    expect(words['page.title']).toBe('Garden Club');
    // Levels: the hero's heading is the page's one h1; other blocks' headings are h2; under a titled block, h3.
    const levels = [...nodesOf(doc)].flatMap(({ node }) => (node.kind === 'text' && node.as === 'heading' ? [`${String(words[node.text])}:${String(node.level)}`] : []));
    expect(levels).toEqual(['Walk with us:1', 'What we do:2', 'Walks:2', 'Green:2', 'Kind:2', 'More:2', 'Under:3', 'Questions:2']);
    expect(findNode(doc, 'hero')!.node.ai).toBe(true);
    expect(findNode(doc, 'h')!.node.ai).toBeUndefined();
    expect(findNode(doc, 'form-1')!.node).toMatchObject({ kind: 'form', addOn: 'forms', form: 'join' });
    expect(words['b.qa.items.0.question']).toBe('Dogs?');
    expect(words['b.f.items.0.heading']).toBe('Green');
  });

  it('makes the main heading from a Heading block when there is no Hero', () => {
    // A served page's pictures are addresses on the shop's site.
    const served = JSON.parse(JSON.stringify(ALL).replace(/"file":"([a-z]+)"/g, '"file":"/pages/$1.webp"')) as V1Page;
    const doc = reads({ ...served, blocks: served.blocks.filter((b) => b.kind !== 'hero' && b.kind !== 'form') }, { profile: 'served' });
    expect(findNode(doc, 'h-1')!.node).toMatchObject({ level: 1 });
    expect(doc.languages).toEqual(['en']);
  });

  it('never gives a part an id another block has', () => {
    const blocks: V1Block[] = [
      { id: 'a', kind: 'heading', text: 'x' },
      { id: 'a-1', kind: 'heading', text: 'y' },
      { id: 'x'.repeat(40), kind: 'text', text: 'z' },
    ];
    const doc = reads({ v: 1, title: 't', description: 'd', blocks }, { profile: 'landing' });
    const ids = [...nodesOf(doc)].map(({ node }) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('a-2');
    expect(ids.every((id) => id.length <= 40)).toBe(true);
  });

  it('draws what version 1 drew: paragraphs, the form link, the picture', () => {
    const doc = reads(ALL, { profile: 'landing' });
    const html = renderToStaticMarkup(<SiteView document={doc} page="page" language="en" mode="visitor" slots={{ form: () => <form /> }} />);
    expect(html).toContain('<div class="site-paragraph site-paragraphs"><p class="site-paragraph-part">Every Saturday.<br/>All welcome.</p><p class="site-paragraph-part">Bring boots.</p></div>');
    expect(html).toContain('<p class="site-paragraph-part">Three.</p>');
    expect(html).toContain('href="#site-form-form-1"');
    expect(html).toContain('href="https://example.org/club"');
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<details/g)).toHaveLength(1);
  });

  it('reads a skin page with its routes and its language', () => {
    const page: V1Page = {
      v: 1,
      title: 'قصتنا',
      description: 'عن المتجر',
      language: 'ar',
      blocks: [
        { id: 'h', kind: 'hero', heading: 'مرحبا', text: 'نص', button: { label: 'تسوق', link: { kind: 'route', to: 'shop' } }, picture: { file: 'pics/hero.webp', alt: 'صورة' } },
        { id: 'b', kind: 'button', label: 'حول', link: { kind: 'page', key: 'about' } },
      ],
    };
    const doc = reads(page, { profile: 'skin', address: 'our-story' });
    expect(doc.languages).toEqual(['ar']);
    expect(doc.pages[0]!.address).toBe('our-story');
    expect(parseSite(doc, { profile: 'skin', routes: ['shop'], addresses: ['our-story', 'about'], files: ['pics/hero.webp'] }).ok).toBe(true);
  });
});

describe('paragraphs', () => {
  it('splits plain words and runs at blank lines', () => {
    expect(paragraphsOf('a\nb\n\n  \n c \n\n')).toEqual(['a\nb', 'c']);
    expect(paragraphsOf([{ text: 'one ' }, { text: 'two\n\nthree', strong: true }, { text: ' four\n\n' }])).toEqual([
      [{ text: 'one ' }, { text: 'two', strong: true }],
      [{ text: 'three', strong: true }, { text: ' four' }],
    ]);
    expect(paragraphsOf([{ text: '\n\n' }])).toEqual([]);
  });
});

describe('property: every valid version 1 page converts and reads', () => {
  for (const profile of ['landing', 'served', 'skin'] as const)
    it(`in the ${profile} profile`, () => {
      let largest = 0;
      for (let seed = 1; seed <= 60; seed += 1) {
        const page = v1Generator(seed, profile);
        // The generator writes only what version 1 accepts (the kit's checks are version 1's, for its two kinds).
        if (profile !== 'landing') expect(pageProblems(page, { kind: profile }), `seed ${String(seed)}`).toEqual([]);
        const doc = siteFromV1(page, { profile, language: 'fr' });
        const parsed = parseSite(doc, { profile });
        expect(parsed.ok ? [] : parsed.problems.slice(0, 3), `seed ${String(seed)}`).toEqual([]);
        largest = Math.max(largest, [...nodesOf(doc)].length);
      }
      // The worst page stays well inside the caps.
      expect(largest).toBeGreaterThan(300);
      expect(largest).toBeLessThan(SITE_CAPS.nodesPerPage);
    });
});

describe('the kit\'s own pages', () => {
  it('convert and read, served and in a skin', () => {
    const served = reads(SERVED_STORY as V1Page, { profile: 'served' });
    expect(served.languages).toEqual(['en-GB']);
    for (const page of [SKIN_STORY, SKIN_VISITING]) {
      const doc = siteFromV1(page as V1Page, { profile: 'skin' });
      expect(parseSite(doc, { profile: 'skin', files: STORY_FILES, routes: ['shop'], addresses: ['our-story', 'visiting'] })).toMatchObject({ ok: true });
    }
  });
});
