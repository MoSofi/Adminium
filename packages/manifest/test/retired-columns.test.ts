// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A COLUMN AN APP NO LONGER DECLARES (`retired`): what the manifest check
 * accepts and what it refuses. A shop's six crafts, once a closed list on
 * `products.category`, become a table of the shop's own, linked by
 * `products.category_id`; the old column is retired, with the six rows the
 * update writes and the column they are found by.
 */
import { describe, expect, it } from 'vitest';

import { RETIRED_ROWS_MAX, retiredIssues, validateManifest } from '../src/index.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const coasters = { slug: 'coasters', name: { '@t': { 'en-US': 'Coasters', 'de-DE': 'Untersetzer' } }, position: 1 };
const signs = { slug: 'signs', name: { '@t': { 'en-US': 'Signs', 'de-DE': 'Schilder' } }, position: 2 };

function manifest(retired: unknown, more: { categories?: Record<string, unknown>[]; link?: Record<string, unknown> } = {}): Record<string, unknown> {
  const tables = [
    {
      ref: 'categories',
      columns: more.categories ?? [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'slug', type: 'text', maxLength: 64, unique: true }, { ref: 'position', type: 'int', nullable: true }, { ref: 'note', type: 'text', maxLength: 64, nullable: true }],
    },
    {
      ref: 'products',
      columns: [id, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'category_id', type: 'fk', references: 'categories', nullable: true, ...more.link }, { ref: 'maker_id', type: 'fk', references: 'categories' }],
      ...(retired === undefined ? {} : { retired }),
    },
  ];
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'A shop' },
    categories: ['commerce'],
    compatibility: { minAdminiumVersion: '0.3.43' },
    requiredSchema: { prefixed: true, tables },
    pages: [{ ref: 'shop-products', template: 'page-crud', title: { key: 't', fallback: 'Products' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'products' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}

const said = (doc: Record<string, unknown>): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

const retiredAt = 'requiredSchema.tables.1.retired';

describe('a retired column in the manifest', () => {
  it('is accepted: with no link, with a link alone, and with the rows the update writes', () => {
    expect(said(manifest(undefined))).toBe('');
    expect(said(manifest([{ column: 'old_note' }]))).toBe('');
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug' } }]))).toBe('');
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [coasters, signs] } }]))).toBe('');
    // The key of the linked table finds one row too.
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'id' } }]))).toBe('');
  });

  it('refuses a column the table still declares, and one retired twice', () => {
    expect(said(manifest([{ column: 'name' }]))).toMatch(new RegExp(`${retiredAt}\\.0\\.column: "name" is still one of the table's columns`));
    expect(said(manifest([{ column: 'category' }, { column: 'category' }]))).toMatch(/"category" is retired twice/);
  });

  it('refuses a link that is not a nullable link of the table, and one filled twice', () => {
    expect(said(manifest([{ column: 'category', link: { to: 'name', by: 'slug' } }]))).toMatch(/link\.to: "name" is not a link \(fk\) of this table/);
    expect(said(manifest([{ column: 'category', link: { to: 'maker_id', by: 'slug' } }]))).toMatch(/link\.to: "maker_id" is filled for the rows already there, so it may be empty: make it nullable/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug' } }, { column: 'kind', link: { to: 'category_id', by: 'slug' } }]))).toMatch(/"category_id" is filled from two retired columns/);
  });

  it('refuses a `by` the linked table lacks, or one that may find two rows', () => {
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'code' } }]))).toMatch(/link\.by: "categories" has no column "code"/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'note' } }]))).toMatch(/"note" must find one row of "categories": its key, or a unique column/);
  });

  it('refuses rows that name a column the table lacks, carry no plain `by`, or give it twice', () => {
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ ...coasters, colour: 'red' }] } }]))).toMatch(/link\.rows\.0\.colour: "categories" has no column "colour"/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ name: 'Coasters' }] } }]))).toMatch(/link\.rows\.0: each row carries its "slug" as a plain text or number/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ ...coasters, slug: { '@t': { 'en-US': 'coasters' } } }] } }]))).toMatch(/each row carries its "slug" as a plain text or number/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [coasters, { ...signs, slug: 'coasters' }] } }]))).toMatch(/link\.rows\.1\.slug: "coasters" is given to two rows/);
  });

  it('refuses a text without US English, a directive seeds take but this step does not, and too many rows', () => {
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ ...coasters, name: { '@t': { 'de-DE': 'Untersetzer' } } }] } }]))).toMatch(/includes en-US/);
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: [{ ...coasters, note: { '@ref': 'x' } }] } }]))).not.toBe('');
    const many = Array.from({ length: RETIRED_ROWS_MAX + 1 }, (_, k) => ({ slug: `c${String(k)}`, name: 'C' }));
    expect(said(manifest([{ column: 'category', link: { to: 'category_id', by: 'slug', rows: many } }]))).not.toBe('');
  });

  it("is an app's word: an add-on's table may not retire a column", () => {
    // An add-on's own manifest is checked by the same function, beside its other words.
    const tables = (manifest([{ column: 'category' }]) as { requiredSchema: { tables: never[] } }).requiredSchema.tables;
    expect(retiredIssues({ kind: 'add-on', requiredSchema: { tables } }).map((issue) => issue.message)).toEqual(["only an app's table retires a column: an add-on's update does not run that step"]);
    expect(retiredIssues({ kind: 'app', requiredSchema: { tables } })).toEqual([]);
  });
});
