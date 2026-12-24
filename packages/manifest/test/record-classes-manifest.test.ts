// SPDX-License-Identifier: MIT
/**
 * `recordClasses`: what an app keeps, for how long, and what happens then.
 * One valid manifest, then each test breaks one thing and reads its sentence.
 */
import { describe, expect, it } from 'vitest';

import { WORD_FLOORS, installFloorWords, recordClassIssues, validateManifest } from '../src/index.js';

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
    license: 'MIT',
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

/** Notes about people, gone some days after they have nothing left. */
const member = (values: string[] = ['active', 'paused', 'late', 'ending'], over: Doc = {}): Doc => ({ table: 'passes', person: 'person_id', open: { column: 'state', in: values }, ended: 'ended_at', ...over });
const jottings = (over: Doc = {}, holds: unknown[] = [member()]): Doc => ({
  key: 'jottings',
  label: { 'en-US': 'Jottings' },
  tables: ['jottings'],
  person: { jottings: 'person_id' },
  keep: { n: 30, unit: 'days', from: ['made_at'], while: holds },
  then: 'delete',
  ...over,
});
const whileDoc = (entry: Doc, change: (doc: Doc, tables: Doc[]) => void = () => undefined): Doc => {
  const doc = manifest([entry]);
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = WORD_FLOORS['recordClasses.while'];
  const more: Doc[] = [
    ...structuredClone(tables),
    { ref: 'jottings', labelPlural: { 'en-US': 'Jottings' }, label: { 'en-US': 'Jotting' }, columns: [id, { ref: 'made_at', type: 'timestamptz', default: 'now' }, { ref: 'person_id', type: 'fk', references: 'people' }, { ref: 'body', type: 'text', maxLength: 400, rules: { personal: true } }] },
    { ref: 'passes', columns: [id, { ref: 'person_id', type: 'fk', references: 'people' }, { ref: 'state', type: 'enum', enum: ['waiting', 'active', 'paused', 'late', 'ending', 'ended'] }, { ref: 'ended_at', type: 'timestamptz', nullable: true }] },
  ];
  doc['requiredSchema'] = { tables: more };
  change(doc, more);
  return doc;
};
const saidWhile = (entry: Doc, change?: (doc: Doc, tables: Doc[]) => void): string => {
  const result = validateManifest(whileDoc(entry, change));
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};

/** This rule's own sentences: the block it is judged against need not be whole here. */
const asked = (entry: Doc, change?: (doc: Doc, tables: Doc[]) => void): string[] => {
  const doc = whileDoc(entry, change);
  return recordClassIssues(doc['recordClasses'] as never, (doc['requiredSchema'] as { tables: never }).tables, doc).map((issue) => issue.message);
};

describe('rows kept while something holds their person', () => {
  it('validate, and need the release that reads them', () => {
    expect(saidWhile(jottings())).toBe('');
    expect(installFloorWords(whileDoc(jottings())).filter((found) => found.word === 'recordClasses.while')).toEqual([{ word: 'recordClasses.while', path: 'recordClasses.0.keep.while' }]);
    expect(saidWhile(jottings(), (doc) => ((doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.5'))).toContain('recordClasses.while');
    // Other tables may have a column of the same name, and a page may show them.
    expect(saidWhile(jottings(), (_doc, all) => (all[2]!['columns'] as Doc[]).push({ ref: 'jottings', type: 'text', maxLength: 40, nullable: true }))).toBe('');
  });

  it.each([
    ['kept for less than a week', jottings({ keep: { n: 1, unit: 'days', from: ['made_at'], while: [member()] } }), 'at least 7 days'],
    ['with a law beside it', jottings({ law: 'tax' }), "the law's time"],
    ['as a bundle', jottings({ then: 'bundle' }), 'not kept "while"'],
    ['of nobody', jottings({ person: undefined }), 'say who that is'],
    ['held by themselves', jottings({}, [member(), { table: 'jottings', person: 'person_id', until: 'made_at' }]), 'so it holds nobody'],
    ['held by a table that is not there', jottings({}, [member(['active'], { table: 'nope' })]), '"nope" is not a table'],
    ['held by a table of other people', jottings({}, [member(['active'], { person: 'state' })]), 'does not link to the same people'],
    ['held by a value the column has not', jottings({}, [member(['actve'])]), '"actve" is not a value'],
    ['held by nothing', jottings({}, []), 'keep.while'],
  ])('are refused %s', (_name, entry, sentence) => {
    expect(saidWhile(entry)).toContain(sentence);
  });

  it('are refused where a running membership would count as nothing left', () => {
    const kept = (doc: Doc) => {
      doc['memberships'] = [{ members: 'passes', plans: { table: 'plans' }, member: { status: { column: 'state', values: { pending: 'waiting', trialing: 'active', active: 'active', pastDue: 'late', lapsed: 'ended', paused: 'paused', cancelling: 'ending', ended: 'ended' } } } }];
    };
    const about = (entry: Doc) => asked(entry, kept);
    expect(about(jottings())).toEqual([]);
    expect(about(jottings({}, [member(['active', 'paused'])])).join()).toContain('still runs while it is "late", "ending"');
    expect(about(jottings({}, [{ table: 'days', person: 'person_id', until: 'on_day' }])).join()).toContain('"passes" is left out');
    expect(about(jottings({}, [member([], { open: undefined, ended: undefined, until: 'ended_at' })])).join()).toContain('name that column');
  });

  it('are refused where their going would change, strand or lose something else', () => {
    const on = (change: (doc: Doc, all: Doc[]) => void): string => asked(jottings(), change).join('\n');
    expect(on(() => undefined)).toBe('');
    const own = (all: Doc[]) => all.find((table) => table['ref'] === 'jottings') as Doc & { columns: Doc[] };
    expect(on((_doc, all) => (own(all)['keep'] = { law: 'tax' }))).toContain('the law keeps "jottings"');
    expect(on((_doc, all) => (own(all)['capacity'] = { limits: [] }))).toContain('carries "capacity"');
    expect(on((_doc, all) => own(all).columns.push({ ref: 'price', type: 'money', nullable: true }))).toContain('is money');
    expect(on((_doc, all) => own(all).columns.push({ ref: 'scan', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 1000 } } }))).toContain('carries "file"');
    expect(on((_doc, all) => (all[2]!['columns'] as Doc[]).push({ ref: 'jotting_id', type: 'fk', references: 'jottings', nullable: true }))).toContain('links to "jottings"');
    expect(on((_doc, all) => (all[0]!['columns'] as Doc[]).push({ ref: 'said', type: 'int', default: 0, rules: { rollup: { from: 'jottings', via: 'person_id', count: true } } }))).toContain('worked out from "jottings"');
    expect(on((doc) => (doc['payments'] = { payables: [{ table: 'jottings', amount: { column: 'body' } }] }))).toContain('"payments" names "jottings"');
    expect(on((doc) => (doc['documents'] = [{ table: 'jottings' }]))).toContain('"documents" names "jottings"');
  });
});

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

  it('knows the working-time law, from the release that names it', () => {
    const doc = manifest([{ ...notes, law: 'working-time' }]);
    expect(installFloorWords(doc)).toContainEqual({ word: 'recordClasses.workingTime', path: 'recordClasses.0.law' });
    expect(said([{ ...notes, law: 'working-time' }])).toContain('0.4.17');
    expect(validateManifest({ ...doc, compatibility: { minAdminiumVersion: '0.4.17' } }).ok).toBe(true);
  });
});
