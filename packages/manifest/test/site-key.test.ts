// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An app's entry under the reserved key `site`, which opens a table to what
 * the app's site shows and to nothing else: it only reads, names what it
 * shows, never a personal column, never a table anyone may add to, one per
 * table; the public API never serves it and no key is made under it. Under a
 * floor older than the release that reserved it, `site` is a key like any
 * other. Each refusal is one broken thing of a fixture that validates.
 */
import { describe, expect, it } from 'vitest';

import { doorKeysOf, installFloorWords, SITE_KEY_FLOOR, SITE_PAGE_MOST, siteEntriesOf, siteKeyReserved, unservedKeysOf, validateManifest, WORD_FLOORS } from '../src/index.js';
import { guestHouse } from './orders-stays-fixture.js';

type Doc = Record<string, unknown>;

const issuesOf = (doc: unknown): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

/** A bakery whose site shows its products. */
function bakery(entries: Doc[] = [siteEntry()], floor = SITE_KEY_FLOOR): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'bakery',
    name: 'Bakery',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'An app' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'products',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'name', type: 'text', maxLength: 80, rules: { personal: false } },
            { ref: 'price', type: 'decimal', precision: 10, scale: 2 },
            { ref: 'category', type: 'enum', enum: ['bread', 'cake', 'drink'], default: 'bread' },
            { ref: 'blurb', type: 'text', maxLength: 400, nullable: true },
            { ref: 'supplier_email', type: 'text', maxLength: 254, nullable: true },
            { ref: 'shown', type: 'bool', default: true },
          ],
        },
        {
          ref: 'enquiries',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'topic', type: 'text', maxLength: 80, rules: { personal: false } },
          ],
        },
      ],
    },
    pages: [{ ref: 'home', template: 'page-crud', title: { key: 't', fallback: 'Home' }, nav: { group: 'records', icon: 'list', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', placement: 'internal' },
      { side: 'customer', kind: 'spa' },
    ],
    publicAccess: entries,
  };
}

function siteEntry(over: Doc = {}): Doc {
  return {
    table: 'products',
    key: 'site',
    methods: ['GET'],
    select: ['id', 'name', 'price', 'category', 'blurb'],
    filters: [{ column: 'shown', op: 'eq', value: true }],
    orderable: ['name', 'price'],
    filterable: ['category'],
    searchable: ['name'],
    pagination: { defaultLimit: 12, maxLimit: 48, order: 'name.asc' },
    ...over,
  };
}

describe('a table an app opens to its site', () => {
  it('validates, and asks its floor', () => {
    expect(issuesOf(bakery()).join('\n')).toBe('');
    expect(WORD_FLOORS['publicAccess.site']).toBe(SITE_KEY_FLOOR);
    expect(installFloorWords(bakery()).map((word) => word.word)).toContain('publicAccess.site');
  });

  it('is reserved only from its floor on: under an older one "site" is a key like any other', () => {
    const older = issuesOf(bakery([siteEntry()], '0.3.94')).join('\n');
    expect(older).toContain('publicAccess.0.key: "site" is not one of the app\'s publicKeys');
    expect(older).not.toContain('a site entry');
    // An app written for an older Adminium keeps its own key named "site": its entries are the public API's.
    const app = (floor: string): Doc => {
      const doc = guestHouse();
      doc['publicKeys'] = { site: {} };
      doc['publicAccess'] = (doc['publicAccess'] as Doc[]).map((entry) => (entry['key'] === 'link' ? { ...entry, key: 'site' } : entry));
      doc['compatibility'] = { minAdminiumVersion: floor };
      return doc;
    };
    expect(issuesOf(app('0.3.94'))).toEqual([]);
    const result = validateManifest(app('0.3.94'));
    expect(result.ok && siteEntriesOf(result.manifest)).toEqual([]);
    expect(result.ok && siteKeyReserved(result.manifest)).toBe(false);
    expect(result.ok && unservedKeysOf(result.manifest)).toEqual(doorKeysOf(result.ok ? result.manifest : {}));
    // From its floor it is the site's: no browser key of that name, and its entries are held to a site entry's rules.
    const reserved = issuesOf(app(SITE_KEY_FLOOR)).join('\n');
    expect(reserved).toContain('publicKeys.site: "site" is the name of the entries an app\'s site shows rows through, and no browser key');
    expect(unservedKeysOf({ compatibility: { minAdminiumVersion: SITE_KEY_FLOOR } })).toEqual(['forms', 'chat', 'site']);
    expect(doorKeysOf({ compatibility: { minAdminiumVersion: SITE_KEY_FLOOR } })).toEqual(['forms', 'chat']);
  });

  it('hands the site door what it shows, and nothing else', () => {
    const result = validateManifest(bakery());
    if (!result.ok) throw new Error('bakery does not validate');
    expect(siteEntriesOf(result.manifest)).toEqual([
      {
        table: 'products',
        select: ['id', 'name', 'price', 'category', 'blurb'],
        filters: [{ column: 'shown', op: 'eq', value: true }],
        orderable: ['name', 'price'],
        filterable: ['category'],
        searchable: ['name'],
        pagination: { defaultLimit: 12, maxLimit: 48, order: 'name.asc' },
        pictures: [],
        requireSetting: undefined,
      },
    ]);
  });

  it('only reads, names what it shows, searches one column and holds a short page', () => {
    expect(issuesOf(bakery([siteEntry({ methods: ['GET', 'POST'] })])).join('\n')).toContain('a site entry shows rows and does nothing else: its methods are ["GET"]');
    expect(issuesOf(bakery([siteEntry({ select: undefined })])).join('\n')).toContain('a site entry names the columns a site shows (select)');
    expect(issuesOf(bakery([siteEntry({ searchable: ['name', 'blurb'] })])).join('\n')).toContain('a site searches by one column at most');
    expect(issuesOf(bakery([siteEntry({ pagination: { defaultLimit: 12, maxLimit: SITE_PAGE_MOST + 1 } })])).join('\n')).toContain(`a site shows at most ${String(SITE_PAGE_MOST)} rows a read`);
  });

  it('says nothing but what a site shows', () => {
    const refusedWord = (over: Doc, word: string) => expect(issuesOf(bakery([siteEntry(over)])).join('\n'), word).toContain(`publicAccess.0.${word}: a site entry only lets a site show rows: "${word}" is not said on it`);
    refusedWord({ writable: ['name'] }, 'writable');
    refusedWord({ claim: { match: ['name'] } }, 'claim');
    refusedWord({ anonymous: { perKeyHour: 10 } }, 'anonymous');
    refusedWord({ count: true }, 'count');
  });

  it('never shows a personal column', () => {
    expect(issuesOf(bakery([siteEntry({ select: ['id', 'name', 'supplier_email'] })])).join('\n')).toContain('"products.supplier_email" is read as personal data by its name, and anyone may call this entry, so it is not selected');
  });

  it('is one per table', () => {
    expect(issuesOf(bakery([siteEntry(), siteEntry()])).join('\n')).toContain('publicAccess.1.table: "products" is opened to the site by another entry already: one site entry per table');
  });

  it('never opens a table anyone may add to, on any key, nor one forms write to', () => {
    const adds = { table: 'enquiries', methods: ['POST'], writable: ['topic'], anonymous: { perKeyHour: 50 } };
    const shows = siteEntry({ table: 'enquiries', select: ['id', 'topic'], filters: undefined, orderable: undefined, filterable: undefined, searchable: undefined, pagination: undefined });
    expect(issuesOf(bakery([adds, shows])).join('\n')).toContain('anyone may add a row to "enquiries" (entry 0), so a site may not show its rows');
    const forms = { table: 'enquiries', methods: ['POST'], key: 'forms', writable: ['topic'], anonymous: { perKeyHour: 50 } };
    expect(issuesOf(bakery([forms, shows])).join('\n')).toContain('strangers add rows to "enquiries" through forms');
  });
});
