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
