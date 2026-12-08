// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The `template` block: a site to start from, add-on shaped only to be
 * released and fetched. It names the package's folders as an app's own, and
 * carries nothing that attaches, connects or runs.
 */
import { describe, expect, it } from 'vitest';

import { addOnBlockSchema, addOnTemplateSchema } from '../src/index.js';

const BLOCK = {
  attaches: [{ app: '*' }],
  connect: { kind: 'none' },
  template: { app: 'app', site: 'site', seeds: 'seeds', pictures: 'assets/pictures' },
};

const messages = (value: unknown): string[] => {
  const parsed = addOnBlockSchema.safeParse(value);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('the template block', () => {
  it('names the folders an app keeps, seeds and pictures only when there are some', () => {
    expect(messages(BLOCK)).toEqual([]);
    expect(messages({ ...BLOCK, template: { app: 'app', site: 'site' } })).toEqual([]);
    expect(addOnTemplateSchema.safeParse({ app: 'manifest', site: 'site' }).success).toBe(false);
    expect(addOnTemplateSchema.safeParse({ app: 'app', site: 'site', pictures: 'pictures' }).success).toBe(false);
    expect(addOnTemplateSchema.safeParse({ app: 'app', site: 'site', hooks: 'hooks' }).success).toBe(false);
  });

  it('attaches to no app: it makes one', () => {
    expect(messages({ ...BLOCK, attaches: [{ app: 'shop' }] })).toEqual([expect.stringContaining('attaches: a template attaches to no app')]);
    expect(messages({ ...BLOCK, attaches: [{ app: '*', range: '*' }] })).toHaveLength(1);
    expect(messages({ ...BLOCK, attaches: [{ app: '*', table: 'orders' }] })).toHaveLength(1);
    expect(messages({ ...BLOCK, attaches: [{ app: '*' }, { app: '*' }] })).toHaveLength(1);
  });

  it('connects to nothing and carries nothing that runs, and is no skin', () => {
    expect(messages({ ...BLOCK, connect: { kind: 'api-key' } })).toEqual(['connect: a template connects to nothing']);
    expect(messages({ ...BLOCK, scope: 'server' })).toEqual(['scope: a template package carries no scope']);
    expect(messages({ ...BLOCK, skin: { of: { app: 'shop', contract: '1.0' }, data: 'skin.json' } })).toContain('skin: a template package carries no skin');
  });
});
