// SPDX-License-Identifier: MIT
/**
 * A school whose enrolments know how many lessons their course has: the
 * course counts its lessons (a total), the enrolment's `lessons_of` follows
 * that count, a formula says whether all of them are done, a stamp keeps when
 * that first was, and a certificate is issued when it is.
 */
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, nullable = false) => ({ ref, type: 'text', maxLength: 80, nullable });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });
const follow = (from: string) => ({ rules: { copy: { via: 'course_id', from, mode: 'always', follow: true } } });

export function school(opts: { version?: string; floor?: string; /** Before the enrolments followed anything. */ before?: boolean } = {}): Record<string, unknown> {
  const now = opts.before !== true;
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'sch',
    name: 'School',
    version: opts.version ?? '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.sch.desc', fallback: 'A school.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: opts.floor ?? '0.4.34', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'school', label: { 'en-US': 'School' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'courses',
          keyField: 'title',
          columns: [
            id,
            text('title'),
            { ref: 'lessons', type: 'int', nullable: true, rules: { rollup: { from: 'lessons', via: 'course_id', count: true, where: { column: 'live', eq: 1 } } } },
            { ref: 'minutes', type: 'int', nullable: true, rules: { rollup: { from: 'lessons', via: 'course_id', sum: 'minutes' } } },
            { ref: 'hours', type: 'decimal', scale: 1, nullable: true, rules: { formula: { mul: ['minutes', 1] } } },
            // What the course cost and what came in for it: a balance, whose course has its totals added up again before each save under it.
            { ref: 'price', type: 'decimal', scale: 2, nullable: true },
            { ref: 'paid', type: 'decimal', scale: 2, nullable: true, rules: { rollup: { from: 'fees', via: 'course_id', sum: 'amount', balance: { column: 'owed', of: 'price' } } } },
            { ref: 'owed', type: 'decimal', scale: 2, nullable: true },
          ],
        },
        {
          ref: 'lessons',
          columns: [id, fk('course_id', 'courses'), text('title', true), { ref: 'minutes', type: 'int', default: 10 }, { ref: 'live', type: 'int', default: 1 }],
        },
        { ref: 'fees', columns: [id, fk('course_id', 'courses'), { ref: 'amount', type: 'decimal', scale: 2 }] },
        { ref: 'purchases', columns: [id, text('name'), { ref: 'seats', type: 'int', nullable: true, rules: { rollup: { from: 'enrolments', via: 'purchase_id', count: true } } }] },
        {
          ref: 'enrolments',
          columns: [
            id,
            fk('course_id', 'courses'),
            fk('purchase_id', 'purchases', true),
            text('name'),
            { ref: 'lessons_done', type: 'int', nullable: true, rules: { rollup: { from: 'progress', via: 'enrolment_id', count: true } } },
            ...(now
              ? [
                  { ref: 'lessons_of', type: 'int', nullable: true, ...follow('lessons') },
                  { ref: 'hours_of', type: 'decimal', scale: 1, nullable: true, ...follow('hours') },
                  { ref: 'complete', type: 'int', nullable: true, rules: { formula: { if: [{ gt: [{ coalesce: ['lessons_of', 0] }, 0] }, { if: [{ gte: [{ coalesce: ['lessons_done', 0] }, 'lessons_of'] }, 1, 0] }, 0] }, announce: true } },
                  { ref: 'completed_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'complete', values: [1] } } } },
                ]
              : []),
          ],
        },
        { ref: 'progress', columns: [id, fk('enrolment_id', 'enrolments'), fk('lesson_id', 'lessons')] },
        {
          ref: 'certificates',
          columns: [id, { ref: 'code', type: 'text', maxLength: 16, unique: true, rules: { code: { prefix: 'CRT-', length: 10 } } }, fk('enrolment_id', 'enrolments', true), text('name')],
        },
      ],
    },
    ...(now ? { issues: [{ key: 'certificate', when: { table: 'enrolments', column: 'complete', to: [1] }, make: 'certificates', link: 'enrolment_id', values: { name: { from: 'name' } } }] } : {}),
    roles: [{ key: 'teacher', name: 'Teacher', permissions: ['table:@lessons:read', 'table:@lessons:create', 'table:@lessons:update', 'table:@lessons:delete', 'table:@courses:read', 'page:@sch-courses:view'] }],
    pages: [{ ref: 'sch-courses', template: 'page-crud', title: { key: 't.courses', fallback: 'Courses' }, nav: { group: 'school', icon: 'list', order: 1 }, bindings: { rows: 'courses' } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}
