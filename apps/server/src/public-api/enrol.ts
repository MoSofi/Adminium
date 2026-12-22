// SPDX-License-Identifier: MIT
/**
 * THE ENROL DOOR (`publicAccess.enrol`, plan 92 LA36): a signed-in person
 * enrols free, by a credit of their own membership, or by a membership whose
 * plan opens the course; Adminium writes the rows a course's gate reads, with
 * its own values, never a browser's.
 *
 * Every rule is read from the rows now, inside the request:
 *
 *  - the course (the target) must hold the door's conditions and the way's:
 *    one that does not hold the door's (a draft) is not there at all; one that
 *    holds those and not the way's is refused for that way;
 *  - the person's own row must hold the door's `person` conditions;
 *  - a credit comes from a membership of the person's own (Adminium's record
 *    in meta, never the app's mirror), current, live — a test one only while
 *    its person rehearses — whose plan holds the plan's conditions, covers
 *    the course where the plans name what they cover, and has spent fewer
 *    of this month's credits (on the venue's clock) than it gives. A second
 *    look after the credit is written keeps the earliest rows: one written
 *    past the count by a request that raced it is taken back, and refused;
 *  - a credit is not spent on a course one of the person's credits opens
 *    already (any month's, while its membership is current: the gate reads
 *    them so);
 *  - by a membership: one of the person's own, current and live (a test one
 *    only while they rehearse), whose plan holds the plan's conditions and
 *    opens the course — every course (`everything`), or one its plan's link
 *    table names (`cover`). The enrolment names that membership, and the gate
 *    opens on it only while it is current. One the person already holds by a
 *    membership that has since ended is tied to the current one again;
 *  - an enrolment already there is answered as it is, never written again.
 */
import type { Dialect } from '@adminium/engine';
import { membershipsRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { venueClock } from '../crud/venue-time.js';
import { isCurrent } from '../memberships/states.js';

const ref = z.string().min(1).max(200);
const column = z.string().min(1).max(128);
const scalar = z.union([z.string().max(256), z.number(), z.boolean()]);
const condition = z.union([z.object({ column, in: z.array(scalar).min(1).max(8) }).strict(), z.object({ column, empty: z.boolean() }).strict()]);
const conditions = (most: number) => z.array(condition).min(1).max(most);
const values = z.record(column, scalar);

/** The door as the endpoint keeps it: the manifest's word with each table by its real id. */
export const enrolWireSchema = z
  .object({
    target: z.object({ column, where: conditions(6).optional() }).strict(),
    person: conditions(4).optional(),
    values: values.optional(),
    at: column.optional(),
    free: z.object({ where: conditions(6), values: values.optional() }).strict().optional(),
    credit: z
      .object({
        where: conditions(6),
        membership: z.object({ table: ref }).strict(),
        plan: z.object({ table: ref, credits: column, where: conditions(4).optional() }).strict(),
        unlocks: z.object({ table: ref, by: column, target: column, membership: column, period: column, where: conditions(4).optional() }).strict(),
        cover: z.object({ table: ref, plan: column, column }).strict().optional(),
        values: values.optional(),
      })
      .strict()
      .optional(),
    membership: z
      .object({
        where: conditions(6).optional(),
        membership: z.object({ table: ref, column }).strict(),
        plan: z.object({ table: ref, where: conditions(4).optional() }).strict(),
        cover: z.object({ table: ref, plan: column, column }).strict().optional(),
        everything: z.object({ column, in: z.array(scalar).min(1).max(8) }).strict().optional(),
        values: values.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type EnrolSpec = z.infer<typeof enrolWireSchema>;
export type EnrolCondition = z.infer<typeof condition>;

/** Why the door refuses a way: the course is not open by it, the person may not, no membership, its plan gives no credits for it, none left, an enrolment the school ended. */
export type EnrolRefusal = 'way' | 'person' | 'membership' | 'plan' | 'credits' | 'exists';

/** The membership way's own words for the two refusals it shares with the credit way. */
export const MEMBERSHIP_REFUSALS: Readonly<Record<'membership' | 'plan', string>> = {
  membership: 'You have no current membership that opens courses.',
  plan: 'Your membership does not open this course.',
};

export const ENROL_REFUSALS: Readonly<Record<EnrolRefusal, string>> = {
  way: 'This course is not open that way.',
  person: 'Ask the school to enrol you.',
  membership: 'You have no current membership that gives credits.',
  plan: 'Your membership gives no credits for this course.',
  credits: 'Your membership has no credits left this month.',
  exists: 'You were enrolled on this course before. Ask the school to enrol you again.',
};

export interface EnrolStore {
  db: Kysely<never>;
  view: SnapshotView;
  dialect: Dialect;
}

type Db = Kysely<Record<string, Record<string, unknown>>>;

/** A condition as a filter on its table's rows. */
export function conditionFilter(one: EnrolCondition): RecordFilter {
  return 'in' in one ? { column: one.column, op: 'in', value: [...one.in] } : { column: one.column, op: one.empty ? 'is_null' : 'not_null' };
}

/** Whether a row read already holds the conditions: a value among some (a yes as 1 or true), an empty or a filled column. */
export function holdsAll(row: Readonly<Row>, list: readonly EnrolCondition[] | undefined): boolean {
  const said = (value: unknown): string | null => (value === null || value === undefined ? null : value === true ? '1' : value === false ? '0' : String(value));
  return (list ?? []).every((one) => {
    const value = row[one.column];
    if ('empty' in one) return one.empty === (value === null || value === undefined || value === '');
    const here = said(value);
    return here !== null && one.in.some((candidate) => said(candidate) === here);
  });
}

const where = (store: EnrolStore, table: ResolvedTable, filter: RecordFilter) => (eb: never) =>
  compileFilter(eb, { view: store.view, table, canReadPii: true, dynamic: (store.db as unknown as Db).dynamic as never, dialect: store.dialect }, filter) as never;

/** The rows of `table` that `filters` keep, in key order, at most `most`. */
export async function rowsOf(store: EnrolStore, table: ResolvedTable, filters: readonly RecordFilter[], most: number): Promise<Row[]> {
  const db = store.db as unknown as Db;
  let query = db.selectFrom(table.id).selectAll();
  if (filters.length > 0) query = query.where(where(store, table, { and: [...filters] }) as never);
  for (const key of table.primaryKey) query = query.orderBy(sql.ref(key));
  return (await query.limit(most).execute()) as Row[];
}

/** Every row that answers, however many: read in pages by key, so none is left out without a word. A table with one key. */
export async function everyRow(store: EnrolStore, table: ResolvedTable, filters: readonly RecordFilter[], page = 500): Promise<Row[]> {
  const key = table.primaryKey[0]!;
  const out: Row[] = [];
  for (;;) {
    const last = out.at(-1);
    const rows = await rowsOf(store, table, last === undefined ? filters : [...filters, { column: key, op: 'gt', value: last[key] as never }], page);
    out.push(...rows);
    if (rows.length < page) return out;
  }
}

/** Every row whose column is one of so many values: asked in lots, as a condition names two hundred at most. */
export async function rowsAmong(store: EnrolStore, table: ResolvedTable, column: string, values: Iterable<unknown>): Promise<Row[]> {
  const asked = [...new Map([...values].map((value) => [String(value), value])).values()];
  const out: Row[] = [];
  for (let i = 0; i < asked.length; i += 200) out.push(...(await everyRow(store, table, [{ column, op: 'in', value: asked.slice(i, i + 200) as never }])));
  return out;
}

/** The month a credit is spent in, on the venue's clock: `YYYY-MM`. */
export function periodOf(now: number, timezone: string): string {
  return venueClock(new Date(now), timezone).day.slice(0, 7);
}

/** One membership the person may spend a credit of: Adminium's record, its member row's key and its plan's. */
export interface CreditSource {
  id: string;
  memberKey: string;
  planKey: string;
}

/** The person's current memberships of the member table: live ones, and test ones only while they rehearse. */
export async function currentMemberships(meta: MetaDb, input: { connectionId: string; appKey: string; membersTable: string; customerKey: string; rehearsing: boolean; now: number }): Promise<CreditSource[]> {
  const held = await membershipsRepo(meta).forCustomer({ connectionId: input.connectionId, appKey: input.appKey, membersTable: input.membersTable }, input.customerKey);
  return held
    .filter((one) => (one.mode === 'live' || input.rehearsing) && isCurrent(one, input.now) && one.memberKey !== null)
    .map((one) => ({ id: one.id, memberKey: String(one.memberKey), planKey: one.planKey }));
}
