// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';

import { SITE_CAPS, type SiteDocument, type SiteElement } from '../src/document.js';
import { parseSite, siteProblems, unknownInWords, type SiteParseOptions } from '../src/parse.js';
import { isClickName } from '../src/links.js';
import { partSettingsInWords } from '../src/parts.js';
import { clicksOf } from '../src/walk.js';
import { landing, served, site } from './fixtures.js';

const SITE: SiteParseOptions = { profile: 'site' };
const codes = (doc: unknown, options: SiteParseOptions = SITE) => siteProblems(doc, options).map((p) => `${p.path} ${p.code}`);
/** The first page's first section's children, to poke at. */
const kids = (doc: SiteDocument) => doc.pages[0]!.sections[0]!.children;

describe('parseSite: valid documents', () => {
  it('reads each profile', () => {
    expect(siteProblems(site(), SITE)).toEqual([]);
    expect(siteProblems(landing(), { profile: 'landing' })).toEqual([]);
    expect(siteProblems(served(), { profile: 'served' })).toEqual([]);
  });

  it('reads a document as stored text', () => {
    const parsed = parseSite(JSON.stringify(site()), SITE);
    expect(parsed.ok).toBe(true);
    expect(parseSite('{', SITE)).toMatchObject({ ok: false, problems: [{ code: 'not-json' }] });
  });

  it('refuses another major version, in both modes', () => {
    for (const mode of ['write', 'read'] as const) {
      expect(codes({ ...site(), v: 3 }, { profile: 'site', mode })).toEqual(['v version']);
      expect(codes({ ...site(), v: 1 }, { profile: 'site', mode })).toEqual(['v version']);
    }
    expect(codes(null)).toEqual([' document']);
  });
});

describe('parseSite: a link’s logo', () => {
  const withLogo = (logo: unknown, doc: SiteDocument = site()) => {
    const label = doc.pages[0]!.title;
    kids(doc).push({ id: 'home-logo', kind: 'link', label, link: { kind: 'page', page: doc.pages[0]!.id }, logo } as SiteElement);
    return doc;
  };
  it('takes picture spots, and nothing else', () => {
    expect(codes(withLogo({ src: 'logo' }))).toEqual([]);
    expect(codes(withLogo({ src: 'logo', dark: 'logo-white' }))).toEqual([]);
    for (const wrong of ['logo', { src: 'https://x.test/a.png' }, { dark: 'logo' }, { src: 'logo', dark: '/a.png' }, { src: 'logo', alt: 'x' }]) expect(codes(withLogo(wrong))).toHaveLength(1);
  });
  it('is a site’s only', () => {
    const doc = landing();
    kids(doc).push({ id: 'home-logo', kind: 'link', label: doc.pages[0]!.title, link: { kind: 'url', href: 'https://example.com' }, logo: { src: 'logo' } } as SiteElement);
    expect(codes(doc, { profile: 'landing' }).some((code) => code.endsWith('logo unknown-key'))).toBe(true);
  });
});

describe('parseSite: links', () => {
  const withLink = (link: unknown) => {
    const doc = site();
    kids(doc).push({ id: 'x', kind: 'button', label: 'home.hero.button', link } as SiteElement);
    return doc;
  };

  it.each([
    ['javascript:alert(1)'],
    ['JAVASCRIPT:alert(1)'],
    [' https://example.com'],
    ['data:text/html,<b>x</b>'],
    ['http://example.com'],
    ['https://user:pass@example.com'],
    ['https://user@example.com'],
    ['//example.com'],
    ['https://exa\tmple.com'],
    ['java\nscript:alert(1)'],
  ])('refuses %j as a url', (href) => {
    expect(codes(withLink({ kind: 'url', href }))).toEqual(['pages.0.sections.0.children.4.link.href link-https']);
  });

  it('takes an https address', () => {
    expect(codes(withLink({ kind: 'url', href: 'https://example.com/a?b=c#d' }))).toEqual([]);
  });

  it('checks page, form and row targets exist', () => {
    expect(codes(withLink({ kind: 'page', page: 'nope' }))).toEqual(['pages.0.sections.0.children.4.link.page link-target']);
    expect(codes(withLink({ kind: 'form', form: 'nope' }))).toEqual(['pages.0.sections.0.children.4.link.form link-target']);
    expect(codes(withLink({ kind: 'form' }))).toEqual([]);
    // A row link outside rows has no row to name.
    expect(codes(withLink({ kind: 'row', page: 'dish' }))).toEqual(['pages.0.sections.0.children.4.link.kind link-row']);
  });

  it('refuses link kinds the profile does not hold', () => {
    expect(codes(withLink({ kind: 'route', route: 'cart' }))).toEqual(['pages.0.sections.0.children.4.link.kind link-kind']);
    expect(codes(withLink({ kind: 'mail', setting: 'contact.email' }))).toEqual([]);
    expect(codes(withLink({ kind: 'tel', setting: 'Bad Key' }))).toEqual(['pages.0.sections.0.children.4.link.setting shape']);
    const doc = served();
    (kids(doc)[1] as { link: unknown }).link = { kind: 'mail', setting: 'contact.email' };
    expect(codes(doc, { profile: 'served' })).toEqual(['pages.0.sections.0.children.1.link.kind link-kind']);
  });

  it('reads page links per profile', () => {
    const doc = landing();
    expect(codes(doc, { profile: 'landing' })).toEqual([]);
    (kids(doc)[2] as { link: unknown }).link = { kind: 'page', page: 'has a space' };
    expect(codes(doc, { profile: 'landing' })).toEqual(['pages.0.sections.0.children.2.link.page shape']);
    const skin = served();
    expect(codes(skin, { profile: 'skin', addresses: ['about-us'] })).toEqual(['pages.0.sections.0.children.0.picture.src shape']);
    (kids(skin)[0] as { picture: unknown }).picture = { src: 'pictures/a.jpg', alt: 'alt' };
    expect(codes(skin, { profile: 'skin', addresses: ['about-us'], files: ['pictures/a.jpg'] })).toEqual([]);
    expect(codes(skin, { profile: 'skin', addresses: ['contact'], files: ['other.jpg'] })).toEqual([
      'pages.0.sections.0.children.0.picture.src picture',
      'pages.0.sections.0.children.1.link.page link-target',
    ]);
    (kids(skin)[1] as { link: unknown }).link = { kind: 'route', route: 'cart' };
    expect(codes(skin, { profile: 'skin', routes: ['cart'] })).toEqual([]);
    expect(codes(skin, { profile: 'skin', routes: ['home'] })).toEqual(['pages.0.sections.0.children.1.link.route link-target']);
    (kids(skin)[1] as { link: unknown }).link = { kind: 'page', page: 'login' };
    expect(codes(skin, { profile: 'skin' })).toEqual(['pages.0.sections.0.children.1.link.page shape']);
  });

  it('checks links inside rich words', () => {
    const doc = site();
    doc.words['en']!['home.hero.text'] = [{ text: 'See ' }, { text: 'us', link: { kind: 'url', href: 'javascript:x' } }];
    expect(codes(doc)).toEqual(['words.en.home.hero.text.1.link.href link-https']);
  });
});

describe('parseSite: words', () => {
  it('refuses control characters, bidi overrides and blanks', () => {
    const doc = site();
    doc.words['en']!['home.hero.heading'] = 'Pizza\u0007';
    doc.words['en']!['home.title'] = 'Pizza‮Pizza';
    doc.words['en']!['home.description'] = '   ';
    doc.words['en']!['form.name'] = 'Line\nbreak';
    expect(codes(doc)).toEqual([
      'words.en.home.title bidi',
      'words.en.home.description blank',
      'words.en.home.hero.heading control-character',
      'words.en.form.name control-character',
    ]);
  });

  it('holds each word to the cap of its use', () => {
    const doc = site();
    doc.words['en']!['home.title'] = 'x'.repeat(71);
    doc.words['en']!['home.hero.text'] = 'y'.repeat(5000);
    expect(codes(doc)).toEqual(['words.en.home.title too-long']);
    doc.words['en']!['home.hero.text'] = 'y'.repeat(5001);
    expect(codes(doc)).toContain('words.en.home.hero.text too-long');
  });

  it('needs every used key in the language it is read in', () => {
    const doc = site();
    delete doc.words['en']!['faq.a1'];
    expect(codes(doc)).toEqual(['pages.0.sections.2.children.0.children.0.text word-missing']);
    const one = site();
    one.pages[1]!.language = 'ar';
    expect(codes(one)).toEqual(['pages.1.title word-missing', 'pages.1.description word-missing']);
    one.words['ar'] = { ...one.words['ar'], 'dish.title': 'طبق', 'dish.description': 'من البيتزا' };
    expect(codes(one)).toEqual([]);
  });

  it('refuses words in a language the site does not carry, and bad keys', () => {
    const doc = site();
    doc.words['fr'] = { 'site.name': 'Forno' };
    doc.words['en']!['bad key'] = 'x';
    expect(codes(doc)).toEqual(['words.en.bad key word-key', 'words.fr language']);
    const node = site();
    (kids(node)[0] as { text: string }).text = 'has space';
    expect(codes(node)).toEqual(['pages.0.sections.0.children.0.text word-key']);
  });
});

describe('parseSite: the tree', () => {
  it('refuses two nodes with one id, and two pages with one id or address', () => {
    const doc = site();
    kids(doc).push({ id: 'hero-h', kind: 'divider' });
    doc.pages.push({ ...doc.pages[2]!, sections: [] });
    expect(codes(doc)).toEqual(['pages.0.sections.0.children.4.id id-twice', 'pages.3.id id-twice', 'pages.3.address address-twice']);
  });

  it('refuses reserved addresses', () => {
    const doc = site();
    doc.pages[1]!.address = 'login';
    expect(codes(doc)).toEqual(['pages.1.address address']);
  });

  it('holds depth, children and node caps', () => {
    const deep = site();
    let at: SiteElement[] = kids(deep);
    for (let i = 0; i < SITE_CAPS.depth; i += 1) {
      const stack = { id: `d${String(i)}`, kind: 'stack' as const, children: [] as SiteElement[] };
      at.push(stack);
      at = stack.children;
    }
    expect(codes(deep)).toEqual([`pages.0.sections.0${'.children.4'}${'.children.0'.repeat(SITE_CAPS.depth - 1)} depth`]);

    const wide = site();
    kids(wide).push({ id: 'w', kind: 'stack', children: Array.from({ length: SITE_CAPS.children + 1 }, (_, i) => ({ id: `w${String(i)}`, kind: 'divider' as const })) });
    expect(codes(wide)).toEqual(['pages.0.sections.0.children.4.children children']);

    const many = site();
    const per = SITE_CAPS.children - 1;
    const sections = Math.ceil(SITE_CAPS.nodesPerPage / (per + 1)) + 1;
    many.pages[2]!.sections = Array.from({ length: sections }, (_, s) => ({
      id: `m${String(s)}`,
      kind: 'section' as const,
      children: Array.from({ length: per }, (_, i) => ({ id: `m${String(s)}-${String(i)}`, kind: 'divider' as const })),
    }));
    expect(codes(many)).toEqual(['pages.2.sections cap']);
  });

  it('refuses an unknown kind or key when written, and lists it when read', () => {
    const doc = site();
    kids(doc).push({ id: 'new', kind: 'carousel', slides: [] } as unknown as SiteElement);
    (kids(doc)[0] as unknown as Record<string, unknown>)['glow'] = true;
    (kids(doc)[1] as unknown as Record<string, unknown>)['style'] = { textSize: '9xl', shimmer: 'on' };
    expect(codes(doc)).toEqual([
      'pages.0.sections.0.children.0.glow unknown-key',
      'pages.0.sections.0.children.1.style.textSize style',
      'pages.0.sections.0.children.1.style.shimmer style',
      'pages.0.sections.0.children.4.kind kind',
    ]);
    const read = parseSite(doc, { profile: 'site', mode: 'read' });
    expect(read).toMatchObject({ ok: true });
    expect(read.unknown).toEqual([
      'pages.0.sections.0.children.0.glow',
      'pages.0.sections.0.children.1.style.textSize',
      'pages.0.sections.0.children.1.style.shimmer',
      'pages.0.sections.0.children.4.kind',
    ]);
    // Kept as it was, for a save to keep.
    if (read.ok) expect(kids(read.document)[4]).toMatchObject({ kind: 'carousel', slides: [] });
  });

  it('reads an unknown part and part setting leniently', () => {
    const doc = site();
    doc.pages[0]!.sections[1]!.children[1] = { id: 'hours', kind: 'part', part: 'reviews', settings: {} } as unknown as SiteElement;
    expect(codes(doc)).toEqual(['pages.0.sections.1.children.1.part part']);
    expect(parseSite(doc, { profile: 'site', mode: 'read' })).toMatchObject({ ok: true, unknown: ['pages.0.sections.1.children.1.part'] });
    const setting = site();
    (setting.pages[0]!.sections[1]!.children[1] as { settings: Record<string, unknown> }).settings['stars'] = 5;
    expect(codes(setting)).toEqual(['pages.0.sections.1.children.1.settings.stars settings']);
    expect(parseSite(setting, { profile: 'site', mode: 'read' })).toMatchObject({ ok: true });
    // Named in words, with the settings the part takes.
    expect(unknownInWords(setting, 'pages.0.sections.1.children.1.settings.stars')).toBe('"stars" is no setting of opening-hours; it takes ' + partSettingsInWords('opening-hours'));
    expect(unknownInWords(doc, 'pages.0.sections.1.children.1.part')).toBe('part "reviews" is not one of opening-hours, price-list, where-we-are, booking-request');
    expect(unknownInWords(site(), 'theme.glow')).toBe('"glow" is not known here');
  });

  it('says what a part with no settings needs, and its settings in a line', () => {
    const doc = site();
    doc.pages[0]!.sections[1]!.children[1] = { id: 'hours', kind: 'part', part: 'opening-hours' } as unknown as SiteElement;
    expect(siteProblems(doc, SITE)).toEqual([
      { path: 'pages.0.sections.1.children.1.settings', code: 'settings', message: 'a part needs "settings": { key: value }. opening-hours takes hours (a site setting\'s key, needed), title (a word key), note (a word key), layout (list or table)' },
    ]);
    expect(partSettingsInWords('booking-request')).toMatch(/^entry \(an entry's name, needed\), date \(a column, needed\), .*people \(a column\), note \(a column\), contactAs \(email or tel\), title \(a word key\)$/);
    expect(partSettingsInWords('price-list')).toContain('currency (a currency code such as EUR)');
    expect(partSettingsInWords('where-we-are')).toBe("address (a site setting's key, needed), title (a word key), note (a word key), mapLink (true or false)");
  });

  it('checks each element kind', () => {
    const doc = site();
    kids(doc).push(
      { id: 'h7', kind: 'text', as: 'heading', level: 7, text: 'site.name' } as unknown as SiteElement,
      { id: 'lst', kind: 'text', as: 'list', items: [] } as unknown as SiteElement,
      { id: 'odd', kind: 'text', as: 'poem', text: 'site.name' } as unknown as SiteElement,
      { id: 'sp', kind: 'spacer', size: 'huge' } as unknown as SiteElement,
      { id: 'ic', kind: 'icon', icon: 'skull' } as unknown as SiteElement,
      { id: 'fld', kind: 'field', column: 'name' },
      { id: 'q', kind: 'quote', text: 'faq.a1', who: 'site.name' },
      { id: 'nv', kind: 'nav', pages: ['home', 'nowhere'] },
    );
    expect(codes(doc)).toEqual([
      'pages.0.sections.0.children.4.level level',
      'pages.0.sections.0.children.5.items items',
      'pages.0.sections.0.children.6.as value',
      'pages.0.sections.0.children.7.size value',
      'pages.0.sections.0.children.8.icon value',
      'pages.0.sections.0.children.9.kind field',
      'pages.0.sections.0.children.11.pages.1 link-target',
    ]);
  });

  it('keeps data elements apart', () => {
    const doc = site();
    const groups = doc.pages[0]!.sections[1]!.children[0] as { children: SiteElement[] };
    groups.children.push({ id: 'inner', kind: 'rows', entry: 'menu', children: [] });
    expect(codes(doc)).toEqual(['pages.0.sections.1.children.0.children.3.kind data-nested']);
  });

  it('allows sticky on the header section, a stack or a picture, and nothing else', () => {
    const doc = site();
    kids(doc)[0]!.style = { sticky: true };
    expect(codes(doc)).toEqual(['pages.0.sections.0.children.0.style.sticky sticky']);
    const beside = site();
    kids(beside).push({ id: 'beside', kind: 'stack', style: { sticky: true }, phone: { sticky: false }, children: [] });
    expect(codes(beside)).toEqual([]);
  });

  it('gives only the header section a place', () => {
    const doc = site();
    for (const place of ['top', 'start', 'end', 'bottom'] as const) {
      doc.header!.style = { place };
      expect(codes(doc)).toEqual([]);
    }
    doc.pages[0]!.sections[0]!.style = { place: 'end' };
    expect(codes(doc)).toEqual(['pages.0.sections.0.style.place place']);
  });

  it('knows the looks of a menu and of a form', () => {
    const doc = site();
    const menu = (doc.header!.children as SiteElement[]).find((one) => one.kind === 'nav') as unknown as Record<string, unknown>;
    const form = doc.pages[0]!.sections[3]!.children[0] as unknown as Record<string, unknown>;
    menu['look'] = 'keys';
    form['look'] = 'sentence';
    expect(codes(doc)).toEqual([]);
    menu['look'] = 'wheel';
    form['look'] = 'maze';
    expect(codes(doc)).toEqual(['header.children.1.look value', 'pages.0.sections.3.children.0.look value']);
  });

  it('checks a site form', () => {
    const doc = site();
    const form = doc.pages[0]!.sections[3]!.children[0] as unknown as Record<string, unknown>;
    form['fields'] = [
      { column: 'name', label: 'form.name', kind: 'text' },
      { column: 'name', label: 'form.name', kind: 'colour' },
    ];
    form['addOn'] = 'forms';
    expect(codes(doc)).toEqual([
      'pages.0.sections.3.children.0.addOn unknown-key',
      'pages.0.sections.3.children.0.fields.1.column field-twice',
      'pages.0.sections.3.children.0.fields.1.kind value',
    ]);
  });
});

describe('parseSite: profiles', () => {
  it('keeps a Landing page to one page, one language, no theme, no data', () => {
    const doc = landing() as SiteDocument & Record<string, unknown>;
    doc.theme = site().theme;
    doc.languages = ['de', 'en'];
    kids(doc).push({ id: 'r', kind: 'rows', entry: 'x', children: [] }, { id: 'pt', kind: 'part', part: 'opening-hours', settings: { hours: 'h' } }, { id: 'n', kind: 'nav' });
    expect(codes(doc, { profile: 'landing' })).toEqual([
      'theme unknown-key',
      'languages languages',
      'pages.0.sections.0.children.4.kind profile',
      'pages.0.sections.0.children.5.kind profile',
      'pages.0.sections.0.children.6.kind profile',
    ]);
  });

  it('takes a Landing form as the forms add-on\'s, never a site entry', () => {
    const doc = landing();
    kids(doc)[3] = { id: 'f', kind: 'form', entry: 'messages', fields: [], submit: 'b', done: 'b' } as unknown as SiteElement;
    expect(codes(doc, { profile: 'landing' })).toEqual([
      'pages.0.sections.0.children.3.entry unknown-key',
      'pages.0.sections.0.children.3.fields unknown-key',
      'pages.0.sections.0.children.3.submit unknown-key',
      'pages.0.sections.0.children.3.done unknown-key',
      'pages.0.sections.0.children.3.addOn shape',
      'pages.0.sections.0.children.3.form shape',
    ]);
  });

  it('carries no marks and no form in a served page', () => {
    const doc = served();
    doc.pages[0]!.sections[0]!.ai = true;
    kids(doc).push({ id: 'f', kind: 'form', addOn: 'forms', form: 'x' });
    expect(codes(doc, { profile: 'served' })).toEqual(['pages.0.sections.0.ai mark', 'pages.0.sections.0.children.2.kind profile']);
  });

  it('refuses a site with no theme, name or home', () => {
    const doc = site() as Partial<SiteDocument>;
    delete doc.theme;
    delete doc.name;
    doc.home = 'nowhere';
    expect(codes(doc)).toEqual(['name word-key', 'theme theme', 'home page']);
  });

  it('refuses hostile theme values', () => {
    const doc = site();
    (doc.theme!.colors.light as Record<string, string>)['accent'] = 'red}body{display:none';
    (doc.theme!.colors.light as Record<string, string>)['bg'] = 'url(https://x.example/a.png)';
    (doc.theme as unknown as Record<string, unknown>)['radius'] = '4px;';
    doc.theme!.fonts.heading = 'Comic"; }';
    doc.theme!.fonts.faces.push({ family: 'Evil\u0000Face', weights: [400] });
    expect(codes(doc)).toEqual([
      'theme.colors.light.bg theme',
      'theme.colors.light.accent theme',
      'theme.fonts.faces.1.family theme',
      'theme.fonts.heading theme',
      'theme.radius theme',
    ]);
  });
});

describe('parseSite: a counted button or link', () => {
  // A served page: no theme, which a test above changes in the shared fixture.
  const SERVED: SiteParseOptions = { profile: 'served' };
  const counted = (measure: unknown) => {
    const doc = served();
    kids(doc).push({ id: 'cta', kind: 'button', label: 't', link: { kind: 'url', href: 'https://www.maps.example.com/forno' }, measure } as SiteElement);
    return doc;
  };

  it('carries a name of one line, up to 40 characters, on a button or a link', () => {
    expect(codes(counted('Order now'), SERVED)).toEqual([]);
    expect(codes(counted('x'.repeat(40)), SERVED)).toEqual([]);
    for (const bad of ['', ' padded ', 'two\nlines', 'x'.repeat(41), 7, 'a‮b']) expect(codes(counted(bad), SERVED)).toEqual(['pages.0.sections.0.children.2.measure measure']);
    const doc = served();
    kids(doc).push({ id: 'div', kind: 'divider', measure: 'Nope' } as unknown as SiteElement);
    expect(codes(doc, SERVED)).toEqual(['pages.0.sections.0.children.2.measure unknown-key']);
  });

  it('lists an odd name when read, and keeps it, counting nothing under it', () => {
    const read = parseSite(counted(' padded '), { profile: 'served', mode: 'read' });
    expect(read).toMatchObject({ ok: true, unknown: ['pages.0.sections.0.children.2.measure'] });
    if (read.ok) expect(clicksOf(read.document).size).toBe(0);
  });

  it('lists the names a document counts, each once, with the host an outside link leads to', () => {
    const doc = counted('Our map');
    kids(doc).push({ id: 'cta2', kind: 'link', label: 't', link: { kind: 'page', page: 'about-us' }, measure: 'Our map' } as SiteElement);
    kids(doc).push({ id: 'cta3', kind: 'link', label: 't', link: { kind: 'url', href: 'mailto:x@example.com' }, measure: 'Book' } as SiteElement);
    expect([...clicksOf(doc)]).toEqual([
      ['Our map', 'maps.example.com'],
      ['Book', null],
    ]);
    expect(isClickName('Book')).toBe(true);
    expect(isClickName('Book ')).toBe(false);
  });
});
