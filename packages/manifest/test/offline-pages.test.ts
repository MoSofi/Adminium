// SPDX-License-Identifier: MIT
/**
 * A page that opens again without a signal: the word on an add-on's page and
 * on an app's staff side, what each may keep, and the release it asks for.
 */
import { describe, expect, it } from 'vitest';

import { OFFLINE_FLOOR, installFloorWords, isOfflineRoute, validateManifest, withoutModules } from '../src/index.js';
import { KIT } from './add-on-kit-fixture.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const word = { reads: ['items'], hours: 36, rows: 500 };

function addOn(offline: unknown = word, more: Doc = {}, floor: string = OFFLINE_FLOOR): Doc {
  return {
    ...KIT,
    compatibility: { minAdminiumVersion: floor },
    addOn: { ...KIT.addOn, hostApi: 2, pages: [{ ...KIT.addOn.pages[0], offline }], ...more },
  };
}

function app(offline: unknown = { routes: ['/my-tours'], reads: ['departures'], hours: 36, rows: 500 }, side = 'staff', table: Doc = {}, floor: string = OFFLINE_FLOOR): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'tours',
    name: 'Tours',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Tours' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: floor },
    modules: [
      { id: 'core', label: { 'en-US': 'Core' }, default: 'always' },
      { id: 'boats', label: { 'en-US': 'Boats' }, default: 'off' },
    ],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'departures', module: 'core', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'person_id', type: 'fk', references: 'people', nullable: true }], ...table },
        { ref: 'people', module: 'core', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
        { ref: 'boats', module: 'boats', columns: [id, { ref: 'name', type: 'text', maxLength: 80 }] },
      ],
    },
    navGroups: [{ key: 'day', label: { 'en-US': 'Day' }, order: 1 }],
    pages: [{ ref: 'tours-departures', template: 'page-crud', title: { key: 't', fallback: 'Departures' }, nav: { group: 'day', icon: 'list', order: 1 }, bindings: { rows: 'departures' }, module: 'core' }],
    frontends: [{ side, kind: 'spa', entry: 'index.html', offline }],
  };
}

const messages = (m: Doc): string[] => {
  const result = validateManifest(m);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

describe('a page that opens again without a signal', () => {
  it('is taken on an add-on\'s page and on a staff side', () => {
    expect(messages(addOn())).toEqual([]);
    expect(messages(app())).toEqual([]);
  });

  it('asks for the release that reads it, in both places', () => {
    expect(installFloorWords(addOn())).toContainEqual({ word: 'addOn.pages.offline', path: 'addOn.pages.0.offline' });
    expect(installFloorWords(app())).toContainEqual({ word: 'frontend.offline', path: 'frontends.0.offline' });
    expect(messages(addOn(word, {}, '0.4.16')).join('\n')).toContain(OFFLINE_FLOOR);
    expect(messages(app(undefined, 'staff', {}, '0.4.16')).join('\n')).toContain(OFFLINE_FLOOR);
  });

  it.each([
    ['more than 36 hours', { ...word, hours: 37 }],
    ['no hours', { reads: ['items'], rows: 500 }],
    ['part of an hour', { ...word, hours: 0.5 }],
    ['more than 500 rows', { ...word, rows: 501 }],
    ['no table', { ...word, reads: [] }],
    ['one table twice', { ...word, reads: ['items', 'items'] }],
    ['a key it does not know', { ...word, routes: ['/x'] }],
  ])('refuses %s', (_what, offline) => {
    expect(messages(addOn(offline)).join('\n')).toContain('addOn.pages.0.offline');
  });

  it('refuses a table that is not the package\'s, and an add-on built without the data kit', () => {
    expect(messages(addOn({ ...word, reads: ['orders'] })).join('\n')).toContain('addOn.pages.0.offline.reads.0: there is no table "orders" here');
    expect(messages(addOn(word, { hostApi: 1 })).join('\n')).toContain('"hostApi": 2');
    expect(messages(app({ routes: ['/my-tours'], reads: ['orders'], hours: 1, rows: 1 })).join('\n')).toContain('frontends.0.offline.reads.0: there is no table "orders" here');
  });

  it('never lets a phone keep a read-logged, special or private table', () => {
    expect(messages(app(undefined, 'staff', { readLog: { subject: 'person_id' } })).join('\n')).toContain('keeps a log of who read it');
    expect(messages(app(undefined, 'staff', { special: { subject: 'person_id' } })).join('\n')).toContain('"departures" is special');
    expect(messages(app(undefined, 'staff', { private: true })).join('\n')).toContain('"departures" is private');
  });

  it('is the staff side\'s alone, for paths under it', () => {
    expect(messages(app(undefined, 'customer')).join('\n')).toContain('only the staff side opens without a signal');
    for (const route of ['my-tours', '/', '/my-tours?x=1', '/../api', '//evil.example', '/my tours']) {
      expect(messages(app({ routes: [route], reads: ['departures'], hours: 1, rows: 1 })).join('\n'), route).toContain('frontends.0.offline.routes.0');
    }
    expect(messages(app({ reads: ['departures'], hours: 1, rows: 1 })).join('\n')).toContain('frontends.0.offline.routes');
  });

  it('covers a route and what lies below it, and no neighbour', () => {
    expect(isOfflineRoute(['/my-tours'], '/my-tours')).toBe(true);
    expect(isOfflineRoute(['/my-tours'], '/my-tours/42/guests')).toBe(true);
    expect(isOfflineRoute(['/my-tours'], '/my-tours-of-others')).toBe(false);
    expect(isOfflineRoute(['/my-tours'], '/')).toBe(false);
  });

  it('keeps no rows of a part that is left out', () => {
    const all = app({ routes: ['/my-tours'], reads: ['departures', 'boats'], hours: 36, rows: 500 });
    const side = (m: unknown) => (m as { frontends: { offline?: { reads: string[] } }[] }).frontends[0]!;
    expect(side(withoutModules(all as never, new Set(['boats']) as never)).offline?.reads).toEqual(['departures']);
    const only = app({ routes: ['/my-tours'], reads: ['boats'], hours: 36, rows: 500 });
    expect(side(withoutModules(only as never, new Set(['boats']) as never)).offline).toBeUndefined();
  });
});
