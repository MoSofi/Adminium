// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { contractProblems, parseContract } from '../src/contract.js';
import { assertAdditive, diffContracts } from '../src/diff.js';
import { fits } from '../src/version.js';
import { SHOP_CONTRACT } from './fixtures/shop-contract.js';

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
