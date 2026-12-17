// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The `quiz` word (plan 92, LA4/LA5): on the app's attempts table, each rule
 * broken once on a school that otherwise validates.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, QUIZ_FLOOR, quizDoorColumns, quizHiddenColumns, validateManifest, WORD_FLOORS, type Quiz } from '../src/index.js';
import { schoolManifest } from './quiz-fixture.js';

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- a manifest edited freely
const text = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`).join('\n');
};
const school = (edit: (m: Doc) => void = () => {}): Doc => {
  const m = structuredClone(schoolManifest()) as Doc;
  edit(m);
  return m;
};
const table = (m: Doc, ref: string): Doc => m.requiredSchema.tables.find((one: Doc) => one.ref === ref);
const word = (m: Doc): Doc => table(m, 'attempts').quiz;
const column = (m: Doc, ref: string, name: string): Doc => table(m, ref).columns.find((one: Doc) => one.ref === name);
const entry = (m: Doc, ref: string): Doc => m.publicAccess.find((one: Doc) => one.table === ref);

describe("an attempts table's quiz word", () => {
  it('validates as the school writes it, and carries the floor', () => {
    expect(text(school())).toBe('');
    expect(installFloorWords(school()).map((found) => found.word)).toContain('table.quiz');
    expect(WORD_FLOORS['table.quiz']).toBe(QUIZ_FLOOR);
    expect(text(school((m) => (m.compatibility = { minAdminiumVersion: '0.4.0-rc.15', engines: ['sqlite'] })))).toContain(QUIZ_FLOOR);
  });

  it('names the columns Adminium alone writes, and the ones only the quiz door shows', () => {
    const w = word(school()) as Quiz;
    expect(quizDoorColumns(w).sort()).toEqual(['answers', 'assignment_id', 'copy_hash', 'course_id', 'ends_at', 'essay_waiting', 'extra_time', 'handed_in_at', 'n', 'passed', 'person_id', 'response_id', 'score', 'score_of', 'started_at', 'state']);
    expect(quizHiddenColumns(w).sort()).toEqual(['answers', 'copy_hash', 'essay_waiting', 'passed', 'score', 'score_of']);
  });

  it("is an app's, of an add-on it names, switched by a feature that needs it", () => {
    expect(text(school((m) => (m.addOns = { features: [] })))).toContain('"forms" is not an add-on this manifest names');
    expect(text(school((m) => (word(m).needs = 'exams')))).toContain('"exams" is not one of the app\'s addOns.features');
  });

  it('links its host, whose form column links the add-on\'s forms', () => {
    expect(text(school((m) => (word(m).host = 'n')))).toContain('"attempts.n" is the link to the row the quiz\'s rules are on');
    expect(text(school((m) => delete column(m, 'assignments', 'form_id').rules))).toContain('"assignments.form_id" names the questions: a link into "forms"\'s forms');
    expect(text(school((m) => (word(m).form = 'nothing')))).toContain('"assignments" has no column "nothing"');
  });

  it('is the student\'s own row, claimed by its person column', () => {
    expect(text(school((m) => (m.publicAccess = m.publicAccess.filter((one: Doc) => one.table !== 'attempts'))))).toContain('no entry claims "attempts" by "person_id"');
  });

  it('holds the states the door moves through; staff move only to their own', () => {
    expect(text(school((m) => (column(m, 'attempts', 'state').enum = ['open', 'handed_in', 'graded', 'void'])))).toContain('add scored');
    expect(text(school((m) => (word(m).staffMoves = ['scored'])))).toContain('"scored" is the quiz door\'s to move an attempt to, never staff\'s');
    expect(text(school((m) => (word(m).staffMoves = ['lost'])))).toContain('"attempts.state" has no value "lost"');
  });

  it('keeps each moment, score and hash in a column of its kind, empty until filled', () => {
    expect(text(school((m) => delete column(m, 'attempts', 'ends_at').nullable))).toContain('"attempts.ends_at" is empty until Adminium fills it: make it nullable');
    expect(text(school((m) => (column(m, 'attempts', 'copy_hash').maxLength = 32)))).toContain('takes a hash of 64 characters');
    expect(text(school((m) => (column(m, 'attempts', 'answers').type = 'int')))).toContain('"attempts.answers" is the answers handed in');
    expect(text(school((m) => (table(m, 'attempts').unique = [['assignment_id', 'person_id']])))).toContain('unique together assignment_id, person_id, n');
  });

  it('reads its rules from the host, with a reveal of the three rules only', () => {
    expect(text(school((m) => (column(m, 'assignments', 'attempts').type = 'text')))).toContain('"assignments.attempts" is how many attempts are allowed: int');
    expect(text(school((m) => (column(m, 'assignments', 'reveal').enum = ['after_close', 'live'])))).toContain('takes after_close, after_hand_in, never and nothing else');
    expect(text(school((m) => (word(m).fill = { course_id: 'title' })))).toContain('"assignments.title" is copied into "attempts.course_id": fk');
  });

  it('reads extra time and extensions from rows staff write', () => {
    expect(text(school((m) => (word(m).extraTimeFrom.via = ['class_id', 'nothing'])))).toContain('"classes" has no column "nothing"');
    expect(text(school((m) => (word(m).extension.host = 'person_id')))).toContain('links "students", not the quiz\'s "assignments"');
    // A student asks; staff grant.
    expect(text(school((m) => (entry(m, 'extensions').writable = ['assignment_id', 'until', 'state'])))).toContain('to a value that grants the extension: staff grant one');
    expect(text(school((m) => (entry(m, 'extensions').defaults = { state: 'granted' })))).toContain('to a value that grants the extension');
    expect(text(school((m) => (entry(m, 'extensions').methods = ['GET', 'POST', 'PATCH'])))).toContain('its time, student and quiz are fixed once asked');
    expect(text(school((m) => m.publicAccess.push({ table: 'class_members', methods: ['POST'], writable: ['class_id', 'extra_time'] })))).toContain("a student's extra time is staff's to set");
  });

  it('is written by no entry: not an attempt, not the host\'s rules', () => {
    expect(text(school((m) => (entry(m, 'attempts').methods = ['GET', 'POST'])))).toContain('Adminium alone makes and moves an attempt, through the quiz door');
    expect(text(school((m) => m.publicAccess.push({ table: 'assignments', key: 'other', methods: ['PATCH'], writable: ['attempts', 'minutes'] })))).toContain('an entry writes "assignments.attempts", "assignments.minutes": a quiz\'s rules and questions are staff\'s');
  });

  it('shows no result through an entry: the quiz door shows it, by the reveal rule', () => {
    expect(text(school((m) => entry(m, 'attempts').select.push('score')))).toContain('a student reads score of an attempt through the quiz door, by its reveal rule');
    expect(text(school((m) => delete entry(m, 'attempts').select))).toContain('names what it shows: never score');
  });

  it('is no word of an add-on\'s own tables', () => {
    // An add-on's table with the word is refused by its kind (checked on the app manifest here: the kind is the manifest's).
    expect(text(school((m) => (m.kind = 'add-on')))).not.toBe('');
  });
});
