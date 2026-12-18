// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Plan 92's mail asks, as the manifest reads them: `each` on a reminder and on
 * a producer by the clock (LA41), a message to staff through the app's own
 * staff rows (LA42), a guardian invitation that ends (LA43). Each word from
 * the release that reads it.
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { schoolPeople, withClassMail } from './school-people-fixture.js';

type Doc = Record<string, unknown>;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });

const members = { table: 'class_members', from: 'class_id', to: 'person_id', where: [{ column: 'left_on', empty: true }] };
const teachers = { from: 'id', through: [{ table: 'course_staff', from: 'course_id', to: 'staff_id' }], user: { table: 'staff', column: 'user_id' } };

function base(producers: Doc[] = [], expires = true): Doc {
  const doc = withClassMail(schoolPeople());
  doc['compatibility'] = { minAdminiumVersion: WORD_FLOORS['outbox.staff'] };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  tables.push(
    { ref: 'staff', columns: [pk, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'user_id', type: 'text', maxLength: 64, nullable: true, rules: { staff: true } }, { ref: 'code', type: 'text', maxLength: 64, nullable: true }] },
    { ref: 'course_staff', columns: [pk, fk('course_id', 'courses'), fk('staff_id', 'staff')] },
  );
  (table('classes')['columns'] as Doc[]).push({ ref: 'remind_hours', type: 'int', nullable: true });
  const columns = table('messages')['columns'] as Doc[];
  (columns.find((one) => one['ref'] === 'kind')!)['enum'] = ['class-change', 'class-change-guardian', 'later'];
  columns.push(fk('session_id', 'sessions', true), fk('course_id', 'courses', true), { ref: 'due_at', type: 'timestamptz', nullable: true });
  const outbox = doc['outbox'] as Doc;
  outbox['columns'] = { ...(outbox['columns'] as Doc), due: 'due_at' };
  outbox['links'] = { ...(outbox['links'] as Doc), session: 'session_id', course: 'course_id' };
  outbox['classes'] = { ...(outbox['classes'] as Doc), later: 'service' };
  outbox['kinds'] = { ...(outbox['kinds'] as Doc), later: 'studio-later' };
  (outbox['producers'] as Doc[]).push(...producers);
  (doc['emailTemplates'] as Doc[]).push({ key: 'studio-later', name: 'Later', locales: { 'en-US': { subject: 'Later', blocks: [{ block: 'email.text', data: { text: 'Later' } }] } } });
  if (expires) {
    (table('guardian_links')['columns'] as Doc[]).push({ ref: 'expires_at', type: 'timestamptz', nullable: true });
    const identity = (doc['publicAccess'] as Doc[]).find((entry) => entry['guardians'] !== undefined)!;
    identity['guardians'] = { ...(identity['guardians'] as Doc), expires: 'expires_at' };
  }
  return doc;
}
const said = (one: Doc): string => {
  const result = validateManifest(one);
  return result.ok ? '' : result.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
};
const words = (one: Doc) => installFloorWords(one).map((found) => found.word);

const tomorrow = { kind: 'later', link: 'session_id', before: { table: 'sessions', at: 'starts_at', lead: { via: 'class_id', table: 'classes', column: 'remind_hours', max: 48 } }, each: { from: 'class_id', through: [members] } };
const daily = { kind: 'later', link: 'course_id', every: { table: 'courses', at: '08:00' }, staff: teachers };

describe('plan 92\'s mail asks', () => {
  it('reminds each member before a moment, and runs by the clock, from the release that reads it (LA41)', () => {
    expect(said(base([tomorrow, { ...daily, every: { table: 'courses', day: 'monday', at: '07:30' } }]))).toBe('');
    expect(words(base([tomorrow]))).toContain('outbox.eachByClock');
    expect(words(base([daily]))).toEqual(expect.arrayContaining(['outbox.every', 'outbox.staff']));
    expect(WORD_FLOORS['outbox.every']).toBe('0.4.0-rc.19');
    expect(said(base([{ ...daily, every: { table: 'courses', day: 'someday', at: '08:00' } }]))).not.toBe('');
    expect(said(base([{ ...daily, every: { table: 'courses', at: '8am' } }]))).not.toBe('');
    expect(said(base([{ ...daily, batchMinutes: 30 }]))).toContain('a message by the clock is one per row each time already');
    const noDue = base([daily]);
    const outbox = noDue['outbox'] as Doc;
    const { due: _due, ...columns } = outbox['columns'] as Doc;
    outbox['columns'] = columns;
    expect(said(noDue)).toContain('a message by the clock keeps its moment in the outbox\'s due column');
    expect(said(base([{ kind: 'later', link: 'session_id', onDelete: { table: 'sessions' }, was: ['title'], each: { from: 'class_id', through: [members] } }]))).toContain('one message to each of many is sent on a create, a change, a reminder or a week');
  });

  it('reaches staff through the app\'s staff rows, at their own address, and nothing else beside (LA42)', () => {
    expect(said(base([daily, { kind: 'later', link: 'change_id', onCreate: { table: 'timetable_changes' }, staff: { user: { table: 'staff', column: 'user_id', where: [{ column: 'code', empty: false }] } } }]))).toBe('');
    expect(said(base([{ ...daily, staff: { ...teachers, user: { table: 'staff', column: 'name' } } }]))).toContain('"staff.name" is not a staff column');
    expect(said(base([{ ...daily, staff: { ...teachers, through: [{ table: 'course_staff', from: 'course_id', to: 'course_id' }] } }]))).toContain('is not a link to "staff"');
    expect(said(base([{ ...daily, staff: { from: 'title', user: teachers.user } }]))).toContain('"courses.title" is not a link to "staff"');
    expect(said(base([{ ...daily, staff: { through: teachers.through, user: teachers.user } }]))).toContain('link tables are followed from a column of the row the message is about');
    expect(said(base([{ ...daily, hold: true }]))).toContain('a message to staff takes no hold');
  });

  it('ends a guardian invitation at a moment of the link, from the release that reads it (LA43)', () => {
    expect(said(base())).toBe('');
    expect(words(base())).toContain('publicAccess.guardians.expires');
    expect(words(base([], false))).not.toContain('publicAccess.guardians.expires');
    const asText = base();
    const links = ((asText['requiredSchema'] as { tables: Doc[] }).tables.find((one) => one['ref'] === 'guardian_links')!['columns'] as Doc[]).find((one) => one['ref'] === 'expires_at')!;
    links['type'] = 'text';
    links['maxLength'] = 40;
    expect(said(asText)).toContain('a moment that may be empty');
  });
});
