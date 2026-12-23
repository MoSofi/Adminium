// SPDX-License-Identifier: MIT
/**
 * `points`: what a business has a lawyer or a tax adviser look at in its own
 * country. An app's or an add-on's, strict, checked against the package's own
 * tables, e-mails and legal texts; it asks for the release that reads it.
 */
import { describe, expect, it } from 'vitest';

import {
  EU_MEMBER_STATES,
  POINTS_FLOOR,
  POINTS_REPOSITORY,
  WORD_FLOORS,
  installFloorWords,
  composeManifest,
  pointConcerns,
  pointPlaceOf,
  splitManifest,
  validateManifest,
} from '../src/index.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest bent per test

const text = (ref: string) => ({ ref, type: 'text', maxLength: 120, nullable: true });

const point = (over: Doc = {}): Doc => ({
  key: 'early-start',
  rev: 1,
  ask: 'lawyer',
  countries: ['DE'],
  where: ['words:customer:early.ask', 'email:shop-welcome', 'legal:terms', 'setting:settings.fee_on'],
  title: { 'en-US': 'Starting early', 'de-DE': 'Früher beginnen' },
  does: { 'en-US': 'It asks first.', 'de-DE': 'Sie fragt vorher.' },
  why: { 'en-US': 'The law differs.', 'de-DE': 'Das Recht ist verschieden.' },
  choice: { 'en-US': 'We ask in one sentence.', 'de-DE': 'Wir fragen in einem Satz.' },
  ...over,
});
const block = (...list: Doc[]): Doc => ({ repository: 'https://github.com/adminiumjs/shop', country: { table: 'settings', column: 'country' }, list: list.length === 0 ? [point()] : list });

function app(points?: unknown, over: Doc = {}): Doc {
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
    compatibility: { minAdminiumVersion: POINTS_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      tables: [{ ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, text('country'), { ref: 'fee_on', type: 'bool', nullable: true }, { ref: 'opened', type: 'date', nullable: true }] }],
    },
    pages: [{ ref: 'shop-home', template: 'page-dashboard', title: { key: 't', fallback: 'Home' }, nav: { group: 'shop', icon: 'home', order: 1 } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    legal: { kinds: ['legal_notice', 'terms'] },
    emailTemplates: [{ key: 'shop-welcome', name: 'Welcome', locales: { 'en-US': { subject: 'Welcome', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
    ...(points === undefined ? {} : { points }),
    ...over,
  };
}

const messages = (doc: Doc): string[] => {
  const read = validateManifest(doc);
  // The e-mail is here to be named by a point; that nothing sends it is another file's rule.
  return read.ok ? [] : read.issues.filter((issue) => issue.path !== 'emailTemplates').map((issue) => `${issue.path}: ${issue.message}`);
};

describe('the points block', () => {
  it('is optional, and takes every part', () => {
    expect(messages(app())).toEqual([]);
    expect(messages(app(block()))).toEqual([]);
    expect(messages(app({ list: [point({ where: undefined, countries: undefined })] }))).toEqual([]);
  });

  it('asks for the release that reads it, so an older server says so', () => {
    expect(WORD_FLOORS['points']).toBe(POINTS_FLOOR);
    expect(installFloorWords(app(block()))).toContainEqual({ word: 'points', path: 'points' });
    expect(messages(app(block(), { compatibility: { minAdminiumVersion: '0.4.4' } })).join()).toContain(`"points" is read by Adminium ${POINTS_FLOOR} and later`);
  });

  it("is an add-on's too, over its own tables, and names no legal text there", () => {
    const addOn = (points: Doc): Doc => ({
      kind: 'add-on',
      manifestVersion: 1,
      key: 'letters',
      name: 'Letters',
      version: '1.0.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'd', fallback: 'Letters.' },
      categories: ['data'],
      compatibility: { minAdminiumVersion: POINTS_FLOOR, requires: [] },
      addOn: { attaches: [{ app: '*' }], slots: [{ slot: 'settings.add-on.panel', client: 'dist/client.js', order: 10 }], connect: { kind: 'none' } },
      points,
    });
    expect(messages(addOn({ list: [point({ where: ['words:staff:letters.send'] })] }))).toEqual([]);
    expect(messages(addOn({ list: [point({ where: ['legal:terms'] })] })).join()).toContain('"terms" is not one of the legal texts this manifest shows');
  });

  it('is written once per key, in the same languages throughout, English among them', () => {
    expect(messages(app(block(point(), point())))).toEqual(['points.list.1.key: "early-start" is named twice']);
    expect(messages(app(block(point({ why: { 'en-US': 'The law differs.' } }))))).toEqual(['points.list.0.why: "early-start" is written in de-DE, but its "why" is not']);
    expect(messages(app(block(point({ title: { 'de-DE': 'Nur Deutsch' } })))).join()).toContain('a point is written in en-US');
    expect(messages(app(block(point({ choice: { 'en-US': 'x'.repeat(1001), 'de-DE': 'y' } })))).join()).toContain('points.list.0.choice');
  });

  it('refuses a point nobody could ask about: a wrong rev, asker, country or key', () => {
    for (const bent of [{ rev: 0 }, { rev: 1.5 }, { ask: 'friend' }, { countries: [] }, { countries: ['Germany'] }, { key: 'Early Start' }, { extra: true }]) {
      expect(messages(app(block(point(bent)))).length, JSON.stringify(bent)).toBeGreaterThan(0);
    }
    expect(messages(app(block(point({ countries: ['DE', 'DE'] }))))).toEqual(['points.list.0.countries.1: "DE" is named twice']);
    expect(messages(app({ list: [] })).length).toBeGreaterThan(0);
  });

  it('holds each place to the manifest', () => {
    const where = (one: string) => messages(app(block(point({ where: [one] })))).join();
    expect(where('legal:privacy')).toContain('"privacy" is not one of the legal texts this manifest shows');
    expect(where('email:shop-goodbye')).toContain('"shop-goodbye" is not an e-mail of this manifest');
    expect(where('setting:prices.fee_on')).toContain('"prices" is not a table of this manifest');
    expect(where('setting:settings.fee')).toContain('"settings" has no column "fee"');
    expect(where('page:shop-home')).toContain('a place is legal:<kind>');
    expect(where('words:member:early.ask')).toContain('a place is legal:<kind>');
    expect(messages(app(block(point({ where: ['legal:terms', 'legal:terms'] })))).join()).toContain('"legal:terms" is named twice');
  });

  it('reads the country from a text setting of its own', () => {
    expect(messages(app({ ...block(), country: { table: 'settings', column: 'opened' } })).join()).toContain('is a date column, which holds no two-letter country');
    expect(messages(app({ ...block(), country: { table: 'settings', column: 'land' } })).join()).toContain('"settings" has no column "land"');
  });

  it('takes an address on GitHub and nothing after its name', () => {
    for (const good of ['https://github.com/adminiumjs/fitness-studio', 'https://github.com/a/b.c_d']) expect(POINTS_REPOSITORY.test(good), good).toBe(true);
    for (const bad of ['http://github.com/a/b', 'https://github.com/a', 'https://github.com/a/..', 'https://github.com/a/b/issues', 'https://github.com/a/b?x=1', 'https://github.com.evil.example/a/b', 'https://evil.example/a/b', 'https://github.com/a/b#x', 'https://user@github.com/a/b', 'https://github.com/a/b\n']) {
      expect(POINTS_REPOSITORY.test(bad), bad).toBe(false);
      expect(messages(app({ ...block(), repository: bad })).length, bad).toBeGreaterThan(0);
    }
  });

  it('is a file of its own in an app folder', () => {
    const doc = app(block());
    const parts = splitManifest(doc);
    expect(JSON.parse(parts.find((part) => part.path === 'points.json')?.text ?? 'null')).toEqual(doc['points']);
    const back = composeManifest(parts);
    expect(back.ok && back.document['points']).toEqual(doc['points']);
  });
});

describe('a place, taken apart', () => {
  it('reads the four kinds, a manifest label with a colon in it included', () => {
    expect(pointPlaceOf('legal:terms')).toEqual({ kind: 'legal', text: 'terms' });
    expect(pointPlaceOf('words:shared:early.ask')).toEqual({ kind: 'words', part: 'shared', key: 'early.ask' });
    expect(pointPlaceOf('words:manifest:Fee: how much')).toEqual({ kind: 'words', part: 'manifest', key: 'Fee: how much' });
    expect(pointPlaceOf('email:shop-welcome')).toEqual({ kind: 'email', template: 'shop-welcome' });
    expect(pointPlaceOf('setting:settings.fee_on')).toEqual({ kind: 'setting', table: 'settings', column: 'fee_on' });
    for (const bad of ['terms', 'legal:nothing', 'words:early.ask', 'words:staff:', 'email:', 'setting:settings', 'setting:.x']) expect(pointPlaceOf(bad), bad).toBeNull();
  });
});

describe('whether a point is about a business', () => {
  it('counts every point while the country is not known, and those of its country once it is', () => {
    expect(pointConcerns({ countries: ['DE'] }, null)).toBe(true);
    expect(pointConcerns({}, 'JP')).toBe(true);
    expect(pointConcerns({ countries: ['DE'] }, 'DE')).toBe(true);
    expect(pointConcerns({ countries: ['DE'] }, 'AT')).toBe(false);
  });

  it('reads EU as its 27 member states', () => {
    expect(new Set(EU_MEMBER_STATES).size).toBe(27);
    expect(pointConcerns({ countries: ['EU'] }, 'AT')).toBe(true);
    for (const outside of ['GB', 'CH', 'NO', 'US']) expect(pointConcerns({ countries: ['EU'] }, outside), outside).toBe(false);
  });
});
