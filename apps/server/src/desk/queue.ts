// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S QUEUE. One statement, with the server's own now: each open ticket
 * the reader reaches gets its band from the instants its clocks stamped on it
 * (missed, at risk, running, paused), and the queue is ordered by that band,
 * then the soonest due, the priority, when it came in and its key. The now is
 * fixed by the first page and carried in the cursor, so a ticket does not
 * jump between pages as its band changes while they are read.
 *
 * A merged ticket is in no queue. A guest's ticket waiting for its sender to
 * confirm their address is in none of the views and none of their counts: it
 * is found under "Waiting to confirm" alone.
 */
import type { Dialect } from '@adminium/engine';
import { DESK_STATES } from '@adminium/manifest';
import { sql, type Kysely, type RawBuilder } from 'kysely';
import { z } from 'zod';

import type { TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { maskRow, type Row } from '../crud/mask.js';
import type { RowTest } from '../crud/row-limit.js';
import { instantOf } from '../crud/states.js';
import { bindWriteValue } from '../crud/write-values.js';
import { ValidationFailedError } from '../errors.js';

/** The states a ticket has left the queue in. */
export const DESK_DONE_STATES = ['solved', 'closed'] as const;

/** The views every desk has; any other is one of the desk's states. */
export const DESK_QUEUE_VIEWS = ['all', 'mine', 'unassigned', 'at_risk', 'missed', 'unconfirmed'] as const;
export type DeskQueueView = (typeof DESK_QUEUE_VIEWS)[number];

/** The bands, in the queue's order. */
export const DESK_BANDS = ['missed', 'at_risk', 'ok', 'paused'] as const;
export type DeskBand = (typeof DESK_BANDS)[number];

/** The columns a queue line shows, where this reader's view of the table has them. */
const LINE_COLUMNS = ['id', 'code', 'subject', 'name', 'email', 'state', 'priority', 'team_id', 'assignee_id', 'topic_id', 'inbox_id', 'customer_id', 'created_at', 'updated_at', 'sla_due_at', 'unconfirmed_until'] as const;

export interface DeskQueueLine {
  band: DeskBand;
  dueAt: string | null;
  row: Row;
}

export interface DeskQueue {
  now: string;
  view: string;
  lines: DeskQueueLine[];
  next: string | null;
  counts: Record<'all' | 'mine' | 'unassigned' | 'at_risk' | 'missed' | 'unconfirmed', number>;
}

const cursorShape = z.object({ now: z.number().int(), offset: z.number().int().min(0).max(100_000) }).strict();

function readCursor(cursor: string | undefined, now: number): { now: number; offset: number } {
  if (cursor === undefined) return { now, offset: 0 };
  try {
    return cursorShape.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
  } catch {
    throw new ValidationFailedError('That is not a place in this queue.', { fields: { cursor: { code: 'invalid' } } });
  }
}

const writeCursor = (place: { now: number; offset: number }): string => Buffer.from(JSON.stringify(place)).toString('base64url');

/** A flag column's true, as its engine and its type compare it. */
const isTrue = (dialect: Dialect, table: ResolvedTable, column: string): RawBuilder<unknown> => (dialect === 'postgres' && table.columns.get(column)?.logicalType === 'boolean' ? sql`true` : sql`1`);

export interface DeskQueueInput {
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
  /** The ticket table, as this reader's view has it: a column their role does not show is not read. */
  table: ResolvedTable;
  rule: TableDeskRule;
  /** The reader's row test on the ticket table; null when they reach every ticket. */
  rowTest: RowTest | null;
  /** Whether this reader sees personal values unmasked. */
  unmasked: boolean;
  userId: string;
  view: string;
  limit: number;
  cursor?: string | undefined;
  now: number;
}

/** One page of a desk's queue, and the counts of its views. */
export async function readDeskQueue(input: DeskQueueInput): Promise<DeskQueue> {
  const { db, dialect, table, rule } = input;
  if (!(DESK_QUEUE_VIEWS as readonly string[]).includes(input.view) && !(DESK_STATES as readonly string[]).includes(input.view)) {
    throw new ValidationFailedError('That is not a view of this queue.', { fields: { view: { code: 'invalid' } } });
  }
  const place = readCursor(input.cursor, input.now);
  const at = (column: string): unknown => {
    const resolved = table.columns.get(column);
    const iso = new Date(place.now).toISOString();
    return resolved === undefined ? iso : bindWriteValue(resolved, iso, dialect);
  };
  const now = at('sla_miss_at');
  const band = sql<number>`case when t.sla_miss_at is not null and t.sla_miss_at <= ${now} then 0 when t.sla_risk_at is not null and t.sla_risk_at <= ${now} then 1 when t.sla_running = ${isTrue(dialect, table, 'sla_running')} then 2 else 3 end`;
  const open = sql<boolean>`t.merged_into is null and (t.state is null or t.state not in (${sql.join([...DESK_DONE_STATES])}))`;
  const waiting = sql<boolean>`t.unconfirmed_until is not null`;
  // The reader's own agent rows, read first: an assignee is compared with values, whatever type each table keys by.
  const agents = ((await db.selectFrom(rule.tables.agents as never).select('id' as never).where('user_id' as never, '=', input.userId as never).execute()) as Row[]).map((row) => String(row['id']));
  const mine = agents.length === 0 ? sql<boolean>`1 = 0` : sql<boolean>`t.assignee_id in (${sql.join(agents)})`;
  const reach = input.rowTest === null ? null : (await input.rowTest.prepare?.(db as never), input.rowTest(db as never, 't'));

  const base = () => {
    let query = db.selectFrom(`${table.id} as t` as never);
    if (reach !== null) query = query.where(reach as never);
    return query.where(open as never);
  };

  const viewWhere = (view: string) => {
    if (view === 'unconfirmed') return waiting;
    const listed = sql`t.unconfirmed_until is null`;
    switch (view) {
      case 'all':
        return listed;
      case 'mine':
        return sql`${listed} and ${mine}`;
      case 'unassigned':
        return sql`${listed} and t.assignee_id is null`;
      case 'at_risk':
        return sql`${listed} and ${band} = 1`;
      case 'missed':
        return sql`${listed} and ${band} = 0`;
      default:
        return sql`${listed} and t.state = ${view}`;
    }
  };

  const columns = LINE_COLUMNS.filter((column) => table.columns.has(column));
  const page = (await base()
    .where(viewWhere(input.view) as never)
    .select([...columns.map((column) => `t.${column}`), band.as('queue_band'), sql`t.sla_due_at`.as('queue_due')] as never)
    .orderBy(band as never)
    .orderBy(sql`case when t.sla_due_at is null then 1 else 0 end` as never)
    .orderBy('t.sla_due_at' as never)
    .orderBy('t.priority_rank' as never)
    .orderBy('t.created_at' as never)
    .orderBy('t.id' as never)
    .limit(input.limit + 1)
    .offset(place.offset)
    .execute()) as Row[];

  const whole = (value: unknown): number => Number(typeof value === 'bigint' ? Number(value) : (value ?? 0));
  const counted = (await base()
    .select([
      sql`sum(case when t.unconfirmed_until is null then 1 else 0 end)`.as('all'),
      sql`sum(case when t.unconfirmed_until is null and ${mine} then 1 else 0 end)`.as('mine'),
      sql`sum(case when t.unconfirmed_until is null and t.assignee_id is null then 1 else 0 end)`.as('unassigned'),
      sql`sum(case when t.unconfirmed_until is null and ${band} = 1 then 1 else 0 end)`.as('at_risk'),
      sql`sum(case when t.unconfirmed_until is null and ${band} = 0 then 1 else 0 end)`.as('missed'),
      sql`sum(case when ${waiting} then 1 else 0 end)`.as('unconfirmed'),
    ] as never)
    .execute()) as Row[];
  const totals = counted[0] ?? {};

  const more = page.length > input.limit;
  const lines = page.slice(0, input.limit).map((row): DeskQueueLine => {
    const { queue_band: rank, queue_due: due, ...rest } = row;
    const dueAt = instantOf(due);
    return { band: DESK_BANDS[whole(rank)] ?? 'paused', dueAt: dueAt === null ? null : new Date(dueAt).toISOString(), row: maskRow(rest, table, input.unmasked) };
  });
  return {
    now: new Date(place.now).toISOString(),
    view: input.view,
    lines,
    next: more ? writeCursor({ now: place.now, offset: place.offset + input.limit }) : null,
    counts: {
      all: whole(totals['all']),
      mine: whole(totals['mine']),
      unassigned: whole(totals['unassigned']),
      at_risk: whole(totals['at_risk']),
      missed: whole(totals['missed']),
      unconfirmed: whole(totals['unconfirmed']),
    },
  };
}
