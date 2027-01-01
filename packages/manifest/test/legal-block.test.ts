// SPDX-License-Identifier: MIT
/**
 * An app's `legal` block: the legal texts it shows, kept by Adminium per
 * install. Optional, strict, an app's alone, checked against the app's own
 * tables; it and its import source and its role grant each ask for the
 * release that reads them.
 */
import { describe, expect, it } from 'vitest';

import { LEGAL_EDIT_GRANT, LEGAL_FLOOR, LEGAL_TEXT_KINDS, SELLER_NUMBERS_FLOOR, WORD_FLOORS, installFloorWords, neededLegalKinds, validateManifest } from '../src/index.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest bent per test

const text = (ref: string) => ({ ref, type: 'text', maxLength: 120, nullable: true });

function app(legal?: unknown, floor = LEGAL_FLOOR): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      tables: [
        { ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, text('shop_name'), text('street'), text('city'), text('shop_email'), { ref: 'eu_on', type: 'bool', nullable: true }, { ref: 'terms', type: 'text', nullable: true }, { ref: 'opened', type: 'date', nullable: true }] },
      ],
    },
    pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 't', fallback: 'Home' }, nav: { group: 'shop', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    ...(legal === undefined ? {} : { legal }),
  };
}

const whole = {
  kinds: ['legal_notice', 'privacy', 'terms', 'withdrawal_info'],
  whenEu: ['withdrawal_info'],
  eu: { table: 'settings', column: 'eu_on' },
  identity: { table: 'settings', name: 'shop_name', address: ['street', 'city'], email: 'shop_email' },
};

const messages = (doc: Doc): string[] => {
  const read = validateManifest(doc);
  return read.ok ? [] : read.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('the legal block', () => {
  it('is optional, and takes every part', () => {
    expect(messages(app())).toEqual([]);
    expect(messages(app(whole))).toEqual([]);
    expect(messages(app({ kinds: ['legal_notice', 'privacy'] }))).toEqual([]);
  });

  it('names the same kinds Adminium keeps: four, and the accessibility statement since plan 92', () => {
    expect([...LEGAL_TEXT_KINDS]).toEqual(['legal_notice', 'privacy', 'terms', 'withdrawal_info', 'accessibility']);
  });

  it('asks for the release that reads it, so an older server says so', () => {
    expect(WORD_FLOORS['legal']).toBe(LEGAL_FLOOR);
    expect(installFloorWords(app(whole))).toContainEqual({ word: 'legal', path: 'legal' });
    expect(messages(app(whole, '0.3.84')).join()).toContain(`"legal" is read by Adminium ${LEGAL_FLOOR} and later`);
  });

  it('takes the seller\'s tax number and VAT ID, as a word of its own with its own floor', () => {
    const numbers = { ...whole, identity: { ...whole.identity, taxNumber: 'street', vatId: 'city' } };
    const older = app(numbers, '0.4.33');
    expect(messages(older)).toEqual([expect.stringContaining(`"legal.identity.numbers" is read by Adminium ${SELLER_NUMBERS_FLOOR} and later`)]);
    expect(messages(app(numbers, SELLER_NUMBERS_FLOOR))).toEqual([]);
    for (const one of ['taxNumber', 'vatId']) {
      const alone = (column: string) => app({ kinds: ['terms'], identity: { table: 'settings', name: 'shop_name', [one]: column } }, SELLER_NUMBERS_FLOOR);
      expect(installFloorWords(alone('street'))).toContainEqual({ word: 'legal.identity.numbers', path: 'legal.identity' });
      expect(messages(alone('nope')).join()).toContain('has no column "nope"');
      expect(messages(alone('eu_on')).join()).toContain('cannot hold this');
    }
    expect(installFloorWords(app(whole)).map((one) => one.word)).not.toContain('legal.identity.numbers');
    // What an earlier version kept is copied into the business everybody reads: no number goes there.
    expect(messages(app({ ...whole, import: { identity: numbers.identity, settings: { table: 'settings', columns: { terms: 'terms' } } } }, SELLER_NUMBERS_FLOOR)).join()).toContain('taxNumber');
  });

  it('names an import source as a word of its own, with the same floor', () => {
    const doc = app({ ...whole, import: { settings: { table: 'settings', columns: { terms: 'terms' } } } });
    expect(messages(doc)).toEqual([]);
    expect(installFloorWords(doc)).toContainEqual({ word: 'legal.import', path: 'legal.import' });
    expect(WORD_FLOORS['legal.import']).toBe(LEGAL_FLOOR);
    expect(messages(app({ ...whole, import: { versions: { table: 'settings', number: 'id', publishedAt: 'opened', columns: { terms: 'terms' } } } }))).toEqual([]);
  });

  it('asks for the release that reads its role grant', () => {
    const doc = app(whole);
    doc['roles'] = [{ key: 'owner', name: 'Owner', permissions: ['app:@:staff', LEGAL_EDIT_GRANT] }];
    expect(installFloorWords(doc)).toContainEqual({ word: 'roles.legalEdit', path: 'roles.0.permissions.1' });
    expect(WORD_FLOORS['roles.legalEdit']).toBe(LEGAL_FLOOR);
  });

  it.each([
    ['no kinds', { kinds: [] }, 'kinds'],
    ['an unknown kind', { kinds: ['imprint'] }, 'kinds'],
    ['a kind twice', { kinds: ['terms', 'terms'] }, 'named twice'],
    ['an EU kind it does not show', { kinds: ['terms'], whenEu: ['withdrawal_info'], eu: { table: 'settings', column: 'eu_on' } }, 'is not one of the kinds the app shows'],
    ['EU kinds with no switch', { kinds: ['terms', 'withdrawal_info'], whenEu: ['withdrawal_info'] }, 'name the setting'],
    ['a switch that is not yes or no', { kinds: ['terms'], eu: { table: 'settings', column: 'shop_name' } }, 'cannot hold this'],
    ['a name column it does not have', { kinds: ['terms'], identity: { table: 'settings', name: 'nope' } }, 'has no column "nope"'],
    ['a table it does not have', { kinds: ['terms'], identity: { table: 'nope', name: 'shop_name' } }, 'is not a table of this app'],
    ['an address line twice', { kinds: ['terms'], identity: { table: 'settings', name: 'shop_name', address: ['street', 'street'] } }, 'named twice'],
    ['an import of a kind it does not show', { kinds: ['privacy'], import: { settings: { table: 'settings', columns: { terms: 'terms' } } } }, 'is not one of the kinds the app shows'],
    ['an unknown key', { kinds: ['terms'], orders: [] }, 'orders'],
  ])('refuses %s', (_name, legal, message) => {
    expect(messages(app(legal)).join()).toContain(message);
  });

  it('is an app\'s alone: an add-on\'s role never carries its grant', () => {
    const addOn: Doc = {
      kind: 'add-on',
      manifestVersion: 1,
      key: 'kit',
      name: 'Kit',
      version: '1.0.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'kit.description', fallback: 'A kit.' },
      categories: ['data'],
      compatibility: { minAdminiumVersion: LEGAL_FLOOR },
      addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
      requiredSchema: { prefixed: true, tables: [{ ref: 'packs', columns: [{ ref: 'id', type: 'int', role: 'pk' }] }] },
      roles: [{ key: 'owner', name: 'Owner', permissions: [LEGAL_EDIT_GRANT] }],
    };
    expect(messages(addOn).join()).toContain(`"${LEGAL_EDIT_GRANT}" is given by an app's role, never an add-on's`);
  });

  it('needs the EU texts unless the app says it does not sell in the EU', () => {
    expect(neededLegalKinds({ kinds: ['legal_notice', 'withdrawal_info'], whenEu: ['withdrawal_info'] }, false)).toEqual(['legal_notice']);
    expect(neededLegalKinds({ kinds: ['legal_notice', 'withdrawal_info'], whenEu: ['withdrawal_info'] }, true)).toEqual(['legal_notice', 'withdrawal_info']);
    expect(neededLegalKinds({ kinds: ['legal_notice', 'withdrawal_info'], whenEu: ['withdrawal_info'] }, null)).toEqual(['legal_notice', 'withdrawal_info']);
  });
});
