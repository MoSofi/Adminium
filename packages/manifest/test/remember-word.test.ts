// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `claim.remember` (plan 92 LA13): "keep me signed in on this device" on an
 * emailed-link sign-in. Within the engine's own account limits, idle never
 * longer than the days, lowered only by whole numbers of the app's own, never
 * on a shared screen's key, and asking its floor.
 */
import { describe, expect, it } from 'vitest';

import { REMEMBER_FLOOR, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;

const issuesOf = (doc: unknown): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};

const REMEMBER = { days: 30, idleDays: 7, setting: { days: { table: 'settings', column: 'keep_days' }, idleDays: { table: 'settings', column: 'idle_days' } } };

function school(remember: unknown = REMEMBER, floor = REMEMBER_FLOOR, key?: string): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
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
          ref: 'settings',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'keep_days', type: 'int', nullable: true },
            { ref: 'idle_days', type: 'int', nullable: true },
            { ref: 'label', type: 'text', maxLength: 20, nullable: true, rules: { personal: false } },
          ],
        },
        {
          ref: 'people',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'email', type: 'text', maxLength: 254, unique: true, nullable: true, rules: { normalize: 'email', validation: { format: 'email' } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'home', template: 'page-crud', title: { key: 't', fallback: 'Home' }, nav: { group: 'records', icon: 'list', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', placement: 'internal' },
      { side: 'customer', kind: 'spa' },
    ],
    roles: [{ key: 'kiosk', name: 'Kiosk', screensOnly: true, permissions: ['app:@:staff'] }],
    ...(key === undefined ? {} : { publicKeys: { [key]: { requiresStaff: { role: 'kiosk' } } } }),
    publicAccess: [
      {
        table: 'people',
        ...(key === undefined ? {} : { key }),
        methods: ['GET'],
        select: ['email'],
        humanCheck: true,
        claim: { verify: 'email-link', email: 'email', ...(remember === undefined ? {} : { remember }) },
      },
    ],
  };
}

describe('keep me signed in on this device', () => {
  it('is said on an emailed-link sign-in, within its floor', () => {
    expect(WORD_FLOORS['publicAccess.claim.remember']).toBe(REMEMBER_FLOOR);
    expect(issuesOf(school())).toEqual([]);
    expect(issuesOf(school({ days: 30, idleDays: 7 }))).toEqual([]);
    expect(issuesOf(school(REMEMBER, '0.4.0-rc.15')).join('\n')).toContain('claim.remember');
  });

  it('stays within the engine\'s own account limits, idle never past the days', () => {
    expect(issuesOf(school({ days: 61, idleDays: 7 }))).not.toEqual([]);
    expect(issuesOf(school({ days: 30, idleDays: 15 }))).not.toEqual([]);
    expect(issuesOf(school({ days: 5, idleDays: 7 })).join('\n')).toContain('cannot outlast its days');
    expect(issuesOf(school({ days: 0, idleDays: 0 }))).not.toEqual([]);
  });

  it('is lowered only by whole numbers of the app\'s own', () => {
    expect(issuesOf(school({ ...REMEMBER, setting: { days: { table: 'settings', column: 'label' } } })).join('\n')).toContain('is not a whole number of this app');
    expect(issuesOf(school({ ...REMEMBER, setting: { idleDays: { table: 'settings', column: 'nope' } } })).join('\n')).toContain('is not a whole number of this app');
  });

  it('is never said on a shared screen\'s key', () => {
    expect(issuesOf(school(REMEMBER, REMEMBER_FLOOR, 'desk')).join('\n')).toContain('shared screen');
  });
});
