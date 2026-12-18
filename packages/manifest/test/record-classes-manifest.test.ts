// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `recordClasses`: what an app keeps, for how long, and what happens then.
 * One valid manifest, then each test breaks one thing and reads its sentence.
 */
import { describe, expect, it } from 'vitest';

import { WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;

const id = { ref: 'id', type: 'int', role: 'pk' };
const tables: Doc[] = [
  { ref: 'people', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'left_on', type: 'date', nullable: true }] },
  {
    ref: 'notes',
    columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'body', type: 'text', maxLength: 200, nullable: true }, { ref: 'title', type: 'text', maxLength: 40 }],
  },
  { ref: 'days', columns: [id, { ref: 'person_id', type: 'fk', references: 'people', nullable: false }, { ref: 'on_day', type: 'date' }] },
];

const notes = {
  key: 'notes',
  label: { 'en-US': 'Notes' },
  tables: ['notes'],
  person: { notes: 'person_id' },
  keep: { n: 2, unit: 'years', from: ['person_id', 'left_on'] },
  then: 'empty',
  empties: ['body'],
  law: 'contract',
};
const days = { key: 'days', label: { 'en-US': 'Days' }, tables: ['days'], person: { days: 'person_id' }, keep: { n: 90, unit: 'days', from: ['on_day'] }, then: 'delete' };

function manifest(classes: unknown): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'staff',
    name: 'Staff',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'Staff.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: WORD_FLOORS['app.recordClasses'] },
    requiredSchema: { tables },
    pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    recordClasses: classes,
  };
}

const said = (classes: unknown): string => {
  const result = validateManifest(manifest(classes));
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

describe('record classes', () => {
  it('validates, and lists the word', () => {
    expect(said([notes, days])).toBe('');
    expect(installFloorWords(manifest([notes])).map((found) => found.word)).toContain('app.recordClasses');
  });

  it('asks for the release that reads it', () => {
    const early = manifest([notes]);
    (early['compatibility'] as Doc)['minAdminiumVersion'] = '0.3.28';
    expect(validateManifest(early).ok).toBe(false);
  });

  it.each([
    ['a table that is not there', { ...days, tables: ['nope'], person: { nope: 'person_id' } }, '"nope" is not a table'],
    ['no person column for a table', { ...days, person: {} }, 'links a row to its person'],
    ['a bundle of rows that belong to no person', { ...days, person: undefined, then: 'bundle' }, 'cannot be bundled'],
    ['a law for rows that belong to no person', { ...days, person: undefined, law: 'contract' }, 'names no law'],
    ['a person column that is not there', { ...days, person: { days: 'nobody' } }, '"days" has no column "nobody"'],
    ['a person entry for another table', { ...days, person: { days: 'person_id', notes: 'person_id' } }, '"notes" is not one of this class'],
    ['a path ending on no date', { ...days, keep: { n: 1, unit: 'days', from: ['person_id'] } }, 'is not a date'],
    ['a path through a column that is no link', { ...notes, keep: { n: 1, unit: 'days', from: ['title', 'left_on'] } }, '"notes.title" is not a link'],
    ['a path to a column that is not there', { ...notes, keep: { n: 1, unit: 'days', from: ['person_id', 'gone_on'] } }, '"people" has no column "gone_on"'],
    ['"empty" with no columns', { ...notes, empties: undefined }, 'says which columns'],
    ['columns with "delete"', { ...days, empties: ['on_day'] }, 'only a class whose "then" is "empty"'],
    ['an empties column that is not there', { ...notes, empties: ['nope'] }, 'no table of this class has a column "nope"'],
    ['emptying a required column', { ...notes, empties: ['title'] }, '"title" cannot be emptied'],
  ])('refuses %s', (_name, entry, sentence) => {
    expect(said([entry])).toContain(sentence);
  });

  it('keeps rows that belong to no person, from the release that reads them (LA22)', () => {
    const nobody = { key: 'days', label: { 'en-US': 'Days' }, tables: ['days'], keep: { n: 90, unit: 'days', from: ['on_day'] }, then: 'delete' };
    const doc = manifest([notes, nobody]);
    (doc['compatibility'] as Doc)['minAdminiumVersion'] = WORD_FLOORS['recordClasses.noPerson'];
    const result = validateManifest(doc);
    expect(result.ok ? '' : result.issues.map((issue) => issue.message).join('\n')).toBe('');
    expect(installFloorWords(doc).filter((found) => found.word === 'recordClasses.noPerson')).toEqual([{ word: 'recordClasses.noPerson', path: 'recordClasses.1' }]);
    // An Adminium that needs a person on every class refuses it.
    expect(said([notes, nobody])).toContain('recordClasses.noPerson');
  });

  it('refuses a key declared twice, and a table in two classes', () => {
    expect(said([days, days])).toContain('declared twice');
    expect(said([days, { ...days, key: 'other' }])).toContain('already in the class "days"');
  });

  it('resolves a bundle on its first table only', () => {
    const bundle = { key: 'year', label: { 'en-US': 'Year' }, tables: ['days', 'notes'], person: { days: 'person_id', notes: 'person_id' }, keep: { n: 3, unit: 'years', from: ['on_day'] }, then: 'bundle' };
    expect(said([bundle])).toBe('');
    expect(said([{ ...bundle, then: 'delete' }])).toContain('from "notes"');
  });

  it('refuses a law the engine has no reason for', () => {
    expect(said([{ ...notes, law: 'whim' }])).not.toBe('');
  });
});
