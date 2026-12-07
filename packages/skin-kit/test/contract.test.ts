// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { contractProblems, parseContract, specDifference, type PropSpec } from '../src/contract.js';
import { assertAdditive, diffContracts } from '../src/diff.js';
import { fits } from '../src/version.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';
import { SHOP_CONTRACT_PAGES } from './fixtures/our-story.js';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('the contract', () => {
  it('takes the demo shop contract', () => {
    expect(contractProblems(SHOP_CONTRACT)).toEqual([]);
    expect(parseContract(SHOP_CONTRACT).app).toBe('demo-shop');
  });
  it('says what is wrong with a contract', () => {
    const bad = clone(SHOP_CONTRACT) as any;
    bad.slots['home-hero'] = { props: {} };
    bad.slots.header.requiredHosts = [['theme']];
    bad.slots['product.card'].hosts = ['basket'];
    bad.kit = '2.0';
    const paths = contractProblems(bad).map((p) => p.path);
    expect(paths).toEqual(expect.arrayContaining(['slots.home-hero', 'slots.header.requiredHosts', 'slots.product.card.reusable', 'kit']));
    expect(() => parseContract(bad)).toThrow(/skin contract/);
  });
  it('fits by major and minor', () => {
    expect(fits('1.2', '1.0')).toBe(true);
    expect(fits('1.0', '1.2')).toBe(false);
    expect(fits('2.0', '1.0')).toBe(false);
  });
});

describe('the contract diff', () => {
  it('lets a minor add', () => {
    const next = clone(SHOP_CONTRACT) as any;
    next.contract = '1.1';
    next.slots['home.story'].props.title = { kind: 'text', optional: true };
    next.routes.push('pages');
    next.slots['product.card'].props.item.props.stock.values.push('soon');
    const changes = assertAdditive(SHOP_CONTRACT, next);
    expect(changes.every((c) => c.kind === 'additive')).toBe(true);
    expect(changes.length).toBe(3);
  });
  it('refuses a minor that takes away, retypes or requires', () => {
    const cases: ((c: any) => void)[] = [
      (c) => { delete c.slots['home.new']; },
      (c) => { c.slots['product.card'].props.item.props.price.kind = 'text'; },
      (c) => { c.slots.header.requiredHosts.push(['account']); },
      (c) => { c.slots['home.hero'].props.title.optional = true; },
      (c) => { c.routes = c.routes.filter((r: string) => r !== 'about'); },
      (c) => { c.reservedFaces.push('DM Sans'); },
    ];
    for (const change of cases) {
      const next = clone(SHOP_CONTRACT) as any;
      next.contract = '1.1';
      change(next);
      expect(() => assertAdditive(SHOP_CONTRACT, next)).toThrow(/breaks skins/);
    }
  });
  it('lets a major break, and refuses a change without a new version', () => {
    const next = clone(SHOP_CONTRACT) as any;
    next.contract = '2.0';
    delete next.slots['home.new'];
    expect(diffContracts(SHOP_CONTRACT, next).some((c) => c.kind === 'breaking')).toBe(true);
    expect(() => assertAdditive(SHOP_CONTRACT, next)).not.toThrow();
    const same = clone(SHOP_CONTRACT) as any;
    same.routes.push('pages');
    expect(() => assertAdditive(SHOP_CONTRACT, same)).toThrow(/without a new minor/);
  });
});

describe('pages in a contract (kit 1.1)', () => {
  it('takes a page prefix at kit 1.1, never at kit 1.0', () => {
    expect(contractProblems(SHOP_CONTRACT_PAGES)).toEqual([]);
    expect(contractProblems({ ...SHOP_CONTRACT_PAGES, kit: '1.0' })).toEqual([{ path: 'pages', message: 'pages need kit 1.1: the contract says kit 1.0' }]);
    for (const pages of [{ prefix: 'p/' }, { prefix: '/p' }, { prefix: '/P/' }, { prefix: '/a/b/' }, { prefix: '/p/', props: {} }, '/p/']) {
      expect(contractProblems({ ...SHOP_CONTRACT_PAGES, pages }), JSON.stringify(pages)).toEqual([{ path: 'pages', message: 'must be { prefix: "/p/" }' }]);
    }
  });
  it('lets a minor start showing pages, and breaks a skin when they go or move', () => {
    expect(assertAdditive(SHOP_CONTRACT, SHOP_CONTRACT_PAGES)).toEqual([{ kind: 'additive', path: 'pages', what: 'shows pages at /p/' }]);
    const gone = { ...SHOP_CONTRACT_PAGES, contract: '1.2' } as any;
    delete gone.pages;
    expect(() => assertAdditive(SHOP_CONTRACT_PAGES, gone)).toThrow(/pages shows no pages/);
    const moved = { ...SHOP_CONTRACT_PAGES, contract: '1.2', pages: { prefix: '/pages/' } };
    expect(() => assertAdditive(SHOP_CONTRACT_PAGES, moved)).toThrow(/pages.prefix \/p\/ became \/pages\//);
  });
});

describe('specDifference', () => {
  const text: PropSpec = { kind: 'text' };
  const item = (props: Record<string, PropSpec>): PropSpec => ({ kind: 'object', props });
  it('is null for the same spec', () => {
    expect(specDifference(item({ name: text }), item({ name: text }))).toBeNull();
  });
  it('names the field one side lacks, a kind drawn otherwise, and an optional field', () => {
    expect(specDifference(item({ name: text, priceNote: text }), item({ name: text }))).toBe("the slot's item has `priceNote`, the list's elements do not");
    expect(specDifference(item({ name: text }), item({ name: text, extra: text }))).toBe("the list's elements have `extra`, the slot's item does not");
    expect(specDifference(item({ price: { kind: 'figure' } }), item({ price: text }))).toBe("`price` is a figure in the slot's item and a text in the list's elements");
    expect(specDifference(item({ note: { kind: 'text', optional: true } }), item({ note: text }))).toBe("`note` is optional in the slot's item only");
    expect(specDifference(item({ tags: { kind: 'list', of: item({ a: text }) } }), item({ tags: { kind: 'list', of: item({}) } }))).toBe("the slot's item has `tags[].a`, the list's elements do not");
    expect(specDifference({ kind: 'enum', values: ['a'] }, { kind: 'enum', values: ['b'] })).toBe("the item takes other values in the slot's item than in the list's elements");
  });
});

describe('built-in looks in a contract', () => {
  const looks = [
    { id: 'workshop', name: 'Workshop', author: 'Adminium' },
    { id: 'editorial', name: 'Editorial', author: 'Adminium' },
  ];
  it('takes a list of looks, and no list at all', () => {
    expect(contractProblems({ ...SHOP_CONTRACT, looks })).toEqual([]);
    expect(contractProblems({ ...SHOP_CONTRACT, looks: [] })).toEqual([]);
    expect(parseContract(clone({ ...SHOP_CONTRACT, looks })).looks?.map((l) => l.id)).toEqual(['workshop', 'editorial']);
  });
  it('refuses a bad id, a repeated id, a missing name and an unknown field', () => {
    const bad = [
      { id: 'Workshop', name: 'Workshop', author: 'Adminium' },
      { id: 'editorial', name: 'Editorial', author: 'Adminium' },
      { id: 'editorial', name: 'Again', author: 'Adminium' },
      { id: 'night', name: ' ', author: 'Adminium', colour: 'dark' },
    ];
    expect(contractProblems({ ...SHOP_CONTRACT, looks: bad })).toEqual([
      { path: 'looks[0].id', message: 'must be lower-case words joined by dashes' },
      { path: 'looks[2].id', message: '"editorial" is listed twice' },
      { path: 'looks[3].colour', message: 'unknown field' },
      { path: 'looks[3].name', message: 'must be a non-empty string' },
    ]);
    expect(contractProblems({ ...SHOP_CONTRACT, looks: { workshop: 'Workshop' } })).toEqual([{ path: 'looks', message: 'must list { id, name, author }' }]);
    expect(contractProblems({ ...SHOP_CONTRACT, looks: ['workshop'] })).toEqual([{ path: 'looks[0]', message: 'must be { id, name, author }' }]);
  });
  it('does not need a new contract version to list looks', () => {
    expect(() => assertAdditive(SHOP_CONTRACT, { ...clone(SHOP_CONTRACT), looks })).not.toThrow();
  });
});
