// SPDX-License-Identifier: MIT
/**
 * The studio with families whose minors are told by their birth date: a
 * settings row says the age, a person gives theirs once, and a ticket is
 * something a signed-in person orders and pays for. Laid over the family app
 * (`memberships-family.helpers.ts`).
 */
import { periodPayable, type Doc } from '../../../packages/manifest/test/memberships-fixture.js';

export const tablesOf = (doc: Doc) => (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
export const identityOf = (doc: Doc) => (doc['publicAccess'] as Doc[])[0]!;
export const guardiansOf = (doc: Doc) => identityOf(doc)['guardians'] as Doc;

export const AGED: Doc = { born: 'born_on', age: 18, setting: { table: 'settings', column: 'adult_age' }, once: true };

/** Minors by birth date, and tickets to buy. */
export function agedFamily(doc: Doc): void {
  const tables = tablesOf(doc);
  tables.push(
    { ref: 'settings', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'adult_age', type: 'int', nullable: true }, { ref: 'login_age', type: 'int', nullable: true }] },
    {
      ref: 'tickets',
      columns: [
        { ref: 'id', type: 'int', role: 'pk' },
        { ref: 'customer_id', type: 'fk', references: 'customers' },
        { ref: 'note', type: 'text', maxLength: 80, nullable: true },
        { ref: 'amount', type: 'decimal', scale: 2, default: 12 },
        { ref: 'due', type: 'decimal', scale: 2, default: 12 },
        { ref: 'state', type: 'enum', enum: ['due', 'paid', 'refunded'], default: 'due' },
      ],
    },
  );
  tables.find((one) => one.ref === 'payments')!.columns.push({ ref: 'ticket_id', type: 'fk', references: 'tickets', nullable: true });
  const payable = periodPayable({ table: 'tickets' });
  (doc['payments'] as { payables: Doc[] }).payables.push({ ...payable, payments: { ...(payable['payments'] as Doc), link: 'ticket_id' } });
  (doc['publicAccess'] as Doc[]).push(
    { table: 'tickets', methods: ['GET', 'POST'], select: ['id', 'note', 'amount', 'state'], writable: ['note'], claimedBy: { table: 'customers', column: 'customer_id' }, level: 'verified' },
    { table: 'customers', name: 'details', methods: ['PATCH'], select: ['id', 'name'], writable: ['name'], claimedBy: { table: 'customers', column: 'id' }, level: 'verified' },
  );
  guardiansOf(doc)['minor'] = structuredClone(AGED);
  doc['compatibility'] = { minAdminiumVersion: '0.4.7' };
}

/** A birth date of somebody `years` old today, `days` past their birthday (before it, below zero). */
export function bornYearsAgo(years: number, days = 0, now = Date.now()): string {
  const today = new Date(now);
  return new Date(Date.UTC(today.getUTCFullYear() - years, today.getUTCMonth(), today.getUTCDate() - days)).toISOString().slice(0, 10);
}

export const ADDS: Doc = {
  name: 'name',
  person: { made_by: 'guardian' },
  link: { started_by: 'guardian' },
  most: 3,
  login: { age: 16, setting: { table: 'settings', column: 'login_age' } },
  invites: { person: { made_by: 'invited' } },
};

/** Families that add to themselves, asked about when a child comes of age, and classes only they see. */
export function addingFamily(doc: Doc): void {
  agedFamily(doc);
  const tables = tablesOf(doc);
  const customers = tables.find((one) => one.ref === 'customers')!;
  customers.columns.find((one) => one['ref'] === 'name')!['nullable'] = true;
  customers.columns.push({ ref: 'made_by', type: 'enum', enum: ['self', 'guardian', 'invited'], default: 'self' });
  const links = tables.find((one) => one.ref === 'guardian_links')! as { columns: Doc[]; unique?: string[][] };
  const at = (ref: string): Doc => ({ ref, type: 'timestamptz', nullable: true });
  links.columns.push(at('child_added_at'), at('of_age_asked_at'), at('invite_ends_at'), { ref: 'started_by', type: 'enum', enum: ['office', 'guardian'], default: 'office' }, { ref: 'ended_by', type: 'enum', enum: ['student', 'guardian', 'age'], nullable: true });
  links.unique = [['guardian_id', 'child_id']];
  tables.push({ ref: 'classes', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'title', type: 'text', maxLength: 80 }, { ref: 'kind', type: 'enum', enum: ['class', 'kids'], default: 'class' }] });
  const guardians = guardiansOf(doc);
  Object.assign(guardians, {
    state: { column: 'state', active: 'active', ended: 'ended', invited: 'invited' },
    endedBy: 'ended_by',
    expires: 'invite_ends_at',
    adds: structuredClone(ADDS),
    comesOfAge: { asked: 'of_age_asked_at', days: 14, endedBy: 'age' },
  });
  (guardians['proofs'] as Doc)['made'] = 'child_added_at';
  (doc['publicAccess'] as Doc[]).push(
    { table: 'classes', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'kind', op: 'eq', value: 'class' }] },
    { table: 'classes', name: 'kids', methods: ['GET'], select: ['id', 'title'], filters: [{ column: 'kind', op: 'eq', value: 'kids' }], level: 'verified', family: true },
  );
}
