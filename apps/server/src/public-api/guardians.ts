// SPDX-License-Identifier: MIT
/**
 * GUARDIAN REACH: a verified guardian session reads a linked student's own
 * rows, read-only, while the link between them is active — and writes for the
 * student only where an entry says so (`publicAccess.guardian`, see the
 * manifest's `guardians.ts`).
 *
 * A link reaches only while ALL of these hold, read live on every request,
 * never from a session or a cache:
 *   - its state column holds the active value;
 *   - it is not ended (the end stamp, when named, is empty);
 *   - the guardian's proof is there (their mailbox, proved by a verified
 *     session of theirs through the prove door);
 *   - and the student's accept is there, or the office's outside check, or
 *     the guardian added the child themself.
 *
 * The guardian's and the student's proofs are Adminium's to write: the doors
 * here stamp them, and every other door refuses them (`crud/guardian-links.ts`).
 */
import { sql, type Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { z } from 'zod';

import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';

const ref = z.string().min(1).max(200);
const column = z.string().min(1).max(128);

const fixed = z.record(column, z.union([z.string(), z.number(), z.boolean()]));

/** The wire's spelling of `guardians`, the link table by its real id. */
export const guardiansWireSchema = z
  .object({
    table: ref,
    guardian: column,
    student: column,
    state: z.object({ column, active: z.string().min(1).max(64), ended: z.string().min(1).max(64), invited: z.string().min(1).max(64).optional() }).strict(),
    proofs: z.object({ guardian: column, student: column, office: column, made: column.optional() }).strict(),
    ended: column.optional(),
    expires: column.optional(),
    endedBy: column.optional(),
    minor: z.union([column, z.object({ born: column, age: z.number().int().min(1).max(120), setting: z.object({ table: ref, column }).strict().optional(), once: z.literal(true).optional() }).strict()]).optional(),
    adds: z
      .object({
        name: column,
        person: fixed.optional(),
        link: fixed.optional(),
        most: z.number().int().min(1).max(20).optional(),
        login: z.object({ age: z.number().int().min(1).max(120), setting: z.object({ table: ref, column }).strict().optional() }).strict().optional(),
        invites: z.object({ person: fixed.optional() }).strict().optional(),
      })
      .strict()
      .optional(),
    comesOfAge: z.object({ asked: column, days: z.number().int().min(1).max(60), endedBy: z.string().min(1).max(64).optional() }).strict().optional(),
  })
  .strict();
export type GuardiansSpec = z.infer<typeof guardiansWireSchema>;

/** The wire's spelling of `guardian` on an entry. */
export const guardianWireSchema = z.union([
  z.literal(true),
  z.object({ writes: z.array(z.enum(['POST', 'PATCH'])).min(1).max(2), stamp: column, only: z.literal(true).optional() }).strict(),
]);
export type GuardianReach = z.infer<typeof guardianWireSchema>;

/**
 * Whether `action` on an entry is a write the entry keeps for the guardian (`guardian.only`): made only by a guardian
 * acting for a student, never by the student the row is about (a minor's yes to their own purchase).
 */
export function keptForGuardian(reach: GuardianReach | undefined, action: string): boolean {
  if (reach === undefined || reach === true || reach.only !== true) return false;
  if (action === 'create') return reach.writes.includes('POST');
  if (action === 'update' || action === 'replace') return reach.writes.includes('PATCH');
  // Any other write (a batch) carries rows the guardian alone may write: the entry takes none, so none here either.
  return action !== 'read';
}

/** The proofs that stand for the child's side of a link, any one of them: their own yes, the office's check, or that the guardian added them. */
export function agreedBy(spec: Pick<GuardiansSpec, 'proofs'>): string[] {
  return [spec.proofs.student, spec.proofs.office, ...(spec.proofs.made === undefined ? [] : [spec.proofs.made])];
}

/** The links that reach: active, not ended, and proved on both sides. */
export function reachingFilter(spec: GuardiansSpec): RecordFilter {
  return {
    and: [
      { column: spec.state.column, op: 'eq', value: spec.state.active },
      ...(spec.ended === undefined ? [] : [{ column: spec.ended, op: 'is_null' } as RecordFilter]),
      { column: spec.proofs.guardian, op: 'not_null' },
      { or: agreedBy(spec).map((column) => ({ column, op: 'not_null' })) },
    ],
  };
}

export interface LinkStore {
  db: Kysely<never>;
  view: SnapshotView;
  dialect: Dialect;
}

function tableOf(view: SnapshotView, id: string): ResolvedTable | null {
  try {
    return view.table(id);
  } catch {
    return null;
  }
}

/** The most guardians of one student a mail goes to. */
const GUARDIANS_MOST = 10;

/** The keys of everybody whose link reaches the student now, as the link rows hold them. */
export async function guardiansOf(store: LinkStore, spec: GuardiansSpec, student: unknown): Promise<unknown[]> {
  const table = tableOf(store.view, spec.table);
  if (table === null) return [];
  const filter: RecordFilter = { and: [{ column: spec.student, op: 'eq', value: student } as RecordFilter, reachingFilter(spec)] };
  const db = store.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const rows = (await db
    .selectFrom(spec.table)
    .select(sql.ref(spec.guardian).as('guardian') as never)
    .where((eb) => compileFilter(eb as never, { view: store.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: store.dialect }, filter) as never)
    .limit(GUARDIANS_MOST)
    .execute()) as { guardian?: unknown }[];
  return [...new Map(rows.filter((row) => row.guardian !== null && row.guardian !== undefined).map((row) => [String(row.guardian), row.guardian])).values()];
}

/** The values a person column of the link table is compared with: as text, since a key travels as text. */
const sameKey = (column: string, value: string): RecordFilter => ({ column, op: 'eq', value });

/** The most characters a student's key named in the header may have. */
export const FOR_KEY_MOST = 200;

/**
 * The student `guardian` reaches now by the key named, as the link row holds
 * it (so it reads the student's rows by the same value their own session
 * would), or null. An empty or long key, the guardian themselves, a link
 * table gone from the snapshot: null.
 */
export async function linkedStudent(store: LinkStore, spec: GuardiansSpec, guardian: string, student: string): Promise<unknown> {
  if (guardian === '' || student === '' || student.length > FOR_KEY_MOST || guardian === student) return null;
  const table = tableOf(store.view, spec.table);
  if (table === null) return null;
  // A key that cannot be one of the column's values is nobody's, asked of no engine (Postgres refuses "1 or 1=1" for a number).
  const type = table.columns.get(spec.student)?.logicalType;
  if ((type === 'integer' || type === 'bigint') && !/^-?\d{1,19}$/.test(student)) return null;
  if (type === 'uuid' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(student)) return null;
  const filter: RecordFilter = { and: [sameKey(spec.guardian, guardian), sameKey(spec.student, student), reachingFilter(spec)] };
  const db = store.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const found = (await db
    .selectFrom(spec.table)
    .select(sql.ref(spec.student).as('student') as never)
    .where((eb) => compileFilter(eb as never, { view: store.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: store.dialect }, filter) as never)
    .limit(1)
    .executeTakeFirst()) as { student?: unknown } | undefined;
  // The key named, exactly: an engine that reads "1 or 1=1" as the number 1 (MySQL) reaches nobody by it.
  if (found?.student === undefined || found.student === null || String(found.student) !== student) return null;
  return found.student;
}

/** Whether a link that reaches joins this person to anybody now, on either side of it. */
export async function inAFamily(store: LinkStore, spec: GuardiansSpec, person: unknown): Promise<boolean> {
  const table = tableOf(store.view, spec.table);
  if (table === null || person === null || person === undefined || person === '') return false;
  const db = store.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const mine: RecordFilter = { or: [spec.guardian, spec.student].map((column) => ({ column, op: 'eq', value: person }) as RecordFilter) };
  const found = await db
    .selectFrom(spec.table)
    .select(sql<number>`1`.as('one') as never)
    .where((eb) => compileFilter(eb as never, { view: store.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: store.dialect }, { and: [mine, reachingFilter(spec)] }) as never)
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}
