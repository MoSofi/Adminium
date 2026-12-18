// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): `listedWhile` checks
 * only that the listing table and column exist. A role whose update reach is
 * narrowed by a listing's column (a teacher grades only where
 * `course_staff.grades` is true) and which may itself write that column on
 * its own listing (`course_staff:update`, own rows, `grades` writable) grants
 * itself the wider reach. The install should refuse that role. Fails today;
 * passes once fixed. Engine-free: a manifest check.
 *
 * The same shape served end to end: `apps/server/test/t19a-quiz-grading-selfgrant.test.ts`.
 */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { schoolManifest } from './quiz-fixture.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest built freely

/** The school whose teacher also keeps their own course listing; `writable` the listing's columns it may change. */
function school(writable: string[] | null): Doc {
  const doc = structuredClone(schoolManifest()) as Doc;
  const tables = doc['requiredSchema']['tables'] as Doc[];
  const listing = tables.find((table) => table['ref'] === 'course_staff')!;
  listing['belongs'] = [{ column: 'staff_id', person: 'user_id' }];
  // A column of the listing that widens nothing: the teacher's own note on it.
  (listing['columns'] as Doc[]).push({ ref: 'note', type: 'text', maxLength: 200, nullable: true });
  const teacher = (doc['roles'] as Doc[]).find((role) => role['key'] === 'teacher')!;
  teacher['permissions'] = [...(teacher['permissions'] as string[]), 'table:@course_staff:read', 'table:@course_staff:update'];
  teacher['limits'] = { ...teacher['limits'], course_staff: { ...(writable === null ? {} : { writable }), rows: { read: { reach: 'own' }, update: { reach: 'own' } } } };
  return doc;
}

describe('listedWhile and a role that writes its own listing', () => {
  it('takes a teacher who keeps their own listing but never its grades column (control)', () => {
    const plain = validateManifest(schoolManifest());
    expect(plain.ok, JSON.stringify(plain.ok ? [] : plain.issues)).toBe(true);
    const note = validateManifest(school(['note']));
    expect(note.ok, JSON.stringify(note.ok ? [] : note.issues)).toBe(true);
  });

  it("refuses a role that may write the listing column its own update reach is narrowed by (listedWhile's grades)", () => {
    // `grades` writable by name, and every column writable (no `writable`): each lets the teacher raise their own listing.
    for (const writable of [['grades'], ['note', 'grades'], null]) {
      const result = validateManifest(school(writable));
      expect(result.ok, `writable ${JSON.stringify(writable)}: the teacher who grades only where their listing says so may write that listing's "grades"`).toBe(false);
      if (!result.ok) expect(JSON.stringify(result.issues)).toMatch(/grades|listedWhile/);
    }
  });
});
