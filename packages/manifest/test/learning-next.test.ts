// SPDX-License-Identifier: MIT
/**
 * Plan 92's next asks, as the manifest reads them: a link Adminium fills by
 * matching columns (LA38, progress to its enrolment), the enrol door (LA36),
 * and a person's name shortened (LA39). Each word from the release that reads
 * it.
 */
import { describe, expect, it } from 'vitest';

import { evaluateFormula, installFloorWords, shortenedName, validateManifest, WORD_FLOORS } from '../src/index.js';
import { school } from './courses-fixture.js';

type Doc = Record<string, unknown>;
const said = (one: Doc): string => {
  const result = validateManifest(one);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const tableOf = (doc: Doc, ref: string): Doc => (doc['requiredSchema'] as { tables: Doc[] }).tables.find((table) => table['ref'] === ref)!;
const columnsOf = (doc: Doc, ref: string): Doc[] => tableOf(doc, ref)['columns'] as Doc[];

/** The school with a course on progress, an enrolment unique per person and course, and the credits a plan gives. */
function base(): Doc {
  const doc = school();
  doc['compatibility'] = { minAdminiumVersion: WORD_FLOORS['publicAccess.enrol'] };
  columnsOf(doc, 'progress').push({ ref: 'course_id', type: 'fk', references: 'courses', rules: { copy: { via: 'lesson_id', from: 'course_id' } } }, { ref: 'enrolment_id', type: 'fk', references: 'enrolments', nullable: true, rules: { linkBy: { table: 'enrolments', on: [{ column: 'person_id', equals: 'person_id' }, { column: 'course_id', equals: 'course_id' }] } } });
  tableOf(doc, 'enrolments')['unique'] = [['person_id', 'course_id']];
  columnsOf(doc, 'enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'credit'], default: 'paid' });
  columnsOf(doc, 'courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'draft' }, { ref: 'free_signup', type: 'bool', default: false }, { ref: 'credit_able', type: 'bool', default: false });
  columnsOf(doc, 'membership_plans').push({ ref: 'credits', type: 'int', nullable: true });
  columnsOf(doc, 'course_unlocks').push({ ref: 'period', type: 'text', maxLength: 7 });
  columnsOf(doc, 'customers').push({ ref: 'minor', type: 'bool', default: false }, { ref: 'short_name', type: 'text', maxLength: 80, nullable: true, rules: { formula: { shortName: 'name' } } });
  // A credit's enrolment opens nothing by itself: the gate's enrolments source leaves it out.
  const lessons = (doc['publicAccess'] as Doc[]).find((entry) => entry['table'] === 'lessons')!;
  const enrolled = ((lessons['holds'] as Doc)['rows'] as Doc[]).find((source) => source['table'] === 'enrolments')!;
  enrolled['where'] = [...(enrolled['where'] as Doc[]), { column: 'way', in: ['paid', 'free'] }];
  return doc;
}

const enrol = {
  target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] },
  person: [{ column: 'minor', in: [false] }],
  values: { state: 'active' },
  at: 'starts_at',
  free: { where: [{ column: 'free_signup', in: [true] }], values: { way: 'free' } },
  credit: {
    where: [{ column: 'credit_able', in: [true] }],
    membership: { table: 'memberships' },
    plan: { table: 'membership_plans', credits: 'credits' },
    unlocks: { table: 'course_unlocks', by: 'person_id', target: 'course_id', membership: 'membership_id', period: 'period', where: [{ column: 'recalled_at', empty: true }] },
    values: { way: 'credit' },
  },
};
const enrolments = (over: Doc = {}): Doc => ({ table: 'enrolments', methods: ['GET'], select: ['id', 'course_id', 'state', 'way'], claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified', enrol: { ...enrol, ...over } });

function withEntries(doc: Doc, ...more: Doc[]): Doc {
  (doc['publicAccess'] as Doc[]).push(...more);
  return doc;
}

describe('a link filled by matching columns (LA38)', () => {
  it('links progress to the enrolment of its person and course, and names its word', () => {
    expect(said(base())).toBe('');
    expect(installFloorWords(base()).filter((one) => one.word === 'rules.linkBy')).toHaveLength(1);
  });

  it('refuses a match on columns that are not a unique key, a link that is not one, a pair of unlike columns', () => {
    const notUnique = base();
    delete tableOf(notUnique, 'enrolments')['unique'];
    expect(said(notUnique)).toContain('"course_id" and "person_id" are not a unique key of "enrolments", so more than one row could match');
    const required = base();
    (columnsOf(required, 'progress').find((c) => c['ref'] === 'enrolment_id')!)['nullable'] = false;
    expect(said(required)).toContain('a match fills this table\'s link to "enrolments": the column is a nullable foreign key to it');
    const unlike = base();
    ((columnsOf(unlike, 'progress').find((c) => c['ref'] === 'enrolment_id')!['rules'] as Doc)['linkBy'] as Doc)['on'] = [{ column: 'person_id', equals: 'lesson_id' }, { column: 'course_id', equals: 'course_id' }];
    expect(said(unlike)).toContain('hold different things');
  });

  it('keeps the link from every writer: a public entry may not write it', () => {
    const written = base();
    const progress = (written['publicAccess'] as Doc[]).find((one) => one['table'] === 'progress')!;
    progress['writable'] = ['lesson_id', 'seconds', 'enrolment_id'];
    expect(said(written)).toMatch(/enrolment_id/);
  });
});

describe('the enrol door (LA36)', () => {
  it('opens free and by a credit on the person\'s own read of their enrolments, and names its word', () => {
    expect(said(withEntries(base(), enrolments()))).toBe('');
    expect(installFloorWords(withEntries(base(), enrolments())).filter((one) => one.word === 'publicAccess.enrol').map((one) => one.path)).toEqual(['publicAccess.3.enrol']);
  });

  it('refuses a gate that opens on the credit way\'s enrolment by itself', () => {
    const open = withEntries(base(), enrolments());
    const lessons = (open['publicAccess'] as Doc[]).find((entry) => entry['table'] === 'lessons')!;
    const enrolled = ((lessons['holds'] as Doc)['rows'] as Doc[]).find((source) => source['table'] === 'enrolments')!;
    enrolled['where'] = (enrolled['where'] as Doc[]).filter((condition) => condition['column'] !== 'way');
    expect(said(open)).toContain('so the course stays open after the credit\'s membership lapses');
    // A door with no credit way writes no such enrolment.
    expect(said(withEntries(withEntries(base()), enrolments({ credit: undefined })))).toBe('');
  });

  it('is a person\'s own door, read verified, on a pair unique together', () => {
    expect(said(withEntries(base(), { ...enrolments(), level: undefined }))).toContain('a person enrols themself');
    const { claimedBy: _mine, ...open } = enrolments();
    expect(said(withEntries(base(), open))).toContain('a person enrols themself');
    const notUnique = base();
    delete tableOf(notUnique, 'enrolments')['unique'];
    expect(said(withEntries(notUnique, enrolments()))).toContain('"person_id" and "course_id" are unique together on "enrolments", so a person is enrolled once');
  });

  it('names columns that are there, values that fit, a member table of the app with its own plans', () => {
    expect(said(withEntries(base(), enrolments({ free: { where: [{ column: 'free', in: [true] }] } })))).toContain('"courses" has no column "free"');
    expect(said(withEntries(base(), enrolments({ values: { state: 'gone' } })))).toContain('"gone" is not a value of "enrolments.state"');
    expect(said(withEntries(base(), enrolments({ values: { course_id: 1 } })))).toContain('"course_id" is written by the door itself');
    expect(said(withEntries(base(), enrolments({ credit: { ...enrol.credit, membership: { table: 'courses' } } })))).toContain('"courses" is not a member table of the app\'s memberships');
    expect(said(withEntries(base(), enrolments({ credit: { ...enrol.credit, plan: { table: 'courses', credits: 'id' } } })))).toContain('"memberships" sells the plans of "membership_plans"');
    expect(said(withEntries(base(), enrolments({ credit: { ...enrol.credit, unlocks: { ...enrol.credit.unlocks, period: 'recalled_at' } } })))).toContain('text holding a month');
    expect(said(withEntries(base(), enrolments({ free: undefined, credit: undefined })))).toContain('an enrol door opens free, by a credit, by a membership, or several of them');
  });
});

describe('a person\'s name shortened (LA39)', () => {
  it('keeps the first name and the last name\'s initial, or the initials', () => {
    expect(shortenedName('Ana Sousa', 'short')).toBe('Ana S.');
    expect(shortenedName('  Ana   Maria  sousa ', 'short')).toBe('Ana S.');
    expect(shortenedName('Ana', 'short')).toBe('Ana');
    expect(shortenedName('Ana Maria Sousa', 'initials')).toBe('A. M. S.');
    expect(shortenedName('élodie Ëmond', 'initials')).toBe('É. Ë.');
    // An accent written as a letter and a mark stays with its letter.
    expect(shortenedName('Zoe Émond', 'short')).toBe('Zoe É.');
    expect(shortenedName('   ', 'short')).toBeNull();
    expect(shortenedName(null, 'short')).toBeNull();
    expect(evaluateFormula({ shortName: 'name' }, { name: 'Kofi Mensah' }, 0)).toBe('Kofi M.');
    expect(evaluateFormula({ initials: 'name' }, { name: 'Kofi Mensah' }, 0, { maxLength: 3 })).toBe('K.');
  });

  it('fills a text column from a text column, as the whole formula, and names its word', () => {
    expect(said(base())).toBe('');
    expect(installFloorWords(base()).filter((one) => one.word === 'formula.shortName')).toHaveLength(1);
    const numeric = base();
    (columnsOf(numeric, 'customers').find((c) => c['ref'] === 'short_name')!['rules'] as Doc)['formula'] = { shortName: 'id' };
    expect(said(numeric)).toContain('a name is shortened from a text column');
    const notText = base();
    columnsOf(notText, 'customers').push({ ref: 'name_number', type: 'int', nullable: true, rules: { formula: { initials: 'name' } } });
    expect(said(notText)).toContain('a join or a shortened name fills a text column');
  });
});
