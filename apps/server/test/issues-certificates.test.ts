// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A row issued when another moves (plan 92 LA32), through a real install on
 * every engine: an enrolment that completes on a course that gives
 * certificates gets one certificate, made by Adminium with its code, the
 * course's title, today and its expiry so many months on; once, however
 * often it completes again; none for a course that gives none; no expiry
 * for a course whose months are empty.
 */
import { WORD_FLOORS, validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { venueClock } from '../src/crud/venue-time.js';
import { addMonths, among } from '../src/issues/watch.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The words install here as they will once the release runs them.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.17' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 120, nullable });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'certapp',
  name: 'School',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'School.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['issues'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name')] },
      { ref: 'courses', keyField: 'title', columns: [id, text('title'), { ref: 'certificate_on', type: 'bool', default: true }, { ref: 'certificate_months', type: 'int', nullable: true }] },
      { ref: 'enrolments', columns: [id, fk('person_id', 'people'), fk('course_id', 'courses'), { ref: 'complete', type: 'int', default: 0 }] },
      {
        ref: 'certificates',
        columns: [
          id,
          { ref: 'code', type: 'text', maxLength: 16, unique: true, rules: { code: { prefix: 'CRT-', length: 10 } } },
          fk('person_id', 'people'),
          fk('course_id', 'courses', true),
          fk('enrolment_id', 'enrolments', true),
          text('title'),
          { ref: 'issued_on', type: 'date' },
          { ref: 'expires_on', type: 'date', nullable: true },
        ],
      },
    ],
  },
  issues: [
    {
      key: 'certificate',
      when: { table: 'enrolments', column: 'complete', to: [1] },
      where: [{ column: 'course_id.certificate_on', in: [true] }],
      make: 'certificates',
      link: 'enrolment_id',
      values: {
        person_id: { from: 'person_id' },
        course_id: { from: 'course_id' },
        title: { from: 'course_id.title' },
        issued_on: { today: true },
        expires_on: { today: true, months: 'course_id.certificate_months' },
      },
    },
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@cert-people:view'] }],
  pages: [{ ref: 'cert-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

describe('the pieces', () => {
  it('counts months on the calendar, kept to the month\'s last day', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-17', 12)).toBe('2027-12-17');
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28');
    expect(addMonths('2026-12-17', 0)).toBe('2026-12-17');
  });

  it('reads a yes as 1 and a number as its text', () => {
    expect(among(1, [1])).toBe(true);
    expect(among(true, [1])).toBe(true);
    expect(among('1', [true])).toBe(true);
    expect(among(0, [1])).toBe(false);
    expect(among(null, [1])).toBe(false);
  });

  it('refuses a link that names another table, a value the made table lacks, and months that are no number', () => {
    const issues = (over: Record<string, unknown>) => {
      const doc = app();
      doc['issues'] = [{ ...(doc['issues'] as Record<string, unknown>[])[0], ...over }];
      doc['publisher'] = { id: 'adminium', name: 'Adminium' };
      const result = validateManifest(doc);
      return result.ok ? '' : result.issues.map((issue) => issue.message).join('\n');
    };
    expect(issues({})).toBe('');
    expect(issues({ link: 'course_id' })).toContain('must link to "enrolments"');
    expect(issues({ values: { nope: { from: 'person_id' } } })).toContain('"certificates" has no column "nope"');
    expect(issues({ values: { expires_on: { today: true, months: 'course_id.title' } } })).toContain('is not a whole number of months');
    expect(issues({ values: { title: { today: true } } })).toContain('is not a date');
    expect(issues({ where: [{ column: 'person_id.nope', in: [1] }] })).toContain('"people" has no column "nope"');
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a certificate issued when an enrolment completes [${dialect}]`, () => {
    let s: WholeServer;
    let maya = '';
    const add = async (ref: string, values: Record<string, unknown>): Promise<string> => {
      const res = await s.make('owner', ref, values);
      expect(said(res), res.body).toBe('ok');
      return String((res.json() as { data: { id: unknown } }).data.id);
    };
    const bare = (ref: string) => s.t(ref).split('.').pop()!;
    const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${bare(ref)}"` : bare(ref));
    const certificates = async () => s.rows(`SELECT code, person_id, course_id, enrolment_id, title, issued_on, expires_on FROM ${quoted('certificates')} ORDER BY id`);
    const day = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : value === null ? null : String(value).slice(0, 10));

    beforeAll(async () => {
      s = await wholeServer(dialect, app(), {});
      maya = await add('people', { name: 'Maya' });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('issues one, with its code, the course\'s title, today and the expiry', async () => {
      const course = await add('courses', { title: 'Teen B1', certificate_on: true, certificate_months: 24 });
      const enrolment = await add('enrolments', { person_id: Number(maya), course_id: Number(course) });
      await s.jobs();
      expect(await certificates()).toEqual([]);
      expect(said(await s.change('owner', 'enrolments', enrolment, { complete: 1 }))).toBe('ok');
      await s.jobs();
      const made = await certificates();
      expect(made).toHaveLength(1);
      const today = venueClock(new Date(), 'UTC').day;
      expect(String(made[0]!['code'])).toMatch(/^CRT-/);
      expect(made[0]).toMatchObject({ title: 'Teen B1' });
      expect(Number(made[0]!['person_id'])).toBe(Number(maya));
      expect(Number(made[0]!['enrolment_id'])).toBe(Number(enrolment));
      expect(day(made[0]!['issued_on'])).toBe(today);
      expect(day(made[0]!['expires_on'])).toBe(addMonths(today, 24));

      // Again and again: once per enrolment.
      expect(said(await s.change('owner', 'enrolments', enrolment, { complete: 0 }))).toBe('ok');
      expect(said(await s.change('owner', 'enrolments', enrolment, { complete: 1 }))).toBe('ok');
      await s.jobs();
      expect(await certificates()).toHaveLength(1);
    });

    it('issues none for a course that gives none, and no expiry for one with no months', async () => {
      const none = await add('courses', { title: 'Taster', certificate_on: false });
      const forever = await add('courses', { title: 'Lifetime', certificate_on: true });
      const first = await add('enrolments', { person_id: Number(maya), course_id: Number(none) });
      const second = await add('enrolments', { person_id: Number(maya), course_id: Number(forever), complete: 1 });
      expect(said(await s.change('owner', 'enrolments', first, { complete: 1 }))).toBe('ok');
      await s.jobs();
      const made = (await certificates()).filter((row) => Number(row['enrolment_id']) !== Number(first));
      expect((await certificates()).some((row) => Number(row['enrolment_id']) === Number(first))).toBe(false);
      const lifetime = made.find((row) => Number(row['enrolment_id']) === Number(second));
      expect(lifetime).toMatchObject({ title: 'Lifetime' });
      expect(lifetime!['expires_on']).toBeNull();
    });
  });
}
