// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE HOLDS GATE: an entry open only to a person who holds something. A
 * read or a create through an entry with `holds` is refused as
 * `PUBLIC_NOT_HOLDING` unless the claimed customer holds one of its sources:
 *
 *   - a current membership (by the engine's own record in meta, never the
 *     app's mirror) of the member table, of given plans or any; with `cover`,
 *     only rows whose column a plan of theirs covers, through the app's link
 *     table (`plan_services`: plan → service), are theirs to read or make;
 *   - a row of the app's own that names them and meets its conditions, from
 *     any of the entry's row sources (an active enrolment, a valid ticket, a
 *     purchase); with `match`, only rows whose column one of those rows
 *     names (the enrolment's course).
 *
 * Any one source is enough, and what each gives is added up. The gate reads meta and the app's own rows, so it
 * keeps answering while payments are off. A test membership counts only
 * inside a rehearsing session; a session opened by a row's own link never
 * counts as a person.
 */
import { sql, type Kysely } from 'kysely';
import { membershipsRepo, type MetaDb } from '@adminium/meta';

import type { RecordFilter } from '../crud/filters.js';
import { isCurrent } from '../memberships/states.js';

type Scalar = string | number | boolean;

export interface HoldsSpec {
  membership?: {
    /** The member table (its real id). */
    table: string;
    plans?: readonly string[] | undefined;
    /** The app's link table from a plan to what it covers, and the gated row's column it covers. */
    cover?: { table: string; plan: string; column: string; row: string } | undefined;
  } | undefined;
  rows?: readonly HoldsRowSource[] | undefined;
}

/** One row source: rows of the app's own naming the claimed customer. */
export interface HoldsRowSource {
  table: string;
  /** The column naming the claimed customer. */
  by: string;
  where: readonly { column: string; in: readonly Scalar[] }[];
  /** The column of the held row naming what it gives, and the gated row's column it gives. */
  match?: { column: string; row: string } | undefined;
}

/** `full`: every row of the entry; `only`: the rows the filter keeps; `none`: refused. */
export type HoldsAnswer = { kind: 'none' } | { kind: 'full' } | { kind: 'only'; filter: RecordFilter; allowed: ReadonlyMap<string, ReadonlySet<string>> };

export interface HoldsInput {
  meta: MetaDb;
  /** The app's database. */
  db: Kysely<never>;
  connectionId: string;
  appKey: string | null;
  /** The claimed customer's row key, or null with no person. */
  customerKey: string | null;
  /** Whether a test membership counts: only for the person rehearsing. */
  rehearsing: boolean;
  now: number;
}

/** The most values a covered column is held to: a plan covering more than this is read as far as this. */
const MOST = 500;

export async function holdingOf(spec: HoldsSpec, input: HoldsInput): Promise<HoldsAnswer> {
  if (input.customerKey === null || input.appKey === null) return { kind: 'none' };
  const allowed = new Map<string, Set<string>>();
  const allow = (column: string, values: readonly unknown[]) => {
    const set = allowed.get(column) ?? new Set<string>();
    for (const value of values) if (value !== null && value !== undefined) set.add(String(value));
    allowed.set(column, set);
  };
  const db = input.db as unknown as Kysely<Record<string, Record<string, unknown>>>;

  if (spec.membership !== undefined) {
    const held = await membershipsRepo(input.meta).forCustomer({ connectionId: input.connectionId, appKey: input.appKey, membersTable: spec.membership.table }, input.customerKey);
    const plans = held
      .filter((one) => (one.mode === 'live' || input.rehearsing) && isCurrent(one, input.now))
      .map((one) => one.planKey)
      .filter((plan) => spec.membership!.plans === undefined || spec.membership!.plans.includes(plan));
    if (plans.length > 0) {
      const cover = spec.membership.cover;
      if (cover === undefined) return { kind: 'full' };
      const rows = await db.selectFrom(cover.table).select(sql.ref(cover.column).as('v')).where(db.dynamic.ref(cover.plan), 'in', plans as never).limit(MOST).execute();
      allow(cover.row, rows.map((row) => (row as { v: unknown }).v));
    }
  }

  for (const source of spec.rows ?? []) {
    let query = db.selectFrom(source.table).where(db.dynamic.ref(source.by), '=', input.customerKey as never);
    for (const condition of source.where) query = query.where(db.dynamic.ref(condition.column), 'in', condition.in as never);
    const match = source.match;
    if (match === undefined) {
      if ((await query.select(sql.ref(source.by).as('v')).limit(1).execute()).length > 0) return { kind: 'full' };
    } else {
      const rows = await query.select(sql.ref(match.column).as('v')).limit(MOST).execute();
      allow(match.row, rows.map((row) => (row as { v: unknown }).v));
    }
  }

  const kept = [...allowed].filter(([, values]) => values.size > 0);
  if (kept.length === 0) return { kind: 'none' };
  const filters: RecordFilter[] = kept.map(([column, values]) => ({ column, op: 'in', value: [...values] }) as RecordFilter);
  return { kind: 'only', filter: filters.length === 1 ? filters[0]! : { or: filters }, allowed: new Map(kept) };
}

/** Whether a row about to be made is one the person holds: each gated column it sends in what they hold. */
export function holdingRow(answer: HoldsAnswer, values: Readonly<Record<string, unknown>>): boolean {
  if (answer.kind === 'full') return true;
  if (answer.kind === 'none') return false;
  for (const [column, held] of answer.allowed) {
    const value = values[column];
    if (value !== null && value !== undefined && held.has(String(value))) return true;
  }
  return false;
}
