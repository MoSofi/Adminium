// SPDX-License-Identifier: MIT
/**
 * WHO MAY PUT A STAND-IN ON A ROW (`belongs[].standIn`): what the manifest
 * check accepts, the sentence each mistake is refused with, and the release an
 * app that says it asks for.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest } from '../src/index.js';

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const staff = { type: 'text', maxLength: 64, rules: { staff: true } };
const LISTED = { through: { table: 'place_staff', link: 'place_id', on: 'place_id', user: 'user_id' } };
const STAND_IN = { roles: ['desk'], place: 'place_id', among: { table: 'teacher_places', link: 'teacher_id', place: 'place_id' } };
const TEACHER = { column: 'teacher_id', person: 'user_id', standIn: STAND_IN };

function app(belongs: unknown[] = [LISTED, TEACHER], floor = '0.4.9'): Doc {
  return {
    kind: 'app', manifestVersion: 1, key: 'school', name: 'School', version: '0.1.0', publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT', description: { key: 'd', fallback: 'Classes' }, categories: ['operations'],
    compatibility: { minAdminiumVersion: floor },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'places', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
        { ref: 'place_staff', columns: [id, { ref: 'place_id', type: 'fk', references: 'places' }, { ref: 'user_id', ...staff }] },
        { ref: 'teachers', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'user_id', ...staff, nullable: true }] },
        { ref: 'teacher_places', columns: [id, { ref: 'teacher_id', type: 'fk', references: 'teachers' }, { ref: 'place_id', type: 'fk', references: 'places' }] },
        { ref: 'classes', belongs, columns: [id, { ref: 'place_id', type: 'fk', references: 'places' }, { ref: 'teacher_id', type: 'fk', references: 'teachers', nullable: true }, { ref: 'owner_id', ...staff, nullable: true }] },
      ],
    },
    roles: [
      { key: 'desk', name: 'Desk', permissions: ['table:@classes:read', 'table:@classes:update'] },
      { key: 'reader', name: 'Reader', permissions: ['table:@classes:read'] },
    ],
    pages: [{ ref: 'school-classes', template: 'page-crud', title: { key: 't', fallback: 'Classes' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'classes' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
  };
}
const said = (doc: Doc): string => {
  const result = validateManifest(doc);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const but = (change: Doc): Doc => app([LISTED, { ...TEACHER, standIn: { ...STAND_IN, ...change } }]);

describe('who may put a stand-in on a row', () => {
  it('takes the word, and asks for the release that runs it', () => {
    expect(said(app())).toBe('');
    expect(installFloorWords(app()).map((found) => found.word)).toContain('belongs.standIn');
    expect(installFloorWords(app([LISTED, { column: 'teacher_id', person: 'user_id' }])).map((found) => found.word)).not.toContain('belongs.standIn');
    expect(said(app(undefined, '0.4.7'))).toContain('0.4.9');
  });

  it('refuses a place nobody is plainly listed at', () => {
    expect(said(app([TEACHER]))).toContain('nobody is listed at "classes.place_id"');
    expect(said(app([{ through: { ...LISTED.through, while: { column: 'user_id', isNull: false } } }, TEACHER]))).toContain('nobody is listed at');
    expect(said(but({ place: 'room_id' }))).toContain('"classes" has no column "room_id"');
  });

  it('refuses a listing of people that is not one, or holds something else', () => {
    expect(said(but({ among: { ...STAND_IN.among, table: 'helpers' } }))).toContain('"helpers" is not a table of this manifest');
    expect(said(but({ among: { ...STAND_IN.among, link: 'place_id' } }))).toContain('does not hold what "classes.teacher_id" holds');
    expect(said(but({ among: { ...STAND_IN.among, place: 'where' } }))).toContain('"teacher_places" has no column "where"');
  });

  it('refuses roles that are not there or change nothing, and a column that needs no such word', () => {
    expect(said(but({ roles: ['boss'] }))).toContain('"boss" is not a role of this app');
    expect(said(but({ roles: ['reader'] }))).toContain('"reader" may not change "classes"');
    expect(said(app([LISTED, { ...TEACHER, set: 'anyone' }]))).toContain('remove one of the two');
    expect(said(app([LISTED, { column: 'owner_id', standIn: STAND_IN }]))).toContain('holds a staff member itself');
  });
});
