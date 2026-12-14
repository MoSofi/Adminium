// SPDX-License-Identifier: MIT
/**
 * The words command on a small app written for the test: the folder written
 * from old modules (read by a stand-in for an app's own reader), then kept in
 * order from itself. What it must never do is decide a word: two sources
 * disagreeing stops it, a `|` word shows the same form for every number it
 * showed before, a word a kit owns stays the kit's, a copy ledger is carried
 * over only for the words it was read for, and a second run changes nothing.
 */
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import {
  FOLDER_WORDS,
  acrossLanguages,
  drift,
  fingerprint,
  partsByArea,
  plan,
  readFolder,
  screenWords,
  withoutKeys,
  withoutKitLines,
  write,
  type ByTag,
  type ManifestReader,
  type ScreenLayout,
  type ScreenReader,
  type WordsConfig,
} from '../../src/words/index.js';

const scratch = mkdtempSync(join(tmpdir(), 'words-convert-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function app(name: string, files: Record<string, string>): string {
  const dir = join(scratch, name);
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text);
  }
  return dir;
}

/** A stand-in for an app's area-module reader: `<dir>/<area>.json`, every language in one file. */
const readAreas: ScreenReader = (appDir, layout) => {
  const dir = join(appDir, layout['dir'] as string);
  if (!existsSync(dir)) return null;
  const words: ByTag = {};
  const areaOf: Record<string, string> = {};
  for (const area of layout['areas'] as string[]) {
    const byTag = JSON.parse(readFileSync(join(dir, `${area}.json`), 'utf8')) as ByTag;
    // Every language key by key in the order the English names them, as the apps' readers do.
    const english = byTag['en-US'] ?? {};
    for (const key of Object.keys(english)) areaOf[key] = area;
    for (const [tag, own] of Object.entries(byTag)) {
      for (const key of Object.keys(english)) {
        const text = own[key];
        if (text !== undefined) (words[tag] ??= {})[key] = text;
      }
    }
  }
  return { words, areaOf };
};

/** A stand-in for an app's manifest-label reader: one file of labels keyed by their English. */
const readLabels: ManifestReader = (appDir, layout) => {
  const file = join(appDir, layout['file'] as string);
  if (!existsSync(file)) return null;
  const labels = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, string>>;
  const out: ByTag = { 'en-US': {} };
  for (const [english, byTag] of Object.entries(labels)) {
    (out['en-US'] as Record<string, string>)[english] = english;
    for (const [tag, text] of Object.entries(byTag)) (out[tag] ??= {})[english] = text;
  }
  return out;
};

const SIDES = { customer: ['src/diner/'], staff: ['src/kitchen/'] };

const CONFIG: WordsConfig = {
  plural: 'pipe',
  pluralOrder: { 'en-US': ['one', 'other'], 'fr-FR': ['one', 'other'], 'cs-CZ': ['one', 'few', 'other'] },
  screens: { layout: 'areas', read: readAreas, dir: 'old/strings', areas: ['shell', 'shop'] },
  manifest: { layout: 'english-keyed', read: readLabels, file: 'old/labels.json' },
  scan: { root: 'src', skip: ['src/i18n'] },
  sides: SIDES,
  status: { from: 'old/review-status.json', what: { screens: 'translations/ — the screens' } },
  locked: [],
  sensitive: [],
  accessibleNames: [],
};

const SHOP = {
  'old/strings/shell.json': JSON.stringify({
    'en-US': { 'shell.title': 'Shop', 'shell.home': 'Home' },
    'fr-FR': { 'shell.title': 'Boutique', 'shell.home': 'Accueil' },
    'cs-CZ': { 'shell.home': 'Domů', 'shell.title': 'Obchod' },
  }),
  'old/strings/shop.json': JSON.stringify({
    'en-US': { 'cart.items': '{count} item|{count} items', 'cart.left': '{count} left|{count} left', 'board.col.new': 'New', 'board.col.done': 'Done', 'unused.word': 'Nobody' },
    'fr-FR': { 'cart.items': '{count} article|{count} articles', 'cart.left': 'Plus que {count}', 'board.col.new': 'Nouveau', 'board.col.done': 'Fait', 'unused.word': 'Personne' },
    'cs-CZ': { 'cart.items': '{count} položka|{count} položky|{count} položek', 'cart.left': 'Zbývá {count}', 'board.col.new': 'Nové', 'board.col.done': 'Hotovo' },
  }),
  'old/labels.json': JSON.stringify({ Orders: { 'fr-FR': 'Commandes', 'cs-CZ': 'Objednávky' } }),
  'old/review-status.json': JSON.stringify({
    note: 'Drafts.',
    surfaces: { screens: 'old place', emails: 'emails.ts' },
    languages: {
      'fr-FR': { screens: { reviewed: true, by: 'Anne' }, emails: { reviewed: false, by: null } },
      'cs-CZ': { screens: { reviewed: false, by: null }, emails: { reviewed: false, by: null } },
    },
  }),
  'src/diner/Cart.tsx': 't("cart.items"); t("cart.left"); t("shell.home");\n',
  'src/kitchen/Board.tsx': 't(`board.col.${column}`); t("shell.home");\n',
  'src/app/Shell.tsx': 't("shell.title");\n',
  'src/diner/Cart.test.tsx': 't("board.col.new");\n',
};

describe('a whole app, converted', () => {
  const dir = app('shop', SHOP);

  it('writes the folder: the parts by side, the manifest by English, the plural forms, the partial language, the ledger', async () => {
    const { files, fromModules } = await plan(dir, CONFIG);
    expect(fromModules).toBe(true);
    write(dir, files);
    const read = (path: string): Record<string, unknown> => JSON.parse(files[`translations/${path}`] as string) as Record<string, unknown>;
    expect(read('index.json')).toMatchObject({ languages: ['en-US', 'fr-FR', 'cs-CZ'], partial: ['cs-CZ'], parts: ['staff', 'customer', 'shared', 'manifest'], plural: 'pipe' });
    expect(read('customer/en-US.json')).toEqual({ 'cart.items': '{count} item|{count} items', 'cart.left': '{count} left|{count} left' });
    expect(read('staff/en-US.json')).toEqual({ 'board.col.new': 'New', 'board.col.done': 'Done' });
    expect(read('shared/en-US.json')).toEqual({ 'shell.title': 'Shop', 'shell.home': 'Home', 'unused.word': 'Nobody' });
    expect(Object.keys(read('shared/cs-CZ.json'))).toEqual(['shell.title', 'shell.home']);
    expect(read('customer/fr-FR.json')).toEqual({ 'cart.items': '{count} article|{count} articles|{count} articles', 'cart.left': 'Plus que {count}|Plus que {count}|Plus que {count}' });
    expect(read('customer/cs-CZ.json')['cart.items']).toBe('{count} položka|{count} položky|{count} položek|{count} položek');
    expect(read('manifest/fr-FR.json')).toEqual({ Orders: 'Commandes' });
    expect(read('status/fr-FR.json')).toEqual({ note: 'Drafts.', surfaces: { screens: { what: 'translations/ — the screens', reviewed: true, by: 'Anne' }, emails: { what: 'emails.ts', reviewed: false, by: null } } });
  });

  it('changes nothing on a second run', async () => {
    expect(drift(dir, (await plan(dir, CONFIG)).files)).toEqual([]);
  });

  it('is its own source once the old modules are gone, and still changes nothing', async () => {
    rmSync(join(dir, 'old'), { recursive: true });
    const { files, fromModules } = await plan(dir, CONFIG);
    expect(fromModules).toBe(false);
    expect(drift(dir, files)).toEqual([]);
    // With the dead layouts taken out of the config, the same.
    const bare: WordsConfig = { plural: 'pipe', scan: CONFIG.scan, sides: SIDES };
    expect(drift(dir, (await plan(dir, bare)).files)).toEqual([]);
  });

  it('moves a key to shared when the other side starts showing it', async () => {
    writeFileSync(join(dir, 'src/kitchen/Board.tsx'), 't(`board.col.${column}`); t("shell.home"); t("cart.items");\n');
    const { files } = await plan(dir, CONFIG);
    expect(drift(dir, files)).toEqual([
      'translations/customer/cs-CZ.json',
      'translations/customer/en-US.json',
      'translations/customer/fr-FR.json',
      'translations/shared/cs-CZ.json',
      'translations/shared/en-US.json',
      'translations/shared/fr-FR.json',
    ]);
    expect(Object.keys(JSON.parse(files['translations/shared/en-US.json'] as string) as object)).toContain('cart.items');
  });

  it('names a file that is extra on disk, and keeps what a person set in index.json', async () => {
    writeFileSync(join(dir, 'translations/shared/xx-XX.json'), '{}\n');
    const index = JSON.parse(readFileSync(join(dir, 'translations/index.json'), 'utf8')) as Record<string, unknown>;
    writeFileSync(join(dir, 'translations/index.json'), `${JSON.stringify({ ...index, locked: ['shell.title'] }, null, 2)}\n`);
    const { files } = await plan(dir, CONFIG);
    expect(drift(dir, files)).toContain('translations/shared/xx-XX.json');
    expect(JSON.parse(files['translations/index.json'] as string)).toMatchObject({ locked: ['shell.title'] });
  });
});

describe('the config must name a reader for every layout it reads', () => {
  const dir = app('no-reader', {});

  it("refuses a screens' or a manifest's layout with no reader", async () => {
    await expect(plan(dir, { plural: 'pipe', screens: { layout: 'areas' } })).rejects.toThrow('the screens\' layout "areas" and no reader');
    await expect(screenWords(dir, { plural: 'pipe', screens: [{ layout: 'rows' }] }, null)).rejects.toThrow('"rows"');
    const folder = app('no-manifest-reader', {
      'translations/index.json': JSON.stringify({ parts: ['shared'], languages: ['en-US'] }),
      'translations/shared/en-US.json': JSON.stringify({ 'a.b': 'A' }),
    });
    await expect(plan(folder, { plural: 'pipe', manifest: { layout: 'inline' }, sides: {} })).rejects.toThrow('the manifest\'s layout "inline" and no reader');
  });

  it('refuses an app with no screen words at all', async () => {
    await expect(plan(app('empty', {}), { plural: 'pipe' })).rejects.toThrow('There are no screen words');
  });
});

describe("an app whose parts follow its areas (`areaParts`)", () => {
  const dir = app('areas', {
    'old/strings/chrome.json': JSON.stringify({ 'en-US': { 'nav.home': 'Home' }, 'de-DE': { 'nav.home': 'Start' } }),
    'old/strings/client.json': JSON.stringify({ 'en-US': { 'client.pay': 'Pay' }, 'de-DE': { 'client.pay': 'Zahlen' } }),
    'old/strings/desk.json': JSON.stringify({ 'en-US': { 'desk.list': 'List' }, 'de-DE': { 'desk.list': 'Liste' } }),
    'src/x.ts': 't("client.pay"); t("desk.list");\n',
  });
  const config: WordsConfig = {
    plural: 'pipe',
    screens: { layout: 'areas', read: readAreas, dir: 'old/strings', areas: ['chrome', 'client', 'desk'] },
    areaParts: { areas: { chrome: 'shared', client: 'customer' }, other: 'staff' },
  };

  it('files each key by the area it was written in, wherever it is named', async () => {
    const { files, part } = await plan(dir, config);
    write(dir, files);
    expect(part).toEqual({ 'nav.home': 'shared', 'client.pay': 'customer', 'desk.list': 'staff' });
  });

  it('keeps each key in its part once the old modules are gone, whoever names it, and changes nothing', async () => {
    rmSync(join(dir, 'old'), { recursive: true });
    writeFileSync(join(dir, 'src/y.ts'), 't("nav.home");\n');
    const { files, part } = await plan(dir, config);
    expect(part).toEqual({ 'nav.home': 'shared', 'client.pay': 'customer', 'desk.list': 'staff' });
    expect(drift(dir, files)).toEqual([]);
  });

  it('refuses an area sent to a part that is not a screen part, and a key in no part', () => {
    expect(() => partsByArea(['a.b'], { areaOf: { 'a.b': 'x' } }, null, { areas: { x: 'manifest' }, other: 'staff' })).toThrow('"a.b" would go to "manifest", which is not a screen part.');
    expect(() => partsByArea(['a.b'], null, null, { areas: {}, other: 'staff' })).toThrow('"a.b" is in no part of translations/.');
  });
});

describe('an app with a copy ledger and words from a kit, converted', () => {
  const AREA = { 'en-US': { 'co.title': 'Basket', 'co.button': 'Order and pay' }, 'de-DE': { 'co.title': 'Warenkorb', 'co.button': 'Zahlungspflichtig bestellen' } };
  const ledger = Object.fromEntries(Object.keys(AREA['en-US']).map((key) => [key, acrossLanguages({ 'en-US': AREA['en-US'][key as 'co.title'], 'de-DE': AREA['de-DE'][key as 'co.title'] })]));
  const dir = app('copy-shop', {
    'old/strings/co.json': JSON.stringify(AREA),
    'old/labels.json': JSON.stringify({ Orders: { 'de-DE': 'Bestellungen' } }),
    'old/reviewed-copy.json': JSON.stringify(ledger),
    'src/diner/Basket.tsx': 't("co.title"); t("co.button");\n',
  });
  const config: WordsConfig = {
    ...CONFIG,
    screens: { layout: 'areas', read: readAreas, dir: 'old/strings', areas: ['co'], fromKit: ['co.button'] },
    status: { mode: 'copy', from: 'old/reviewed-copy.json', note: 'Read.' },
  };

  it("leaves the kit's word out of the folder and the pins, and pins the rest per language", async () => {
    const { files } = await plan(dir, config);
    write(dir, files);
    expect(JSON.parse(files['translations/customer/de-DE.json'] as string)).toEqual({ 'co.title': 'Warenkorb' });
    expect(JSON.parse(files['translations/status/de-DE.json'] as string)).toEqual({ note: 'Read.', copy: { customer: { 'co.title': fingerprint('Warenkorb') } } });
  });

  it('keeps the pins as they are once the old ledger and modules are gone', async () => {
    rmSync(join(dir, 'old'), { recursive: true });
    expect(drift(dir, (await plan(dir, config)).files)).toEqual([]);
  });
});

describe("the legal kit's lines (`kitLines`)", () => {
  const KIT = { 'legal.order': (tag: string): string => (tag === 'de-DE' ? 'Zahlungspflichtig bestellen' : 'Order and pay') };

  it("takes a kit line the old modules worded as the kit does out, and refuses one worded otherwise or held by the folder", () => {
    const screens = { 'en-US': { 'legal.order': 'Order and pay', 'a.b': 'A' }, 'de-DE': { 'legal.order': 'Zahlungspflichtig bestellen' }, 'fr-FR': { 'a.b': 'A' } };
    withoutKitLines(screens, KIT, true);
    expect(screens).toEqual({ 'en-US': { 'a.b': 'A' }, 'de-DE': {}, 'fr-FR': { 'a.b': 'A' } });
    expect(() => withoutKitLines({ 'en-US': { 'legal.order': 'Buy' } }, KIT, true)).toThrow('the legal kit says "Order and pay"');
    expect(() => withoutKitLines({ 'en-US': { 'legal.order': 'Order and pay' } }, KIT, false)).toThrow("is the legal kit's line, and translations/ has it");
    withoutKitLines({ 'en-US': {} }, KIT, false);
  });

  it('drops keys from every language', () => {
    expect(withoutKeys({ 'en-US': { a: '1', b: '2' }, 'de-DE': { a: 'x' } }, ['a'])).toEqual({ 'en-US': { b: '2' }, 'de-DE': {} });
  });
});

describe('a layout that writes the English sentence and files its own keys (an app reader)', () => {
  // A stand-in for an app's sentence reader: every `tr("…")` in `src` is a
  // sentence; the folder keeps the key it gave each, a new one is given a key.
  const readSentences: ScreenReader = (appDir, layout, folder) => {
    const said = new Map<string, 'customer' | 'staff'>();
    for (const [file, side] of [['src/diner/Page.tsx', 'customer'], ['src/kitchen/Page.tsx', 'staff']] as const) {
      const path = join(appDir, file);
      if (!existsSync(path)) continue;
      for (const m of readFileSync(path, 'utf8').matchAll(/tr\("([^"]+)"\)/g)) said.set(m[1] as string, side);
    }
    const prefix = layout['prefix'] as string;
    const held: Record<string, string> = {};
    for (const part of ['staff', 'customer', 'shared'] as const) {
      for (const [key, text] of Object.entries(folder?.words[part]?.['en-US'] ?? {})) if (key.startsWith(`${prefix}.`)) held[text] = key;
    }
    const words: ByTag = { 'en-US': {} };
    const part: Record<string, 'customer' | 'staff'> = {};
    for (const [sentence, side] of said) {
      const key = held[sentence] ?? `${prefix}.${sentence.toLowerCase().replace(/[^a-z]+/g, '-')}`;
      (words['en-US'] as Record<string, string>)[key] = sentence;
      part[key] = side;
    }
    return { words, part, owns: (key: string) => key.startsWith(`${prefix}.`), fromModules: false, locked: [`${prefix}.terms`].filter((k) => k in (words['en-US'] ?? {})) };
  };
  const dir = app('sentences', {
    'old/strings/nav.json': JSON.stringify({ 'en-US': { 'nav.home': 'Home' } }),
    'src/diner/Page.tsx': 'tr("Book a room"); tr("Terms");\n',
    'src/kitchen/Page.tsx': 'tr("Check in");\n',
  });
  const layouts: ScreenLayout[] = [
    { layout: 'areas', read: readAreas, dir: 'old/strings', areas: ['nav'] },
    { layout: 'sentences', read: readSentences, prefix: 'house' },
  ];
  const config: WordsConfig = { plural: 'pipe', screens: layouts, areaParts: { areas: { nav: 'shared' }, other: 'shared' } };

  it('writes each sentence under its key, in its part, with the area modules\' keys beside them, its locked keys locked', async () => {
    const { files, part } = await plan(dir, config);
    write(dir, files);
    expect(part).toEqual({ 'nav.home': 'shared', 'house.book-a-room': 'customer', 'house.terms': 'customer', 'house.check-in': 'staff' });
    expect(JSON.parse(files['translations/index.json'] as string)).toMatchObject({ locked: ['house.terms'] });
  });

  it('changes nothing on a second run, nor once the old files are gone', async () => {
    expect(drift(dir, (await plan(dir, config)).files)).toEqual([]);
    rmSync(join(dir, 'old'), { recursive: true });
    expect(drift(dir, (await plan(dir, config)).files)).toEqual([]);
  });

  it('drops a sentence no source says, which the layout owns', async () => {
    writeFileSync(join(dir, 'src/diner/Page.tsx'), 'tr("Book a room");\n');
    const { part } = await plan(dir, config);
    expect(Object.keys(part).sort()).toEqual(['house.book-a-room', 'house.check-in', 'nav.home']);
  });

  it("keeps the folder's words where the gone layout was, once the config names it no more", async () => {
    const before = await plan(dir, config);
    const marked: WordsConfig = { ...config, screens: [FOLDER_WORDS, layouts[1] as ScreenLayout] };
    expect((await plan(dir, marked)).files).toEqual(before.files);
  });

  it('refuses one key read by two layouts', async () => {
    const twice: WordsConfig = { plural: 'pipe', screens: [layouts[1] as ScreenLayout, { ...(layouts[1] as ScreenLayout) }] };
    await expect(plan(dir, twice)).rejects.toThrow('is read by two of the screens\' layouts');
  });
});

describe('a manifest that holds its own labels (a reader that writes files besides the folder)', () => {
  const dir = app('inline', {
    'manifest.json': JSON.stringify({ label: { 'en-US': 'Orders', 'de-DE': 'Bestellungen' } }),
    'src/a.ts': 't("a.b");\n',
    'translations/index.json': JSON.stringify({ parts: ['shared'], languages: ['en-US'], locked: [], sensitive: [], accessibleNames: [] }),
    'translations/shared/en-US.json': JSON.stringify({ 'a.b': 'A' }),
  });
  const readInline: ManifestReader = (appDir, layout, folder) => {
    const file = layout['file'] as string;
    const manifest = JSON.parse(readFileSync(join(appDir, file), 'utf8')) as { label: Record<string, string> };
    const words: ByTag = { 'en-US': { Orders: 'Orders' }, 'de-DE': { Orders: folder?.words.manifest?.['de-DE']?.['Orders'] ?? manifest.label['de-DE'] ?? '' } };
    const label = { 'en-US': 'Orders', 'de-DE': words['de-DE']?.['Orders'] as string };
    return { words, files: { [file]: `${JSON.stringify({ label }, null, 2)}\n` } };
  };
  const config: WordsConfig = { plural: 'pipe', manifest: { layout: 'inline', read: readInline, file: 'manifest.json' }, scan: {}, sides: {} };

  it('writes the manifest beside the folder, and holds it to the folder on every run', async () => {
    const { files } = await plan(dir, config);
    expect(drift(dir, files)).toContain('manifest.json');
    write(dir, files);
    expect(drift(dir, (await plan(dir, config)).files)).toEqual([]);
    expect(readFolder(dir)?.words.manifest?.['de-DE']).toEqual({ Orders: 'Bestellungen' });
    // A word changed in the folder goes into the manifest.
    writeFileSync(join(dir, 'translations/manifest/de-DE.json'), `${JSON.stringify({ Orders: 'Aufträge' }, null, 2)}\n`);
    const again = await plan(dir, config);
    expect(drift(dir, again.files)).toEqual(['manifest.json']);
  });

  it("keeps the folder's labels when the reader reads none", async () => {
    const none: ManifestReader = () => null;
    const { words } = await plan(dir, { ...config, manifest: { layout: 'gone', read: none } });
    expect(words.manifest?.['en-US']).toEqual({ Orders: 'Orders' });
  });
});
