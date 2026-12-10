// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `publicAccess[].counted` (plan 89 V2): a look at one row of an entry anyone reads is counted for the Visitors tab,
 * under the entry's own name for its rows. The word asks its floor ({@link COUNTED_FLOOR}, pinned to `WORD_FLOORS`),
 * is said only on an entry of records that only reads and that anyone reads, and its name is short, plain text. Each
 * refusal is one broken thing of a fixture that validates.
 */
import { describe, expect, it } from 'vitest';

import { COUNTED_FLOOR, COUNTED_LABEL_MAX, installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;

const issuesOf = (doc: unknown): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

function shop(entry: Doc = {}, floor = COUNTED_FLOOR, more: Doc = {}): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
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
            { ref: 'email', type: 'text', maxLength: 254, unique: true, nullable: true },
          ],
        },
      ],
    },
    pages: [{ ref: 'home', template: 'page-crud', title: { key: 't', fallback: 'Home' }, nav: { group: 'records', icon: 'list', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', placement: 'internal' },
      { side: 'customer', kind: 'spa' },
    ],
    publicAccess: [{ table: 'products', methods: ['GET'], select: ['id', 'name'], counted: 'Products', ...entry }],
    ...more,
  };
}

describe('a counted entry', () => {
  it('validates, and asks its floor', () => {
    expect(issuesOf(shop()).join('\n')).toBe('');
    expect(WORD_FLOORS['publicAccess.counted']).toBe(COUNTED_FLOOR);
    expect(installFloorWords(shop())).toContainEqual({ word: 'publicAccess.counted', path: 'publicAccess.0.counted' });
    // Not said: not walked.
    const plain = shop();
    delete (plain['publicAccess'] as Doc[])[0]!['counted'];
    expect(installFloorWords(plain).map((word) => word.word)).not.toContain('publicAccess.counted');
  });

  it('is refused under an older floor, naming the release that reads it', () => {
    expect(issuesOf(shop({}, '0.3.96')).join('\n')).toContain(`"publicAccess.counted" is read by Adminium ${COUNTED_FLOOR} and later`);
  });

  it('is said only on an entry of records that only reads', () => {
    expect(issuesOf(shop({ methods: ['GET', 'POST'], writable: ['name'] })).join('\n')).toContain('a counted entry only reads');
    expect(issuesOf(shop({ kind: 'availability' })).join('\n')).toContain('an availability entry answers no row');
  });

  it('is said only on an entry anyone reads: a row a person proved is theirs', () => {
    const claimed = issuesOf(shop({ select: ['id', 'name'], claim: { verify: 'email-link', email: 'email' } })).join('\n');
    expect(claimed).toContain('a counted entry is one anyone reads');
    expect(issuesOf(shop({ level: 'verified' })).join('\n')).toContain('a counted entry is one anyone reads');
  });

  it('is never said on a door\'s own entry', () => {
    expect(issuesOf(shop({ key: 'forms', methods: ['POST'], writable: ['name'] })).join('\n')).toContain('"forms" entries are read through their own door');
  });

  it('has a short name, in plain text', () => {
    expect(issuesOf(shop({ counted: 'P'.repeat(COUNTED_LABEL_MAX) })).join('\n')).toBe('');
    expect(issuesOf(shop({ counted: 'P'.repeat(COUNTED_LABEL_MAX + 1) })).join('\n')).toContain('publicAccess.0.counted');
    expect(issuesOf(shop({ counted: '   ' })).join('\n')).toContain('publicAccess.0.counted');
    expect(issuesOf(shop({ counted: 'Pro\u0000ducts' })).join('\n')).toContain('publicAccess.0.counted');
  });
});
