// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The holds gate grown for a school: the grammar a
 * school's lessons are gated by validates whole and names its floor; each
 * piece is refused when it points at nothing or at the wrong kind of column;
 * and no public entry of any key writes what a gate reads, save a
 * learner's own row that holds nothing until Adminium fills its guard.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, LEARNING_GATES_FLOOR, PUBLIC_ENTRIES_MAX, validateManifest, WORD_FLOORS } from '../src/index.js';
import { lessonsHolds, school } from './courses-fixture.js';
import type { Doc } from './memberships-fixture.js';

const issues = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const found = (doc: Doc): string => issues(doc).join('\n');
const floored = (doc: Doc): Doc => ({ ...doc, compatibility: { minAdminiumVersion: LEARNING_GATES_FLOOR } });
const words = (doc: Doc): string[] => installFloorWords(doc).map((one) => one.word);
const lessons = (holds: Doc, more: Doc = {}): Doc => floored(school({ lessons: { holds, ...more } }));

describe('the holds gate for courses', () => {
  it('validates the school whole, from the release that reads it', () => {
    expect(issues(floored(school()))).toEqual([]);
    for (const word of ['publicAccess.holds.conditions', 'publicAccess.holds.requires', 'publicAccess.holds.via', 'publicAccess.holds.changes', 'publicAccess.holds.files', 'publicAccess.filters.released']) {
      expect(words(school()), word).toContain(word);
      expect(WORD_FLOORS[word as keyof typeof WORD_FLOORS]).toBe(LEARNING_GATES_FLOOR);
    }
    expect(found(school())).toContain(`is read by Adminium ${LEARNING_GATES_FLOOR} and later`);
  });

  it('keeps the first gate’s words on the first release: a value among some, a straight match', () => {
    const first = { rows: [{ table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }], match: { column: 'course_id', row: 'course_id' } }] };
    const doc = school({ lessons: { holds: first, files: undefined, filters: undefined }, progress: { holds: undefined } });
    expect(words(doc)).toContain('publicAccess.holds');
    expect(words(doc).filter((word) => word.startsWith('publicAccess.holds.') || word === 'publicAccess.filters.released')).toEqual([]);
  });

  it('refuses a condition on what is not there, or on a column of the wrong kind', () => {
    const source = (where: Doc[], more: Doc = {}) => ({ rows: [{ table: 'enrolments', by: 'person_id', where, match: { column: 'course_id', row: 'course_id' }, ...more }] });
    expect(found(lessons(source([{ column: 'nope', empty: true }])))).toContain('"enrolments" has no column "nope"');
    expect(found(lessons(source([{ column: 'state', notAfter: 'now' }])))).toContain('"enrolments.state" is not a date or a time');
    expect(found(lessons(source([{ column: 'state', in: ['gone'] }])))).toContain('"gone" is not a value of "enrolments.state"');
    expect(found(lessons(source([{ column: 'course_id', member: { table: 'customers' } }])))).toContain('"customers" is not a member table of the app\'s memberships');
    expect(found(lessons(source([{ column: 'state', in: ['active'] }], { after: { from: 'state', days: 'title' } })))).toContain('"enrolments.state" is not a date or a time');
    expect(found(lessons(source([{ column: 'state', in: ['active'] }], { after: { from: 'starts_at', days: 'title' } })))).toContain('"lessons.title" is not a whole number of days (int)');
    expect(found(lessons({ rows: [{ table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }], after: { from: 'starts_at', days: 'drip_days' } }] }))).toContain('so the source says what it gives (match)');
    // The person a source names is the one signed in.
    expect(found(lessons({ rows: [{ table: 'enrolments', by: 'course_id', where: [{ column: 'state', in: ['active'] }] }] }))).toContain('"enrolments.course_id" does not link to "customers", the table a person signs in through');
  });

  it('refuses a link hop or a requirement that points at nothing', () => {
    const hop = (through: Doc[]) => ({ rows: [{ table: 'applications', by: 'person_id', where: [{ column: 'state', in: ['accepted'] }], match: { column: 'programme_id', row: 'course_id', through } }] });
    expect(found(lessons(hop([{ table: 'programme_courses', from: 'nope', to: 'course_id' }])))).toContain('"programme_courses" has no column "nope"');
    expect(found(lessons(hop([{ table: 'programmes', from: 'id', to: 'id', where: [{ column: 'title', notBefore: 'today' }] }])))).toContain('"programmes.title" is not a date or a time');
    const requires = (lessonsHolds()['requires'] as Doc[])[0]!;
    expect(found(lessons({ ...lessonsHolds(), requires: [{ ...requires, needs: 'nope' }] }))).toContain('"lesson_prerequisites" has no column "nope"');
    expect(found(lessons({ ...lessonsHolds(), requires: [{ ...requires, done: { ...(requires['done'] as Doc), where: [{ column: 'seconds', notAfter: 'now' }] } }] }))).toContain('"progress.seconds" is not a date or a time');
  });

  it('holds a learner’s own row through the one gated read of the row it names', () => {
    const progress = (holds: Doc) => floored(school({ progress: { holds } }));
    expect(found(progress({ via: { column: 'seconds', table: 'lessons' } }))).toContain('"progress.seconds" does not link to "lessons"');
    expect(found(progress({ via: { column: 'person_id', table: 'customers' } }))).toContain('a row is held through the one entry of the key that reads "customers" with holds, and the key has 0');
    expect(found(progress({ via: { column: 'lesson_id', table: 'lessons' }, rows: (lessonsHolds()['rows'] as Doc[]).slice(0, 1) }))).toContain('a row held through another is held by that row alone');
    // A second gated read of lessons on the key leaves `via` no one gate to follow.
    const twice = floored(school({ more: [{ table: 'lessons', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: lessonsHolds() }] }));
    expect(found(twice)).toContain('the key has 2');
  });

  it('gates changes, and keeps what decides the holding out of a change', () => {
    const notes = { table: 'progress', methods: ['PATCH'], select: ['id', 'seconds'], writable: ['seconds', 'lesson_id'], claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified', holds: { via: { column: 'lesson_id', table: 'lessons' }, changes: true } };
    expect(found(floored(school({ more: [notes] })))).toContain('"lesson_id" decides what holds the row, so a change never writes it: leave it out of writable');
    expect(found(floored(school({ more: [{ ...notes, methods: ['GET'], writable: undefined }] })))).toContain('changes gates updates and deletes, and this entry makes none');
  });

  it('serves a gated entry’s files to whoever holds the row', () => {
    expect(issues(floored(school()))).toEqual([]);
    expect(found(floored(school({ lessons: { holds: undefined } })))).toContain("files and documents are a signed-in person's own: the entry needs a claim");
  });

  it('lets no public entry write what a gate reads', () => {
    const write = (entry: Doc) => found(floored(school({ more: [entry] })));
    const mine = { claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified' };
    // A held row's condition, by any key.
    expect(write({ table: 'enrolments', methods: ['PATCH'], select: ['id', 'state'], writable: ['state'], writableValues: { state: ['active'] }, ...mine })).toContain('"enrolments.state" is read by the holds of publicAccess 1, so no public entry writes it');
    // A held row made by a browser: its state defaults to active, so a forged one would hold.
    expect(write({ table: 'enrolments', methods: ['POST'], select: ['id'], writable: ['course_id', 'starts_at'], ...mine })).toContain('"enrolments" holds rows the holds of publicAccess 1 reads, so a browser makes them only where the source asks for a column such a create leaves empty');
    // Link rows: never made by a browser.
    expect(write({ table: 'programme_courses', methods: ['POST'], select: ['id'], writable: ['programme_id', 'course_id'], humanCheck: true })).toContain('"programme_courses" is a link the holds of publicAccess 1 reads, so no public entry makes, changes or removes its rows');
    expect(write({ table: 'lesson_prerequisites', methods: ['DELETE'], select: ['id'], level: 'verified' })).toContain('"lesson_prerequisites" is a link the holds of publicAccess 1 reads');
    // What a person has done, filled by a browser.
    expect(write({ table: 'progress', methods: ['PATCH'], select: ['id'], writable: ['completed_at'], ...mine })).toContain('"progress.completed_at" is read by the holds of publicAccess 1, so no public entry writes it');
    // A default is a write too.
    expect(write({ table: 'course_unlocks', methods: ['POST'], select: ['id'], writable: ['course_id', 'membership_id'], defaults: { recalled_at: '2026-01-01T00:00:00Z' }, ...mine })).toContain('"course_unlocks.recalled_at" is read by the holds of publicAccess 1');
    // The learner's own progress, made by a create that leaves `completed_at` empty: allowed (the fixture's own entry).
    expect(found(floored(school()))).not.toContain('progress');
  });

  it('takes up to 128 public entries, and more than 64 from the release that reads them', () => {
    expect(PUBLIC_ENTRIES_MAX).toBe(128);
    const many = (n: number) => {
      const doc = floored(school());
      const entries = doc['publicAccess'] as Doc[];
      while (entries.length < n) entries.push({ table: 'courses', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'id', op: 'eq', value: entries.length }] });
      return doc;
    };
    expect(words(many(64))).not.toContain('publicAccess.many');
    expect(words(many(65))).toContain('publicAccess.many');
    expect(issues(many(128))).toEqual([]);
    expect(found(many(129))).toContain('publicAccess: Too big: expected array to have <=128 items');
  });
  it('gives the enrol right by an app’s role, from the release that reads it', () => {
    const doc = floored(school());
    doc['roles'] = [{ key: 'registrar', name: 'Registrar', permissions: ['holds:@:enrol'] }];
    expect(issues(doc)).toEqual([]);
    expect(words(doc)).toContain('roles.holdsEnrol');
    expect(WORD_FLOORS['roles.holdsEnrol']).toBe(LEARNING_GATES_FLOOR);
    const addOn: Doc = {
      kind: 'add-on',
      manifestVersion: 1,
      key: 'enrol-tools',
      name: 'Enrol tools',
      version: '1.0.0',
      publisher: { id: 'adminium', name: 'Adminium' },
      license: 'MIT',
      description: { key: 'kit.description', fallback: 'Tools.' },
      categories: ['data'],
      compatibility: { minAdminiumVersion: LEARNING_GATES_FLOOR },
      addOn: { attaches: [{ app: '*', range: '*' }], connect: { kind: 'none' }, hostApi: 1 },
      requiredSchema: { prefixed: true, tables: [{ ref: 'packs', columns: [{ ref: 'id', type: 'int', role: 'pk' }] }] },
      roles: [{ key: 'lead', name: 'Lead', permissions: ['holds:@:enrol'] }],
    };
    expect(found(addOn)).toContain('"holds:@:enrol" is given by an app\'s role, never an add-on\'s');
  });
});
