// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Plan 92's review asks, as the manifest reads them: a write kept for the
 * guardian (`guardian.only`), the state a link waits in again once an address
 * change took its proofs (`guardians.state.invited`), a row whoever's a
 * listing's own link is (`belongs[].through.via`), and a number the server
 * measures between saves (`measured`). Each word from the release that reads it.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { schoolPeople } from './school-people-fixture.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });

function base(): Doc {
  const doc = schoolPeople();
  doc['compatibility'] = { minAdminiumVersion: WORD_FLOORS['publicAccess.guardian.only'] };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push(
    { ref: 'approvals', columns: [pk, fk('student_id', 'customers'), fk('guardian_id', 'customers', true), { ref: 'state', type: 'enum', enum: ['waiting', 'approved', 'refused'], default: 'waiting' }] },
    { ref: 'staff', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'user_id', type: 'text', maxLength: 64, nullable: true, rules: { staff: true } }] },
    { ref: 'class_staff', columns: [pk, fk('class_id', 'classes'), fk('staff_id', 'staff')] },
  );
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  table('classes')['belongs'] = [{ through: { table: 'class_staff', link: 'class_id', user: 'staff_id', person: 'user_id' } }];
  (doc['publicAccess'] as Doc[]).push({
    table: 'approvals',
    methods: ['GET', 'PATCH'],
    select: ['id', 'state'],
    writable: ['state'],
    writableValues: { state: ['approved', 'refused'] },
    claimedBy: { table: 'customers', column: 'student_id' },
    level: 'verified',
    guardian: { writes: ['PATCH'], stamp: 'guardian_id', only: true },
  });
  return doc;
}
const said = (one: Doc): string => {
  const result = validateManifest(one);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const words = (one: Doc) => installFloorWords(one).map((found) => found.word);
const entry = (doc: Doc, table: string) => (doc['publicAccess'] as Doc[]).find((one) => one['table'] === table)!;
const tableOf = (doc: Doc, ref: string) => (doc['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === ref)!;

describe('plan 92\'s review asks', () => {
  it('keeps a write for the guardian, from the release that reads it, on an entry that offers the student no other write', () => {
    expect(said(base())).toBe('');
    expect(words(base())).toContain('publicAccess.guardian.only');
    expect(WORD_FLOORS['publicAccess.guardian.only']).toBe('0.4.0-rc.19');
    const more = base();
    entry(more, 'approvals')['methods'] = ['GET', 'PATCH', 'DELETE'];
    expect(said(more)).toMatch(/guardian.only: .*GET and PATCH only, not DELETE/);
  });

  it('names the state a link waits in again: one of its states, neither the one that reaches nor the one that ended', () => {
    const doc = base();
    const identity = (doc['publicAccess'] as Doc[]).find((one) => one['guardians'] !== undefined)!;
    const guardians = identity['guardians'] as Doc;
    identity['guardians'] = { ...guardians, state: { ...(guardians['state'] as Doc), invited: 'invited' } };
    expect(said(doc)).toBe('');
    expect(words(doc)).toContain('publicAccess.guardians.invited');
    identity['guardians'] = { ...guardians, state: { ...(guardians['state'] as Doc), invited: 'active' } };
    expect(said(doc)).toMatch(/state.invited: a link waiting to be proved is in a state of its own/);
    identity['guardians'] = { ...guardians, state: { ...(guardians['state'] as Doc), invited: 'paused' } };
    expect(said(doc)).toMatch(/"paused" is not one of "state"'s values/);
  });

  it('reads a person as whoever’s the class their place links to, once a path, with its own words checked', () => {
    const doc = base();
    tableOf(doc, 'customers')['belongs'] = [{ through: { table: 'class_members', link: 'person_id', via: 'class_id', while: { column: 'left_on', isNull: true } } }];
    // A row hung off a person follows them, a listing's link further.
    tableOf(doc, 'absence_notes')['belongs'] = [{ via: 'person_id' }];
    expect(said(doc)).toBe('');
    expect(words(doc)).toContain('belongs.throughVia');
    const both = base();
    tableOf(both, 'customers')['belongs'] = [{ through: { table: 'class_members', link: 'person_id', via: 'class_id', user: 'class_id' } }];
    expect(said(both)).toMatch(/a listing names whom it lists: a staff column \(user\), or a link to a row whose people it lists \(via\), one of the two/);
    const notALink = base();
    tableOf(notALink, 'customers')['belongs'] = [{ through: { table: 'class_members', link: 'person_id', via: 'left_on' } }];
    expect(said(notALink)).toMatch(/"class_members.left_on" is not a link to a table of this manifest/);
    const nobodys = base();
    delete tableOf(nobodys, 'classes')['belongs'];
    tableOf(nobodys, 'customers')['belongs'] = [{ through: { table: 'class_members', link: 'person_id', via: 'class_id' } }];
    expect(said(nobodys)).toMatch(/"classes" does not say how people belong to its rows/);
    // A second listing's link on the same path is one too many.
    const twice = base();
    tableOf(twice, 'staff')['belongs'] = [{ column: 'user_id' }];
    tableOf(twice, 'classes')['belongs'] = [{ through: { table: 'class_staff', link: 'class_id', via: 'staff_id' } }];
    tableOf(twice, 'absence_notes')['belongs'] = [{ through: { table: 'class_members', link: 'person_id', on: 'person_id', via: 'class_id' } }];
    expect(said(twice)).toMatch(/one listing's/);
  });

  it('measures a number on the server between saves: written only through measured entries, its moment never a browser’s', () => {
    const doc = base();
    const progress = tableOf(doc, 'progress');
    (progress['columns'] as Doc[]).push({ ref: 'counted_at', type: 'timestamptz', nullable: true });
    entry(doc, 'progress')['measured'] = { column: 'seconds', at: 'counted_at' };
    expect(said(doc)).toBe('');
    expect(words(doc)).toContain('publicAccess.measured');
    const unwritten = structuredClone(doc);
    entry(unwritten, 'progress')['writable'] = ['lesson_id'];
    expect(said(unwritten)).toMatch(/"seconds" is not one of the entry's writable columns/);
    const browserMoment = structuredClone(doc);
    entry(browserMoment, 'progress')['writable'] = ['lesson_id', 'seconds', 'counted_at'];
    expect(said(browserMoment)).toMatch(/"progress.counted_at" is the moment Adminium measures "seconds" from: no browser writes it/);
    const whole = structuredClone(doc);
    entry(whole, 'progress')['methods'] = ['GET', 'POST', 'PATCH', 'PUT'];
    expect(said(whole)).toMatch(/GET, POST and PATCH only, not PUT/);
    const around = structuredClone(doc);
    (around['publicAccess'] as Doc[]).push({ ...structuredClone(entry(doc, 'progress')), name: 'progress_plain', measured: undefined });
    expect(said(around)).toMatch(/"progress.seconds" is measured by the server on another entry/);
  });
});
