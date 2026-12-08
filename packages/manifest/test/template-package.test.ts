// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEMPLATE PACKAGE: an add-on with a `template` block, read as a template
 * only where a template is reviewed, packed or remixed (`template: true`).
 * Everywhere else, which is every door that installs, restores, seeds or
 * copies an add-on, it is refused whole, however it shows itself: by its
 * block, its category or its key.
 */
import { describe, expect, it } from 'vitest';

import { TEMPLATE_CATEGORY, TEMPLATE_KEY_PREFIX, validateManifest } from '../src/index.js';

const TEMPLATE = {
  kind: 'add-on',
  manifestVersion: 1,
  key: 'template-pizza-place',
  name: 'Pizza place',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'MIT',
  description: { key: 'description', fallback: 'A pizza place with its menu and a booking request.' },
  categories: ['template'],
  compatibility: { minAdminiumVersion: '0.3.95' },
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' }, template: { app: 'app', site: 'site', seeds: 'seeds', pictures: 'assets/pictures' } },
};

const ADD_ON = {
  ...TEMPLATE,
  key: 'stock-alerts',
  categories: ['data'],
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' } },
};

const issuesOf = (input: unknown, template?: boolean): { path: string; code?: string | undefined }[] => {
  const result = validateManifest(input, template === undefined ? {} : { template });
  return result.ok ? [] : result.issues.map((issue) => ({ path: issue.path, code: issue.code }));
};

describe('a template package', () => {
  it('reads as one where a template is read', () => {
    expect(TEMPLATE_KEY_PREFIX).toBe('template-');
    expect(TEMPLATE_CATEGORY).toBe('template');
    expect(issuesOf(TEMPLATE, true)).toEqual([]);
  });

  it('is refused as an add-on, by its block, its category or its key', () => {
    expect(issuesOf(TEMPLATE)).toEqual([{ path: 'addOn.template', code: 'TEMPLATE_NOT_INSTALLED' }]);
    expect(issuesOf({ ...ADD_ON, categories: ['template'] })).toEqual([{ path: 'addOn.template', code: 'TEMPLATE_NOT_INSTALLED' }]);
    expect(issuesOf({ ...ADD_ON, key: 'template-stock' })).toEqual([{ path: 'addOn.template', code: 'TEMPLATE_NOT_INSTALLED' }]);
    // An ordinary add-on, and an app whose key happens to start so, are no templates.
    expect(issuesOf(ADD_ON)).toEqual([]);
    const result = validateManifest({ ...TEMPLATE, key: 'template-free' }, { template: false });
    expect(result.ok).toBe(false);
  });

  it('is filed under template alone, under a template- key', () => {
    expect(issuesOf({ ...TEMPLATE, categories: ['template', 'data'] }, true)).toEqual([{ path: 'categories', code: 'TEMPLATE_CATEGORY' }]);
    expect(issuesOf({ ...TEMPLATE, categories: ['data'] }, true)).toEqual([{ path: 'categories', code: 'TEMPLATE_CATEGORY' }]);
    expect(issuesOf({ ...TEMPLATE, key: 'pizza-place' }, true)).toEqual([{ path: 'key', code: 'TEMPLATE_KEY' }]);
  });

  it('carries its app in app/, never in its own manifest', () => {
    expect(issuesOf({ ...TEMPLATE, settings: [{ key: 'name', type: 'string' }] }, true)).toEqual([{ path: 'settings', code: 'TEMPLATE_PART' }]);
  });

  it('may be a person\'s own: publisher local, the key still template-', () => {
    expect(issuesOf({ ...TEMPLATE, publisher: { id: 'local', name: 'Ana' } }, true)).toEqual([]);
    // A local- key is no template's.
    expect(issuesOf({ ...TEMPLATE, key: 'local-pizza', publisher: { id: 'local', name: 'Ana' } }, true)).toEqual([{ path: 'key', code: 'TEMPLATE_KEY' }]);
  });

  it('read as a template, anything else is refused', () => {
    expect(issuesOf(ADD_ON, true)).toEqual([{ path: 'addOn.template', code: 'NOT_A_TEMPLATE' }]);
    const app = {
      manifestVersion: 1,
      key: 'printing',
      name: 'Print Shop',
      version: '1.0.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'x.description', fallback: 'A thing.' },
      categories: ['commerce'],
      compatibility: { minAdminiumVersion: '1.0.0' },
      requiredSchema: { tables: [{ ref: 'jobs', columns: [{ ref: 'id', type: 'id', role: 'pk' }] }] },
      pages: [{ ref: 'jobs', template: 'table', title: { key: 'x.jobs', fallback: 'Jobs' }, nav: { group: 'Works', icon: 'printer', order: 1 } }],
      frontends: [{ side: 'customer', kind: 'spa' }],
    };
    expect(issuesOf(app)).toEqual([]);
    expect(issuesOf(app, true)).toEqual([{ path: 'kind', code: 'NOT_A_TEMPLATE' }]);
  });
});
