// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The school's people on top of its courses (`courses-fixture.ts`): guardians
 * who follow a student while a proved link says so, the student's own rows a
 * guardian reads (grades) and writes for them (absence notes). Shared by the
 * grammar's tests and the server's three-engine suites.
 */
import { school } from './courses-fixture.js';

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, ...(nullable ? { nullable: true } : {}) });
const at = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });

export const PEOPLE_TABLES: Doc[] = [
  {
    ref: 'guardian_links',
    columns: [
      pk,
      fk('guardian_id', 'customers'),
      fk('student_id', 'customers'),
      { ref: 'state', type: 'enum', enum: ['invited', 'active', 'ended'], default: 'invited' },
      at('guardian_proved_at'),
      at('student_accepted_at'),
      at('office_confirmed_at'),
      at('ended_at'),
      { ref: 'ended_by', type: 'enum', enum: ['student', 'guardian', 'office'], nullable: true },
    ],
  },
  { ref: 'grades', columns: [pk, fk('person_id', 'customers'), { ref: 'subject', type: 'text', maxLength: 80 }, { ref: 'mark', type: 'text', maxLength: 8 }] },
  {
    ref: 'absence_notes',
    columns: [
      pk,
      fk('person_id', 'customers'),
      fk('guardian_id', 'customers', true),
      { ref: 'from_on', type: 'date' },
      { ref: 'reason', type: 'enum', enum: ['absent', 'family', 'other'], default: 'absent' },
      { ref: 'note', type: 'text', maxLength: 300, nullable: true },
    ],
  },
];

/** A company's seats on a course, and who holds them. */
export const SEAT_TABLES: Doc[] = [
  {
    ref: 'seats',
    columns: [pk, fk('buyer_id', 'customers'), fk('course_id', 'courses'), { ref: 'count', type: 'int' }, { ref: 'state', type: 'enum', enum: ['waiting', 'open', 'ended'], default: 'waiting' }],
  },
  {
    ref: 'seat_holders',
    columns: [pk, fk('seat_id', 'seats'), { ref: 'email', type: 'text', maxLength: 254 }, fk('person_id', 'customers', true), at('invited_at'), at('accepted_at'), at('removed_at')],
  },
];

/** A class's live sessions, each with a code the teacher opens, and who was there. */
export const SESSION_TABLES: Doc[] = [
  {
    ref: 'sessions',
    columns: [
      pk,
      fk('class_id', 'classes'),
      { ref: 'title', type: 'text', maxLength: 120 },
      { ref: 'starts_at', type: 'timestamptz' },
      { ref: 'ends_at', type: 'timestamptz' },
      { ref: 'room', type: 'text', maxLength: 80, nullable: true },
      { ref: 'meeting_link', type: 'text', maxLength: 500, nullable: true },
      { ref: 'code', type: 'text', maxLength: 16, nullable: true, rules: { code: { length: 6, renew: { on: { column: 'code_opened_at', changed: true } } } } },
      at('code_opened_at'),
    ],
  },
  {
    ref: 'attendance',
    columns: [pk, fk('session_id', 'sessions'), fk('person_id', 'customers'), { ref: 'by', type: 'enum', enum: ['code', 'staff'], default: 'staff' }],
    unique: [['session_id', 'person_id']],
  },
];

export const SESSION_CODE: Doc = { table: 'sessions', link: 'session_id', column: 'code', opened: 'code_opened_at', minutes: 15 };

export const SEATS: Doc = {
  count: 'count',
  open: [{ column: 'state', in: ['open'] }],
  email: 'email',
  person: 'person_id',
  invited: 'invited_at',
  accepted: 'accepted_at',
  removed: 'removed_at',
  invitesPerDay: 5,
  movesWithinDays: 30,
};

/** A seat holder's course, through the purchase while it is open: the lessons' holds source. */
export const SEAT_SOURCE: Doc = {
  table: 'seat_holders',
  by: 'person_id',
  where: [
    { column: 'accepted_at', empty: false },
    { column: 'removed_at', empty: true },
  ],
  match: { column: 'seat_id', row: 'course_id', through: [{ table: 'seats', from: 'id', to: 'course_id', where: [{ column: 'state', in: ['open'] }] }] },
};

/** A student's own calendar: the sessions of the classes they are in, by title, time and room. */
export const CALENDAR: Doc = {
  table: 'sessions',
  through: [
    { table: 'class_members', from: 'person_id', to: 'class_id', where: [{ column: 'left_on', empty: true }] },
    { table: 'sessions', from: 'class_id', to: 'id' },
  ],
  title: 'title',
  starts: 'starts_at',
  ends: 'ends_at',
  location: 'room',
};

export const GUARDIANS: Doc = {
  table: 'guardian_links',
  guardian: 'guardian_id',
  student: 'student_id',
  state: { column: 'state', active: 'active', ended: 'ended' },
  proofs: { guardian: 'guardian_proved_at', student: 'student_accepted_at', office: 'office_confirmed_at' },
  ended: 'ended_at',
  endedBy: 'ended_by',
  minor: 'minor',
};

/** The school with its people: the sign-in entry names its guardians, grades are read by one, absence notes written by one. */
export function schoolPeople(over: { more?: Doc[] } = {}): Doc {
  const doc = school({
    more: [
      { table: 'grades', methods: ['GET'], select: ['id', 'subject', 'mark'], claimedBy: { table: 'customers', column: 'person_id' }, level: 'verified', guardian: true },
      {
        table: 'absence_notes',
        methods: ['GET', 'POST'],
        select: ['id', 'from_on', 'reason', 'note', 'guardian_id'],
        writable: ['from_on', 'reason', 'note'],
        claimedBy: { table: 'customers', column: 'person_id' },
        level: 'verified',
        guardian: { writes: ['POST'], stamp: 'guardian_id' },
      },
      { table: 'seats', methods: ['GET'], select: ['id', 'course_id', 'count', 'state'], claimedBy: { table: 'customers', column: 'buyer_id' }, level: 'verified' },
      {
        table: 'seat_holders',
        methods: ['GET', 'POST'],
        select: ['id', 'seat_id', 'email', 'invited_at', 'accepted_at', 'removed_at'],
        writable: ['seat_id', 'email'],
        visibleWith: { table: 'seats', via: 'seat_id' },
        level: 'verified',
        seats: structuredClone(SEATS),
      },
      {
        table: 'attendance',
        methods: ['GET', 'POST'],
        select: ['id', 'session_id', 'by'],
        writable: ['session_id'],
        defaults: { by: 'code' },
        claimedBy: { table: 'customers', column: 'person_id' },
        level: 'verified',
        sessionCode: structuredClone(SESSION_CODE),
      },
      ...(over.more ?? []),
    ],
  });
  // A seat holder's lessons, beside every other way in.
  const lessons = (doc['publicAccess'] as Doc[]).find((one) => one['table'] === 'lessons')!;
  ((lessons['holds'] as Doc)['rows'] as Doc[]).push(structuredClone(SEAT_SOURCE));
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.16' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const customers = tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push({ ref: 'minor', type: 'bool', default: false });
  tables.push(...structuredClone(PEOPLE_TABLES), ...structuredClone(SEAT_TABLES), ...structuredClone(SESSION_TABLES));
  // A course's code, which no two courses share: what an office's file names a course by.
  const courses = tables.find((table) => table['ref'] === 'courses')!;
  (courses['columns'] as Doc[]).push({ ref: 'code', type: 'text', maxLength: 16, nullable: true, unique: true });
  const identity = (doc['publicAccess'] as Doc[])[0]!;
  identity['guardians'] = structuredClone(GUARDIANS);
  identity['calendar'] = structuredClone(CALENDAR);
  return doc;
}

/** The school's mail: a timetable change told to each member of the class, and to each of their active guardians. */
export function withClassMail(doc: Doc): Doc {
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  tables.push(
    { ref: 'timetable_changes', columns: [pk, fk('class_id', 'classes'), { ref: 'note', type: 'text', maxLength: 200 }] },
    {
      ref: 'messages',
      columns: [
        pk,
        { ref: 'kind', type: 'enum', enum: ['class-change', 'class-change-guardian'] },
        { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
        { ref: 'to_address', type: 'text', maxLength: 254, nullable: true },
        fk('customer_id', 'customers', true),
        fk('change_id', 'timetable_changes', true),
        { ref: 'error', type: 'text', maxLength: 200, nullable: true },
        { ref: 'skip_reason', type: 'text', maxLength: 40, nullable: true },
        at('sent_at'),
      ],
    },
  );
  // A bounce stamps the person: the office sees whose invitation never arrived.
  const customers = tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push(at('bounced_at'));
  const members = { table: 'class_members', from: 'class_id', to: 'person_id', where: [{ column: 'left_on', empty: true }] };
  doc['outbox'] = {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', skipReason: 'skip_reason', sentAt: 'sent_at' },
    classes: { 'class-change': 'service', 'class-change-guardian': 'service' },
    links: { change: 'change_id', customer: 'customer_id' },
    recipient: { via: 'customer_id', table: 'customers', email: 'email', name: 'name', bounced: 'bounced_at' },
    kinds: { 'class-change': 'school-class-change', 'class-change-guardian': 'school-class-change-guardian' },
    producers: [
      { kind: 'class-change', link: 'change_id', onCreate: { table: 'timetable_changes' }, each: { from: 'class_id', through: [members] } },
      {
        kind: 'class-change-guardian',
        link: 'change_id',
        onCreate: { table: 'timetable_changes' },
        each: {
          from: 'class_id',
          through: [members, { table: 'guardian_links', from: 'student_id', to: 'guardian_id', where: [{ column: 'state', in: ['active'] }, { column: 'ended_at', empty: true }] }],
        },
      },
    ],
  };
  const template = (key: string, subject: string) => ({ key, name: subject, locales: { 'en-US': { subject, blocks: [{ block: 'email.text', data: { text: '{{change.note}}' } }] } } });
  doc['emailTemplates'] = [template('school-class-change', 'Your class changed'), template('school-class-change-guardian', 'A class changed')];
  return doc;
}
