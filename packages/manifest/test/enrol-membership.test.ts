// SPDX-License-Identifier: MIT
/**
 * The enrol door's way in by a membership whose plan opens the course
 * (`publicAccess.enrol.membership`, 0.4.2), as the manifest reads it: written
 * well, and each way it is written wrongly — and the install check that a
 * gate's source on the enrolments opens on the membership's enrolment only
 * while that membership is current (a `member` condition on the column that
 * names it).
 */
import { describe, expect, it } from 'vitest';

import { installFloorWords, validateManifest, WORD_FLOORS } from '../src/index.js';
import { school, type Doc } from './courses-fixture.js';

const tied = { column: 'membership_id', member: { table: 'memberships' } };
const paidOrFree = { column: 'way', in: ['paid', 'free'] };

/** The school with a membership way on its enrol door, and a gate on lessons whose sources are given. */
function doc(input: { way?: Doc | undefined; door?: Doc; sources?: Doc[][]; min?: string } = {}): Doc {
  const sources = input.sources ?? [[{ column: 'state', in: ['active'] }, paidOrFree], [{ column: 'state', in: ['active'] }, tied]];
  const rows = sources.map((where) => ({ table: 'enrolments', by: 'person_id', where, match: { column: 'course_id', row: 'course_id' } }));
  const out = school({ lessons: { holds: { rows } } });
  out['compatibility'] = { minAdminiumVersion: input.min ?? '0.4.2' };
  const tables = (out['requiredSchema'] as { tables: Doc[] }).tables;
  const table = (ref: string) => tables.find((one) => one['ref'] === ref)!;
  const columns = (ref: string) => table(ref)['columns'] as Doc[];
  columns('courses').push({ ref: 'state', type: 'enum', enum: ['draft', 'published'], default: 'published' });
  columns('enrolments').push({ ref: 'way', type: 'enum', enum: ['paid', 'free', 'membership'], default: 'paid' }, { ref: 'membership_id', type: 'fk', references: 'memberships', nullable: true }, { ref: 'note', type: 'int', nullable: true });
  table('enrolments')['unique'] = [['person_id', 'course_id']];
  columns('membership_plans').push({ ref: 'covers', type: 'enum', enum: ['all', 'collection', 'credits'], default: 'all' });
  tables.push({ ref: 'plan_courses', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'plan_id', type: 'fk', references: 'membership_plans' }, { ref: 'course_id', type: 'fk', references: 'courses' }, { ref: 'lesson_id', type: 'fk', references: 'lessons' }] });
  const way =
    'way' in input
      ? input.way
      : {
          membership: { table: 'memberships', column: 'membership_id' },
          plan: { table: 'membership_plans', where: [{ column: 'covers', in: ['all', 'collection'] }] },
          everything: { column: 'covers', in: ['all'] },
          cover: { table: 'plan_courses', plan: 'plan_id', column: 'course_id' },
          values: { way: 'membership' },
        };
  (out['publicAccess'] as Doc[]).push({
    table: 'enrolments',
    methods: ['GET'],
    select: ['id', 'course_id', 'state', 'way'],
    claimedBy: { table: 'customers', column: 'person_id' },
    level: 'verified',
    enrol: { target: { column: 'course_id', where: [{ column: 'state', in: ['published'] }] }, values: { state: 'active' }, at: 'starts_at', ...(way === undefined ? {} : { membership: way }), ...input.door },
  });
  return out;
}
const said = (one: Doc): string[] => {
  const result = validateManifest(one);
  return result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`);
};
const at = 'publicAccess.3.enrol.membership';
const way = (over: Doc): Doc => ({
  membership: { table: 'memberships', column: 'membership_id' },
  plan: { table: 'membership_plans' },
  everything: { column: 'covers', in: ['all'] },
  values: { way: 'membership' },
  ...over,
});

describe("the enrol door's membership way", () => {
  it('opens every course to an all-courses plan and a collection to its plan, from 0.4.2', () => {
    expect(said(doc())).toEqual([]);
    expect(WORD_FLOORS['publicAccess.enrol.membership']).toBe('0.4.2');
    expect(installFloorWords(doc() as never).map((found) => `${found.word} ${found.path}`)).toContain(`publicAccess.enrol.membership ${at}`);
    // A door of the membership way alone, by a link table alone, with a condition on the course.
    expect(said(doc({ way: way({ everything: undefined, cover: { table: 'plan_courses', plan: 'plan_id', column: 'course_id' }, where: [{ column: 'state', in: ['published'] }] }) }))).toEqual([]);
  });

  it('asks for the release that reads it', () => {
    expect(said(doc({ min: '0.4.1' }))).toContainEqual(expect.stringMatching(new RegExp(`^${at.replace(/\./g, '\\.')}: "publicAccess\\.enrol\\.membership" is read by Adminium 0\\.4\\.2`)));
  });

  it('opens courses through its plan: by a link table, every course, or both', () => {
    expect(said(doc({ way: way({ everything: undefined }) }))).toContainEqual(`${at}: a membership opens targets through its plan: by a link table (cover), every target (everything), or both`);
    expect(said(doc({ way: undefined }))).toContainEqual('publicAccess.3.enrol: an enrol door opens free, by a credit, by a membership, or several of them');
  });

  it("refuses a member table that is not the app's memberships', and plans that are not its own", () => {
    expect(said(doc({ way: way({ membership: { table: 'courses', column: 'membership_id' } }) }))).toEqual(
      expect.arrayContaining([`${at}.membership.table: "courses" is not a member table of the app's memberships`, `${at}.membership.column: "enrolments.membership_id" is not a link to "courses"`]),
    );
    expect(said(doc({ way: way({ plan: { table: 'courses' } }) }))).toEqual(expect.arrayContaining([`${at}.plan.table: "memberships" sells the plans of "membership_plans"`, `${at}.everything.0.column: "courses" has no column "covers"`]));
  });

  it('names the membership in a link of the enrolment to it, never one the door or its values fill', () => {
    expect(said(doc({ way: way({ membership: { table: 'memberships', column: 'gone' } }) }))).toContainEqual(`${at}.membership.column: "enrolments" has no column "gone"`);
    expect(said(doc({ way: way({ membership: { table: 'memberships', column: 'note' } }) }))).toContainEqual(`${at}.membership.column: "enrolments.note" is not a link to "memberships"`);
    expect(said(doc({ way: way({ membership: { table: 'memberships', column: 'course_id' } }) }))).toEqual(
      expect.arrayContaining([`${at}.membership.column: "course_id" is written by the door for another purpose`]),
    );
    expect(said(doc({ way: way({ values: { way: 'membership', membership_id: 1 } }) }))).toContainEqual(`${at}.values.membership_id: "membership_id" names the membership, which the door writes itself`);
    expect(said(doc({ door: { values: { state: 'active', membership_id: 1 } } }))).toContainEqual(`${at}.values.membership_id: "membership_id" names the membership, which the door writes itself`);
  });

  it("holds its conditions, its plan's and its every-course value to the columns they name", () => {
    expect(said(doc({ way: way({ where: [{ column: 'gone', in: [1] }] }) }))).toContainEqual(`${at}.where.0.column: "courses" has no column "gone"`);
    expect(said(doc({ way: way({ plan: { table: 'membership_plans', where: [{ column: 'covers', in: ['some'] }] } }) }))).toContainEqual(`${at}.plan.where.0.in: "some" is not a value of "membership_plans.covers"`);
    expect(said(doc({ way: way({ everything: { column: 'covers', in: ['every'] } }) }))).toContainEqual(`${at}.everything.0.in: "every" is not a value of "membership_plans.covers"`);
    expect(said(doc({ way: way({ values: { way: 'member' } }) }))).toContainEqual(`${at}.values.way: "member" is not a value of "enrolments.way"`);
  });

  it("reads a collection through the plans' link table: to the plan, and to what is enrolled into", () => {
    expect(said(doc({ way: way({ cover: { table: 'plan_courses', plan: 'course_id', column: 'course_id' } }) }))).toContainEqual(`${at}.cover.plan: "plan_courses.course_id" is not a link to "membership_plans"`);
    expect(said(doc({ way: way({ cover: { table: 'plan_courses', plan: 'plan_id', column: 'lesson_id' } }) }))).toContainEqual(`${at}.cover.column: "plan_courses.lesson_id" is not a link to "courses"`);
  });
});

describe('the gate a membership enrolment opens', () => {
  const refusal = (r: number) =>
    `publicAccess.1.holds.rows.${String(r)}.where: this source opens on the enrolment the enrol door's membership way writes by itself, so the course stays open after the membership lapses: tie it to the membership ({ "column": "membership_id", "member": { "table": "memberships" } }), or leave the membership's enrolments out of it`;

  it("opens on it only through a condition that the membership is current, and leaves it out otherwise", () => {
    expect(said(doc({ sources: [[{ column: 'state', in: ['active'] }, paidOrFree], [{ column: 'state', in: ['active'] }, tied]] }))).toEqual([]);
  });

  it('refuses a source that opens on its enrolment by its values alone: any active enrolment, or one by a membership', () => {
    const lessons = (one: Doc) => (said(one).filter((line) => line.startsWith('publicAccess.1.holds')));
    expect(lessons(doc({ sources: [[{ column: 'state', in: ['active'] }]] }))).toEqual([refusal(0)]);
    expect(lessons(doc({ sources: [[{ column: 'state', in: ['active'] }, paidOrFree], [{ column: 'way', in: ['membership'] }]] }))).toEqual([refusal(1)]);
  });
});
