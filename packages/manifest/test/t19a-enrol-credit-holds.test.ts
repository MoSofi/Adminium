// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): nothing at install
 * refuses an enrol door whose credit way writes an enrolment the gate's
 * enrolments source opens on its own. The door writes `{ state: 'active',
 * way: 'credit' }` and an unlock; the gate opens a course by an active
 * enrolment OR by an unlock while its membership is current. The enrolment
 * alone keeps the course open once the membership lapses (served end to end:
 * `apps/server/test/t19a-enrol-credit-lapse.test.ts`). The install should
 * say so. Fails today; passes once fixed. Engine-free: a manifest check.
 *
 * The manifest is `learning-next.test.ts`'s enrol door and gate.
 */
import { describe, expect, it } from 'vitest';

import { validateManifest } from '../src/index.js';
import { school } from './courses-fixture.js';

type Doc = Record<string, unknown>;

/** The gate's two sources; `notCredit` leaves the credit way's enrolments out of the enrolments source. */
function sources(row: 'id' | 'course_id', notCredit: boolean): Doc[] {
  return [
    { table: 'enrolments', by: 'person_id', where: [{ column: 'state', in: ['active'] }, ...(notCredit ? [{ column: 'way', in: ['paid', 'free'] }] : [])], match: { column: 'course_id', row } },
    {
      table: 'course_unlocks',
      by: 'person_id',
      where: [
        { column: 'recalled_at', empty: true },
        { column: 'membership_id', member: { table: 'memberships' } },
      ],
      match: { column: 'course_id', row },
    },
  ];
}

function manifest(notCredit: boolean): Doc {
  const doc = school({ lessons: { holds: { rows: sources('course_id', notCredit) } } });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.19' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' }, { ref: 'free_signup', type: 'bool', default: false }, { ref: 'credit_able', type: 'bool', default: false });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'credit'], default: 'paid' });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  columns('course_unlocks').push({ ref: 'period', type: 'text', maxLength: 7 });
  columns('membership_plans').push({ ref: 'credits', type: 'int', nullable: true });
  (doc['publicAccess'] as Doc[]).push(
    { table: 'courses', name: 'catalogue', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'state', op: 'eq', value: 'published' }] },
    { table: 'courses', name: 'held', methods: ['GET'], select: ['id', 'title'], level: 'verified', holds: { rows: sources('id', notCredit) } },
    {
      table: 'enrolments',
      methods: ['GET'],
      select: ['id', 'course_id', 'state', 'way'],
      claimedBy: { table: 'customers', column: 'person_id' },
      level: 'verified',
      enrol: {
        target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] },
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
      },
    },
  );
  return doc;
}

describe('an enrol door whose credit way writes what the gate opens on its own', () => {
  it("takes a gate whose enrolments source leaves the credit way's enrolments out (control)", () => {
    const result = validateManifest(manifest(true));
    expect(result.ok, JSON.stringify(result.ok ? [] : result.issues)).toBe(true);
  });

  it("refuses a credit way whose enrolment ({ state: active, way: credit }) an enrolments source of the gate opens without the credit's membership", () => {
    const result = validateManifest(manifest(false));
    expect(result.ok, 'the credit enrolment outlives its membership: the enrolments source opens it alone').toBe(false);
    if (!result.ok) expect(JSON.stringify(result.issues)).toMatch(/credit|enrol|holds/);
  });
});
