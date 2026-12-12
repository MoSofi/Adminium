// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { contractProblems, type SkinContract } from '../src/contract.js';
import { deriveTheme } from '../src/tokens.js';
import { validateSkin } from '../src/validate.js';
import { fits, KIT_VERSION } from '../src/version.js';
import { FERNLIGHT, FERNLIGHT_FILES } from './fixtures/fernlight.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

type Doc = Record<string, any>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The demo shop's contract at kit 1.2, changed. */
function contract12(change: (c: Doc) => void = () => undefined, kit = '1.2'): Doc {
  const c = clone(SHOP_CONTRACT) as Doc;
  c.kit = kit;
  change(c);
  return c;
}
const problems = (c: Doc) => contractProblems(c).map((p) => `${p.path}: ${p.message}`);

describe('kit 1.2', () => {
  it('is the kit this package speaks', () => {
    expect(fits(KIT_VERSION, '1.2')).toBe(true);
    expect(problems(contract12())).toEqual([]);
  });

  it('takes a derived share per theme, only from kit 1.2', () => {
    const tint = (c: Doc) => { c.derived['--accent-soft'] = ['--accent', '--surface', { light: 10, dark: 20 }]; };
    expect(problems(contract12(tint))).toEqual([]);
    expect(problems(contract12(tint, '1.1'))).toEqual(['derived.--accent-soft: a share per theme needs kit 1.2']);
    expect(problems(contract12((c) => { c.derived['--accent-soft'] = ['--accent', '--surface', { light: 10 }]; }))[0]).toContain('must be [from token');
    const light = deriveTheme({ '--accent': '#000000', '--surface': '#ffffff' }, { '--tint': ['--accent', '--surface', { light: 10, dark: 50 }] }, 'light');
    const dark = deriveTheme({ '--accent': '#000000', '--surface': '#ffffff' }, { '--tint': ['--accent', '--surface', { light: 10, dark: 50 }] }, 'dark');
    expect(light['--tint']).not.toBe(dark['--tint']);
    expect(deriveTheme({ '--accent': '#000000', '--surface': '#ffffff' }, { '--tint': ['--accent', '--surface', 10] })['--tint']).toBe(light['--tint']);
  });

  it('pins the contract button\'s corner', () => {
    expect(problems(contract12((c) => { c.contractRadius = '12px'; }))).toEqual([]);
    expect(problems(contract12((c) => { c.contractRadius = '999px'; }))).toEqual([]);
    expect(problems(contract12((c) => { c.contractRadius = '50px'; }))).toEqual(['contractRadius: must be 0px to 48px, or 999px']);
    expect(problems(contract12((c) => { c.contractRadius = '12px'; }, '1.1'))).toEqual(['contractRadius: contractRadius needs kit 1.2']);
  });

  it('lets a reusable slot place hosts from kit 1.2', () => {
    const remind = (c: Doc) => {
      c.hosts.remind = {};
      c.slots['product.card'].hosts = ['remind'];
    };
    expect(problems(contract12(remind))).toEqual([]);
    expect(problems(contract12(remind, '1.1'))).toEqual(['slots.product.card.reusable: a reusable slot places a host only from kit 1.2']);
    const skin = clone(FERNLIGHT) as Doc;
    skin.kit = '1.2';
    skin.slots['product.card'] = { t: 'stack', c: [skin.slots['product.card'], { t: 'host', name: 'remind' }] };
    expect(validateSkin(skin, contract12(remind) as SkinContract, { files: FERNLIGHT_FILES }).problems).toEqual([]);
  });

  it('marks a page title, and holds a skin to drawing it as that heading', () => {
    const titled = (c: Doc) => { c.slots['home.hero'].props.title = { kind: 'text', heading: 1 }; };
    expect(problems(contract12(titled))).toEqual([]);
    expect(problems(contract12(titled, '1.1'))).toEqual(['slots.home.hero.props.title: heading needs kit 1.2']);
    expect(problems(contract12((c) => { c.slots['home.hero'].props.cta = { kind: 'figure', heading: 1 }; }))).toEqual(['slots.home.hero.props.cta: heading is 1 or 2, on a text prop']);
    const c = contract12(titled) as SkinContract;
    const skin = clone(FERNLIGHT) as Doc;
    skin.kit = '1.2';
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).problems).toEqual([]);
    skin.slots['home.hero'].c[0].c[0].level = 2;
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).problems.map((p) => p.message)).toEqual(["{title} is the page's title: draw it alone as a level-1 heading"]);
    skin.slots['home.hero'].c[0].c[0] = { t: 'text', text: 'Welcome: {title}' };
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).ok).toBe(false);
  });

  it('lets a section label name the page title beside its heading', () => {
    const c = contract12((d: Doc) => { d.slots['home.hero'].props.title = { kind: 'text', heading: 1 }; }) as SkinContract;
    const skin = clone(FERNLIGHT) as Doc;
    skin.kit = '1.2';
    skin.slots['home.hero'] = { t: 'stack', tag: 'section', label: '{title}', c: [skin.slots['home.hero']] };
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).problems).toEqual([]);
  });

  it('holds together props together', () => {
    const noted = (c: Doc) => {
      c.slots['product.card'].props.item.props.priceNote = { kind: 'text' };
      c.slots['product.card'].together = [['item.price', 'item.priceNote']];
    };
    expect(problems(contract12(noted))).toEqual([]);
    expect(problems(contract12(noted, '1.1'))).toEqual(['slots.product.card.together: together needs kit 1.2']);
    expect(problems(contract12((c) => { c.slots['product.card'].together = [['item.price', 'item.nothing']]; }))).toEqual(["slots.product.card.together: must be groups of two or more of this slot's prop paths"]);
    const c = contract12(noted) as SkinContract;
    const skin = clone(FERNLIGHT) as Doc;
    skin.kit = '1.2';
    // home.featured and home.new hand their cards the same item.
    for (const slot of ['home.new', 'home.featured']) (c.slots[slot]!.props['items'] as Doc).of = c.slots['product.card']!.props['item'];
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).problems.map((p) => `${p.path}: ${p.message}`)).toEqual(['skin.json › product.card: shows {item.price} without {item.priceNote}: they go together']);
    skin.slots['product.card'].c[1].c.push({ t: 'text', text: '{item.priceNote}' });
    expect(validateSkin(skin, c, { files: FERNLIGHT_FILES }).problems).toEqual([]);
  });

  it('refuses a kit-1.2 skin on a kit-1.1 app', () => {
    const skin = clone(FERNLIGHT) as Doc;
    skin.kit = '1.2';
    const c = clone(SHOP_CONTRACT) as Doc;
    c.kit = '1.1';
    expect(validateSkin(skin, c as SkinContract, { files: FERNLIGHT_FILES }).problems[0]?.message).toContain('needs a newer app');
  });
});
