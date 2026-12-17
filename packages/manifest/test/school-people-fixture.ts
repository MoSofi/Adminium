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
      ...(over.more ?? []),
    ],
  });
  doc['compatibility'] = { minAdminiumVersion: '0.4.0-rc.16' };
  const tables = (doc['requiredSchema'] as { tables: Doc[] }).tables;
  const customers = tables.find((table) => table['ref'] === 'customers')!;
  (customers['columns'] as Doc[]).push({ ref: 'minor', type: 'bool', default: false });
  tables.push(...structuredClone(PEOPLE_TABLES));
  const identity = (doc['publicAccess'] as Doc[])[0]!;
  identity['guardians'] = structuredClone(GUARDIANS);
  return doc;
}
