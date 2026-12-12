// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FontFileError, readFontFile, woff2Tables } from '../src/font-file.js';
import { applyFixes, fixSkin, namesAdminium, parseSources, reviewSkin, type ReviewFinding, type SkinFiles } from '../src/review.js';
import { FERNLIGHT, FERNLIGHT_FILES } from './fixtures/fernlight.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';
import { fakeWoff2, OFL_TEXT } from './fixtures/woff2.js';

type Doc = Record<string, any>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const text = (s: string) => new TextEncoder().encode(s);
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

const BRICOLAGE = fakeWoff2({ family: 'Bricolage Grotesque' });
const DM_SANS = fakeWoff2({ family: 'DM Sans' });

/** Fernlight as a package on disk: CSS, its two fonts, the OFL text, its picture. */
function fernlight(change?: (skin: Doc, files: Map<string, Uint8Array>) => void): SkinFiles {
  const files = new Map<string, Uint8Array>();
  for (const f of FERNLIGHT_FILES) files.set(f, text(f.endsWith('.css') ? '.wrap{color:var(--fg)}' : f.endsWith('.txt') ? OFL_TEXT : 'x'));
  files.set('fonts/bricolage.woff2', BRICOLAGE);
  files.set('fonts/dm-sans.woff2', DM_SANS);
  files.set('SOURCES.txt', text('# upstream files\nfonts/bricolage.woff2 https://fonts.example/bricolage.woff2\nfonts/dm-sans.woff2 https://fonts.example/dm-sans.woff2\n'));
  const skin = clone(FERNLIGHT) as Doc;
  change?.(skin, files);
  return { skin, files };
}

const codes = (findings: ReviewFinding[], level?: string) => findings.filter((f) => level === undefined || f.level === level).map((f) => `${f.code} @ ${f.where}`);

describe('readFontFile', () => {
  it('reads a real OFL woff2 shipped in the repo', () => {
    const file = readFileSync(join(__dirname, '../../tokens/src/fonts/jetbrains-mono/jetbrains-mono-latin-wght-normal.woff2'));
    const report = readFontFile(file);
    expect(report.family).toBe('JetBrains Mono');
    expect(report.ofl).toBe(true);
    expect(report.pictureTables).toEqual([]);
    expect(report.symbolOnly).toBe(false);
    expect(report.tables).toContain('glyf');
  });

  it('prefers the typographic family, and finds colour tables and symbol maps', () => {
    const report = readFontFile(fakeWoff2({ family: 'Inter Display Bold', typographic: 'Inter Display', extraTables: ['sbix', 'COLR', 'Zzzz'], encodings: [[3, 0]] }));
    expect(report.family).toBe('Inter Display');
    expect(report.families).toEqual(['Inter Display Bold', 'Inter Display']);
    expect(report.typographic).toBe('Inter Display');
    expect(report.pictureTables).toEqual(['sbix', 'COLR']);
    expect(report.symbolOnly).toBe(true);
    expect(report.tables).toContain('Zzzz');
  });

  it('takes the weight or style word off a name ID 1 when there is no typographic family', () => {
    expect(readFontFile(fakeWoff2({ family: 'Archivo SemiBold' })).typographic).toBe('Archivo');
    expect(readFontFile(fakeWoff2({ family: 'Work Sans Extra Light Italic' })).typographic).toBe('Work Sans');
    expect(readFontFile(fakeWoff2({ family: 'DM Serif Display' })).typographic).toBe('DM Serif Display');
    expect(readFontFile(fakeWoff2({ family: 'Black' })).typographic).toBe('Black');
    // A static cut of an optical-size font names its size too.
    expect(readFontFile(fakeWoff2({ family: 'Bricolage Grotesque 96pt ExtraBold' })).typographic).toBe('Bricolage Grotesque');
    expect(readFontFile(fakeWoff2({ family: 'DM Sans 9pt' })).typographic).toBe('DM Sans');
    expect(readFontFile(fakeWoff2({ family: 'Inter 18 pt Italic' })).typographic).toBe('Inter');
    expect(readFontFile(fakeWoff2({})).typographic).toBeNull();
  });

  it('says what is wrong with a file that is not a woff2', () => {
    expect(() => readFontFile(new Uint8Array(10))).toThrow(FontFileError);
    expect(() => readFontFile(new Uint8Array(60))).toThrow('signature');
    const font = fakeWoff2();
    const broken = font.slice();
    broken[broken.length - 3] = 0xff;
    broken[broken.length - 2] = 0xff;
    expect(() => woff2Tables(broken.subarray(0, 52))).toThrow(FontFileError);
  });
});

describe('reviewSkin, a shop\'s own skin', () => {
  it('passes Fernlight with notes only', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight(), { profile: 'private' });
    expect(codes(review.findings, 'must-fix')).toEqual([]);
    expect(review.verdict).toBe('pass');
    expect(review.languages).toEqual(['en', 'ar']);
    expect(review.fonts.map((f) => [f.file, f.family, f.ofl])).toEqual([
      ['fonts/bricolage.woff2', 'Bricolage Grotesque', true],
      ['fonts/dm-sans.woff2', 'DM Sans', true],
    ]);
    expect(codes(review.findings)).toContain('css-unchecked @ css');
    // The picture is a shop's own: fine for a private skin.
    expect(codes(review.findings)).not.toContain('picture @ img/studio.webp');
    expect(review.strings[0]).toEqual({ where: 'skin.json › name', language: null, text: 'Fernlight' });
    expect(review.strings).toContainEqual({ where: 'skin.json › words › ar › whyOrder', language: 'ar', text: 'لماذا تطلب منا' });
  });

  it('turns every format problem into a must-fix with its place', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((s) => { s.slots.header.c[0].c[9] = { t: 'video' }; }), { profile: 'private' });
    expect(review.verdict).toBe('changes');
    expect(review.findings).toContainEqual(expect.objectContaining({ level: 'must-fix', code: 'invalid', where: 'skin.json › header › c.0 › c.9' }));
  });

  it('reads what a font file really is, as advice for a shop\'s own skin', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => {
      files.set('fonts/bricolage.woff2', fakeWoff2({ family: 'Helvetica Now', license: 'All rights reserved' }));
      files.set('fonts/dm-sans.woff2', fakeWoff2({ family: 'DM Sans', extraTables: ['CBDT', 'CBLC'], encodings: [[3, 0]] }));
    }), { profile: 'private' });
    expect(codes(review.findings, 'should-fix')).toEqual(expect.arrayContaining([
      'font-family @ fonts/bricolage.woff2',
      'font-not-ofl @ fonts/bricolage.woff2',
      'font-picture @ fonts/dm-sans.woff2',
      'font-symbol @ fonts/dm-sans.woff2',
    ]));
    expect(review.verdict).toBe('pass');
    // A static cut that calls itself by its weight in name ID 1 is still its family.
    const cut = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => {
      files.set('fonts/dm-sans.woff2', fakeWoff2({ family: 'DM Sans Medium' }));
    }), { profile: 'private' });
    expect(codes(cut.findings)).not.toContain('font-family @ fonts/dm-sans.woff2');
  });

  it('refuses a font file that is the app\'s own face, whatever the skin calls it', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => { files.set('fonts/dm-sans.woff2', fakeWoff2({ family: 'Manrope' })); }), { profile: 'private' });
    expect(codes(review.findings, 'must-fix')).toContain('font-reserved @ fonts/dm-sans.woff2');
  });

  it('refuses a damaged font and files over their caps', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => {
      files.set('fonts/dm-sans.woff2', text('not a font'));
      files.set('css/header.css', new Uint8Array(65 * 1024));
    }), { profile: 'private' });
    expect(codes(review.findings, 'must-fix')).toEqual(expect.arrayContaining(['font-unreadable @ fonts/dm-sans.woff2', 'too-large @ css/header.css']));
  });

  it('asks for the OFL text beside a font, and never adds one itself', async () => {
    const pkg = fernlight((_s, files) => { files.set('fonts/OFL.txt', text('MIT License')); });
    const { review } = await fixSkin(SHOP_CONTRACT, pkg, { profile: 'private' });
    expect(codes(review.findings, 'should-fix')).toContain('font-ofl-text @ fonts/bricolage.woff2');
  });
});

describe('reviewSkin, the catalog', () => {
  it('refuses the picture, names the repair, and the repair re-validates', async () => {
    const pkg = fernlight();
    const review = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog' });
    expect(review.verdict).toBe('changes');
    const pictures = review.findings.filter((f) => f.code === 'picture');
    expect(pictures.map((f) => f.where)).toEqual(['skin.json › home.hero › c.2', 'img/studio.webp']);
    expect(pictures.map((f) => f.fix?.kind)).toEqual(['replace-picture-block', 'drop-file']);

    const fixed = await fixSkin(SHOP_CONTRACT, pkg, { profile: 'catalog' });
    expect(fixed.applied.length).toBeGreaterThanOrEqual(2);
    expect(codes(fixed.review.findings).filter((c) => c.startsWith('picture') || c.startsWith('invalid'))).toEqual([]);
    expect((fixed.pkg.skin as Doc).slots['home.hero'].c[2]).toEqual({ t: 'stack', cls: 'pattern' });
    expect(fixed.pkg.files.has('img/studio.webp')).toBe(false);
  });

  it('refuses an asset: string anywhere, and pages, with their fixes', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((s) => { s.slots.footer.c.push({ t: 'text', text: 'asset:img/studio.webp' }); s.pages = { visit: { blocks: [] } }; }), { profile: 'catalog' });
    expect(review.findings).toContainEqual(expect.objectContaining({ code: 'pages', fix: { kind: 'drop-pages' } }));
    expect(codes(review.findings)).toEqual(expect.arrayContaining([expect.stringMatching(/^picture @ skin\.json › footer › c\.\d+ › text$/)]));
    const repaired = applyFixes(fernlight((s) => { s.pages = {}; }), [{ kind: 'drop-pages' }]);
    expect((repaired.skin as Doc).pages).toBeUndefined();
  });

  it('holds every face to its upstream file, unless a reviewer cleared it', async () => {
    const upstream = new Map([['https://fonts.example/bricolage.woff2', BRICOLAGE], ['https://fonts.example/dm-sans.woff2', fakeWoff2({ family: 'DM Sans', licenseUrl: 'https://openfontlicense.org' })]]);
    const fetchUpstream = (url: string) => {
      const found = upstream.get(url);
      return found === undefined ? Promise.reject(new Error('404')) : Promise.resolve(found);
    };
    const pkg = fernlight((s, files) => { files.delete('img/studio.webp'); s.slots['home.hero'].c.pop(); });
    const review = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog', fetchUpstream });
    expect(review.fonts.map((f) => f.upstream)).toEqual([true, false]);
    expect(review.findings).toContainEqual(expect.objectContaining({ code: 'font-upstream', where: 'fonts/dm-sans.woff2', level: 'must-fix', clearable: true }));
    const cleared = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog', fetchUpstream, clearedFonts: ['fonts/dm-sans.woff2'] });
    expect(cleared.findings).toContainEqual(expect.objectContaining({ code: 'font-upstream', level: 'note' }));
    expect(cleared.verdict).toBe('pass');

    const unchecked = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog' });
    expect(codes(unchecked.findings, 'should-fix')).toContain('font-upstream-unchecked @ fonts/bricolage.woff2');
    const unlisted = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => { files.set('SOURCES.txt', text('fonts/bricolage.woff2 http://x.example/a.woff2\n')); }), { profile: 'catalog' });
    expect(codes(unlisted.findings, 'must-fix')).toEqual(expect.arrayContaining(['font-source @ SOURCES.txt', 'font-source @ fonts/dm-sans.woff2']));
  });

  it('holds fonts to 600 KB in all', async () => {
    const big = new Uint8Array(700 * 1024);
    big.set(BRICOLAGE);
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((_s, files) => { files.set('fonts/bricolage.woff2', big); }), { profile: 'catalog' });
    expect(codes(review.findings, 'must-fix')).toContain('font-budget @ fonts');
  });

  it('counts only complete languages, refuses empty words, and falls back to complete English', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((s) => {
      s.defaultLanguage = 'ar';
      s.words.de = { from: 'ab ' };
      s.words.fr = { from: '', whyOrder: 'Pourquoi' };
    }), { profile: 'catalog' });
    expect(review.languages).toEqual(['en', 'ar']);
    expect(review.incomplete).toEqual([{ language: 'de', missing: ['whyOrder'] }]);
    expect(review.findings).toContainEqual(expect.objectContaining({ code: 'default-language', level: 'must-fix', fix: { kind: 'set-default-language', language: 'en' } }));
    expect(codes(review.findings, 'must-fix')).toContain('word-empty @ skin.json › words › fr › from');
    expect(codes(review.findings, 'should-fix')).toContain('language-incomplete @ skin.json › words › de');
  });

  it('refuses invisible marks and names passing for Adminium; flags addresses, phone numbers and prices', async () => {
    const pkg = fernlight((s) => {
      s.name = 'Fern​light';
      s.words.en.whyOrder = 'Free returns, 20% off at shop.example.com or +49 30 1234 5678';
      s.words.ar.whyOrder = 'Admіnіum'; // Cyrillic i
    });
    const review = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog' });
    expect(codes(review.findings, 'must-fix')).toEqual(expect.arrayContaining(['text-marks @ skin.json › name', 'text-adminium @ skin.json › words › ar › whyOrder']));
    expect(codes(review.findings, 'should-fix')).toEqual(expect.arrayContaining([
      'text-address @ skin.json › words › en › whyOrder',
      'text-phone @ skin.json › words › en › whyOrder',
      'text-promise @ skin.json › words › en › whyOrder',
    ]));
    const fixed = applyFixes(pkg, review.findings.flatMap((f) => (f.fix === undefined ? [] : [f.fix])));
    expect((fixed.skin as Doc).name).toBe('Fernlight');
  });

  it('holds the licence and, once accepted, the key', async () => {
    const pkg = { ...fernlight(), manifest: { key: 'local-fernlight', license: 'AGPL-3.0-only' } };
    const review = await reviewSkin(SHOP_CONTRACT, pkg, { profile: 'catalog', accepted: true });
    expect(codes(review.findings, 'must-fix')).toEqual(expect.arrayContaining(['license @ manifest.json › license', 'local-key @ manifest.json › key']));
  });

  it('keeps decoration within a budget', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight((s) => {
      s.slots.footer.c.push({ t: 'grid', cls: 'pix', c: Array.from({ length: 50 }, () => ({ t: 'stack', cls: 'dot' })) });
    }), { profile: 'catalog' });
    expect(codes(review.findings, 'must-fix')).toContain('decoration @ skin.json › slots');
  });
});

describe('the helpers', () => {
  it('reads SOURCES.txt', () => {
    expect([...parseSources('# a\nfonts/a.woff2  https://x/a.woff2 # comment\n\nfonts/b.woff2\n')]).toEqual([['fonts/a.woff2', 'https://x/a.woff2']]);
    // A `#` inside the URL (a file in an npm tarball) is part of it.
    expect([...parseSources('fonts/k.woff2 https://registry.npmjs.org/@fontsource/kalam/-/kalam-5.3.1.tgz#package/files/kalam-latin-700-normal.woff2 # Kalam\n')]).toEqual([
      ['fonts/k.woff2', 'https://registry.npmjs.org/@fontsource/kalam/-/kalam-5.3.1.tgz#package/files/kalam-latin-700-normal.woff2'],
    ]);
  });
  it('finds Adminium behind lookalikes, and not in ordinary words', () => {
    for (const s of ['Adminium', 'ADMIN1UM', 'Ａｄｍｉｎｉｕｍ', 'Adrninium', 'a.d.m.i.n.i.u.m', 'Admíníum']) expect(namesAdminium(s), s).toBe(true);
    for (const s of ['Admin', 'Administration', 'Fernlight', 'admit them']) expect(namesAdminium(s), s).toBe(false);
  });
  it('replaces a picture at the root of a slot or inside an each', () => {
    const pkg = fernlight((s) => { s.slots.announcement = { t: 'image', src: 'asset:img/studio.webp', alt: 'x' }; });
    const out = applyFixes(pkg, [{ kind: 'replace-picture-block', slot: 'announcement', path: [] }, { kind: 'replace-picture-block', slot: 'home.categories', path: ['c.1', 'item'] }]);
    expect((out.skin as Doc).slots.announcement).toEqual({ t: 'stack', cls: 'pattern' });
    expect((out.skin as Doc).slots['home.categories'].c[1].item).toEqual({ t: 'stack', cls: 'pattern' });
  });
  it('drops a removed file from the manifest\'s assets', () => {
    const pkg = { ...fernlight(), manifest: { addOn: { skin: { assets: ['img/studio.webp', 'css/header.css'] } } } };
    const out = applyFixes(pkg, [{ kind: 'drop-file', file: 'img/studio.webp' }]);
    expect((out.manifest as Doc).addOn.skin.assets).toEqual(['css/header.css']);
  });
  it('keeps the shas it reports honest', async () => {
    const review = await reviewSkin(SHOP_CONTRACT, fernlight(), { profile: 'private' });
    expect(review.fonts[0]?.sha256).toBe(sha(BRICOLAGE));
  });
});
