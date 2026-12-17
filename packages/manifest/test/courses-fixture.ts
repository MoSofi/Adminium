// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A small school on the studio's memberships (plan 92's ways into a course):
 * courses and their lessons; enrolments the office or a payment writes; a
 * credit spent from a membership; an accepted application to a programme
 * that runs between two days, and the programme's courses; a class's
 * members and the lessons it releases on its own day; prerequisites; and a
 * learner's own progress. Shared by the holds grammar's tests and the
 * server's three-engine suite.
 */
import { app, entry, type Doc } from './memberships-fixture.js';

const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });
const at = (ref: string, nullable = true) => ({ ref, type: 'timestamptz', ...(nullable ? { nullable: true } : {}) });

export const SCHOOL_TABLES: Doc[] = [
  { ref: 'courses', columns: [pk, { ref: 'title', type: 'text', maxLength: 120 }] },
  {
    ref: 'lessons',
    columns: [
      pk,
      fk('course_id', 'courses'),
      { ref: 'title', type: 'text', maxLength: 120 },
      // Released for everyone on the course at this moment (LA2); empty: open with the course.
      at('opens_at'),
      // Drip: open this many days after the enrolment starts; empty: at once.
      { ref: 'drip_days', type: 'int', nullable: true },
      { ref: 'video', type: 'text', maxLength: 500, nullable: true, rules: { file: { accept: ['mp4'], maxBytes: 1024 * 1024 } } },
    ],
  },
  {
    ref: 'enrolments',
    columns: [
      pk,
      fk('person_id', 'customers'),
      fk('course_id', 'courses'),
      { ref: 'class_id', type: 'int', nullable: true },
      { ref: 'state', type: 'enum', enum: ['active', 'paused', 'ended'], default: 'active' },
      at('starts_at', false),
      at('ends_at'),
    ],
  },
  { ref: 'course_unlocks', columns: [pk, fk('person_id', 'customers'), fk('course_id', 'courses'), fk('membership_id', 'memberships'), at('recalled_at')] },
  {
    ref: 'programmes',
    columns: [pk, { ref: 'title', type: 'text', maxLength: 120 }, { ref: 'starts_on', type: 'date' }, { ref: 'ends_on', type: 'date', nullable: true }],
  },
  { ref: 'programme_courses', columns: [pk, fk('programme_id', 'programmes'), fk('course_id', 'courses')] },
  {
    ref: 'applications',
    columns: [pk, fk('person_id', 'customers'), fk('programme_id', 'programmes'), { ref: 'state', type: 'enum', enum: ['sent', 'accepted', 'refused'], default: 'sent' }],
  },
  { ref: 'classes', columns: [pk, fk('course_id', 'courses'), { ref: 'name', type: 'text', maxLength: 80 }] },
  { ref: 'class_members', columns: [pk, fk('class_id', 'classes'), fk('person_id', 'customers'), { ref: 'left_on', type: 'date', nullable: true }] },
  { ref: 'class_releases', columns: [pk, fk('class_id', 'classes'), fk('lesson_id', 'lessons'), at('opens_at', false)] },
  { ref: 'lesson_prerequisites', columns: [pk, fk('lesson_id', 'lessons'), fk('needs_lesson_id', 'lessons')] },
  {
    ref: 'progress',
    columns: [
      pk,
      fk('person_id', 'customers'),
      fk('lesson_id', 'lessons'),
      { ref: 'seconds', type: 'int', default: 0 },
      // Filled by the server alone (D46): never a browser's.
      at('completed_at'),
    ],
  },
];

/** The lessons a learner reads: by any way in, released, dripped and in order. */
export function lessonsHolds(): Doc {
  return {
    membership: { table: 'memberships' },
    rows: [
      // Paid once, free with sign-up or given by the office: while active and not past its end; a class enrolment goes by its class's releases.
      {
        table: 'enrolments',
        by: 'person_id',
        where: [
          { column: 'state', in: ['active'] },
          { column: 'class_id', empty: true },
          { column: 'ends_at', notBefore: 'now', orEmpty: true },
        ],
        match: { column: 'course_id', row: 'course_id' },
        after: { from: 'starts_at', days: 'drip_days' },
      },
      // A credit spent, while the membership it came from is current (M9), until recalled.
      {
        table: 'course_unlocks',
        by: 'person_id',
        where: [
          { column: 'recalled_at', empty: true },
          { column: 'membership_id', member: { table: 'memberships' } },
        ],
        match: { column: 'course_id', row: 'course_id' },
      },
      // Through a programme, between its dates.
      {
        table: 'applications',
        by: 'person_id',
        where: [{ column: 'state', in: ['accepted'] }],
        match: {
          column: 'programme_id',
          row: 'course_id',
          through: [
            {
              table: 'programmes',
              from: 'id',
              to: 'id',
              where: [
                { column: 'starts_on', notAfter: 'today' },
                { column: 'ends_on', notBefore: 'today', orEmpty: true },
              ],
            },
            { table: 'programme_courses', from: 'programme_id', to: 'course_id' },
          ],
        },
      },
      // A class's lessons, each once the class's own release has come.
      {
        table: 'class_members',
        by: 'person_id',
        where: [{ column: 'left_on', empty: true }],
        match: { column: 'class_id', row: 'id', through: [{ table: 'class_releases', from: 'class_id', to: 'lesson_id', where: [{ column: 'opens_at', notAfter: 'now' }] }] },
      },
    ],
    // The earlier lesson complete first.
    requires: [
      {
        table: 'lesson_prerequisites',
        column: 'lesson_id',
        row: 'id',
        needs: 'needs_lesson_id',
        done: { table: 'progress', by: 'person_id', column: 'lesson_id', where: [{ column: 'completed_at', empty: false }] },
      },
    ],
  };
}

/** The school: a learner signs in, reads the lessons they hold, and keeps their own progress on them. */
export function school(over: { lessons?: Doc; progress?: Doc; more?: Doc[] } = {}): Doc {
  const doc = app([entry()]);
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push(...structuredClone(SCHOOL_TABLES));
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    {
      table: 'lessons',
      methods: ['GET'],
      select: ['id', 'course_id', 'title', 'opens_at', 'drip_days', 'video'],
      level: 'verified',
      filters: [{ column: 'opens_at', op: 'not-after-now', orEmpty: true }],
      files: ['video'],
      holds: lessonsHolds(),
      ...over.lessons,
    },
    {
      table: 'progress',
      methods: ['GET', 'POST', 'PATCH'],
      select: ['id', 'lesson_id', 'seconds', 'completed_at'],
      writable: ['lesson_id', 'seconds'],
      claimedBy: { table: 'customers', column: 'person_id' },
      level: 'verified',
      holds: { via: { column: 'lesson_id', table: 'lessons' }, changes: true },
      ...over.progress,
    },
    ...(over.more ?? []),
  ];
  return doc;
}
