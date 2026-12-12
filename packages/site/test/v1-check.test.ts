// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { isPageAddress, isPageHref, pageDirection, pageFiles, pageMainHeading, pageParagraphs, pageProblems, validatePage, type PageCheckOptions, type PageDocument } from '../src/v1-check.js';
import { SERVED_PICTURES, SERVED_STORY, SKIN_STORY, STORY_FILES } from '../../skin-kit/test/fixtures/our-story.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- documents built freely
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const SERVED: PageCheckOptions = { kind: 'served' };
const SKIN: PageCheckOptions = { kind: 'skin', files: STORY_FILES, routes: ['shop', 'about'], addresses: ['our-story', 'visiting'] };

/** The page with one change, and what is said of it. */
function said(page: unknown, change: (page: Doc) => void, options: PageCheckOptions = SERVED): string[] {
  const copy = clone(page) as Doc;
  change(copy);
  return pageProblems(copy, options).map((p) => `${p.path}: ${p.message}`);
}

describe('a page document', () => {
  it('takes the comp\'s page, served and as a skin carries it', () => {
    expect(pageProblems(SERVED_STORY, SERVED)).toEqual([]);
    expect(pageProblems(SKIN_STORY, SKIN)).toEqual([]);
    const checked = validatePage(SERVED_STORY, SERVED);
    expect(checked.ok && checked.page.title).toBe('Our story');
  });

  it('refuses what is not a page', () => {
    expect(pageProblems(null, SERVED)[0]?.message).toContain('a page is');
    expect(pageProblems(SKIN_STORY, SERVED).length).toBeGreaterThan(0);
    expect(said(SERVED_STORY, (p) => { p.v = 2; })).toEqual(['v: v is 1']);
    expect(said(SERVED_STORY, (p) => { p.html = '<b>x</b>'; })).toEqual(['html: unknown key']);
    expect(said(SERVED_STORY, (p) => { p.language = 'english please'; })).toEqual(['language: language is a language tag such as "en" or "ar-EG"']);
    expect(said(SERVED_STORY, (p) => { delete p.language; })).toEqual([]);
    expect(said(SERVED_STORY, (p) => { p.blocks = 'x'; })[0]).toContain('blocks lists up to 60');
    expect(said(SERVED_STORY, (p) => { p.blocks = Array.from({ length: 61 }, (_, i) => ({ id: `h${String(i)}`, kind: 'heading', text: 'x' })); })[0]).toContain('up to 60');
    expect(validatePage({}, SERVED).ok).toBe(false);
  });

  it('holds every text to plain text, of its length', () => {
    expect(said(SERVED_STORY, (p) => { p.title = 'x'.repeat(71); })).toEqual(['title: is text of 1 to 70 characters']);
    expect(said(SERVED_STORY, (p) => { p.title = 'Two\nlines'; })).toEqual(['title: holds a control character']);
    expect(said(SERVED_STORY, (p) => { p.blocks[2].text = 'Bell\u0007'; })).toEqual(['blocks.2.text: holds a control character']);
    expect(said(SERVED_STORY, (p) => { p.blocks[2].text = 'a\tb'; })).toEqual(['blocks.2.text: holds a control character']);
    expect(said(SERVED_STORY, (p) => { p.description = '   '; })).toEqual(['description: is only spaces']);
    // Markup is kept as typed: it is drawn as text, never refused.
    expect(said(SERVED_STORY, (p) => { p.blocks[1].text = '<script>alert(1)</script>'; })).toEqual([]);
    // A direction override passes on a Landing page (as the editor takes it) and never in a skin.
    expect(said(SERVED_STORY, (p) => { p.blocks[1].text = 'abc‮dcb'; })).toEqual([]);
    expect(said(SKIN_STORY, (p) => { p.blocks[1].text = 'abc‮dcb'; }, SKIN)).toEqual(['blocks.1.text: holds a direction override']);
  });

  it('takes only an https address with a host and no user or password', () => {
    for (const href of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', ' https://a.example', 'http://a.example', 'data:text/html,x', 'https://user:pw@a.example', '//a.example', 'https://', 'java\tscript:x', `https://a.example/${'x'.repeat(2048)}`]) {
      expect(isPageHref(href), href).toBe(false);
      expect(said(SERVED_STORY, (p) => { p.blocks[10].link.href = href; }), href).toEqual(['blocks.10.link.href: href is an absolute https: address with no user or password']);
    }
    expect(isPageHref('https://kilns.example/about?x=1#y')).toBe(true);
    expect(isPageHref(42)).toBe(false);
  });

  it('has no form, and a route only on a skin\'s page', () => {
    expect(said(SERVED_STORY, (p) => { p.blocks.push({ id: 'f', kind: 'form', form: 'frm', addOn: 'forms' }); })).toEqual(['blocks.11.kind: a page in the shop has no form block']);
    expect(said(SERVED_STORY, (p) => { p.blocks[9].link = { kind: 'form' }; })).toEqual(['blocks.9.link.kind: a page in the shop has no form: link to another page or an address']);
    expect(said(SERVED_STORY, (p) => { p.blocks[9].link = { kind: 'route', to: 'shop' }; })).toEqual(['blocks.9.link.kind: kind is url or page']);
    expect(said(SKIN_STORY, (p) => { p.blocks[9].link = { kind: 'route', to: 'checkout' }; }, SKIN)).toEqual(['blocks.9.link.to: to "checkout" is not a route this app has']);
    expect(said(SKIN_STORY, (p) => { p.blocks[9].link = { kind: 'route', to: 'Shop!' }; }, SKIN)).toEqual(['blocks.9.link.to: to is a route id']);
    expect(said(SKIN_STORY, (p) => { p.blocks[9].link = { kind: 'nowhere' }; }, SKIN)).toEqual(['blocks.9.link.kind: kind is url, page or route']);
    expect(said(SKIN_STORY, (p) => { p.blocks[9].link = 'shop'; }, SKIN)).toEqual(['blocks.9.link: a link is { kind, … }']);
  });

  it('names another page by its row key when served, by an address of the skin in a skin', () => {
    expect(said(SERVED_STORY, (p) => { p.blocks[9].link.key = 'a b'; })).toEqual(['blocks.9.link.key: key is the address of another page']);
    expect(said(SERVED_STORY, (p) => { p.blocks[9].link.key = '12'; })).toEqual([]);
    expect(said(SKIN_STORY, (p) => { p.blocks[10].link.key = 'elsewhere'; }, SKIN)).toEqual(['blocks.10.link.key: key "elsewhere" is not one of the skin\'s pages']);
    expect(said(SKIN_STORY, (p) => { p.blocks[10].link.key = 'Terms'; }, SKIN)).toEqual(['blocks.10.link.key: key is the address of one of the skin\'s pages']);
    expect(pageProblems(SKIN_STORY, { kind: 'skin' })).toEqual([]);
  });

  it('names a picture by its address on this site when served, by a declared picture of the package in a skin', () => {
    for (const file of ['https://evil.example/x.png', '//evil.example/x.png', '/\\evil.example/x.png', 'img/x.webp', 'f_x', '/a b.png', `/${'x'.repeat(512)}`]) {
      expect(said(SERVED_STORY, (p) => { p.blocks[3].picture.file = file; }), file).toEqual(['blocks.3.picture.file: file is the picture\'s address on this site (a path)']);
    }
    expect(said(SKIN_STORY, (p) => { p.blocks[3].picture.file = 'img/other.webp'; }, SKIN)).toEqual(['blocks.3.picture.file: file "img/other.webp" is not declared by the package']);
    expect(said(SKIN_STORY, (p) => { p.blocks[3].picture.file = 'img/x.svg'; }, SKIN)).toEqual(['blocks.3.picture.file: file is a picture file of the package (.png, .jpg, .webp, .avif)']);
    expect(said(SKIN_STORY, (p) => { p.blocks[3].picture.file = '../x.webp'; }, SKIN)[0]).toContain('picture file of the package');
    expect(said(SERVED_STORY, (p) => { p.blocks[3].picture = { file: '/p/x', alt: 'x', decorative: true }; })).toEqual(['blocks.3.picture.alt: unknown key']);
    expect(said(SERVED_STORY, (p) => { p.blocks[3].picture = { file: '/p/x', decorative: false }; })).toEqual(['blocks.3.picture.decorative: decorative is true']);
    expect(said(SERVED_STORY, (p) => { p.blocks[3].picture = { file: '/p/x' }; })).toEqual(['blocks.3.picture.alt: is text of 1 to 300 characters']);
    expect(said(SERVED_STORY, (p) => { p.blocks[3].picture = '/p/x'; })[0]).toContain('a picture is');
    expect(said(SERVED_STORY, (p) => { p.picture = { file: '/p/share', decorative: true }; })).toEqual([]);
  });

  it('checks each kind of block whole', () => {
    expect(said(SERVED_STORY, (p) => { p.blocks[0].id = 'a b'; })[0]).toContain('blocks.0.id');
    expect(said(SERVED_STORY, (p) => { p.blocks[1].id = 'hero'; })).toEqual(['blocks.1.id: two blocks share this id']);
    expect(said(SERVED_STORY, (p) => { p.blocks[0].milo = true; })).toEqual(['blocks.0.milo: unknown key']);
    expect(said(SERVED_STORY, (p) => { p.blocks[0].button = 'x'; })).toEqual(['blocks.0.button: a button is { label, link }']);
    expect(said(SERVED_STORY, (p) => { p.blocks[0].button = { label: 'Go', link: { kind: 'page', key: '3' }, style: 'x' }; })).toEqual(['blocks.0.button.style: unknown key']);
    expect(said(SERVED_STORY, (p) => { p.blocks[4].columns = [p.blocks[4].columns[0]]; })).toEqual(['blocks.4.columns: lists 2 to 3 columns']);
    expect(said(SERVED_STORY, (p) => { p.blocks[4].columns[1] = 'x'; })[0]).toContain('a column is');
    expect(said(SERVED_STORY, (p) => { p.blocks[4].columns[0].picture = { file: '/p/x', alt: 'Ada' }; })).toEqual([]);
    expect(said(SERVED_STORY, (p) => { p.blocks[5].items[0].icon = 'skull'; })).toEqual(['blocks.5.items.0.icon: icon is one of the closed list']);
    expect(said(SERVED_STORY, (p) => { p.blocks[5].items = []; })).toEqual(['blocks.5.items: lists 1 to 12 features']);
    expect(said(SERVED_STORY, (p) => { p.blocks[5].items[0] = 1; })[0]).toContain('a feature is');
    expect(said(SERVED_STORY, (p) => { delete p.blocks[6].who; })).toEqual(['blocks.6.who: is text of 1 to 120 characters']);
    expect(said(SERVED_STORY, (p) => { p.blocks[7].items[0] = null; })[0]).toContain('a question is');
    expect(said(SERVED_STORY, (p) => { p.blocks[7].items = Array(21).fill(p.blocks[7].items[0]); })).toEqual(['blocks.7.items: lists 1 to 20 questions']);
    expect(said(SERVED_STORY, (p) => { p.blocks[8].size = 'xl'; })).toEqual(['blocks.8.size: size is s, m or l']);
    expect(said(SERVED_STORY, (p) => { p.blocks[8] = 'x'; })).toEqual(['blocks.8: must be a block']);
    expect(said(SERVED_STORY, (p) => { p.blocks[8].kind = 'html'; })).toEqual(['blocks.8.kind: block kind "html" isn\'t one a page holds']);
  });
});

describe('the readers', () => {
  it('finds the one main heading, the pictures, the paragraphs', () => {
    const page = SERVED_STORY as unknown as PageDocument;
    expect(pageMainHeading(page)).toEqual({ block: 'hero', text: 'Our story' });
    expect(pageMainHeading({ ...page, blocks: page.blocks.slice(1) })).toEqual({ block: 'started', text: 'It started with a house sign' });
    expect(pageMainHeading({ ...page, blocks: [] })).toEqual({ block: null, text: 'Our story' });
    expect(pageFiles({ ...page, picture: { file: '/p/share', decorative: true } })).toEqual(['/p/share', ...SERVED_PICTURES]);
    expect([pageDirection('ar-EG'), pageDirection('he'), pageDirection('en-GB'), pageDirection(undefined)]).toEqual(['rtl', 'rtl', 'ltr', 'ltr']);
    expect(pageParagraphs('One\nstill one\n \nTwo\n\n\n')).toEqual(['One\nstill one', 'Two']);
  });

  it('keeps the addresses a page may have', () => {
    for (const ok of ['our-story', 'a', '2026-open-day']) expect(isPageAddress(ok), ok).toBe(true);
    for (const no of ['terms', 'privacy', 'legal-notice', 'sign-in', 'login', 'admin', '-x', 'x-', 'Our-Story', 'a_b', '', 'x'.repeat(81), 7]) expect(isPageAddress(no), String(no)).toBe(false);
  });
});
