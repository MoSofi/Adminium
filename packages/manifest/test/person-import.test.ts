// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `personImport`: one valid manifest, shaped as the HR app's tables are, then
 * each test breaks one thing and reads the sentence naming it.
 */
import { describe, expect, it } from 'vitest';

import { LEAVE_MIN, LEAVE_TABLE_KEYS, WORD_FLOORS, installFloorWords, personImportIssues, validateManifest, type PersonImport } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const name = () => ({ ref: 'name', type: 'text', maxLength: 80, unique: true });
const link = (ref: string, references: string, extra: Doc = {}) => ({ ref, type: 'fk', references, ...extra });

function tables(): Doc[] {
  return [
    { ref: 'departments', columns: [id, name()] },
    { ref: 'positions', columns: [id, name(), link('department_id', 'departments')] },
    { ref: 'locations', columns: [id, name(), { ref: 'time_zone', type: 'text', maxLength: 64, nullable: true }] },
    { ref: 'work_patterns', columns: [id, name()] },
    {
      ref: 'employees',
      belongs: [{ column: 'user_id', identity: true }],
      columns: [
        id,
        { ref: 'user_id', type: 'text', maxLength: 36, nullable: true, unique: true, rules: { staff: true } },
        { ref: 'name', type: 'text', maxLength: 80 },
        { ref: 'staff_ref', type: 'text', maxLength: 32, nullable: true, unique: true },
        { ref: 'work_email', type: 'text', maxLength: 320, nullable: true, unique: true },
        link('position_id', 'positions', { nullable: true }),
        link('location_id', 'locations', { nullable: true }),
        link('manager_id', 'employees', { nullable: true }),
      ],
    },
    { ref: 'employment', columns: [id, link('employee_id', 'employees', { unique: true }), { ref: 'start_date', type: 'date' }] },
    { ref: 'employee_private', columns: [id, link('employee_id', 'employees', { unique: true }), { ref: 'phone', type: 'text', maxLength: 40, nullable: true }] },
    {
      ref: 'employment_terms',
      unique: [['employee_id', 'valid_from']],
      columns: [id, link('employee_id', 'employees'), { ref: 'valid_from', type: 'date' }, link('pattern_id', 'work_patterns'), link('location_id', 'locations', { nullable: true })],
    },
  ];
}

const block = (): Doc => ({
  root: 'employees',
  keys: ['staff_ref', 'work_email'],
  self: { column: 'manager_id', header: 'manager' },
  parts: [
    { table: 'employment', via: 'employee_id' },
    { table: 'employee_private', via: 'employee_id' },
    { table: 'employment_terms', via: 'employee_id', firstFrom: 'valid_from' },
  ],
  find: [
    { column: 'location_id', table: 'locations', by: 'name' },
    { in: 'employment_terms', column: 'pattern_id', table: 'work_patterns', by: 'name' },
  ],
  findOrCreate: [{ column: 'position_id', table: 'positions', by: 'name', within: { column: 'department_id', table: 'departments', by: 'name' } }],
});

const staffAccounts = (over: Doc = {}): Doc => ({
  table: 'employees',
  identity: 'user_id',
  address: 'work_email',
  start: { table: 'employment', via: 'employee_id', column: 'start_date' },
  ...over,
});

function manifest(over: { tables?: Doc[]; personImport?: Doc; staffAccounts?: Doc | null } = {}): Doc {
  const accounts = over.staffAccounts === null ? undefined : (over.staffAccounts ?? staffAccounts());
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'hr',
    name: 'People',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'AGPL-3.0-only',
    description: { key: 'd', fallback: 'People.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: LEAVE_MIN },
    pages: [{ ref: 'hr-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'employees' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
    requiredSchema: { tables: over.tables ?? tables() },
    roles: [
      { key: 'starter', name: 'Starter', screensOnly: true, invitedByApp: 'before-start', permissions: ['table:@employees:read'] },
      { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: ['table:@employees:read'] },
      { key: 'hr', name: 'HR', screensOnly: true, permissions: ['people:@:manage', 'table:@employees:read'] },
    ],
    ...(accounts === undefined ? {} : { staffAccounts: accounts }),
    personImport: over.personImport ?? block(),
  };
}

function refusal(doc: Doc): string {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
}

const editTable = (ref: string, edit: (table: Doc) => void): Doc[] => {
  const all = tables();
  edit(all.find((table) => table.ref === ref)!);
  return all;
};
const editColumn = (table: string, column: string, edit: (held: Doc) => void): Doc[] =>
  editTable(table, (held) => edit((held['columns'] as Doc[]).find((c) => c['ref'] === column)!));

describe('personImport', () => {
  it('takes the HR app’s shape, and is a word of the release that reads it', () => {
    expect(refusal(manifest())).toBe('');
    expect(installFloorWords(manifest()).map((found) => found.word)).toContain('personImport');
    expect(WORD_FLOORS.personImport).toBe(WORD_FLOORS.staffAccounts);
  });

  it('needs the staff block, and its root is the block’s table', () => {
    expect(refusal(manifest({ staffAccounts: null }))).toContain('needs the app\'s "staffAccounts" block');
    expect(refusal(manifest({ personImport: { ...block(), root: 'employment', parts: [], find: [], findOrCreate: [], keys: ['start_date'], self: { column: 'employee_id', header: 'x' } } }))).toContain('"root" must be "employees"');
  });

  it('refuses a key that is not unique, or says which account a row is', () => {
    expect(refusal(manifest({ tables: editColumn('employees', 'staff_ref', (c) => delete c['unique']) }))).toContain('"employees.staff_ref" must be unique');
    expect(refusal(manifest({ personImport: { ...block(), keys: ['user_id'] } }))).toContain('says which account a row is');
    expect(refusal(manifest({ personImport: { ...block(), keys: ['name'] } }))).toContain('"employees.name" must be unique');
  });

  it('refuses a manager column that is not a nullable link to the root', () => {
    expect(refusal(manifest({ personImport: { ...block(), self: { column: 'position_id', header: 'manager' } } }))).toContain('must link to "employees"');
    expect(refusal(manifest({ tables: editColumn('employees', 'manager_id', (c) => delete c['nullable']) }))).toContain('must be nullable');
  });

  it('refuses a part that is not one row per person', () => {
    const parts = [{ table: 'employment_terms', via: 'employee_id' }];
    expect(refusal(manifest({ personImport: { ...block(), parts, find: [], findOrCreate: [] } }))).toContain('a part is one row per person');
    expect(refusal(manifest({ tables: editTable('employment_terms', (t) => delete t['unique']) }))).toContain('unique together');
    expect(refusal(manifest({ tables: editColumn('employment', 'employee_id', (c) => delete c['unique']) }))).toContain('"employment.employee_id" must be unique');
  });

  it('refuses a dated part with nowhere to read the first day from', () => {
    const { start: _start, ...noStart } = staffAccounts();
    expect(refusal(manifest({ staffAccounts: noStart }))).toContain('never today');
  });

  it('takes a part whose account column is a copy, and never lets the word name it', () => {
    const all = editTable('employee_private', (t) => {
      (t['columns'] as Doc[]).push({ ref: 'person_user_id', type: 'text', maxLength: 36, nullable: true, rules: { staff: true } });
      t['belongs'] = [{ column: 'person_user_id', identity: true }, { via: 'employee_id' }];
    });
    expect(refusal(manifest({ tables: all }))).toBe('');
    const named = { in: 'employee_private', column: 'person_user_id', table: 'locations', by: 'name' };
    expect(refusal(manifest({ tables: all, personImport: { ...block(), find: [named] } }))).toContain('says which account a row is');
  });

  it('requires "by" to be unique for find, findOrCreate and within', () => {
    expect(refusal(manifest({ tables: editColumn('locations', 'name', (c) => delete c['unique']) }))).toContain('"locations.name" must be a unique text column');
    expect(refusal(manifest({ tables: editColumn('positions', 'name', (c) => delete c['unique']) }))).toContain('"positions.name" must be a unique text column');
    expect(refusal(manifest({ tables: editColumn('departments', 'name', (c) => delete c['unique']) }))).toContain('"departments.name" must be a unique text column');
  });

  it('refuses a lookup placed where its column is not, or filling the manager', () => {
    const lookup = { in: 'employment', column: 'location_id', table: 'locations', by: 'name' };
    expect(refusal(manifest({ personImport: { ...block(), find: [lookup] } }))).toContain('"employment" has no column "location_id"');
    expect(refusal(manifest({ personImport: { ...block(), find: [{ ...lookup, in: 'locations' }] } }))).toContain('neither the root nor a part');
    expect(refusal(manifest({ personImport: { ...block(), find: [{ column: 'manager_id', table: 'employees', by: 'work_email' }] } }))).toContain('written by this import');
  });

  it('refuses a new row a name alone cannot make', () => {
    expect(refusal(manifest({ personImport: { ...block(), findOrCreate: [{ column: 'position_id', table: 'positions', by: 'name' }] } }))).toContain('a new "positions" row needs "department_id"');
    const all = editTable('departments', (t) => (t['columns'] as Doc[]).push({ ref: 'cost_code', type: 'text', maxLength: 8 }));
    expect(refusal(manifest({ tables: all }))).toContain('a new "departments" row needs "cost_code"');
  });

  it('refuses the request table and the kept tables of leave, and takes the setup tables', () => {
    const leaveNames = Object.fromEntries(LEAVE_TABLE_KEYS.map((key) => [key, key])) as Record<(typeof LEAVE_TABLE_KEYS)[number], string>;
    leaveNames.people = 'employees';
    leaveNames.employment = 'employment';
    leaveNames.terms = 'employment_terms';
    leaveNames.lots = 'leave_lots';
    const shaped = (extra: string) => ({
      staffAccounts: { table: 'employees', identity: 'user_id', start: {} },
      requiredSchema: {
        tables: [
          ...(tables() as never[]),
          { ref: 'leave_requests', leave: { tables: leaveNames }, columns: [id, link('employee_id', 'employees', { unique: true })] },
          { ref: 'leave_lots', columns: [id, link('employee_id', 'employees', { unique: true })] },
        ] as never[],
      },
      personImport: { ...block(), parts: [...(block()['parts'] as Doc[]), ...(extra === '' ? [] : [{ table: extra, via: 'employee_id' }])] } as PersonImport,
    });
    expect(personImportIssues(shaped('')).map((issue) => issue.message)).toEqual([]);
    expect(personImportIssues(shaped('leave_requests')).map((issue) => issue.message)).toEqual(['"leave_requests" is a table of leave, and leave is never brought in from a file']);
    expect(personImportIssues(shaped('leave_lots')).map((issue) => issue.message)).toEqual(['"leave_lots" is a table of leave, and leave is never brought in from a file']);
  });
});
