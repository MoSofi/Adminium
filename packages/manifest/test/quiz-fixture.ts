// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SMALL SCHOOL WHOSE STUDENTS TAKE QUIZZES (plan 92, LA4): the tables the
 * Learning Platform keeps for a quiz, as small as they go, and the forms
 * add-on that holds the questions.
 *
 * A course's assignments of kind quiz link a form (`form_id`) and carry the
 * rules (attempts, time limit, window, live opening, pool draw, reveal). A
 * student signs in on `students` by an e-mail code, reads the courses and
 * the assignments, reads their own attempts (never the score) and asks for
 * an extension. A class member's extra time and a granted extension are
 * staff's. Teachers are listed against a course (`course_staff`), with
 * whether they may grade.
 */
import { formsAddOn } from './forms-fixture.js';

const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const IDENTITY = { manifestVersion: 1, publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT' } as const;
const text = (ref: string, maxLength?: number, extra: Record<string, unknown> = {}) => ({ ref, type: 'text', ...(maxLength === undefined ? {} : { maxLength }), ...extra });
const moment = (ref: string, nullable = true) => ({ ref, type: 'timestamptz', ...(nullable ? { nullable: true } : {}) });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });
const int = (ref: string, extra: Record<string, unknown> = {}) => ({ ref, type: 'int', ...extra });

export const SCHOOL = 'school';
/** A course's listing of a teacher counts for a change of its goes and marks only while it says they grade (LA5). */
const GRADES = { table: 'course_staff', column: 'grades', in: [true] };
export const QUIZ_FLOOR_FIXTURE = '0.4.0-rc.16';

/**
 * The forms add-on, with quizzes: its answers keep how a quiz's go went where it has the columns (CR-FORMS-2): the
 * score, what it was out of, the go's number, its pass and whether an essay waits. A form says who made it, as
 * Forms' own `created_by_id` does (LA34: a quiz no assignment links yet is its maker's).
 */
export function quizFormsAddOn(): Record<string, unknown> {
  const addOn = formsAddOn() as { requiredSchema: { tables: { ref: string; columns: unknown[] }[] } };
  const answers = addOn.requiredSchema.tables.find((table) => table.ref === 'answers')!;
  answers.columns.push(
    { ref: 'score', type: 'decimal', scale: 2, nullable: true },
    { ref: 'score_of', type: 'decimal', scale: 2, nullable: true },
    { ref: 'attempt', type: 'int', nullable: true },
    { ref: 'passed', type: 'bool', nullable: true },
    { ref: 'essay_waiting', type: 'bool', nullable: true },
  );
  const forms = addOn.requiredSchema.tables.find((table) => table.ref === 'forms')!;
  forms.columns.push({ ref: 'created_by_id', type: 'text', maxLength: 36, nullable: true, rules: { stamp: { set: 'user-id', on: 'create' } } });
  return addOn as unknown as Record<string, unknown>;
}

/** The school app. `over` replaces top-level parts. */
export function schoolManifest(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...IDENTITY,
    kind: 'app',
    key: SCHOOL,
    name: 'School',
    version: '1.0.0',
    description: { key: 'mft.school.desc', fallback: 'A school.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: QUIZ_FLOOR_FIXTURE, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'staff', columns: [pk, text('name', 80), text('user_id', 64, { nullable: true, rules: { staff: true } })] },
        { ref: 'students', columns: [pk, text('name', 80, { nullable: true }), text('email', 120, { nullable: true }), moment('forgotten_at')] },
        {
          ref: 'courses',
          columns: [pk, text('title', 80)],
          belongs: [{ through: { table: 'course_staff', link: 'course_id', user: 'staff_id', person: 'user_id' } }],
        },
        {
          ref: 'course_staff',
          columns: [pk, fk('course_id', 'courses'), fk('staff_id', 'staff'), { ref: 'grades', type: 'bool', default: true }],
          unique: [['course_id', 'staff_id']],
        },
        { ref: 'classes', columns: [pk, fk('course_id', 'courses'), text('name', 80)], belongs: [{ via: 'course_id' }] },
        { ref: 'class_members', columns: [pk, fk('class_id', 'classes'), fk('person_id', 'students'), int('extra_time', { nullable: true })], unique: [['class_id', 'person_id']] },
        {
          ref: 'assignments',
          belongs: [{ via: 'course_id' }],
          columns: [
            pk,
            fk('course_id', 'courses'),
            text('title', 140),
            { ref: 'kind', type: 'enum', enum: ['quiz', 'work'], default: 'quiz' },
            moment('opens_at'),
            moment('due_at'),
            moment('opened_live_at'),
            int('attempts', { default: 1 }),
            int('minutes', { nullable: true }),
            int('pool_draw', { nullable: true }),
            { ref: 'reveal', type: 'enum', enum: ['after_close', 'after_hand_in', 'never'], default: 'after_close' },
            // A form's key is text, as the forms add-on's own key is: a link compares with what it names.
            { ref: 'form_id', type: 'text', maxLength: 64, nullable: true, rules: { addOnLink: { addOn: 'forms', table: 'forms' } } },
            { ref: 'locked', type: 'bool', default: false },
          ],
        },
        {
          ref: 'attempts',
          belongs: [{ via: 'course_id' }],
          unique: [['assignment_id', 'person_id', 'n']],
          states: { column: 'state', initial: 'open', moves: { open: ['handed_in', 'void'], handed_in: ['scored', 'graded', 'void'], scored: ['graded', 'void'], graded: ['void'], void: [] } },
          quiz: {
            by: { addOn: 'forms' },
            needs: 'quizzes',
            host: 'assignment_id',
            form: 'form_id',
            person: 'person_id',
            number: 'n',
            state: 'state',
            started: 'started_at',
            ends: 'ends_at',
            handedIn: 'handed_in_at',
            score: 'score',
            scoreOf: 'score_of',
            copyHash: 'copy_hash',
            answers: 'response_id',
            essayWaiting: 'essay_waiting',
            extraTime: 'extra_time',
            kept: 'answers',
            passed: 'passed',
            fill: { course_id: 'course_id' },
            rules: { attempts: 'attempts', minutes: 'minutes', opens: 'opens_at', closes: 'due_at', openedLive: 'opened_live_at', draw: 'pool_draw', reveal: 'reveal', locked: 'locked' },
            extraTimeFrom: { table: 'class_members', person: 'person_id', column: 'extra_time', via: ['class_id', 'course_id'], equals: 'course_id' },
            extension: { table: 'extensions', person: 'person_id', host: 'assignment_id', until: 'until', while: { column: 'state', in: ['granted'] } },
            staffMoves: ['graded', 'void'],
          },
          columns: [
            pk,
            fk('assignment_id', 'assignments'),
            fk('course_id', 'courses'),
            fk('person_id', 'students'),
            int('n'),
            moment('started_at', false),
            moment('ends_at'),
            int('extra_time', { nullable: true }),
            moment('handed_in_at'),
            { ref: 'state', type: 'enum', enum: ['open', 'handed_in', 'scored', 'graded', 'void'], default: 'open' },
            { ref: 'score', type: 'decimal', scale: 2, nullable: true },
            { ref: 'score_of', type: 'decimal', scale: 2, nullable: true },
            { ref: 'passed', type: 'bool', nullable: true },
            { ref: 'essay_waiting', type: 'bool', default: false },
            text('copy_hash', 64, { nullable: true }),
            { ref: 'answers', type: 'json', nullable: true },
            { ref: 'response_id', type: 'text', maxLength: 64, nullable: true, rules: { addOnLink: { addOn: 'forms', table: 'answers' } } },
          ],
        },
        {
          ref: 'extensions',
          unique: [['assignment_id', 'person_id']],
          columns: [pk, fk('assignment_id', 'assignments'), fk('person_id', 'students'), moment('until', false), { ref: 'state', type: 'enum', enum: ['asked', 'granted', 'refused'], default: 'asked' }],
        },
        {
          ref: 'grades',
          belongs: [{ via: 'course_id' }],
          columns: [pk, fk('course_id', 'courses'), fk('person_id', 'students'), fk('attempt_id', 'attempts', true), { ref: 'mark', type: 'decimal', scale: 2, nullable: true }],
        },
      ],
    },
    pages: [{ ref: 'school-home', template: 'page-dashboard', title: { key: 'mft.school.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html', routes: { learn: '/' } },
    ],
    addOns: {
      suggests: [{ key: 'forms', range: '^1.0.0', checked: true, reason: { 'en-US': 'Quizzes' } }],
      features: [{ id: 'quizzes', label: { 'en-US': 'Quizzes' }, requires: ['forms'] }],
    },
    people: [{ table: 'students', kind: 'people', email: 'email', name: 'name' }],
    roles: [
      {
        key: 'teacher',
        name: 'Teacher',
        permissions: ['app:@:staff', 'table:@courses:read', 'table:@assignments:read', 'table:@assignments:update', 'table:@attempts:read', 'table:@attempts:update', 'table:@grades:read', 'table:@grades:create', 'table:@grades:update'],
        limits: {
          courses: { rows: { read: { reach: 'own' } } },
          assignments: { rows: { read: { reach: 'own' }, update: { reach: 'own' } } },
          // LA5: a teacher reads every go and mark of their courses, and grades only where their listing says they grade.
          attempts: { writable: ['state'], writableValues: { state: ['void'] }, rows: { read: { reach: 'own' }, update: { reach: 'own', listedWhile: GRADES } } },
          grades: { rows: { read: { reach: 'own' }, update: { reach: 'own', listedWhile: GRADES } } },
        },
        // LA18: the quizzes of their own courses' assignments, and their answers; no other form.
        tables: [
          { addOn: 'forms', table: 'forms', actions: ['read', 'update'], limit: { rows: { read: { reach: 'own', host: { table: 'assignments', column: 'form_id' } }, update: { reach: 'own', host: { table: 'assignments', column: 'form_id' } } } } },
          { addOn: 'forms', table: 'answers', actions: ['read'], limit: { rows: { read: { reach: 'own', host: { table: 'assignments', column: 'form_id', via: 'form_id' } } } } },
        ],
      },
    ],
    publicAccess: [
      { table: 'students', methods: ['GET'], claim: { match: ['email'], verify: 'email-code', email: 'email' }, forget: { columns: ['name', 'email'], stamp: 'forgotten_at' }, select: ['id', 'name'] },
      { table: 'courses', methods: ['GET'], select: ['id', 'title'] },
      { table: 'assignments', methods: ['GET'], select: ['id', 'course_id', 'title', 'kind', 'opens_at', 'due_at', 'attempts', 'minutes', 'reveal'] },
      { table: 'attempts', methods: ['GET'], level: 'verified', claimedBy: { table: 'students', column: 'person_id' }, select: ['id', 'assignment_id', 'n', 'started_at', 'ends_at', 'handed_in_at', 'state'] },
      { table: 'extensions', methods: ['GET', 'POST'], level: 'verified', claimedBy: { table: 'students', column: 'person_id' }, writable: ['assignment_id', 'until'], defaults: { state: 'asked' }, select: ['id', 'assignment_id', 'until', 'state'] },
    ],
    ...over,
  };
}
