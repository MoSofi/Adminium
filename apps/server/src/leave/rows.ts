// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE ONLY FILE WITH STATEMENTS ON THE KEPT LEAVE TABLES. Each is written on
 * the caller's transaction, under the person's lock, with every value bound the
 * engine's way, so a differently spelled day can never slip past a unique key.
 */
import type { LeaveKeptKey } from '@adminium/manifest';

import type { TableLeaveRule } from '../connections/effective-schema.js';
import type { Dialect } from '@adminium/engine';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { dayOf } from '../crud/states.js';
import { bindWriteValue, booleanOf } from '../crud/write-values.js';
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

export interface KeptRows {
  table(key: LeaveKeptKey): ResolvedTable;
  insert(key: LeaveKeptKey, values: Row): Promise<Row>;
  update(key: LeaveKeptKey, id: string, values: Row): Promise<void>;
  remove(key: LeaveKeptKey, ids: readonly string[]): Promise<void>;
  byPostKey(key: LeaveKeptKey, postKey: string): Promise<Row | null>;
  days(employeeId: string): Promise<DayRow[]>;
  liveBetween(from: string, to: string): Promise<{ employeeId: string; typeId: string; day: string; part: string; state: string; requestId: string | null }[]>;
  lots(employeeId: string, typeId: string): Promise<LotRow[]>;
  entries(lotIds: readonly string[]): Promise<EntryRow[]>;
  charges(dayIds: readonly string[]): Promise<ChargeRow[]>;
  balance(employeeId: string, typeId: string, year: number): Promise<Row | null>;
  covers(on: string): Promise<{ forUserId: string; coverUserId: string; from: string; to: string }[]>;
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
    async days(employeeId) {
      return ((await eq(db.selectFrom(table('leaveDays').id as never).selectAll(), 'employee_id', employeeId).execute()) as Row[]).map(dayRow);
    },
    async liveBetween(from, to) {
      const of = table('leaveDays');
      const rows = (await db
        .selectFrom(of.id as never)
        .select(['employee_id', 'leave_type_id', 'day', 'part', 'state', 'request_id', 'live'] as never)
        .where(db.dynamic.ref('day'), '>=', bindWriteValue(of.columns.get('day')!, from, dialect) as never)
        .where(db.dynamic.ref('day'), '<=', bindWriteValue(of.columns.get('day')!, to, dialect) as never)
        .execute()) as Row[];
      return rows.filter((row) => booleanOf(row['live']) === true).map((row) => ({ employeeId: String(row['employee_id']), typeId: String(row['leave_type_id']), day: dayOf(row['day']) ?? '', part: String(row['part']), state: String(row['state'] ?? ''), requestId: text(row['request_id']) }));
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
    async covers(on) {
      const of = table('covers');
      const day = bindWriteValue(of.columns.get('from_day')!, on, dialect);
      const rows = (await db.selectFrom(of.id as never).selectAll().where(db.dynamic.ref('from_day'), '<=', day as never).where(db.dynamic.ref('to_day'), '>=', day as never).execute()) as Row[];
      return rows.map((row) => ({ forUserId: String(row['for_user_id']), coverUserId: String(row['cover_user_id']), from: dayOf(row['from_day']) ?? '', to: dayOf(row['to_day']) ?? '' }));
    },
  };
}
