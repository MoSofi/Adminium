// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONLY FILE WITH STATEMENTS ON THE KEPT LEAVE TABLES. Each is written on
 * the caller's transaction, under the person's lock, with every value bound the
 * engine's way, so a differently spelled day can never slip past a unique key.
 */
import { leaveCore as core, type LeaveKeptKey } from '@adminium/manifest';
import { sql } from 'kysely';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { Dialect } from '@adminium/engine';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { dayOf, instantOf } from '../crud/states.js';
import { bindWriteValue, booleanOf } from '../crud/write-values.js';
import { ConflictError } from '../errors.js';
import { personLock } from './locks.js';
import type { LeaveDb } from './types.js';

const BATCH = 200;

export interface DayRow {
  id: string;
  requestId: string | null;
  employeeId: string;
  typeId: string;
  day: string;
  part: 'am' | 'pm';
  units: number;
  live: boolean;
  state: string;
  returnedAt: unknown;
  kind: string;
}

export interface LotRow {
  id: string;
  typeId: string;
  balanceId: string | null;
  tier: string | null;
  sourceYear: number;
  from: string;
  date: string | null;
  state: 'open' | 'held' | 'sealed';
  amount: number;
  earn: unknown;
  postKey: string;
}

export interface EntryRow {
  lotId: string;
  kind: string;
  inUnits: number;
  outUnits: number;
  postKey: string;
}

export interface ChargeRow {
  id: string;
  dayId: string;
  lotId: string;
  units: number;
}

const whole = (value: unknown): number => Number(value ?? 0);
const text = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));
const parsed = (value: unknown): unknown => {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
};

/** The events a change of approved leave is asked with: to other days, to give it up, or to come back early. */
export const CHANGE_ASKED_KINDS = ['change-asked', 'cancel-asked', 'back-early-asked'] as const;

/**
 * What `decidersOf` reads of a request beside its row, by request id: who signed
 * its first step (the map itself), and when its newest change was asked, the
 * instant a change's wait counts from.
 */
export interface DeciderMarks extends ReadonlyMap<string, string> {
  readonly changeAsked: ReadonlyMap<string, number>;
}

/** No signer and no change: what a request reads as before any event of either. */
export const noMarks = (): DeciderMarks => Object.assign(new Map<string, string>(), { changeAsked: new Map<string, number>() });

export interface KeptRows {
  table(key: LeaveKeptKey): ResolvedTable;
  insert(key: LeaveKeptKey, values: Row): Promise<Row>;
  update(key: LeaveKeptKey, id: string, values: Row): Promise<void>;
  remove(key: LeaveKeptKey, ids: readonly string[]): Promise<void>;
  byPostKey(key: LeaveKeptKey, postKey: string): Promise<Row | null>;
  byId(key: LeaveKeptKey, id: string): Promise<Row | null>;
  days(employeeId: string): Promise<DayRow[]>;
  liveBetween(from: string, to: string): Promise<{ employeeId: string; typeId: string; day: string; part: string; state: string; requestId: string | null; units: number; kind: string }[]>;
  lots(employeeId: string, typeId: string): Promise<LotRow[]>;
  entries(lotIds: readonly string[]): Promise<EntryRow[]>;
  charges(dayIds: readonly string[]): Promise<ChargeRow[]>;
  balance(employeeId: string, typeId: string, year: number): Promise<Row | null>;
  covers(on: string): Promise<{ forUserId: string; coverUserId: string; from: string; to: string }[]>;
  /** Every cover that runs on any day of a window. */
  coversBetween(from: string, to: string): Promise<{ id: string; forUserId: string; coverUserId: string; from: string; to: string }[]>;
  /** The request row's columns a verb decides, beside its own UPDATE and in its transaction. */
  updateRequest(table: ResolvedTable, id: string, values: Row): Promise<void>;
  /** A sickness's own record (`sick_records`, HR's alone): made once per request, and what it is given is added to it. */
  saveSickRecord(requestId: string, employeeId: string, values: { certificate_on?: string; follow_up_on?: string; note?: string }): Promise<Row>;
  sickRecord(requestId: string): Promise<Row | null>;
  /** Who signed a first step, by request (the newest signature of each), and when each request's newest change was asked. */
  deciderMarks(requestIds: readonly string[]): Promise<DeciderMarks>;
  /** Who approved each request as it stands, and as whom: the newest approval or approved change of each. */
  approvers(requestIds: readonly string[]): Promise<Map<string, { userId: string; asRole: string | null }>>;
  /** The request a retry key already made, if any. */
  requestByKey(table: ResolvedTable, key: string): Promise<Row | null>;
  /** The next open requests after a place in the queue: those never stamped first, then by when they were asked. */
  openRequests(of: ResolvedTable, after: QueuePlace, limit: number): Promise<Row[]>;
  /** A person's notices about a year of a type, oldest generation first. */
  expiryOf(employeeId: string, typeId: string, year: number): Promise<Row[]>;
  /** A run's lines after a place, in order. */
  runLines(runId: string, after: string | null, limit: number): Promise<Row[]>;
  runLinesAll(runId: string): Promise<Row[]>;
  /** How each line of a run ended. */
  runOutcomes(runId: string): Promise<string[]>;
  /** A later run still applied for this person and type: an earlier one cannot be undone under it. */
  laterLine(employeeId: string, typeId: string | null, runId: string): Promise<string | null>;
  /** A person's run lines that stand applied, oldest first. */
  doneLinesOf(employeeId: string): Promise<Row[]>;
  /** One person's requests still waiting on somebody. */
  openRequestsOf(of: ResolvedTable, employeeId: string): Promise<Row[]>;
  /** A request brought over whole, as an opening run writes it; and taken away again by its undo. */
  insertRequest(of: ResolvedTable, values: Row): Promise<Row>;
  removeRequests(of: ResolvedTable, ids: readonly string[]): Promise<void>;
  /** One person's requests in these states, oldest first. */
  requestsIn(of: ResolvedTable, employeeId: string, states: readonly string[]): Promise<Row[]>;
  /** The day a person left, on their row of the company: the date records kept after somebody leaves count from. */
  setLeftOn(employeeId: string, day: string | null): Promise<void>;
  /** Some requests, whole, by id. */
  requestRows(of: ResolvedTable, ids: readonly string[]): Promise<Row[]>;
  /** What the person wrote on a request, first written first. */
  noteOf(requestId: string): Promise<string | null>;
  /** A request's events, oldest first. */
  eventsOf(requestId: string): Promise<Row[]>;
  /** Who was told of one kind of event on a request, and why, in the order they were told. */
  noticesOf(requestId: string, kind: string): Promise<{ personId: string; reason: string }[]>;
  /** The states of some requests, by id. */
  requestStates(table: ResolvedTable, ids: readonly string[]): Promise<Map<string, string>>;
}

/** A place in the queue. No `at` is a row never stamped with when it was asked: those read first. */
export interface QueuePlace {
  at: string | null;
  id: string | null;
}

export function keptRows(db: LeaveDb, view: SnapshotView, rule: TableLeaveRule, dialect: Dialect): KeptRows {
  const table = (key: LeaveKeptKey): ResolvedTable => view.table(rule.tables[key]);
  const bound = (of: ResolvedTable, values: Row): Row => {
    const out: Row = {};
    for (const [name, value] of Object.entries(values)) {
      const column = of.columns.get(name);
      if (column === undefined) continue;
      let next: unknown = value === undefined ? null : value;
      // SQLite keeps JSON in a TEXT column, so an object is written as its text whatever the column reads as.
      if (next !== null && typeof next === 'object' && !(next instanceof Date)) next = JSON.stringify(next);
      else if (typeof next === 'boolean' && dialect === 'sqlite') next = next ? 1 : 0;
      // SQLite would keep a number sent to a text column as `1.0`.
      else if (typeof next === 'number' && column.textish) next = String(next);
      else if (next !== null) next = bindWriteValue(column, next, dialect);
      out[name] = next;
    }
    return out;
  };
  const eq = <Q extends { where: (...args: never[]) => Q }>(query: Q, column: string, value: unknown): Q => (query.where as (lhs: unknown, op: string, rhs: unknown) => Q)(db.dynamic.ref(column), '=', value);

  const dayRow = (row: Row): DayRow => ({
    id: String(row['id']),
    requestId: text(row['request_id']),
    employeeId: String(row['employee_id']),
    typeId: String(row['leave_type_id']),
    day: dayOf(row['day']) ?? '',
    part: row['part'] === 'pm' ? 'pm' : 'am',
    units: whole(row['units']),
    live: booleanOf(row['live']) === true,
    state: String(row['state'] ?? ''),
    returnedAt: row['returned_at'] ?? null,
    kind: String(row['kind'] ?? 'leave'),
  });

  return {
    table,
    async insert(key, values) {
      const of = table(key);
      const written = bound(of, values);
      if (dialect !== 'mysql') return (await db.insertInto(of.id as never).values(written as never).returningAll().executeTakeFirstOrThrow()) as Row;
      const result = await db.insertInto(of.id as never).values(written as never).executeTakeFirstOrThrow();
      const id = written['id'] ?? (result.insertId === undefined ? undefined : Number(result.insertId));
      return { ...written, id };
    },
    async update(key, id, values) {
      const of = table(key);
      await eq(db.updateTable(of.id as never).set(bound(of, values) as never), 'id', id).execute();
    },
    async remove(key, ids) {
      const of = table(key);
      for (let at = 0; at < ids.length; at += BATCH) await db.deleteFrom(of.id as never).where(db.dynamic.ref('id'), 'in', ids.slice(at, at + BATCH) as never).execute();
    },
    async byPostKey(key, postKey) {
      const found = await eq(db.selectFrom(table(key).id as never).selectAll(), 'post_key', postKey).limit(1).executeTakeFirst();
      return (found as Row | undefined) ?? null;
    },
    async byId(key, id) {
      const of = table(key);
      const column = of.columns.get('id');
      // A key that is no number names no row of a whole-number table: Postgres would refuse the comparison.
      if (column !== undefined && ['integer', 'bigint'].includes(column.logicalType) && !/^\d{1,18}$/.test(id)) return null;
      const found = await eq(db.selectFrom(of.id as never).selectAll(), 'id', id).limit(1).executeTakeFirst();
      return (found as Row | undefined) ?? null;
    },
    async days(employeeId) {
      return ((await eq(db.selectFrom(table('leaveDays').id as never).selectAll(), 'employee_id', employeeId).execute()) as Row[]).map(dayRow);
    },
    async liveBetween(from, to) {
      const of = table('leaveDays');
      const rows = (await db
        .selectFrom(of.id as never)
        .select(['employee_id', 'leave_type_id', 'day', 'part', 'state', 'request_id', 'live', 'units', 'kind'] as never)
        .where(db.dynamic.ref('day'), '>=', bindWriteValue(of.columns.get('day')!, from, dialect) as never)
        .where(db.dynamic.ref('day'), '<=', bindWriteValue(of.columns.get('day')!, to, dialect) as never)
        .execute()) as Row[];
      return rows.filter((row) => booleanOf(row['live']) === true).map((row) => ({ employeeId: String(row['employee_id']), typeId: String(row['leave_type_id']), day: dayOf(row['day']) ?? '', part: String(row['part']), state: String(row['state'] ?? ''), requestId: text(row['request_id']), units: whole(row['units']), kind: String(row['kind'] ?? '') }));
    },
    async lots(employeeId, typeId) {
      const rows = (await eq(eq(db.selectFrom(table('lots').id as never).selectAll(), 'employee_id', employeeId), 'leave_type_id', typeId).execute()) as Row[];
      return rows.map((row) => ({
        id: String(row['id']),
        typeId: String(row['leave_type_id']),
        balanceId: text(row['balance_id']),
        tier: text(row['tier']),
        sourceYear: whole(row['source_year']),
        from: dayOf(row['usable_from']) ?? '',
        date: dayOf(row['expires_on']),
        state: row['state'] === 'held' || row['state'] === 'sealed' ? row['state'] : 'open',
        amount: whole(row['amount']),
        earn: parsed(row['earn']),
        postKey: String(row['post_key'] ?? ''),
      }));
    },
    async entries(lotIds) {
      const out: EntryRow[] = [];
      for (let at = 0; at < lotIds.length; at += BATCH) {
        const rows = (await db.selectFrom(table('entries').id as never).selectAll().where(db.dynamic.ref('lot_id'), 'in', lotIds.slice(at, at + BATCH) as never).execute()) as Row[];
        out.push(...rows.map((row) => ({ lotId: String(row['lot_id']), kind: String(row['kind'] ?? ''), inUnits: whole(row['in_units']), outUnits: whole(row['out_units']), postKey: String(row['post_key'] ?? '') })));
      }
      return out;
    },
    async charges(dayIds) {
      const out: ChargeRow[] = [];
      for (let at = 0; at < dayIds.length; at += BATCH) {
        const rows = (await db.selectFrom(table('charges').id as never).selectAll().where(db.dynamic.ref('day_id'), 'in', dayIds.slice(at, at + BATCH) as never).execute()) as Row[];
        out.push(...rows.map((row) => ({ id: String(row['id']), dayId: String(row['day_id']), lotId: String(row['lot_id']), units: whole(row['units']) })));
      }
      return out;
    },
    async balance(employeeId, typeId, year) {
      const found = await eq(eq(eq(db.selectFrom(table('balances').id as never).selectAll(), 'employee_id', employeeId), 'leave_type_id', typeId), 'year', year).limit(1).executeTakeFirst();
      return (found as Row | undefined) ?? null;
    },
    async updateRequest(of, id, values) {
      await eq(db.updateTable(of.id as never).set(bound(of, values) as never), 'id', id).execute();
    },
    async sickRecord(requestId) {
      const found = await eq(db.selectFrom(rule.tables.sick as never).selectAll(), 'request_id', requestId).limit(1).executeTakeFirst();
      return (found as Row | undefined) ?? null;
    },
    async saveSickRecord(requestId, employeeId, values) {
      const of = view.table(rule.tables.sick);
      const held = (await eq(db.selectFrom(of.id as never).selectAll(), 'request_id', requestId).limit(1).executeTakeFirst()) as Row | undefined;
      // A note is added to, within what the column holds: an earlier one is never lost to a later one.
      const room = of.table?.columns.find((column) => column.name === 'note')?.maxLength ?? 500;
      const said = values.note?.trim();
      const was = typeof held?.['note'] === 'string' ? held['note'] : '';
      const note = said === undefined || said === '' ? undefined : (was === '' ? said : `${was}\n${said}`).slice(0, room);
      const next: Row = { ...(values.certificate_on === undefined ? {} : { certificate_on: values.certificate_on }), ...(values.follow_up_on === undefined ? {} : { follow_up_on: values.follow_up_on }), ...(note === undefined ? {} : { note }) };
      if (held === undefined) {
        const written = bound(of, { request_id: requestId, employee_id: employeeId, ...next });
        if (dialect !== 'mysql') return (await db.insertInto(of.id as never).values(written as never).returningAll().executeTakeFirstOrThrow()) as Row;
        await db.insertInto(of.id as never).values(written as never).executeTakeFirstOrThrow();
        return written;
      }
      if (Object.keys(next).length > 0) await eq(db.updateTable(of.id as never).set(bound(of, next) as never), 'id', held['id']).execute();
      return { ...held, ...next };
    },
    async deciderMarks(requestIds) {
      const [signers, changeAsked] = [new Map<string, string>(), new Map<string, number>()];
      for (let at = 0; at < requestIds.length; at += BATCH) {
        const rows = (await db
          .selectFrom(table('events').id as never)
          .select(['id', 'request_id', 'kind', 'by_user_id', 'at'] as never)
          .where(db.dynamic.ref('kind'), 'in', ['step-approved', ...CHANGE_ASKED_KINDS] as never)
          .where(db.dynamic.ref('request_id'), 'in', requestIds.slice(at, at + BATCH) as never)
          .orderBy('id' as never)
          .execute()) as Row[];
        for (const row of rows) {
          const id = String(row['request_id']);
          if (row['kind'] !== 'step-approved') {
            const asked = instantOf(row['at']);
            if (asked !== null) changeAsked.set(id, asked);
          } else if (row['by_user_id'] !== null) signers.set(id, String(row['by_user_id']));
        }
      }
      return Object.assign(signers, { changeAsked });
    },
    async approvers(requestIds) {
      const out = new Map<string, { userId: string; asRole: string | null }>();
      for (let at = 0; at < requestIds.length; at += BATCH) {
        const rows = (await db
          .selectFrom(table('events').id as never)
          .select(['id', 'request_id', 'by_user_id', 'as_role'] as never)
          .where(db.dynamic.ref('kind'), 'in', ['approved', 'change-approved'] as never)
          .where(db.dynamic.ref('request_id'), 'in', requestIds.slice(at, at + BATCH) as never)
          .orderBy('id' as never)
          .execute()) as Row[];
        for (const row of rows) if (row['by_user_id'] !== null) out.set(String(row['request_id']), { userId: String(row['by_user_id']), asRole: text(row['as_role']) });
      }
      return out;
    },
    async openRequests(of, after, limit) {
      const [atRef, idRef] = [sql.ref('asked_at'), sql.ref('id')];
      const idValue = (value: string): unknown => (of.columns.get('id')?.textish === true || !/^\d+$/.test(value) ? value : Number(value));
      const open = () => db.selectFrom(of.id as never).selectAll().where(sql<boolean>`(${sql.ref('status')} = 'pending' OR ${sql.ref('proposal_first_day')} IS NOT NULL)` as never);
      const out: Row[] = [];
      if (after.at === null) {
        let undated = open().where(sql<boolean>`${atRef} IS NULL` as never);
        if (after.id !== null) undated = undated.where(sql<boolean>`${idRef} > ${idValue(after.id)}` as never);
        out.push(...((await undated.orderBy('id' as never).limit(limit).execute()) as Row[]));
        if (out.length >= limit) return out;
      }
      let dated = open().where(sql<boolean>`${atRef} IS NOT NULL` as never);
      if (after.at !== null) {
        const at = bindWriteValue(of.columns.get('asked_at')!, after.at, dialect);
        dated = dated.where(sql<boolean>`(${atRef} > ${at} OR (${atRef} = ${at} AND ${idRef} > ${idValue(after.id ?? '0')}))` as never);
      }
      out.push(...((await dated.orderBy('asked_at' as never).orderBy('id' as never).limit(limit - out.length).execute()) as Row[]));
      return out;
    },
    async expiryOf(employeeId, typeId, year) {
      const rows = (await eq(eq(eq(db.selectFrom(table('expiry').id as never).selectAll(), 'employee_id', employeeId), 'leave_type_id', typeId), 'source_year', year).execute()) as Row[];
      return rows.sort((a, b) => Number(a['generation'] ?? 0) - Number(b['generation'] ?? 0) || core.compareIds(String(a['id']), String(b['id'])));
    },
    async runLines(runId, after, limit) {
      const of = table('runLines');
      let query = eq(db.selectFrom(of.id as never).selectAll(), 'run_id', runId);
      if (after !== null) query = query.where(sql<boolean>`${sql.ref('id')} > ${of.columns.get('id')?.textish === true || !/^\d+$/.test(after) ? after : Number(after)}` as never);
      return (await query.orderBy('id' as never).limit(limit).execute()) as Row[];
    },
    async runLinesAll(runId) {
      return (await eq(db.selectFrom(table('runLines').id as never).selectAll(), 'run_id', runId).orderBy('id' as never).execute()) as Row[];
    },
    async runOutcomes(runId) {
      return ((await eq(db.selectFrom(table('runLines').id as never).select(['outcome'] as never), 'run_id', runId).execute()) as Row[]).map((row) => String(row['outcome']));
    },
    async laterLine(employeeId, typeId, runId) {
      const rows = (await eq(eq(db.selectFrom(table('runLines').id as never).select(['run_id', 'leave_type_id'] as never), 'employee_id', employeeId), 'outcome', 'done').execute()) as Row[];
      const later = rows.filter((row) => core.compareIds(String(row['run_id']), runId) > 0 && (typeId === null || row['leave_type_id'] === null || String(row['leave_type_id']) === typeId));
      return later.length === 0 ? null : String(later.sort((a, b) => core.compareIds(String(b['run_id']), String(a['run_id'])))[0]!['run_id']);
    },
    async doneLinesOf(employeeId) {
      return (await eq(eq(db.selectFrom(table('runLines').id as never).selectAll(), 'employee_id', employeeId), 'outcome', 'done').orderBy('id' as never).execute()) as Row[];
    },
    async openRequestsOf(of, employeeId) {
      return (await eq(db.selectFrom(of.id as never).selectAll().where(sql<boolean>`(${sql.ref('status')} = 'pending' OR ${sql.ref('proposal_first_day')} IS NOT NULL)` as never), 'employee_id', employeeId).orderBy('id' as never).execute()) as Row[];
    },
    async insertRequest(of, values) {
      const written = bound(of, values);
      if (dialect !== 'mysql') return (await db.insertInto(of.id as never).values(written as never).returningAll().executeTakeFirstOrThrow()) as Row;
      const result = await db.insertInto(of.id as never).values(written as never).executeTakeFirstOrThrow();
      return { ...written, id: written['id'] ?? (result.insertId === undefined ? undefined : Number(result.insertId)) };
    },
    async removeRequests(of, ids) {
      for (let at = 0; at < ids.length; at += BATCH) await db.deleteFrom(of.id as never).where(db.dynamic.ref('id'), 'in', ids.slice(at, at + BATCH) as never).execute();
    },
    async requestsIn(of, employeeId, states) {
      if (states.length === 0) return [];
      return (await eq(db.selectFrom(of.id as never).selectAll().where(db.dynamic.ref('status'), 'in', [...states] as never), 'employee_id', employeeId).orderBy('id' as never).execute()) as Row[];
    },
    async setLeftOn(employeeId, day) {
      const of = view.table(rule.tables.people);
      const column = of.columns.get('left_on');
      if (column === undefined) return;
      const key = of.primaryKey[0]!;
      const whole = ['integer', 'bigint'].includes(of.columns.get(key)?.logicalType ?? '');
      await eq(db.updateTable(of.id as never).set({ left_on: day === null ? null : bindWriteValue(column, day, dialect) } as never), key, whole ? Number(employeeId) : employeeId).execute();
    },
    async requestRows(of, ids) {
      const out: Row[] = [];
      for (let at = 0; at < ids.length; at += BATCH) out.push(...((await db.selectFrom(of.id as never).selectAll().where(db.dynamic.ref('id'), 'in', ids.slice(at, at + BATCH) as never).execute()) as Row[]));
      return out;
    },
    async noteOf(requestId) {
      const found = (await eq(db.selectFrom(rule.tables.notes as never).select(['body'] as never), 'request_id', requestId).orderBy('id' as never).limit(1).executeTakeFirst()) as Row | undefined;
      return typeof found?.['body'] === 'string' && found['body'] !== '' ? found['body'] : null;
    },
    async eventsOf(requestId) {
      return (await eq(db.selectFrom(table('events').id as never).selectAll(), 'request_id', requestId).orderBy('id' as never).execute()) as Row[];
    },
    async noticesOf(requestId, kind) {
      const rows = (await eq(eq(db.selectFrom(table('notices').id as never).select(['employee_id', 'reason'] as never), 'request_id', requestId), 'kind', kind).orderBy('id' as never).execute()) as Row[];
      return rows.map((row) => ({ personId: String(row['employee_id']), reason: String(row['reason']) }));
    },
    async requestByKey(of, key) {
      const found = await eq(db.selectFrom(of.id as never).selectAll(), 'client_key', key).limit(1).executeTakeFirst();
      return (found as Row | undefined) ?? null;
    },
    async requestStates(of, ids) {
      const out = new Map<string, string>();
      for (let at = 0; at < ids.length; at += BATCH) {
        const rows = (await db.selectFrom(of.id as never).select(['id', 'status'] as never).where(db.dynamic.ref('id'), 'in', ids.slice(at, at + BATCH) as never).execute()) as Row[];
        for (const row of rows) out.set(String(row['id']), String(row['status']));
      }
      return out;
    },
    async coversBetween(from, to) {
      const of = table('covers');
      const rows = (await db.selectFrom(of.id as never).selectAll().where(db.dynamic.ref('from_day'), '<=', bindWriteValue(of.columns.get('from_day')!, to, dialect) as never).where(db.dynamic.ref('to_day'), '>=', bindWriteValue(of.columns.get('to_day')!, from, dialect) as never).execute()) as Row[];
      return rows.map((row) => ({ id: String(row['id']), forUserId: String(row['for_user_id']), coverUserId: String(row['cover_user_id']), from: dayOf(row['from_day']) ?? '', to: dayOf(row['to_day']) ?? '' }));
    },
    async covers(on) {
      const of = table('covers');
      const day = bindWriteValue(of.columns.get('from_day')!, on, dialect);
      const rows = (await db.selectFrom(of.id as never).selectAll().where(db.dynamic.ref('from_day'), '<=', day as never).where(db.dynamic.ref('to_day'), '>=', day as never).execute()) as Row[];
      return rows.map((row) => ({ forUserId: String(row['for_user_id']), coverUserId: String(row['cover_user_id']), from: dayOf(row['from_day']) ?? '', to: dayOf(row['to_day']) ?? '' }));
    },
  };
}

/** The kept tables that name their person by `employee_id`; a day's charges and a request's events are found through their parent. */
const BY_EMPLOYEE: readonly LeaveKeptKey[] = ['leaveDays', 'lots', 'entries', 'balances', 'notices', 'expiry'];

/**
 * A person linked to an account after their rows exist: a manifest `copy`
 * follows one level, so their kept rows still name nobody. Fills every one, in
 * one transaction under the person's lock. Safe to repeat. A row that already
 * names somebody else refuses the whole of it, and nothing changes.
 *
 * Takes a named lock, so it is not called inside an open transaction.
 */
export async function relinkPersonRows(
  deps: { data: (connectionId: string) => Promise<{ db: unknown; dialect: Dialect }>; viewFor: (connectionId: string) => Promise<SnapshotView | null> },
  connectionId: string,
  employeeId: string,
  userId: string,
): Promise<{ rows: number }> {
  const view = await deps.viewFor(connectionId);
  if (view === null) return { rows: 0 };
  const handle = await deps.data(connectionId);
  const target = { db: handle.db as LeaveDb, dialect: handle.dialect };
  let rows = 0;
  for (const request of view.model.tables.filter((table) => table.leave !== undefined)) {
    const rule = request.leave!;
    rows += await withNamedLocks(target, [personLock(connectionId, employeeId)], async (db: LeaveDb) => {
      const person = (await db.selectFrom(rule.tables.people as never).select(['user_id'] as never).where(db.dynamic.ref('id'), '=', employeeId as never).executeTakeFirst()) as Row | undefined;
      if (person === undefined) return 0;
      const refuse = (table: string) => new ConflictError('These leave rows already belong to somebody else.', 'CONFLICT', { reason: 'linked-to-another', table });
      if (String(person['user_id'] ?? '') !== userId) throw refuse(rule.tables.people);

      const idsOf = async (table: string): Promise<string[]> => ((await db.selectFrom(table as never).select(['id'] as never).where(db.dynamic.ref('employee_id'), '=', employeeId as never).execute()) as Row[]).map((row) => String(row['id']));
      // Each table, with the rows of it that are this person's.
      const scopes: { table: string; column: string; values: readonly string[] }[] = [
        { table: request.id, column: 'employee_id', values: [employeeId] },
        ...BY_EMPLOYEE.map((key) => ({ table: rule.tables[key], column: 'employee_id', values: [employeeId] })),
        { table: rule.tables.charges, column: 'day_id', values: await idsOf(rule.tables.leaveDays) },
        { table: rule.tables.events, column: 'request_id', values: await idsOf(request.id) },
      ];
      const batches = scopes.flatMap((scope) => {
        const out: { table: string; column: string; values: string[] }[] = [];
        for (let at = 0; at < scope.values.length; at += BATCH) out.push({ table: scope.table, column: scope.column, values: scope.values.slice(at, at + BATCH) });
        return out;
      });
      // Judged whole first: a refusal changes nothing.
      for (const batch of batches) {
        const other = await db
          .selectFrom(batch.table as never)
          .select(['person_user_id'] as never)
          .where(db.dynamic.ref(batch.column), 'in', batch.values as never)
          .where(db.dynamic.ref('person_user_id'), 'is not', null as never)
          .where(db.dynamic.ref('person_user_id'), '!=', userId as never)
          .limit(1)
          .executeTakeFirst();
        if (other !== undefined) throw refuse(batch.table);
      }
      let filled = 0;
      for (const batch of batches) {
        const result = await db
          .updateTable(batch.table as never)
          .set({ person_user_id: userId } as never)
          .where(db.dynamic.ref(batch.column), 'in', batch.values as never)
          .where(db.dynamic.ref('person_user_id'), 'is', null as never)
          .executeTakeFirst();
        filled += Number(result.numUpdatedRows ?? 0n);
      }
      return filled;
    });
  }
  return { rows };
}
