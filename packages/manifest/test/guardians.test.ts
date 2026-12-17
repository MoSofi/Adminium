// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Guardians (LA10, D45): the grammar validates whole and names its floor; a
 * link table points at the people who sign in, its proofs are moments of
 * their own; no browser writes a link; a guardian reads only a student's own
 * rows, never through an entry opened by holding, and writes only what an
 * entry stamps with their key.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, LEARNING_GATES_FLOOR, validateManifest, WORD_FLOORS } from '../src/index.js';
import { GUARDIANS, schoolPeople } from './school-people-fixture.js';

type Doc = Record<string, unknown>;

const issues = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const found = (doc: Doc): string => issues(doc).join('\n');
const entries = (doc: Doc) => doc['publicAccess'] as Doc[];
const entryOf = (doc: Doc, table: string) => entries(doc).find((one) => one['table'] === table)!;
const withGuardians = (over: Doc): Doc => {
  const doc = schoolPeople();
  entries(doc)[0]!['guardians'] = { ...GUARDIANS, ...over };
  return doc;
};

describe('guardians', () => {
  it('validates the school whole, from the release that reads it', () => {
    expect(issues(schoolPeople())).toEqual([]);
    const words = installFloorWords(schoolPeople()).map((one) => one.word);
    for (const word of ['publicAccess.guardians', 'publicAccess.guardian'] as const) {
      expect(words).toContain(word);
      expect(WORD_FLOORS[word]).toBe(LEARNING_GATES_FLOOR);
    }
    const early = { ...schoolPeople(), compatibility: { minAdminiumVersion: '0.4.0-rc.15' } };
    expect(found(early)).toContain(`is read by Adminium ${LEARNING_GATES_FLOOR} and later`);
  });

  it('names a link table of the people who sign in, with proofs of their own', () => {
    expect(found(withGuardians({ table: 'nope' }))).toContain('"nope" is not a table of the app');
    expect(found(withGuardians({ guardian: 'course_id' }))).toContain('"guardian_links.course_id" is not a column');
    expect(found(withGuardians({ student: 'guardian_id' }))).toContain('the guardian and the student are two columns');
    expect(found(withGuardians({ state: { column: 'state', active: 'live', ended: 'ended' } }))).toContain('"live" is not one of "state"\'s values');
    expect(found(withGuardians({ proofs: { guardian: 'guardian_proved_at', student: 'guardian_proved_at', office: 'office_confirmed_at' } }))).toContain('each proof, and the end, is a column of its own');
    expect(found(withGuardians({ proofs: { guardian: 'state', student: 'student_accepted_at', office: 'office_confirmed_at' } }))).toContain('"guardian_links.state" is a moment that may be empty');
    expect(found(withGuardians({ minor: 'name' }))).toContain('"customers.name" is a yes/no');
  });

  it('is named on the entry a person signs in through, once a key', () => {
    const doc = schoolPeople();
    entryOf(doc, 'grades')['guardians'] = structuredClone(GUARDIANS);
    expect(found(doc)).toContain('guardians are named on the entry a person signs in through');
  });

  it('lets no browser write a link', () => {
    const doc = schoolPeople({ more: [{ table: 'guardian_links', methods: ['GET', 'PATCH'], writable: ['state'], claimedBy: { table: 'customers', column: 'student_id' }, level: 'verified' }] });
    expect(found(doc)).toContain('"guardian_links" holds the guardian links of key "customer" (publicAccess 0): no public entry writes them');
  });

  it('reads only a student’s own rows, and never through an entry opened by holding', () => {
    const lessons = schoolPeople();
    entryOf(lessons, 'lessons')['guardian'] = true;
    expect(found(lessons)).toContain('a guardian never reads through an entry with "holds"');
    const anyone = schoolPeople({ more: [{ table: 'courses', methods: ['GET'], select: ['id', 'title'], guardian: true }] });
    expect(found(anyone)).toContain('a guardian reads a student\'s own rows');
    const noGuardians = schoolPeople();
    delete entries(noGuardians)[0]!['guardians'];
    expect(found(noGuardians)).toContain('the key "customer" names no guardians on its identity entry');
  });

  it('writes only through the methods named, stamped with the guardian’s own key', () => {
    const doc = schoolPeople();
    entryOf(doc, 'absence_notes')['guardian'] = { writes: ['PATCH'], stamp: 'guardian_id' };
    expect(found(doc)).toContain('PATCH is not one of the entry\'s methods');
    const typed = schoolPeople();
    entryOf(typed, 'absence_notes')['writable'] = ['from_on', 'reason', 'note', 'guardian_id'];
    expect(found(typed)).toContain('"guardian_id" is Adminium\'s to fill: no browser writes it');
    const student = schoolPeople();
    entryOf(student, 'absence_notes')['guardian'] = { writes: ['POST'], stamp: 'person_id' };
    expect(found(student)).toContain('holds a guardian\'s key (a link to "customers" that may be empty)');
  });
});
