// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { validateSkin, type SkinProblem } from '../src/validate.js';
import { FERNLIGHT, FERNLIGHT_FILES } from './fixtures/fernlight.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';
import { SHOP_CONTRACT_PAGES, SKIN_STORY, SKIN_VISITING, STORY_FILES } from './fixtures/our-story.js';

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
type Doc = Record<string, any>;
const check = (skin: unknown, files: readonly string[] = FERNLIGHT_FILES) => validateSkin(skin, SHOP_CONTRACT, { files });
const messages = (problems: SkinProblem[]) => problems.map((p) => `${p.path}: ${p.message}`);
/** Fernlight with one change, and the problems it gets. */
function refused(change: (skin: Doc) => void, files: readonly string[] = FERNLIGHT_FILES): string[] {
  const skin = clone(FERNLIGHT) as Doc;
  change(skin);
  const result = check(skin, files);
  expect(result.ok, 'the change should be refused').toBe(false);
  return messages(result.problems);
}

describe('validateSkin', () => {
  it('takes Fernlight, with its tokens resolved', () => {
    const result = check(FERNLIGHT);
    expect(messages(result.problems)).toEqual([]);
    expect(result.ok).toBe(true);
    // dark took light's one-value tokens
    expect(result.tokens?.dark['--radius-card']).toBe('4px');
  });

  it("takes a box's own corner (`--radius-block`, 0.3.91) as a radius token, dark taking light's", () => {
    const skin = JSON.parse(JSON.stringify(FERNLIGHT)) as typeof FERNLIGHT;
    (skin.tokens.light as Record<string, string>)['--radius-block'] = '6px';
    const result = check(skin);
    expect(messages(result.problems)).toEqual([]);
    expect(result.tokens?.dark['--radius-block']).toBe('6px');
    (skin.tokens.light as Record<string, string>)['--radius-block'] = 'min(var(--radius-control), 14px)';
    expect(messages(check(skin).problems).join('\n')).toContain('--radius-block');
  });

  describe('the envelope', () => {
    it('refuses an unknown key, and pages in a skin written for kit 1.0', () => {
      expect(refused((s) => { s.pages = {}; })).toContainEqual('skin.json › pages: pages need kit 1.1: say "kit": "1.1"');
      expect(refused((s) => { s.script = 'x'; })).toContainEqual('skin.json › script: unknown key');
    });
    it('refuses a skin for another app, a newer contract or another kit', () => {
      expect(refused((s) => { s.of.app = 'maker'; })).toEqual(['skin.json › of › app: this skin is for "maker", not "demo-shop"']);
      expect(refused((s) => { s.of.contract = '1.1'; })[0]).toContain('needs a newer app');
      expect(refused((s) => { s.of.contract = '2.0'; })[0]).toContain('written for version 2');
      expect(refused((s) => { s.kit = '1.1'; })[0]).toContain('needs a newer app');
      expect(refused((s) => { s.kit = 1; })[0]).toContain('kit is the kit version');
    });
    it('refuses a file a skin may not carry', () => {
      for (const file of ['js/skin.js', 'img/logo.svg', 'index.html', '../x.css', 'css/a b.css', '/etc/passwd.css']) {
        expect(refused(() => undefined, [...FERNLIGHT_FILES, file])).toContainEqual(`skin.json › files: "${file}" is not a file a skin may carry`);
      }
    });
    it('holds the name to plain text', () => {
      expect(refused((s) => { s.name = 'a‮b'; })).toContainEqual(expect.stringContaining('name is plain text'));
    });
  });

  describe('tokens', () => {
    it('refuses a token a skin may not set, and a value that escapes its grammar', () => {
      expect(refused((s) => { s.tokens.light['--focus-ring'] = '#000000'; })).toContainEqual('skin.json › tokens › light › --focus-ring: is not a token a skin may set');
      expect(refused((s) => { s.tokens.light['position'] = 'fixed'; })).toContainEqual('skin.json › tokens › light › position: is not a token a skin may set');
      for (const bad of ['#16211b;display:none', '#16211b} body{', 'red', '#16211B', 'var(--fg)']) {
        expect(refused((s) => { s.tokens.light['--fg'] = bad; })).toContainEqual(expect.stringContaining('--fg: must be a colour'));
      }
      expect(refused((s) => { s.tokens.light['--radius-card'] = '4px; z-index: 9'; })).toContainEqual(expect.stringContaining('must be 0px to 48px'));
      expect(refused((s) => { s.tokens.light['--shadow'] = '0 0 0 100vmax var(--shadow-color)'; })).toContainEqual(expect.stringContaining('--shadow'));
      expect(refused((s) => { s.tokens.light['--shadow'] = '0 0 0 40px var(--shadow-color)'; })).toContainEqual(expect.stringContaining('spread at most'));
      expect(refused((s) => { s.tokens.light['--shadow-color'] = 'rgba(0, 0, 0, .9)'; })).toContainEqual(expect.stringContaining('at most 60% opaque'));
      expect(refused((s) => { s.tokens.light['--scrim-photo'] = 'rgba(8, 14, 10, .55)'; })).toContainEqual(expect.stringContaining('at least 60% opaque'));
    });
    it('needs every colour in both themes', () => {
      expect(refused((s) => { delete s.tokens.dark['--accent']; })).toContainEqual('skin.json › tokens › dark: needs --accent');
    });
    it('measures AA in both themes', () => {
      const problems = refused((s) => { s.tokens.dark['--fg-subtle'] = '#3a4a40'; });
      expect(problems.some((p) => p.startsWith('skin.json › tokens › dark: --fg-subtle on --bg is'))).toBe(true);
      expect(refused((s) => { s.tokens.light['--accent-fg'] = '#2a5a44'; }).some((p) => p.includes('--accent-fg on --accent'))).toBe(true);
    });
    it('takes only the families the skin declares, or the app\'s own by name', () => {
      expect(refused((s) => { s.tokens.light['--font-text'] = "'Comic Sans', sans-serif"; })).toContainEqual(expect.stringContaining('which the skin\'s faces don\'t declare'));
      expect(refused((s) => { s.tokens.light['--font-text'] = "'DM Sans'"; })).toContainEqual(expect.stringContaining('must end with a generic family'));
      expect(refused((s) => { s.tokens.light['--font-text'] = "'DM Sans'; color: red, sans-serif"; }).length).toBeGreaterThan(0);
    });
  });

  describe('faces', () => {
    it('never brings a family the app owns, whatever its case or spacing', () => {
      for (const family of ['JetBrains Mono', 'jetbrains  mono', 'Segoe UI', 'Roboto', 'Manrope']) {
        expect(refused((s) => { s.faces[0].family = family; })).toContainEqual(expect.stringContaining('is a family the app owns'));
      }
    });
    it('holds a face to its grammar', () => {
      expect(refused((s) => { s.faces[0].family = "Bad'Name"; })).toContainEqual(expect.stringContaining('family is letters'));
      expect(refused((s) => { s.faces[0].file = 'img/studio.webp'; })).toContainEqual(expect.stringContaining('fonts/*.woff2'));
      expect(refused((s) => { s.faces[0].file = 'fonts/other.woff2'; })).toContainEqual(expect.stringContaining('not declared by the package'));
      expect(refused((s) => { s.faces[0].weight = 'bold'; })).toContainEqual(expect.stringContaining('weight is'));
      expect(refused((s) => { s.faces[0].unicodeRange = 'U+0000-00FF; src: url(x)'; })).toContainEqual(expect.stringContaining('unicodeRange'));
    });
  });

  describe('blocks', () => {
    it('allows nine types and no input', () => {
      for (const t of ['input', 'form', 'button', 'iframe', 'script', 'svg', 'style']) {
        expect(refused((s) => { s.slots.header.c.push({ t }); })).toContainEqual(`skin.json › header › c.1: block type "${t}" isn't allowed`);
      }
    });
    it('allows only typed keys: no style, no event, no href', () => {
      for (const key of ['style', 'onclick', 'href', 'html', 'dangerouslySetInnerHTML']) {
        expect(refused((s) => { s.slots.header[key] = 'x'; })).toContainEqual(`skin.json › header: key "${key}" isn't allowed on stack`);
      }
    });
    it('allows only listed tags, and li only in a list', () => {
      expect(refused((s) => { s.slots.header.tag = 'form'; })).toContainEqual('skin.json › header: tag "form" isn\'t allowed');
      expect(refused((s) => { s.slots['home.categories'].c[1].item.tag = 'div'; })).toContainEqual(expect.stringContaining('a ul or ol holds only li blocks'));
      expect(refused((s) => { s.slots.header.c[0].c.push({ t: 'stack', tag: 'li' }); })).toContainEqual(expect.stringContaining('an li sits directly in a ul or ol'));
    });
    it('names a prop it knows, of a kind that goes there', () => {
      expect(refused((s) => { s.slots['home.featured'].c[0].text = '{badge}'; })).toContainEqual('skin.json › home.featured › c.0: unknown prop `badge`');
      expect(refused((s) => { s.slots['home.hero'].c[0].c[0].text = '{picture}'; })).toContainEqual(expect.stringContaining('is a picture (use src)'));
      expect(refused((s) => { s.slots['home.hero'].c[0].c[0].text = '{cta.to}'; })).toContainEqual(expect.stringContaining('is a route, not text'));
      expect(refused((s) => { s.slots.header.c[0].c[0].label = '{t.nope}'; })).toContainEqual(expect.stringContaining("names the app's word `nope`"));
      expect(refused((s) => { s.slots.header.c[0].c[0].label = '{w.nope}'; })).toContainEqual(expect.stringContaining("names the skin's word `nope`"));
      expect(refused((s) => { s.slots['home.hero'].c[0].c[0].text = '{title'; })).toContainEqual(expect.stringContaining('has a "{" with no "}"'));
    });
    it('gives each slot only its own props', () => {
      expect(refused((s) => { s.slots.footer.c[0].c[0].c[0].text = '{items}'; })).toContainEqual('skin.json › footer › c.0 › c.0 › c.0: unknown prop `items`');
    });
    it('draws a picture only through src, from a picture prop or a declared asset', () => {
      expect(refused((s) => { s.slots['home.hero'].c[1].src = 'https://evil.example/p.gif?{title}'; })).toContainEqual(expect.stringContaining('src is "{prop}" naming a picture'));
      expect(refused((s) => { s.slots['home.hero'].c[1].src = '{title}'; })).toContainEqual(expect.stringContaining('is a text, not a picture'));
      expect(refused((s) => { s.slots['home.hero'].c[2].src = 'asset:img/other.webp'; })).toContainEqual(expect.stringContaining('which the package doesn\'t declare'));
      expect(refused((s) => { s.slots['home.hero'].c[2].src = 'asset:css/header.css'; })).toContainEqual(expect.stringContaining('not a picture file'));
      expect(refused((s) => { delete s.slots['home.hero'].c[1].when; })).toContainEqual(expect.stringContaining('may be empty: put the image under when'));
      expect(refused((s) => { delete s.slots['home.hero'].c[2].alt; })).toContainEqual(expect.stringContaining('needs alt, or decorative'));
    });
    it('links only to a route id, or a prop naming a target', () => {
      expect(refused((s) => { s.slots['home.featured'].c[2].to = 'https://evil.example'; })).toContainEqual(expect.stringContaining('is not a route this app has'));
      expect(refused((s) => { s.slots['home.featured'].c[2].to = 'checkout'; })).toContainEqual(expect.stringContaining('to "checkout" is not a route this app has'));
      expect(refused((s) => { s.slots['home.featured'].c[2].to = 'category:{seeAll}'; })).toContainEqual(expect.stringContaining('to is a route id, or "{prop}" alone'));
      expect(refused((s) => { s.slots['home.featured'].c[2].to = '{t.title}'; })).toContainEqual(expect.stringContaining('is a text, not a link target'));
      expect(refused((s) => { s.slots['product.card'].c[1].c[0] = { t: 'link', to: 'home', text: 'x' }; })).toContainEqual(expect.stringContaining('a link never holds another link'));
    });
    it('keeps hosts the app\'s: only the slot\'s, once, never conditional, never inside a link', () => {
      expect(refused((s) => { s.slots.header.c[0].c[3].c.push({ t: 'host', name: 'basket' }); })).toContainEqual(expect.stringContaining('host "basket" is placed twice'));
      expect(refused((s) => { s.slots.header.c[0].c[3].c.push({ t: 'host', name: 'theme' }); })).toContainEqual(expect.stringContaining('host "theme" can\'t be placed in header'));
      expect(refused((s) => { s.slots.header.c[0].c[3].when = 'brand.tagline'; })).toContainEqual(expect.stringContaining('host "account" sits under each or when'));
      expect(refused((s) => { s.slots.header.c[0].c[0].c.push({ t: 'host', name: 'nav' }); }).some((p) => p.includes('never sits inside a link'))).toBe(true);
      expect(refused((s) => { s.slots.header.c[0].c[3].c[0].cls = 'x'; })).toContainEqual(expect.stringContaining('key "cls" isn\'t allowed on host'));
      expect(refused((s) => { s.slots.header.c[0].c[3].c[0].area = 'x;y'; })).toContainEqual(expect.stringContaining('area is a grid area name'));
    });
    it('needs every required host group', () => {
      expect(refused((s) => { s.slots.header.c[0].c[3].c.splice(1, 1); })).toContainEqual('skin.json › header: needs the host "basket"');
      expect(refused((s) => { s.slots.footer.c[0].c[3].c[1].c.pop(); })).toContainEqual('skin.json › footer: needs the host "theme"');
    });
    it('reuses only the product card, fed the card\'s own item, never inside itself', () => {
      expect(refused((s) => { s.slots['home.featured'].c[1].item = '@footer'; })).toContainEqual(expect.stringContaining('is not a slot that can be reused'));
      expect(refused((s) => { s.slots['home.categories'].c[1].item = '@product.card'; })).toContainEqual(expect.stringContaining('whose elements are not that slot\'s item'));
      expect(refused((s) => { s.slots['product.card'].c[0].c.push({ t: 'stack', each: 'x', item: '@product.card' }); }).length).toBeGreaterThan(0);
    });
    it('refuses a slot the app doesn\'t have, and an engine slot', () => {
      expect(refused((s) => { s.slots['checkout.summary'] = { t: 'stack' }; })).toContainEqual('skin.json › checkout.summary: "checkout.summary" is not a slot of demo-shop');
      expect(refused((s) => { s.slots['shell.overlay'] = { t: 'stack' }; })).toContainEqual('skin.json › shell.overlay: "shell.overlay" is not a slot of demo-shop');
    });
    it('takes cls as one string of class names, and says so when it is a list', () => {
      expect(refused((s) => { s.slots.announcement.cls = ['bar']; })).toContainEqual(expect.stringContaining('cls: one string of up to 4 class names separated by spaces, like "card hero-pic" (never a list)'));
    });
    it('names landmarks only', () => {
      expect(refused((s) => { s.slots.announcement.label = 'Announcement'; })).toContainEqual(expect.stringContaining('label only names a nav'));
    });
    it('compares when with values the prop takes', () => {
      expect(refused((s) => { s.slots['product.card'].c[1].c[2].c[1].when = 'item.stock=gone'; })).toContainEqual(expect.stringContaining('which item.stock never is'));
    });
    it('caps depth and size', () => {
      let deep: Doc = { t: 'text', text: 'x' };
      for (let i = 0; i < 30; i++) deep = { t: 'stack', c: [deep] };
      expect(refused((s) => { s.slots['home.story'].c[1].c.push(deep); })).toContainEqual(expect.stringContaining('nests deeper than 24'));
      expect(refused((s) => { s.slots.announcement.c[0].text = 'x'.repeat(301); })).toContainEqual(expect.stringContaining('longer than 300'));
      expect(refused((s) => { s.slots.announcement.c[0].text = 'a\u0007b'; })).toContainEqual(expect.stringContaining('control character'));
    });
    it('writes a brace with {{', () => {
      const skin = clone(FERNLIGHT) as Doc;
      skin.slots.announcement.c[0].text = 'Use code {{SAVE}} with {text}';
      expect(messages(check(skin).problems)).toEqual([]);
    });
    it('draws rich text alone, in a text block', () => {
      expect(refused((s) => { s.slots['home.story'].c[1].c[1].text = 'About: {text}'; })).toContainEqual(expect.stringContaining('is rich text: a text block\'s text, alone'));
    });
  });

  describe('styles', () => {
    it('styles only slots the skin fills, from declared css files', () => {
      expect(refused((s) => { s.styles['page.text'] = 'css/header.css'; })).toContainEqual('skin.json › styles › page.text: styles a slot the skin doesn\'t fill');
      expect(refused((s) => { s.styles.header = 'css/other.css'; })).toContainEqual(expect.stringContaining('"css/other.css" is not declared by the package'));
      expect(refused((s) => { s.styles.header = 'img/studio.webp'; })).toContainEqual('skin.json › styles › header: is a .css file of the package');
    });
  });
});

describe('a reusable slot drawn from a list', () => {
  it("names the field the list's elements lack", () => {
    const contract = clone(SHOP_CONTRACT) as unknown as { slots: Record<string, { props: Record<string, { props?: Record<string, unknown> }> }> };
    contract.slots['product.card']!.props['item']!.props!['priceNote'] = { kind: 'text' };
    const result = validateSkin(clone(FERNLIGHT), contract as unknown as typeof SHOP_CONTRACT, { files: FERNLIGHT_FILES });
    expect(result.ok).toBe(false);
    expect(messages(result.problems).some((m) => /not that slot's item: the slot's item has `priceNote`, the list's elements do not$/.test(m))).toBe(true);
  });
});

describe('pages in a skin (kit 1.1)', () => {
  const FILES = [...FERNLIGHT_FILES, ...STORY_FILES];
  /** Fernlight at kit 1.1 with two pages, for the demo shop at 1.1. */
  const paged = (): Doc => ({ ...(clone(FERNLIGHT) as Doc), kit: '1.1', of: { app: 'demo-shop', contract: '1.1' }, pages: { 'our-story': clone(SKIN_STORY), visiting: clone(SKIN_VISITING) } });
  const checkPaged = (skin: unknown, files: readonly string[] = FILES) => validateSkin(skin, SHOP_CONTRACT_PAGES, { files });
  const pagedRefused = (change: (skin: Doc) => void, files: readonly string[] = FILES) => {
    const skin = paged();
    change(skin);
    const result = checkPaged(skin, files);
    expect(result.ok, 'the change should be refused').toBe(false);
    return messages(result.problems);
  };

  it('takes a skin\'s own pages for an app that shows pages', () => {
    const result = checkPaged(paged());
    expect(messages(result.problems)).toEqual([]);
    expect(result.skin?.pages?.['our-story']?.title).toBe('Our story');
  });

  it('keeps an old skin fitting the new app: Fernlight 1.0 on a contract at kit 1.1 with pages', () => {
    expect(messages(validateSkin(FERNLIGHT, SHOP_CONTRACT_PAGES, { files: FERNLIGHT_FILES }).problems)).toEqual([]);
  });

  it('refuses a 1.1 skin for an app whose contract says kit 1.0, as that app\'s own browser would', () => {
    const skin = paged();
    delete skin.pages;
    skin.of.contract = '1.0';
    expect(messages(check(skin).problems)).toEqual(['skin.json › kit: the skin\'s kit 1.1 needs a newer app: this one speaks 1.0']);
  });

  it('refuses pages for an app that shows none', () => {
    const skin = paged();
    const contract = { ...SHOP_CONTRACT_PAGES };
    delete contract.pages;
    expect(messages(validateSkin(skin, contract, { files: FILES }).problems)).toEqual(['skin.json › pages: demo-shop shows no pages of a skin']);
  });

  it('never puts a page where a route, a screen, a legal page or a sign-in goes', () => {
    for (const address of ['about', 'basket', 'checkout', 'terms', 'legal-notice', 'sign-in', 'Our-Story', 'a/b']) {
      expect(pagedRefused((s) => { s.pages[address] = clone(SKIN_VISITING); }), address).toEqual([`skin.json › pages › ${address}: is not an address a page may have (lower-case words and dashes; never a route, a screen, a legal page or a sign-in)`]);
    }
  });

  it('checks each page as a skin\'s: declared pictures, the app\'s routes, its own pages', () => {
    expect(pagedRefused((s) => { s.pages['our-story'].blocks[3].picture.file = 'img/missing.webp'; })).toEqual(['skin.json › pages › our-story › blocks.3.picture.file: file "img/missing.webp" is not declared by the package']);
    expect(pagedRefused((s) => { s.pages['our-story'].blocks[9].link.to = 'checkout'; })).toEqual(['skin.json › pages › our-story › blocks.9.link.to: to "checkout" is not a route this app has']);
    expect(pagedRefused((s) => { delete s.pages.visiting; })).toEqual(['skin.json › pages › our-story › blocks.10.link.key: key "visiting" is not one of the skin\'s pages']);
    expect(pagedRefused((s) => { s.pages.visiting = 'x'; })).toEqual(['skin.json › pages › visiting: a page is { v, title, description, language?, picture?, blocks }']);
    expect(pagedRefused((s) => { s.pages = []; })).toEqual(['skin.json › pages: pages maps up to 24 addresses to a page']);
    expect(pagedRefused((s) => { s.pages = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`page-${String(i)}`, clone(SKIN_VISITING)])); })).toEqual(['skin.json › pages: pages maps up to 24 addresses to a page']);
  });
});
