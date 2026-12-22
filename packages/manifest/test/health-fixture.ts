// SPDX-License-Identifier: MIT
/**
 * A SMALL STUDIO THAT ASKS HEALTH QUESTIONS: members, guardians and children,
 * classes with an instructor, bookings, and the two special tables of such an
 * app — who agreed to health answers being kept, and the proof somebody hands
 * in for a request — beside the forms add-on that asks and keeps the answers.
 *
 * An instructor reads a member's answers from the day before a class of
 * theirs to its day, while the member is booked: by the instructor the
 * booking copies from its class, never by whoever else the class belongs to.
 */
import { formsAddOn } from './forms-fixture.js';

type Doc = Record<string, unknown>;

export const STUDIO = 'studio';
export const HEALTH_FLOOR_FIXTURE = '0.4.9';

const IDENTITY = { manifestVersion: 1, publisher: { id: 'adminium', name: 'Adminium' }, license: 'MIT' } as const;
const pk = { ref: 'id', type: 'int', role: 'pk' } as const;
const text = (ref: string, maxLength: number, more: Doc = {}): Doc => ({ ref, type: 'text', maxLength, ...more });
const moment = (ref: string, nullable = true): Doc => ({ ref, type: 'timestamptz', ...(nullable ? { nullable: true } : {}) });
const fk = (ref: string, references: string, more: Doc = {}): Doc => ({ ref, type: 'fk', references, ...more });
const empty = { nullable: true };

/** The forms add-on, with a table of its own for the answers to health questions. */
export function healthFormsAddOn(): Doc {
  const addOn = formsAddOn() as { compatibility: Doc; addOn: { forms: Doc }; requiredSchema: { tables: { ref: string; columns: Doc[] }[] } };
  addOn.compatibility = { minAdminiumVersion: HEALTH_FLOOR_FIXTURE };
  addOn.addOn.forms['health'] = 'health_answers';
  const kind = addOn.requiredSchema.tables.find((table) => table.ref === 'forms')!.columns.find((column) => column['ref'] === 'kind')!;
  kind['enum'] = ['form', 'survey', 'quiz', 'health'];
  addOn.requiredSchema.tables.push({
    ref: 'health_answers',
    special: { subject: 'person_key' },
    unique: [['app', 'person_table', 'person_key']],
    appGrants: { actions: ['read'], readable: ['id', 'asked', 'values', 'language', 'given_at', 'confirmed_at'] },
    columns: [
      { ref: 'id', type: 'id', role: 'pk' },
      fk('form_id', 'forms'),
      text('app', 80),
      text('person_table', 64),
      text('person_key', 200),
      text('given_by', 200, empty),
      text('language', 10),
      { ref: 'asked', type: 'json' },
      { ref: 'values', type: 'json' },
      { ref: 'consent_wording', type: 'text' },
      { ref: 'consent_version', type: 'int' },
      moment('given_at', false),
      moment('agreed_at'),
      moment('confirmed_at'),
      moment('reminded_at'),
    ],
  } as never);
  return addOn as unknown as Doc;
}

/** The studio. `over` replaces top-level parts. */
export function studioManifest(over: Doc = {}): Doc {
  return {
    ...IDENTITY,
    kind: 'app',
    key: STUDIO,
    name: 'Studio',
    version: '1.0.0',
    description: { key: 'mft.studio.desc', fallback: 'A studio.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: HEALTH_FLOOR_FIXTURE, engines: ['postgres', 'mysql', 'sqlite'] },
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'settings', columns: [pk, { ref: 'consent_age', type: 'int', default: 16 }] },
        { ref: 'instructors', columns: [pk, text('name', 80), text('user_id', 64, { ...empty, rules: { staff: true } })] },
        { ref: 'location_staff', columns: [pk, text('location', 40), text('user_id', 64, { rules: { staff: true } })] },
        { ref: 'people', columns: [pk, text('name', 80, empty), text('email', 120, empty), { ref: 'born_on', type: 'date', nullable: true }, moment('forgotten_at')] },
        {
          ref: 'guardian_links',
          unique: [['guardian_id', 'child_id']],
          columns: [
            pk,
            fk('guardian_id', 'people'),
            fk('child_id', 'people'),
            { ref: 'state', type: 'enum', enum: ['invited', 'active', 'ended'], default: 'invited' },
            moment('guardian_proved_at'),
            moment('child_accepted_at'),
            moment('desk_confirmed_at'),
            moment('ended_at'),
          ],
        },
        {
          ref: 'sessions',
          columns: [pk, text('title', 80), text('location', 40), fk('instructor_id', 'instructors'), moment('starts_at', false)],
          belongs: [{ column: 'instructor_id', person: 'user_id' }, { through: { table: 'location_staff', link: 'location', on: 'location', user: 'user_id' } }],
        },
        {
          ref: 'bookings',
          columns: [
            pk,
            fk('session_id', 'sessions'),
            fk('person_id', 'people'),
            { ref: 'state', type: 'enum', enum: ['booked', 'attended', 'no_show', 'cancelled', 'class_cancelled'], default: 'booked' },
            fk('instructor_id', 'instructors', { ...empty, rules: { copy: { via: 'session_id', from: 'instructor_id', mode: 'always', follow: true } } }),
            { ...moment('starts_at'), rules: { copy: { via: 'session_id', from: 'starts_at', mode: 'always', follow: true } } },
          ],
          belongs: [{ via: 'session_id' }],
        },
        {
          ref: 'memberships',
          columns: [pk, fk('person_id', 'people'), fk('payer_id', 'people', empty), { ref: 'status', type: 'enum', enum: ['active', 'paused', 'ended'], default: 'active' }, moment('ended_at')],
        },
        { ref: 'orders', columns: [pk, moment('paid_at')] },
        { ref: 'packs', columns: [pk, fk('order_id', 'orders'), fk('person_id', 'people'), { ref: 'valid_days', type: 'int' }] },
        {
          ref: 'health_consents',
          special: { subject: 'person_id' },
          belongs: [
            { through: { table: 'bookings', link: 'person_id', on: 'person_id', user: 'instructor_id', person: 'user_id', near: { column: 'starts_at', daysBefore: 1, daysAfter: 0 }, while: { column: 'state', in: ['booked'] } } },
          ],
          columns: [
            pk,
            fk('person_id', 'people', { unique: true }),
            text('answer_id', 64, { ...empty, rules: { addOnLink: { addOn: 'forms', table: 'health_answers' } } }),
            { ref: 'consent_version', type: 'int' },
            fk('given_by_id', 'people', empty),
            moment('confirmed_at', false),
          ],
        },
        {
          ref: 'requests',
          columns: [pk, text('ref', 40, { unique: true }), fk('payer_id', 'people', empty), fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['open', 'decided'], default: 'open' }, moment('created_at', false)],
        },
        {
          ref: 'proof_files',
          special: {
            subject: 'person_id',
            proof: { file: 'file', for: 'request_id', person: ['payer_id', 'person_id'], open: { column: 'state', in: ['open'] }, from: 'created_at', days: 30 },
          },
          columns: [
            pk,
            fk('request_id', 'requests', { unique: true }),
            fk('person_id', 'people'),
            { ref: 'file', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf', 'png'], maxBytes: 5_242_880, upload: { kinds: ['pdf', 'png'], maxBytes: 5_242_880 } } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'studio-home', template: 'page-dashboard', title: { key: 'mft.studio.page.home', fallback: 'Home' }, nav: { group: 'manifest:sample', icon: 'layout-dashboard', order: 1 } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html', routes: { me: '/' } },
    ],
    addOns: { suggests: [{ key: 'forms', range: '^1.0.0', checked: true, reason: { 'en-US': 'Health questions' } }] },
    people: [{ table: 'people', kind: 'people', email: 'email', name: 'name' }],
    health: {
      addOn: 'forms',
      consents: { table: 'health_consents', person: 'person_id', answer: 'answer_id', version: 'consent_version', givenBy: 'given_by_id', confirmedAt: 'confirmed_at' },
      page: '/me/about-you',
      age: { born: 'born_on', own: { table: 'settings', column: 'consent_age' }, alone: 18 },
      kept: {
        by: [
          { table: 'memberships', person: 'person_id', open: { column: 'status', in: ['active', 'paused'] }, ended: 'ended_at' },
          { table: 'packs', person: 'person_id', until: { via: 'order_id', from: 'paid_at', days: 'valid_days' } },
          { table: 'bookings', person: 'person_id', until: 'starts_at', open: { column: 'state', in: ['booked', 'attended'] } },
        ],
        days: 30,
        months: 12,
      },
    },
    roles: [
      { key: 'manager', name: 'Manager', permissions: ['app:@:staff', ...['people', 'sessions', 'bookings', 'memberships', 'requests'].flatMap((table) => [`table:@${table}:read`, `table:@${table}:update`]), 'table:@people:read_pii'] },
      { key: 'desk', name: 'Front desk', permissions: ['app:@:staff', ...['people', 'sessions', 'bookings'].map((table) => `table:@${table}:read`)] },
      {
        key: 'instructor',
        name: 'Instructor',
        permissions: ['app:@:staff', 'table:@sessions:read', 'table:@bookings:read', 'table:@bookings:update', 'table:@health_consents:read'],
        limits: {
          sessions: { rows: { read: { reach: 'own' } } },
          bookings: { writable: ['state'], writableValues: { state: ['attended', 'no_show'] }, rows: { read: { reach: 'own' }, update: { reach: 'own' } } },
          health_consents: { rows: { read: { reach: 'own' } } },
        },
        tables: [{ addOn: 'forms', table: 'health_answers', actions: ['read'], limit: { rows: { read: { reach: 'own', host: { table: 'health_consents', column: 'answer_id' } } } } }],
      },
    ],
    publicAccess: [
      {
        table: 'people',
        methods: ['GET'],
        claim: { match: ['email'], verify: 'email-code', email: 'email' },
        forget: { columns: ['name', 'email'], stamp: 'forgotten_at' },
        select: ['id', 'name'],
        guardians: {
          table: 'guardian_links',
          guardian: 'guardian_id',
          student: 'child_id',
          state: { column: 'state', active: 'active', ended: 'ended' },
          proofs: { guardian: 'guardian_proved_at', student: 'child_accepted_at', office: 'desk_confirmed_at' },
          ended: 'ended_at',
        },
      },
      { table: 'sessions', methods: ['GET'], select: ['id', 'title', 'starts_at'] },
    ],
    ...over,
  };
}
