// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Guardians: the grammar validates whole and names its floor; a
 * link table points at the people who sign in, its proofs are moments of
 * their own; no browser writes a link; a guardian reads only a student's own
 * rows, never through an entry opened by holding, and writes only what an
 * entry stamps with their key.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, LEARNING_GATES_FLOOR, validateManifest, WORD_FLOORS } from '../src/index.js';
import { GUARDIANS, schoolPeople, withClassMail } from './school-people-fixture.js';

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

describe('seats', () => {
  const holders = (doc: Doc) => entryOf(doc, 'seat_holders');
  const seated = (over: Doc): Doc => {
    const doc = schoolPeople();
    Object.assign(holders(doc), over);
    return doc;
  };
  it('validates a buyer’s holders read through the purchase, from the release that reads it', () => {
    expect(issues(schoolPeople())).toEqual([]);
    expect(installFloorWords(schoolPeople()).map((one) => one.word)).toContain('publicAccess.seats');
    expect(WORD_FLOORS['publicAccess.seats']).toBe(LEARNING_GATES_FLOOR);
  });
  it('is read through the purchase, and shows a holder’s status only', () => {
    expect(found(seated({ visibleWith: undefined, claimedBy: { table: 'customers', column: 'person_id' } }))).toContain('seats are read through the buyer\'s purchase');
    expect(found(seated({ select: ['id', 'email', 'person_id'] }))).toContain('the buyer sees a holder\'s status only: "person_id" is not shown');
  });
  it('lets the buyer write the address alone', () => {
    expect(found(seated({ writable: ['seat_id', 'email', 'accepted_at'] }))).toContain('the buyer writes the address alone: "accepted_at" is Adminium\'s');
    const counted = schoolPeople();
    (holders(counted)['seats'] as Doc)['count'] = 'state';
    expect(found(counted)).toContain('"seats.state" is a whole number');
  });
});

describe('a session code', () => {
  const attendance = (doc: Doc) => entryOf(doc, 'attendance');
  it('validates a mark taken by the code, from the release that reads it', () => {
    expect(issues(schoolPeople())).toEqual([]);
    expect(installFloorWords(schoolPeople()).map((one) => one.word)).toContain('publicAccess.sessionCode');
    expect(WORD_FLOORS['publicAccess.sessionCode']).toBe(LEARNING_GATES_FLOOR);
  });
  it('checks a code Adminium makes, against the session the row names', () => {
    const plainCode = schoolPeople();
    (attendance(plainCode)['sessionCode'] as Doc)['column'] = 'title';
    expect(found(plainCode)).toContain('"sessions.title" is a code Adminium makes (rules.code)');
    const fixed = schoolPeople();
    attendance(fixed)['writable'] = [];
    expect(found(fixed)).toContain('"session_id" names the session the person is at: it is writable');
  });
  it('never shows the code to a page', () => {
    const shown = schoolPeople({ more: [{ table: 'sessions', methods: ['GET'], select: ['id', 'title', 'code'] }] });
    expect(found(shown)).toContain('"sessions.code" is a session\'s code: no public entry shows, filters, searches or orders by it');
  });
});

describe('one message to each of many', () => {
  const producers = (doc: Doc) => (doc['outbox'] as { producers: Doc[] }).producers;
  it('validates a mail to each member of a class and their guardians, from the release that reads it', () => {
    expect(issues(withClassMail(schoolPeople()))).toEqual([]);
    expect(installFloorWords(withClassMail(schoolPeople())).map((one) => one.word)).toContain('outbox.each');
    expect(WORD_FLOORS['outbox.each']).toBe(LEARNING_GATES_FLOOR);
  });
  it('reaches the recipient’s table, through columns that are there', () => {
    const wrong = withClassMail(schoolPeople());
    ((producers(wrong)[0]!['each'] as Doc)['through'] as Doc[])[0]!['to'] = 'class_id';
    expect(found(wrong)).toContain('"class_members.class_id" names rows of "classes", not the recipient\'s "customers"');
    const missing = withClassMail(schoolPeople());
    (producers(missing)[0]!['each'] as Doc)['from'] = 'nope';
    expect(found(missing)).toContain('"timetable_changes.nope" is not a column');
    const named = withClassMail(schoolPeople());
    producers(named)[0]!['recipient'] = { column: 'note' };
    expect(found(named)).toContain('the people `each` reaches are the recipients');
  });
});

describe('a person’s own calendar', () => {
  const calendarOf = (doc: Doc) => entries(doc)[0]!['calendar'] as Doc;
  it('validates the sessions a student attends, from the release that reads it', () => {
    expect(issues(schoolPeople())).toEqual([]);
    expect(installFloorWords(schoolPeople()).map((one) => one.word)).toContain('publicAccess.calendar');
    expect(WORD_FLOORS['publicAccess.calendar']).toBe(LEARNING_GATES_FLOOR);
  });
  it('starts from the person and ends at the feed’s rows', () => {
    const wrongEnd = schoolPeople();
    (calendarOf(wrongEnd)['through'] as Doc[])[1]!['to'] = 'title';
    expect(found(wrongEnd)).toContain('"sessions.title" gives no rows of "sessions"');
    const wrongStart = schoolPeople();
    (calendarOf(wrongStart)['through'] as Doc[])[0]!['from'] = 'class_id';
    expect(found(wrongStart)).toContain('names rows of "classes", not the people who sign in');
  });
  it('carries a title, times and a place, never anything personal', () => {
    const doc = schoolPeople();
    const sessions = (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === 'sessions')!;
    (sessions['columns'] as Doc[]).push({ ref: 'teacher_email', type: 'text', maxLength: 254, nullable: true });
    calendarOf(doc)['location'] = 'teacher_email';
    expect(found(doc)).toContain('"sessions.teacher_email" is personal data');
    const token = schoolPeople();
    (entries(token)[2] as Doc)['calendar'] = calendarOf(schoolPeople());
    expect(found(token)).toContain('a person\'s calendar is named on the entry they sign in through');
  });
});
