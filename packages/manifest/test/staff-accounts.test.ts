// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `staffAccounts`, `invitedByApp`, `followsFrom` and `notLoop`: one valid
 * manifest, then each test breaks one thing and reads the sentence naming it.
 */
import { describe, expect, it } from 'vitest';

import { LEAVE_MIN, WORD_FLOORS, installFloorWords, validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = (ref: string, extra: Doc = {}) => ({ ref, type: 'text', maxLength: 36, nullable: true, rules: { staff: true }, ...extra });

function tables(): Doc[] {
  return [
    { ref: 'locations', columns: [id, { ref: 'time_zone', type: 'text', maxLength: 64 }] },
    {
      ref: 'employees',
      columns: [
        id,
        staff('user_id', { unique: true }),
        staff('manager_user_id'),
        { ref: 'manager_id', type: 'fk', references: 'employees', nullable: true, rules: { changes: [{ notLoop: true }] } },
        { ref: 'work_email', type: 'text', maxLength: 320, nullable: true },
        { ref: 'listed', type: 'bool' },
        { ref: 'location_id', type: 'fk', references: 'locations', nullable: true },
      ],
      belongs: [{ column: 'user_id', identity: true }],
    },
    { ref: 'employment', columns: [id, { ref: 'employee_id', type: 'fk', references: 'employees' }, { ref: 'start_date', type: 'date' }] },
  ];
}

const block = () => ({
  table: 'employees',
  identity: 'user_id',
  address: 'work_email',
  start: { table: 'employment', via: 'employee_id', column: 'start_date' },
  zone: { via: 'location_id', table: 'locations', column: 'time_zone' },
});

const roles = (): Doc[] => [
  { key: 'starter', name: 'Starter', screensOnly: true, invitedByApp: 'before-start', permissions: ['table:@employees:read'] },
  { key: 'employee', name: 'Employee', screensOnly: true, invitedByApp: 'from-start', permissions: ['table:@employees:read', 'app:@:staff'] },
  { key: 'manager', name: 'Manager', screensOnly: true, followsFrom: { table: 'employees', column: 'manager_user_id', while: { column: 'listed', in: [true] } }, permissions: ['table:@employees:read'] },
  { key: 'hr', name: 'HR', screensOnly: true, permissions: ['people:@:manage', 'table:@employees:read'] },
];

function manifest(over: { tables?: Doc[]; roles?: Doc[]; staffAccounts?: Doc | null } = {}): Doc {
  const staffAccounts = over.staffAccounts === null ? undefined : (over.staffAccounts ?? block());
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
    roles: over.roles ?? roles(),
    ...(staffAccounts === undefined ? {} : { staffAccounts }),
  };
}

function refusal(doc: Doc): string {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
}

const withRole = (key: string, change: Doc): Doc[] => roles().map((role) => (role['key'] === key ? { ...role, ...change } : role));

describe('staffAccounts', () => {
  it('takes the whole shape', () => {
    expect(refusal(manifest())).toBe('');
  });

  it.each([
    ['a table that is not there', { ...block(), table: 'nope' }, 'no table "nope"'],
    ['a column that is not there', { ...block(), identity: 'nope' }, 'no column "nope"'],
    ['an identity that is no staff column', { ...block(), identity: 'work_email' }, 'is not a staff column'],
    ['an address that is not text', { ...block(), address: 'listed' }, 'must be a text column'],
    ['a start that does not link to the person', { ...block(), start: { table: 'employment', via: 'start_date', column: 'start_date' } }, 'must link to "employees"'],
    ['a start that is not a date', { ...block(), start: { table: 'employment', via: 'employee_id', column: 'employee_id' } }, 'must be a date column'],
    ['a zone through the wrong link', { ...block(), zone: { via: 'manager_id', table: 'locations', column: 'time_zone' } }, 'must link to "locations"'],
  ])('refuses %s', (_name, staffAccounts, said) => {
    expect(refusal(manifest({ staffAccounts }))).toContain(said);
  });

  it('wants the identity marked, unique and nullable', () => {
    const edit = (change: (table: Doc) => void): Doc[] => {
      const out = tables();
      change(out[1]!);
      return out;
    };
    expect(refusal(manifest({ tables: edit((t) => void delete t['belongs']) }))).toContain('who the row is about');
    expect(refusal(manifest({ tables: edit((t) => { t['columns'] = (t['columns'] as Doc[]).map((c) => (c['ref'] === 'user_id' ? staff('user_id') : c)); }) }))).toContain('must be unique');
    expect(refusal(manifest({ tables: edit((t) => { t['columns'] = (t['columns'] as Doc[]).map((c) => (c['ref'] === 'user_id' ? staff('user_id', { unique: true, nullable: false }) : c)); }) }))).toContain('must be nullable');
  });

  it('needs a role for someone who has started', () => {
    expect(refusal(manifest({ roles: roles().filter((role) => role['key'] !== 'employee') }))).toContain('"from-start"');
  });
});

describe('the two role words', () => {
  it.each(['starter', 'manager'])('%s must be screens-only', (key) => {
    expect(refusal(manifest({ roles: withRole(key, { screensOnly: false }) }))).toContain('must be screensOnly');
  });

  it.each(['privacy:@:people', 'payments:@:refund', 'accounts:@:connect', 'people:@:manage'])('a role the door gives never holds %s', (grant) => {
    expect(refusal(manifest({ roles: withRole('employee', { permissions: ['app:@:staff', grant] }) }))).toContain('"invitedByApp"');
    expect(refusal(manifest({ roles: withRole('manager', { permissions: [grant] }) }))).toContain('"followsFrom"');
  });

  it('a clone cannot carry in what the role may not hold', () => {
    const list = [...roles().map((role) => (role['key'] === 'employee' ? { ...role, cloneFrom: 'hr' } : role))];
    expect(refusal(manifest({ roles: list }))).toContain('never holds "people:@:manage"');
  });

  it('refuses both words on one role', () => {
    expect(refusal(manifest({ roles: withRole('starter', { followsFrom: { table: 'employees', column: 'manager_user_id' } }) }))).toContain('never both');
  });

  it('refuses two roles for the same moment', () => {
    expect(refusal(manifest({ roles: withRole('starter', { invitedByApp: 'from-start' }) }))).toContain('already says "from-start"');
  });

  it('refuses a followsFrom on a column that is no staff column', () => {
    expect(refusal(manifest({ roles: withRole('manager', { followsFrom: { table: 'employees', column: 'work_email' } }) }))).toContain('is not a staff column');
  });

  it('refuses either word with no staffAccounts block', () => {
    expect(refusal(manifest({ staffAccounts: null }))).toContain('needs the app\'s "staffAccounts" block');
  });
});

describe('notLoop', () => {
  it('refuses a column that is not a link to its own table', () => {
    const out = tables();
    out[1]!['columns'] = (out[1]!['columns'] as Doc[]).map((c) => (c['ref'] === 'location_id' ? { ...c, rules: { changes: [{ notLoop: true }] } } : c));
    expect(refusal(manifest({ tables: out }))).toContain('can never make a loop');
  });
});

describe('clearsWithLink', () => {
  const withCopy = (copy: Doc, nullable = true): Doc[] => {
    const out = tables();
    out[1]!['columns'] = (out[1]!['columns'] as Doc[]).map((c) => (c['ref'] === 'manager_user_id' ? staff('manager_user_id', { nullable, rules: { staff: true, copy } }) : c));
    return out;
  };
  const link = { via: 'manager_id', from: 'user_id' };

  it('takes an always-winning copy that follows, on a nullable column', () => {
    expect(refusal(manifest({ tables: withCopy({ ...link, mode: 'always', follow: true, clearsWithLink: true }) }))).toBe('');
  });

  it.each([
    ['no follow', { ...link, mode: 'always', clearsWithLink: true }],
    ['a default copy', { ...link, mode: 'default', follow: true, clearsWithLink: true }],
    ['no mode', { ...link, follow: true, clearsWithLink: true }],
  ])('refuses %s', (_name, copy) => {
    expect(refusal(manifest({ tables: withCopy(copy) }))).toContain('empties with its link');
  });

  it('refuses a column that cannot be empty', () => {
    expect(refusal(manifest({ tables: withCopy({ ...link, mode: 'always', follow: true, clearsWithLink: true }, false) }))).toContain('must be nullable to empty with its link');
  });

  it('a role cannot follow a copy that would keep a stale person', () => {
    expect(refusal(manifest({ tables: withCopy({ ...link, mode: 'always', follow: true }) }))).toContain('give the copy "clearsWithLink": true');
  });

  it('names its word and floor', () => {
    const words = installFloorWords(manifest({ tables: withCopy({ ...link, mode: 'always', follow: true, clearsWithLink: true }) }));
    expect(words).toContainEqual({ word: 'copy.clearsWithLink', path: 'requiredSchema.tables.1.columns.2.rules.copy.clearsWithLink' });
    expect(WORD_FLOORS['copy.clearsWithLink']).toBe(LEAVE_MIN);
  });
});

describe('the floors', () => {
  it('names each word where it is written', () => {
    const words = installFloorWords(manifest()).map((word) => word.word);
    for (const word of ['staffAccounts', 'roles.invitedByApp', 'roles.followsFrom', 'roles.peopleManage', 'changes.notLoop'] as const) {
      expect(words).toContain(word);
      expect(WORD_FLOORS[word]).toBe(LEAVE_MIN);
    }
  });
});
