// SPDX-License-Identifier: MIT
/**
 * THE HOLDS GATE: an entry open only to a person who holds something. A
 * read or a create through an entry with `holds` is refused as
 * `PUBLIC_NOT_HOLDING` unless the claimed customer holds one of its sources
 * (and, with `changes`, an update, a replace and a delete too):
 *
 *   - a current membership (by the engine's own record in meta, never the
 *     app's mirror) of the member table, of given plans or any; with `cover`,
 *     only rows whose column a plan of theirs covers, through the app's link
 *     table (`plan_services`: plan → service), are theirs to read or make;
 *   - a row of the app's own that names them and meets its conditions, from
 *     any of the entry's row sources (an active enrolment, a valid ticket, a
 *     purchase). A condition is a value among some, an empty or a filled
 *     column, a time that has come or not yet gone (`notAfter`/`notBefore`
 *     now or today, `orEmpty`), or a link to a current membership of the
 *     same person (`member`: a credit spent while the membership lasts).
 *     With `match`, only rows whose column one of those rows names (the
 *     enrolment's course) — straight, or `through` up to three link tables,
 *     each with conditions of its own (an application's programme, open
 *     between its dates, and the programme's courses; a class's releases
 *     that have come). With `after`, a row opens only once its own number
 *     of days (`days`) has passed since the held row's moment (drip).
 *
 * Any one source is enough, and what each gives is added up. Beside them,
 * every `requires` must hold as well (AND): a row is shut while a
 * requirement row names it and needs something the person has not done (a
 * lesson whose earlier lesson is not complete).
 *
 * `via` holds a person's own rows through the row they name: a lesson's
 * progress, note or hand-in is held while the lesson it names is held
 * through the key's gated read of lessons (its filters included), so a
 * write cannot name a course the person holds and a lesson of another.
 *
 * The gate reads meta and the app's own rows, so it keeps answering while
 * payments are off. A test membership counts only inside a rehearsing
 * session; a session opened by a row's own link never counts as a person.
 * Every list it builds is capped: a capped list of what is held shuts what
 * did not fit, and a list of what is shut that does not fit shuts all — the
 * gate never opens by running out of room.
 */
import { sql, type Kysely } from 'kysely';
import { membershipsRepo, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { z } from 'zod';

import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { isCurrent } from '../memberships/states.js';
import { momentBound } from './relative-filters.js';

type Scalar = string | number | boolean;

/** A condition on a row a source reads: a held row, or a link row on the way. */
export type HoldsCondition =
  | { column: string; in: readonly Scalar[] }
  | { column: string; empty: boolean }
  | { column: string; notAfter: 'now' | 'today'; orEmpty?: true | undefined }
  | { column: string; notBefore: 'now' | 'today'; orEmpty?: true | undefined }
  /** The column names a current membership of the claimed person (its key in the member table), of `plans` or any. */
  | { column: string; member: { table: string; plans?: readonly string[] | undefined } };

/** One link table on the way from a held row to the gated rows: rows whose `from` holds a value carried, giving their `to`. */
export interface HoldsHop {
  table: string;
  from: string;
  to: string;
  where?: readonly HoldsCondition[] | undefined;
}

/** One row source: rows of the app's own naming the claimed customer. */
export interface HoldsRowSource {
  table: string;
  /** The column naming the claimed customer. */
  by: string;
  where: readonly HoldsCondition[];
  /** The column of the held row naming what it gives, the link tables on the way, and the gated row's column it gives. */
  match?: { column: string; row: string; through?: readonly HoldsHop[] | undefined } | undefined;
  /** Drip: a gated row opens once its `days` (empty: at once) have passed since the held row's `from`. */
  after?: { from: string; days: string } | undefined;
}

/** A requirement beside the sources: a gated row is shut while a row of `table` names it (`column` → `row`) and `needs` what the person has not done. */
export interface HoldsRequirement {
  table: string;
  column: string;
  row: string;
  needs: string;
  /** What the person has done: their rows of `table` (by `by`) meeting `where`, naming it in `column`. */
  done: { table: string; by: string; column: string; where?: readonly HoldsCondition[] | undefined };
}

export interface HoldsSpec {
  membership?: {
    /** The member table (its real id). */
    table: string;
    plans?: readonly string[] | undefined;
    /** The app's link table from a plan to what it covers, and the gated row's column it covers. */
    cover?: { table: string; plan: string; column: string; row: string } | undefined;
  } | undefined;
  rows?: readonly HoldsRowSource[] | undefined;
  requires?: readonly HoldsRequirement[] | undefined;
  /** Held through the row `column` names, of `table`, as the key's gated read of `table` holds it (`ref`: the one it names). */
  via?: { column: string; table: string; ref?: string | undefined } | undefined;
  /** Updates, replaces and deletes are gated too: only a held row is changed. */
  changes?: true | undefined;
}

/**
 * `full`: every row of the entry; `only`: the rows the filter keeps; `none`: refused. `memberships`: the engine's
 * memberships that gave something (a membership source, or a `member` condition that matched): a read that returns
 * rows is their first access (`firstAccessOf`).
 */
export type HoldsAnswer = { kind: 'none' } | { kind: 'full'; memberships?: readonly string[] } | { kind: 'only'; filter: RecordFilter; memberships?: readonly string[] };

/** The gated read a `via` entry is held through: its holds, and its own mandatory filter as of now. */
export interface HoldsTarget {
  holds: HoldsSpec;
  where: RecordFilter | null;
}

export interface HoldsInput {
  meta: MetaDb;
  /** The app's database, its schema and its dialect. */
  db: Kysely<never>;
  view: SnapshotView;
  dialect: Dialect;
  connectionId: string;
  appKey: string | null;
  /** The claimed customer's row key, or null with no person. */
  customerKey: string | null;
  /** Whether a test membership counts: only for the person rehearsing. */
  rehearsing: boolean;
  now: number;
  /** The venue's zone: "today" is its day. */
  timezone: string;
  /** The gated read of a table on the same key (for `via`): the endpoint `ref` names, else the one of that table; null when there is none. */
  target?: ((table: string, ref?: string) => HoldsTarget | null) | undefined;
}

/** The most values one list of what is held carries: past it, what did not fit stays shut. */
export const HELD_MOST = 5000;
/** One `in` as `compileFilter` takes it: a longer list is split into several. */
const IN_CHUNK = 200;

/*
 * The wire's spelling, shared by the endpoint document and the compiled scope: the manifest's grammar with its table
 * refs replaced by real tables. The manifest package checks the rest (columns, types, sources) at install.
 */
const ref = z.string().min(1).max(200);
const column = z.string().min(1).max(128);
const scalar = z.union([z.string().max(256), z.number(), z.boolean()]);
const conditionWire = z.union([
  z.object({ column, in: z.array(scalar).min(1).max(8) }).strict(),
  z.object({ column, empty: z.boolean() }).strict(),
  z.object({ column, notAfter: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
  z.object({ column, notBefore: z.enum(['now', 'today']), orEmpty: z.literal(true).optional() }).strict(),
  z.object({ column, member: z.object({ table: ref, plans: z.array(z.string().min(1).max(200)).min(1).max(20).optional() }).strict() }).strict(),
]);
const hopWire = z.object({ table: ref, from: column, to: column, where: z.array(conditionWire).min(1).max(6).optional() }).strict();
export const holdsWireSchema = z
  .object({
    membership: z
      .object({
        table: ref,
        plans: z.array(z.string().min(1).max(200)).min(1).max(20).optional(),
        cover: z.object({ table: ref, plan: column, column, row: column }).strict().optional(),
      })
      .strict()
      .optional(),
    rows: z
      .array(
        z
          .object({
            table: ref,
            by: column,
            where: z.array(conditionWire).min(1).max(6),
            match: z.object({ column, row: column, through: z.array(hopWire).min(1).max(3).optional() }).strict().optional(),
            after: z.object({ from: column, days: column }).strict().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(8)
      .optional(),
    requires: z
      .array(
        z
          .object({
            table: ref,
            column,
            row: column,
            needs: column,
            done: z.object({ table: ref, by: column, column, where: z.array(conditionWire).min(1).max(6).optional() }).strict(),
          })
          .strict(),
      )
      .min(1)
      .max(4)
      .optional(),
    via: z.object({ column, table: ref, ref: ref.optional() }).strict().optional(),
    changes: z.literal(true).optional(),
  })
  .strict();

type Db = Kysely<Record<string, Record<string, unknown>>>;

/** `column in values`, split into lists `compileFilter` takes; `out` for "not in". An empty list keeps nothing (or, out, everything). */
export function amongFilter(column: string, values: readonly unknown[], out = false): RecordFilter | null {
  const kept = [...new Set(values.filter((value) => value !== null && value !== undefined))];
  if (kept.length === 0) return out ? null : { column, op: 'in', value: [] };
  const chunks: RecordFilter[] = [];
  for (let at = 0; at < kept.length; at += IN_CHUNK) chunks.push({ column, op: 'in', value: kept.slice(at, at + IN_CHUNK), ...(out ? { negate: true as const } : {}) });
  return chunks.length === 1 ? chunks[0]! : out ? { and: chunks } : { or: chunks };
}

const both = (filters: readonly (RecordFilter | null)[]): RecordFilter | null => {
  const kept = filters.filter((one): one is RecordFilter => one !== null);
  return kept.length === 0 ? null : kept.length === 1 ? kept[0]! : { and: kept };
};

/** How many rows a row may be held through: a report, its post, the post's course. */
export const VIA_STEPS_MOST = 2;

export async function holdingOf(spec: HoldsSpec, input: HoldsInput, steps = 0): Promise<HoldsAnswer> {
  if (input.customerKey === null || input.appKey === null) return { kind: 'none' };
  const db = input.db as unknown as Db;
  const now = new Date(input.now);
  const tableOf = (id: string): ResolvedTable | null => {
    try {
      return input.view.table(id);
    } catch {
      return null;
    }
  };

  // The claimed person's current memberships, by member table: plan keys and member-row keys. Read once.
  const memberships = new Map<string, Promise<{ id: string; plan: string; member: string | null }[]>>();
  // The memberships that gave something: their first access is a read that returns rows (plan 92 LA27).
  const gave = new Set<string>();
  const currentOf = (membersTable: string) => {
    let found = memberships.get(membersTable);
    if (found === undefined) {
      found = membershipsRepo(input.meta)
        .forCustomer({ connectionId: input.connectionId, appKey: input.appKey!, membersTable }, input.customerKey!)
        .then((held) => held.filter((one) => (one.mode === 'live' || input.rehearsing) && isCurrent(one, input.now)).map((one) => ({ id: one.id, plan: one.planKey, member: one.memberKey })));
      memberships.set(membersTable, found);
    }
    return found;
  };

  /** The member-row key a `member` condition read, and its membership's id. */
  const memberOf = new Map<string, string>();

  /** A condition as a filter on its table's rows. */
  const conditionFilter = async (table: ResolvedTable, condition: HoldsCondition): Promise<RecordFilter> => {
    if ('in' in condition) return { column: condition.column, op: 'in', value: [...condition.in] };
    if ('empty' in condition) return { column: condition.column, op: condition.empty ? 'is_null' : 'not_null' };
    if ('notAfter' in condition) return momentBound(table, condition.column, 'notAfter', condition.notAfter, input.timezone, now, condition.orEmpty === true);
    if ('notBefore' in condition) return momentBound(table, condition.column, 'notBefore', condition.notBefore, input.timezone, now, condition.orEmpty === true);
    const plans = condition.member.plans;
    const current = (await currentOf(condition.member.table)).filter((one) => plans === undefined || plans.includes(one.plan));
    // Counted as given only once a held row names it (below): a credit row of the membership, met.
    for (const one of current) memberOf.set(String(one.member), one.id);
    return amongFilter(condition.column, current.map((one) => one.member))!;
  };

  /** The values of `pick` on the rows of `tableId` that `filters` keep, at most `HELD_MOST` (null: the table is gone). */
  const valuesOf = async (tableId: string, filters: readonly (RecordFilter | null)[], pick: readonly string[], most = HELD_MOST): Promise<Record<string, unknown>[] | null> => {
    const table = tableOf(tableId);
    if (table === null) return null;
    const filter = both(filters);
    let query = db.selectFrom(tableId).select(pick.map((one, i) => sql.ref(one).as(`v${String(i)}`)) as never);
    if (filter !== null) query = query.where((eb) => compileFilter(eb as never, { view: input.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: input.dialect }, filter) as never);
    const rows = (await query.limit(most).execute()) as Record<string, unknown>[];
    return rows.map((row) => Object.fromEntries(pick.map((one, i) => [one, row[`v${String(i)}`]])));
  };
  const conditionsOf = async (tableId: string, where: readonly HoldsCondition[] | undefined) => {
    const table = tableOf(tableId);
    if (table === null) return null;
    return Promise.all((where ?? []).map((condition) => conditionFilter(table, condition)));
  };

  // ── `via`: held through the row it names, as the key's gated read of that table holds it ──
  if (spec.via !== undefined) {
    const target = input.target?.(spec.via.table, spec.via.ref) ?? null;
    const targetTable = tableOf(spec.via.table);
    // At most two steps, each narrowed to the rows of the step above it, so the answer is still one gate's.
    if (target === null || targetTable === null || steps >= VIA_STEPS_MOST) return { kind: 'none' };
    const answer = await holdingOf(target.holds, input, steps + 1);
    if (answer.kind === 'none') return answer;
    const key = targetTable.primaryKey[0];
    if (key === undefined || targetTable.primaryKey.length !== 1) return { kind: 'none' };
    const rows = await valuesOf(spec.via.table, [target.where, answer.kind === 'only' ? answer.filter : null], [key]);
    if (rows === null || rows.length === 0) return { kind: 'none' };
    return { kind: 'only', filter: amongFilter(spec.via.column, rows.map((row) => row[key]))! };
  }

  let full = false;
  const gives: RecordFilter[] = [];

  if (spec.membership !== undefined) {
    const held = (await currentOf(spec.membership.table)).filter((one) => spec.membership!.plans === undefined || spec.membership!.plans.includes(one.plan));
    const plans = held.map((one) => one.plan);
    for (const one of held) gave.add(one.id);
    if (plans.length > 0) {
      const cover = spec.membership.cover;
      if (cover === undefined) full = true;
      else {
        const rows = await valuesOf(cover.table, [amongFilter(cover.plan, plans)], [cover.column]);
        if (rows !== null && rows.length > 0) gives.push(amongFilter(cover.row, rows.map((row) => row[cover.column]))!);
      }
    }
  }

  for (const source of spec.rows ?? []) {
    if (full) break;
    const conditions = await conditionsOf(source.table, source.where);
    if (conditions === null) continue;
    const mine: RecordFilter = { column: source.by, op: 'eq', value: input.customerKey };
    const match = source.match;
    if (match === undefined) {
      const memberColumns = source.where.flatMap((condition) => ('member' in condition ? [condition.column] : []));
      const rows = (await valuesOf(source.table, [mine, ...conditions], [source.by, ...memberColumns], 1)) ?? [];
      if (rows.length > 0) full = true;
      for (const row of rows) for (const one of memberColumns) if (memberOf.has(String(row[one]))) gave.add(memberOf.get(String(row[one]))!);
      continue;
    }
    const memberColumns = source.where.flatMap((condition) => ('member' in condition ? [condition.column] : []));
    const pick = [...(source.after === undefined ? [match.column] : [match.column, source.after.from]), ...memberColumns.filter((one) => one !== match.column)];
    const held: Record<string, unknown>[] = (await valuesOf(source.table, [mine, ...conditions], pick)) ?? [];
    for (const row of held) for (const one of memberColumns) if (memberOf.has(String(row[one]))) gave.add(memberOf.get(String(row[one]))!);
    // Each held row carries its value through the link tables; a drip keeps the held row's moment beside it.
    let carried: { value: unknown; since: unknown }[] = held.map((row) => ({ value: row[match.column], since: source.after === undefined ? null : row[source.after.from] }));
    for (const hop of match.through ?? []) {
      if (carried.length === 0) break;
      const hopConditions = await conditionsOf(hop.table, hop.where);
      if (hopConditions === null) {
        carried = [];
        break;
      }
      const rows: Record<string, unknown>[] = (await valuesOf(hop.table, [amongFilter(hop.from, carried.map((one) => one.value)), ...hopConditions], [hop.from, hop.to])) ?? [];
      const next: { value: unknown; since: unknown }[] = [];
      for (const one of carried) for (const row of rows) if (String(row[hop.from]) === String(one.value)) next.push({ value: row[hop.to], since: one.since });
      carried = next;
    }
    if (carried.length === 0) continue;
    if (source.after === undefined) {
      gives.push(amongFilter(match.row, carried.map((one) => one.value))!);
      continue;
    }
    // Drip: by whole days since each held row's moment — the furthest one for a value held twice.
    const days = new Map<string, { value: unknown; days: number }>();
    for (const one of carried) {
      const since = one.since instanceof Date ? one.since.getTime() : typeof one.since === 'string' || typeof one.since === 'number' ? new Date(one.since).getTime() : Number.NaN;
      // A held row with no moment opens nothing by days: only the rows that need none.
      const passed = Number.isNaN(since) ? -1 : Math.floor((input.now - since) / 86_400_000);
      const at = String(one.value);
      const was = days.get(at);
      if (was === undefined || was.days < passed) days.set(at, { value: one.value, days: passed });
    }
    const byDays = new Map<number, unknown[]>();
    for (const { value, days: passed } of days.values()) byDays.set(passed, [...(byDays.get(passed) ?? []), value]);
    for (const [passed, values] of byDays) {
      const open: RecordFilter = passed < 0 ? { column: source.after.days, op: 'is_null' } : { or: [{ column: source.after.days, op: 'is_null' }, { column: source.after.days, op: 'lte', value: passed }] };
      gives.push({ and: [amongFilter(match.row, values)!, open] });
    }
  }

  if (!full && gives.length === 0) return { kind: 'none' };

  // ── `requires`: shut what needs something not done ──
  const shut: RecordFilter[] = [];
  for (const requirement of spec.requires ?? []) {
    const doneConditions = await conditionsOf(requirement.done.table, requirement.done.where);
    if (doneConditions === null) return { kind: 'none' };
    const done = (await valuesOf(requirement.done.table, [{ column: requirement.done.by, op: 'eq', value: input.customerKey }, ...doneConditions], [requirement.done.column])) ?? [];
    const needing = await valuesOf(requirement.table, [amongFilter(requirement.needs, done.map((row) => row[requirement.done.column]), true)], [requirement.column], HELD_MOST + 1);
    // A list of what is shut that does not fit shuts all: never open by running out of room.
    if (needing === null || needing.length > HELD_MOST) return { kind: 'none' };
    const out = amongFilter(requirement.row, needing.map((row) => row[requirement.column]), true);
    if (out !== null) shut.push(out);
  }

  const opened: RecordFilter | null = full ? null : gives.length === 1 ? gives[0]! : { or: gives };
  const filter = both([opened, ...shut]);
  const through = gave.size === 0 ? {} : { memberships: [...gave] };
  return filter === null ? { kind: 'full', ...through } : { kind: 'only', filter, ...through };
}

/**
 * A gated read that returned rows: the first access of each membership that opened it, stamped once (plan 92
 * LA27). A plan that sells recorded content ends the right of withdrawal there when its member asked to start at
 * once. Never thrown: a read is answered whether or not the stamp was written.
 */
export async function firstAccessOf(meta: MetaDb, answer: HoldsAnswer | null, rows: number, now: number): Promise<void> {
  if (answer === null || answer.kind === 'none' || rows === 0 || answer.memberships === undefined || answer.memberships.length === 0) return;
  await membershipsRepo(meta).markFirstAccess(answer.memberships, now).catch(() => undefined);
}

/** The columns of the gated row the answer reads: a change through `changes` never writes one. */
export function gatedColumns(spec: HoldsSpec): string[] {
  const out = new Set<string>();
  if (spec.via !== undefined) out.add(spec.via.column);
  if (spec.membership?.cover !== undefined) out.add(spec.membership.cover.row);
  for (const source of spec.rows ?? []) {
    if (source.match !== undefined) out.add(source.match.row);
    if (source.after !== undefined) out.add(source.after.days);
  }
  for (const requirement of spec.requires ?? []) out.add(requirement.row);
  return [...out];
}

/**
 * Whether a row about to be made is one the person holds: the answer's
 * filter, read against the values the create sends (a column it does not
 * send is empty). Only what the gate writes is read: `in` (and "not in"),
 * empty, filled and a number at most; anything else keeps the row out.
 */
export function holdingRow(answer: HoldsAnswer, values: Readonly<Record<string, unknown>>): boolean {
  if (answer.kind === 'full') return true;
  if (answer.kind === 'none') return false;
  return keeps(answer.filter, values);
}

/**
 * Whether the answer itself says which rows a column may name, whichever way the row was let in. A gate that opens to
 * somebody in full says nothing of a column, and one that only shuts some rows (`requires`) says nothing of the rest.
 */
export function holdingNames(answer: HoldsAnswer | null, column: string): boolean {
  return answer?.kind === 'only' && names(answer.filter, column);
}

function names(filter: RecordFilter, column: string): boolean {
  if ('and' in filter) return filter.and.some((one) => names(one, column));
  if ('or' in filter) return filter.or.length > 0 && filter.or.every((one) => names(one, column));
  return filter.column === column && filter.op === 'in' && filter.negate !== true;
}

function keeps(filter: RecordFilter, values: Readonly<Record<string, unknown>>): boolean {
  if ('and' in filter) return filter.and.every((one) => keeps(one, values));
  if ('or' in filter) return filter.or.some((one) => keeps(one, values));
  const value = values[filter.column];
  const empty = value === null || value === undefined;
  switch (filter.op) {
    case 'in': {
      const among = !empty && (filter.value as readonly unknown[]).some((one) => String(one) === String(value));
      return filter.negate === true ? !among : among;
    }
    case 'eq':
      return !empty && String(filter.value) === String(value);
    case 'is_null':
      return empty;
    case 'not_null':
      return !empty;
    case 'lte':
      return !empty && Number(value) <= Number(filter.value);
    default:
      return false;
  }
}
