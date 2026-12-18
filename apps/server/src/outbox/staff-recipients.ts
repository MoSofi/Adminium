// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A MESSAGE TO STAFF (`outbox.producers[].staff`, plan 92 LA42): the people
 * who sign in here that the app's own staff rows name, reached from the row
 * the message is about — a course's teachers through `course_staff`, a
 * course's instructor by its own column — or every staff row meeting the
 * producer's conditions (the office).
 *
 * The address is each person's own sign-in address, read from Adminium's
 * store as the message is written: never a text of the app's rows, never one
 * somebody typed. A person removed, suspended or only invited, an empty staff
 * column, a column that is no longer a staff column: nobody. Past
 * `STAFF_MOST` people nobody is told, and the caller logs why.
 */
import type { Dialect } from '@adminium/engine';
import { STAFF_MOST } from '@adminium/manifest';
import { usersRepo, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { compileFilter, type RecordFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { replyToOf } from '../email/send.js';
import { walkHops, type EachCondition, type EachHop } from './each.js';

export interface StaffReach {
  from?: string | undefined;
  through?: readonly EachHop[] | undefined;
  user: { table: string; column: string; where?: readonly EachCondition[] | undefined };
}

/** One person a message to staff goes to: their sign-in address and name, and who they are. */
export interface StaffRecipient {
  user: string;
  address: string;
  name: string;
}

type Db = Kysely<Record<string, Record<string, unknown>>>;

/** The staff a message about `row` goes to, each once, or `too-many` past the cap. */
export async function staffRecipients(input: {
  meta: MetaDb;
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  dialect: Dialect;
  staff: StaffReach;
  row: Readonly<Record<string, unknown>>;
  timezone: string;
  now: number;
}): Promise<StaffRecipient[] | 'too-many'> {
  let table: ResolvedTable;
  try {
    table = input.view.table(input.staff.user.table);
  } catch {
    return [];
  }
  // Only a column that holds a staff member now: one an owner has since made a plain text names nobody.
  if (table.table.columns.find((candidate) => candidate.name === input.staff.user.column)?.staff !== true) return [];
  const key = table.primaryKey[0];
  if (key === undefined || table.primaryKey.length !== 1) return [];
  const filters: RecordFilter[] = [];
  for (const condition of input.staff.user.where ?? []) {
    if ('in' in condition) filters.push({ column: condition.column, op: 'in', value: [...condition.in] });
    else if ('empty' in condition) filters.push({ column: condition.column, op: condition.empty ? 'is_null' : 'not_null' });
  }
  // The staff rows: named by the row (straight or through link tables), or all of them meeting the conditions.
  if (input.staff.from !== undefined) {
    const start = [input.row[input.staff.from]];
    const keys = input.staff.through === undefined ? start.filter((value) => value !== null && value !== undefined) : await walkHops({ ...input, start, through: input.staff.through, most: STAFF_MOST });
    if (keys === 'too-many') return 'too-many';
    if (keys.length === 0) return [];
    filters.push({ column: key, op: 'in', value: keys });
  }
  const db = input.db as unknown as Db;
  let query = db.selectFrom(table.id).select(sql.ref(input.staff.user.column).as('u') as never);
  if (filters.length > 0) query = query.where((eb) => compileFilter(eb as never, { view: input.view, table, canReadPii: true, dynamic: db.dynamic as never, dialect: input.dialect }, { and: filters }) as never);
  const rows = (await query.limit(STAFF_MOST + 1).execute()) as { u?: unknown }[];
  if (rows.length > STAFF_MOST) return 'too-many';
  const out: StaffRecipient[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const id = row.u === null || row.u === undefined ? '' : String(row.u).trim();
    if (id === '' || seen.has(id)) continue;
    seen.add(id);
    const user = await usersRepo(input.meta).findById(id);
    const address = user === null || user.status !== 'active' ? null : replyToOf(user.email);
    if (address === null || user === null) continue;
    out.push({ user: id, address, name: user.name });
  }
  return out;
}
