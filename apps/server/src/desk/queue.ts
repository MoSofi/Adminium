// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S QUEUE. One statement, with the server's own now: each open ticket
 * the reader reaches gets its band from the instants its clocks stamped on it
 * (missed, at risk, running, paused), and the queue is ordered by that band,
 * then the soonest due, the priority, when it came in and its key. The now is
 * fixed by the first page and carried in the cursor, so a ticket does not
 * jump between pages as its band changes while they are read.
 *
 * A merged ticket is in no queue, nor one a person marked as spam (it waits
 * under held mail). A guest's ticket waiting for its sender to
 * confirm their address is in none of the views and none of their counts: it
 * is found under "Waiting to confirm" alone. A solved or closed ticket is in
 * no view but its own state's, so it can still be found.
 *
 * A page can be narrowed by the ticket's inbox, team, assignee, priority,
 * topic, product or tag. The counts stay each view's whole count: a filter
 * narrows the page, never the tabs. Each line carries the clock that decides
 * its band, read at the same now (which round, its basis, the minutes left or
 * gone past), so a screen words it in its own language.
 *
 * A ticket made from a chat whose address nobody has asked them to confirm has
 * no clock, yet somebody has something to do: it sorts with the running
 * tickets, above the paused ones.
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
import { deskCore } from '@adminium/manifest';
import { calendarOf, hoursOfTeam, roundOfRow, type DeskClockName, type DeskClockPlace } from './clocks.js';

/** The states a ticket has left the queue in. */
export const DESK_DONE_STATES = ['solved', 'closed'] as const;

/** The views every desk has; any other is one of the desk's states. */
export const DESK_QUEUE_VIEWS = ['all', 'mine', 'unassigned', 'at_risk', 'missed', 'unconfirmed'] as const;
export type DeskQueueView = (typeof DESK_QUEUE_VIEWS)[number];

/** The bands, in the queue's order. */
export const DESK_BANDS = ['missed', 'at_risk', 'ok', 'paused'] as const;
export type DeskBand = (typeof DESK_BANDS)[number];

/** The columns a queue line shows, where this reader's view of the table has them. */
const LINE_COLUMNS = ['id', 'code', 'subject', 'name', 'email', 'body', 'state', 'priority', 'team_id', 'assignee_id', 'topic_id', 'inbox_id', 'product_id', 'customer_id', 'source', 'address_state', 'created_at', 'updated_at', 'sla_due_at', 'unconfirmed_until', 'link_stopped'] as const;

/** The most of a ticket's first words a line carries. */
export const DESK_SNIPPET_CHARS = 160;

/** What a page may be narrowed by: each a ticket column, or a tag the ticket carries. */
export const DESK_QUEUE_FILTERS = ['inbox', 'team', 'assignee', 'state', 'priority', 'topic', 'product', 'tag'] as const;
export type DeskQueueFilters = Partial<Record<(typeof DESK_QUEUE_FILTERS)[number], string | undefined>>;

/** The column each filter reads; a tag is read through the ticket's tags. `assignee: none` is a ticket nobody has. */
const FILTER_COLUMN: Readonly<Record<Exclude<(typeof DESK_QUEUE_FILTERS)[number], 'tag'>, string>> = {
  inbox: 'inbox_id',
  team: 'team_id',
  assignee: 'assignee_id',
  // An open state within a view; a done state is read as its own view, since the views read open tickets.
  state: 'state',
  priority: 'priority',
  topic: 'topic_id',
  product: 'product_id',
};

/** The clock that decides a line's band, read at the queue's now. `left` is negative once the target has passed. */
export interface DeskQueueClock {
  name: DeskClockName;
  basis: 'business' | 'calendar';
  band: 'missed' | 'at_risk' | 'ok' | 'paused';
  target: number;
  left: number;
  dueAt: string | null;
  /** A working round on a calendar with no working time set: it can never move. */
  noHours: boolean;
}

export interface DeskQueueLine {
  band: DeskBand;
  dueAt: string | null;
  clock: DeskQueueClock | null;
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

/** A value as text, the way each engine casts one. */
const asText = (dialect: Dialect, value: RawBuilder<unknown> | ReturnType<typeof sql.ref>): RawBuilder<unknown> => (dialect === 'mysql' ? sql`cast(${value} as char)` : sql`cast(${value} as text)`);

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
  filters?: DeskQueueFilters | undefined;
  /** Where the desk's clocks are kept; without it a line carries no clock. */
  clocks?: DeskClockPlace | undefined;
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
  // A chat's ticket nobody has asked to confirm has no clock, and still waits on somebody: it sorts with the running ones.
  const unasked = table.columns.has('source') && table.columns.has('address_state') ? sql`when t.source = 'chat' and t.address_state = 'unverified' then 2 ` : sql``;
  const band = sql<number>`case when t.sla_miss_at is not null and t.sla_miss_at <= ${now} then 0 when t.sla_risk_at is not null and t.sla_risk_at <= ${now} then 1 when t.sla_running = ${isTrue(dialect, table, 'sla_running')} then 2 ${unasked}else 3 end`;
  const open = sql<boolean>`t.merged_into is null and t.spam_at is null and (t.state is null or t.state not in (${sql.join([...DESK_DONE_STATES])}))`;
  // A done state's own view reads the tickets that left the queue in it.
  const done = (DESK_DONE_STATES as readonly string[]).includes(input.view);
  const waiting = sql<boolean>`t.unconfirmed_until is not null`;
  // The reader's own agent rows, read first: an assignee is compared with values, whatever type each table keys by.
  const agents = ((await db.selectFrom(rule.tables.agents as never).select('id' as never).where('user_id' as never, '=', input.userId as never).execute()) as Row[]).map((row) => String(row['id']));
  const mine = agents.length === 0 ? sql<boolean>`1 = 0` : sql<boolean>`t.assignee_id in (${sql.join(agents)})`;
  const reach = input.rowTest === null ? null : (await input.rowTest.prepare?.(db as never), input.rowTest(db as never, 't'));

  const base = (left = false) => {
    let query = db.selectFrom(`${table.id} as t` as never);
    if (reach !== null) query = query.where(reach as never);
    return query.where((left ? sql`t.merged_into is null and t.spam_at is null` : open) as never);
  };

  // The page's own narrowing: a column this reader's view does not show is never filtered by.
  const narrowed: RawBuilder<unknown>[] = [];
  for (const [filter, raw] of Object.entries(input.filters ?? {})) {
    if (raw === undefined || raw === '') continue;
    if (filter === 'tag') {
      const tags = rule.tables.ticketTags;
      // Each table keys by its own type: a link kept as text is compared as text, or Postgres refuses the join.
      const linked = input.clocks?.view.table(tags);
      const ticketKey = linked?.columns.get('ticket_id');
      const same = ticketKey !== undefined && ticketKey.logicalType === table.columns.get('id')?.logicalType;
      const join = same ? sql`qt.ticket_id = t.id` : sql`${asText(dialect, sql.ref('qt.ticket_id'))} = ${asText(dialect, sql.ref('t.id'))}`;
      const tagKey = linked?.columns.get('tag_id');
      narrowed.push(sql`exists (select 1 from ${sql.table(tags)} as qt where ${join} and qt.tag_id = ${tagKey === undefined ? raw : bindWriteValue(tagKey, raw, dialect)})`);
      continue;
    }
    const column = FILTER_COLUMN[filter as keyof typeof FILTER_COLUMN];
    const resolved = column === undefined ? undefined : table.columns.get(column);
    if (column === undefined || resolved === undefined) continue;
    if (filter === 'assignee' && raw === 'none') narrowed.push(sql`${sql.ref(`t.${column}`)} is null`);
    else narrowed.push(sql`${sql.ref(`t.${column}`)} = ${bindWriteValue(resolved, raw, dialect)}`);
  }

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
  let paged = base(done).where(viewWhere(input.view) as never);
  for (const where of narrowed) paged = paged.where(where as never);
  const page = (await paged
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
  const kept = page.slice(0, input.limit);
  const clocks = input.clocks === undefined ? new Map<string, DeskQueueClock>() : await deciding(input.clocks, kept.map((row) => String(row['id'])), place.now);
  const lines = kept.map((row): DeskQueueLine => {
    const { queue_band: rank, queue_due: due, ...rest } = row;
    const dueAt = instantOf(due);
    const masked = maskRow(rest, table, input.unmasked);
    // A line carries the first words only: a long first message stays on the ticket.
    if (typeof masked['body'] === 'string' && masked['body'].length > DESK_SNIPPET_CHARS) masked['body'] = `${masked['body'].slice(0, DESK_SNIPPET_CHARS).trimEnd()}…`;
    return { band: DESK_BANDS[whole(rank)] ?? 'paused', dueAt: dueAt === null ? null : new Date(dueAt).toISOString(), clock: clocks.get(String(row['id'])) ?? null, row: masked };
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

/** How urgent a reading is, for picking the one that decides a line: gone past, then at risk, then running, then paused. */
const URGENCY: Readonly<Record<DeskQueueClock['band'], number>> = { missed: 0, at_risk: 1, ok: 2, paused: 3 };

/**
 * The clock that decides each ticket's band, read at `now` on its own team's
 * calendar: the most urgent live round, and of equals the one with the least
 * time left. One read for the page's rounds; one calendar per set of hours.
 */
async function deciding(place: DeskClockPlace, tickets: readonly string[], now: number): Promise<Map<string, DeskQueueClock>> {
  const out = new Map<string, DeskQueueClock>();
  if (tickets.length === 0) return out;
  const rows = (await place.db
    .selectFrom(place.rule.tables.clocks as never)
    .selectAll()
    .where('ticket_id' as never, 'in', tickets as never)
    .where('stopped_at' as never, 'is', null as never)
    .execute()) as Row[];
  const calendars = new Map<string, deskCore.WorkingCalendar>();
  const calendarFor = async (team: string | null): Promise<deskCore.WorkingCalendar> => {
    const hours = await hoursOfTeam(place, team);
    const key = hours ?? '';
    const known = calendars.get(key);
    if (known !== undefined) return known;
    const { calendar } = await calendarOf(place, hours);
    calendars.set(key, calendar);
    return calendar;
  };
  for (const row of rows) {
    const round = roundOfRow(row);
    if (round === null || round.state.stoppedAt !== null) continue;
    const reading = deskCore.readRound(await calendarFor(round.team), round.state, now);
    if (reading.band !== 'missed' && reading.band !== 'at_risk' && reading.band !== 'ok' && reading.band !== 'paused') continue;
    const clock: DeskQueueClock = {
      name: round.name,
      basis: round.state.basis,
      band: reading.band,
      target: round.state.target,
      left: reading.left,
      dueAt: reading.dueAt === null ? null : new Date(reading.dueAt).toISOString(),
      noHours: reading.noHours,
    };
    const held = out.get(round.ticket);
    if (held === undefined || URGENCY[clock.band] < URGENCY[held.band] || (URGENCY[clock.band] === URGENCY[held.band] && clock.left < held.left)) out.set(round.ticket, clock);
  }
  return out;
}
