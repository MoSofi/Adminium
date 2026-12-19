// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Plan 92's last asks, as the manifest reads them: a summary's section of
 * every row its reader reaches (`reach: "readable"`, an office's count of the
 * whole school), and a text formula that chooses between texts (a name in
 * full where the person chose so, else its initials). Each from the release
 * that reads it, and each written wrongly.
 */
import { describe, expect, it } from 'vitest';

import { evaluateFormula, installFloorWords, isTextFormula, validateManifest, WORD_FLOORS } from '../src/index.js';

type Doc = Record<string, unknown>;
const en = (text: string) => ({ 'en-US': text });
const id = { ref: 'id', type: 'int', role: 'pk' };
const flow = (action: Doc) => ({ version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, { id: 'sum', kind: 'action', title: 'sum', action }] });
const page = (ref: string, table: string, order: number) => ({ ref, template: 'page-crud', title: { key: `t.${ref}`, fallback: ref }, nav: { group: 'office', icon: 'list', order }, bindings: { rows: table } });

/** A school's office, written to each morning with counts across tables none of which says whose a row is. */
function school(sections: Doc[], shownName?: unknown): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'school',
    name: 'School',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'AGPL-3.0-only',
    description: { key: 'mft.school.desc', fallback: 'School.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: WORD_FLOORS['digest.readable'], engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'office', label: en('Office'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'people',
          columns: [
            id,
            { ref: 'name', type: 'text', maxLength: 120 },
            { ref: 'full_name_shown', type: 'bool', default: false },
            { ref: 'year', type: 'int', nullable: true },
            ...(shownName === undefined ? [] : [{ ref: 'shown_name', type: 'text', maxLength: 120, nullable: true, rules: { formula: shownName } }]),
          ],
        },
        { ref: 'enrolments', columns: [id, { ref: 'person_id', type: 'fk', references: 'people' }, { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }, { ref: 'made_at', type: 'timestamptz' }, { ref: 'fee', type: 'int', default: 0 }] },
        { ref: 'staff_notes', columns: [id, { ref: 'author_id', type: 'text', maxLength: 36, rules: { staff: true } }, { ref: 'note', type: 'text', maxLength: 200 }] },
      ],
    },
    roles: [{ key: 'office', name: 'Office', permissions: ['table:@enrolments:read', 'table:@people:read', 'table:@staff_notes:read', 'page:@school-enrolments:view'] }],
    pages: [page('school-enrolments', 'enrolments', 1)],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    emailTemplates: [
      {
        key: 'school-office-day',
        name: 'school-office-day',
        locales: { 'en-US': { subject: 'Today', blocks: [{ block: 'email.text', data: { text: '{{count.new}} new enrolments.' } }, { block: 'email.rows', id: 'rows-new', data: { section: 'new', row: { title: '{{row.id}}' }, empty: 'None.' } }] } },
      },
    ],
    automations: [
      {
        key: 'office-day',
        name: en('The office’s morning summary'),
        enabled: false,
        trigger: { kind: 'schedule', schedule: { kind: 'daily', time: '07:00' } },
        graph: flow({ kind: 'digest', templateKey: 'school-office-day', to: { roles: ['office'] }, sections, sendEmpty: true }),
      },
    ],
  };
}
const readable: Doc = { key: 'new', table: 'enrolments', reach: 'readable', where: [{ left: { field: 'state' }, op: 'is', right: 'active' }], within: { column: 'made_at', lastDays: 1 }, sum: ['fee'] };
const said = (doc: Doc): string[] => {
  const result = validateManifest(doc);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const words = (doc: Doc) => installFloorWords(doc).map((found) => `${found.word} ${found.path}`);

describe('a summary of every row its reader reaches', () => {
  it('counts a table no staff column says whose, from the release that reads it', () => {
    expect(said(school([readable]))).toEqual([]);
    expect(words(school([readable]))).toContain('digest.readable automations.0.graph.nodes.1.action.sections.0.reach');
    expect(WORD_FLOORS['digest.readable']).toBe('0.4.0-rc.20');
  });

  it('names nobody in particular: no owner, no line a person, no target', () => {
    expect(said(school([{ ...readable, owner: 'fee' }]))).toContain(
      'automations.0.graph.nodes.1.action.sections.0.owner: a section of every row its reader reaches ("reach": "readable") lists the rows of nobody in particular: it names no owner',
    );
    expect(said(school([{ ...readable, by: 'owner' }]))).toContain('automations.0.graph.nodes.1.action.sections.0.by: a section of every row its reader reaches has no one line a person: it names no owner');
    expect(said(school([{ ...readable, target: { table: 'staff_notes', owner: 'author_id', column: 'id', of: 'fee' } }]))).toContain(
      'automations.0.graph.nodes.1.action.sections.0.target: a section of every row its reader reaches measures nobody against a target',
    );
  });

  it('is still somebody’s without it: a section with neither an owner nor that reach is refused', () => {
    const { reach: _reach, ...nobodys } = readable;
    expect(said(school([nobodys]))).toContain('automations.0.graph.nodes.1.action.sections.0.owner: a section lists the rows of the person written to by a staff column (owner), or every row they reach ("reach": "readable")');
    // An owner's section stands as it did, and asks nothing of this release.
    const mine = school([{ key: 'new', table: 'staff_notes', owner: 'author_id' }]);
    expect(said(mine)).toEqual([]);
    expect(words(mine).filter((word) => word.startsWith('digest.readable'))).toEqual([]);
  });
});

describe('a text formula that chooses between texts', () => {
  const chosen = { if: [{ eq: ['full_name_shown', true] }, 'name', { initials: 'name' }] };

  it('is the name in full where the person chose so, else its initials, from the release that reads it', () => {
    expect(isTextFormula(chosen)).toBe(true);
    expect(evaluateFormula(chosen as never, { name: 'Ana Maria Sousa', full_name_shown: false }, 0)).toBe('A. M. S.');
    expect(evaluateFormula(chosen as never, { name: 'Ana Maria Sousa', full_name_shown: 1 }, 0)).toBe('Ana Maria Sousa');
    expect(evaluateFormula(chosen as never, { name: '  ', full_name_shown: true }, 0)).toBeNull();
    // Nested: a short name for a year past 10, initials before it, the full name where chosen.
    const nested = { if: [{ eq: ['full_name_shown', true] }, 'name', { if: [{ gt: ['year', 10] }, { shortName: 'name' }, { initials: 'name' }] }] };
    expect(evaluateFormula(nested as never, { name: 'Ana Sousa', full_name_shown: false, year: 11 }, 0)).toBe('Ana S.');
    expect(evaluateFormula(nested as never, { name: 'Ana Sousa', full_name_shown: false, year: 9 }, 0)).toBe('A. S.');
    expect(said(school([readable], chosen))).toEqual([]);
    expect(said(school([readable], nested))).toEqual([]);
    expect(words(school([readable], chosen))).toContain('formula.textIf requiredSchema.tables.0.columns.4.rules.formula');
    expect(WORD_FLOORS['formula.textIf']).toBe('0.4.0-rc.20');
  });

  it('stays the number it was when no branch is text', () => {
    expect(isTextFormula({ if: [{ eq: ['full_name_shown', true] }, 'year', 0] })).toBe(false);
    expect(isTextFormula({ if: [{ eq: ['full_name_shown', true] }, 'name', 'year'] })).toBe(false);
    expect(words(school([readable])).filter((word) => word.startsWith('formula.textIf'))).toEqual([]);
  });

  it('gives back text columns only, and counts with nothing it shortens', () => {
    const fromNumber = { if: [{ eq: ['full_name_shown', true] }, 'year', { initials: 'name' }] };
    expect(said(school([readable], fromNumber))).toContain('requiredSchema.tables.0.columns.4.rules.formula: "year" is a int column: a text formula chooses between text columns and texts');
    const shortensYear = { if: [{ eq: ['full_name_shown', true] }, 'name', { initials: 'year' }] };
    expect(said(school([readable], shortensYear))).toContain('requiredSchema.tables.0.columns.4.rules.formula: "year" is a int column: a name is shortened from a text column');
    const inCondition = { if: [{ gt: [{ initials: 'name' }, 1] }, 'name', { initials: 'name' }] };
    expect(said(school([readable], inCondition))).toContain('requiredSchema.tables.0.columns.4.rules.formula: a join or a shortened name is the whole formula, not a part of one');
    const inSum = { add: [1, { if: [{ eq: ['full_name_shown', true] }, 'name', { initials: 'name' }] }] };
    expect(said(school([readable], inSum)).some((issue) => issue.endsWith('a join or a shortened name is the whole formula, not a part of one'))).toBe(true);
  });
});

describe('a list of files a signed-in person reads back', () => {
  const handIn = (type: 'json' | 'int'): Doc => {
    const doc = school([readable]);
    (doc['requiredSchema'] as { tables: Doc[] }).tables.push({
      ref: 'submissions',
      columns: [
        id,
        { ref: 'person_id', type: 'fk', references: 'people' },
        type === 'json'
          ? { ref: 'files', type: 'json', nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 65536, maxCount: 3, upload: { kinds: ['pdf'], maxBytes: 65536, maxCount: 3 } } } }
          : { ref: 'files', type: 'int', nullable: true },
      ],
    });
    (doc['requiredSchema'] as { tables: Doc[] }).tables[0]!['columns'] = [...((doc['requiredSchema'] as { tables: Doc[] }).tables[0]!['columns'] as Doc[]), { ref: 'email', type: 'text', maxLength: 254 }];
    doc['frontends'] = [{ side: 'staff', kind: 'spa', entry: 'index.html' }, { side: 'customer', kind: 'spa', entry: 'index.html' }];
    doc['publicAccess'] = [
      { table: 'people', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
      { table: 'submissions', methods: ['GET', 'POST'], select: ['id', 'files'], writable: ['files'], ...(type === 'json' ? { uploads: ['files'] } : {}), files: ['files'], claimedBy: { table: 'people', column: 'person_id' }, level: 'verified' },
    ];
    return doc;
  };

  it('serves a json column of files, from the release that reads it', () => {
    expect(said(handIn('json'))).toEqual([]);
    expect(words(handIn('json'))).toContain('publicAccess.files.list publicAccess.1.files.0');
    expect(WORD_FLOORS['publicAccess.files.list']).toBe('0.4.0-rc.20');
  });

  it('serves no column that holds no file', () => {
    expect(said(handIn('int'))).toContain('publicAccess.1.files: "submissions.files" is not a text column holding a file, nor a json column holding a list of files');
  });
});
