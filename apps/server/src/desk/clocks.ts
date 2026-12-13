// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK'S CLOCKS, KEPT. Each round of a ticket's first reply, next reply and
 * resolution is one row of its clocks table, worked by the pure clock in
 * `@adminium/manifest`'s desk core; the ticket carries the instants its live
 * rounds reach at risk, missed and due, so the queue bands and sorts in SQL
 * with the server's own now.
 *
 * Two rules hold here, for every caller:
 *  - a stopped round never changes again: a write to one is refused, so a
 *    finished ticket keeps the result it had;
 *  - an edit to a desk's hours, closed days or targets applies to running
 *    rounds from the moment it was made. What each counted up to then is
 *    folded in under the calendar as it was before the edit, and only what
 *    follows counts under the new one. A job does that, page by page, after
 *    the edit has committed.
 *
 * The door's verbs write through {@link saveRound} and {@link stampTicket}, in
 * their own transaction: `db` may be one.
 */
import { deskCore } from '@adminium/manifest';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';
import { z } from 'zod';

import type { EffectiveModel, TableDeskRule } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { RecordWriteEvent } from '../crud/after-record-write.js';
import { dayOf, instantOf } from '../crud/states.js';
import { bindWriteValue } from '../crud/write-values.js';
import { AppError } from '../errors.js';

type DeskClockRound = deskCore.DeskClockRound;
type WorkingCalendar = deskCore.WorkingCalendar;
type WorkingCalendarInput = deskCore.WorkingCalendarInput;

/** The three clocks a ticket runs. */
export type DeskClockName = 'first' | 'next' | 'resolution';
const NAMES: readonly DeskClockName[] = ['first', 'next', 'resolution'];

/** Each clock's target column in the targets table. */
const TARGET_COLUMN: Readonly<Record<DeskClockName, string>> = { first: 'first_min', next: 'next_min', resolution: 'resolution_min' };

/** One round as it is kept. */
export interface DeskClockRow {
  id: string | null;
  ticket: string;
  team: string | null;
  topic: string | null;
  name: DeskClockName;
  round: number;
  startedAt: number;
  calendarVersion: number | null;
  state: DeskClockRound;
}

/** Where a desk's clocks are: its rule, its tables as this view reads them, and the database to read and write. */
export interface DeskClockPlace {
  view: SnapshotView;
  rule: TableDeskRule;
  db: Kysely<SourceDatabase>;
  dialect: Dialect;
}

/** A stopped round asked to change. */
export class DeskRoundFinishedError extends AppError {
  constructor(ticket: string, name: string, round: number) {
    super(409, 'DESK_ROUND_FINISHED', 'A stopped clock keeps the result it had.', { ticket, name, round });
  }
}

const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const whole = (value: unknown): number | null => {
  const number = typeof value === 'bigint' ? Number(value) : typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(number) ? Math.trunc(number) : null;
};
const nameOf = (value: unknown): DeskClockName | null => (NAMES.includes(value as DeskClockName) ? (value as DeskClockName) : null);

/** A kept row as a round. An outcome of `running`, or none, is a round not yet stopped. */
export function roundOfRow(row: Row): DeskClockRow | null {
  const name = nameOf(row['name']);
  const startedAt = instantOf(row['started_at']);
  if (name === null || startedAt === null) return null;
  const outcome = row['outcome'];
  return {
    id: text(row['id']),
    ticket: String(row['ticket_id']),
    team: text(row['team_id']),
    topic: text(row['topic_id']),
    name,
    round: whole(row['round']) ?? 1,
    startedAt,
    calendarVersion: whole(row['calendar_version']),
    state: {
      basis: row['basis'] === 'calendar' ? 'calendar' : 'business',
      target: whole(row['target_min']) ?? 0,
      used: whole(row['used_min']) ?? 0,
      runningSince: instantOf(row['running_since']),
      missAt: instantOf(row['miss_at']),
      stoppedAt: instantOf(row['stopped_at']),
      outcome: outcome === 'met' || outcome === 'missed' || outcome === 'void' ? outcome : null,
    },
  };
}

const tableOf = (place: DeskClockPlace, id: string): ResolvedTable => place.view.table(id);

/** An instant bound for a column of this table, in the form its engine stores. */
function instant(place: DeskClockPlace, table: ResolvedTable, column: string, at: number | null): unknown {
  if (at === null) return null;
  const resolved = table.columns.get(column);
  const iso = new Date(at).toISOString();
  return resolved === undefined ? iso : bindWriteValue(resolved, iso, place.dialect);
}

/** A flag bound as its column holds it: a true boolean where the engine has one and the column is one, else 1 or 0. */
export function flag(place: Pick<DeskClockPlace, 'dialect'>, table: ResolvedTable, column: string, on: boolean): unknown {
  return place.dialect !== 'sqlite' && table.columns.get(column)?.logicalType === 'boolean' ? on : on ? 1 : 0;
}

/** A round's row values, for the clocks table. */
function valuesOf(place: DeskClockPlace, row: DeskClockRow): Row {
  const table = tableOf(place, place.rule.tables.clocks);
  const at = (column: string, value: number | null) => instant(place, table, column, value);
  return {
    ticket_id: row.ticket,
    team_id: row.team,
    topic_id: row.topic,
    name: row.name,
    round: row.round,
    basis: row.state.basis,
    target_min: row.state.target,
    used_min: row.state.used,
    started_at: at('started_at', row.startedAt),
    running_since: at('running_since', row.state.runningSince),
    miss_at: at('miss_at', row.state.missAt),
    stopped_at: at('stopped_at', row.state.stoppedAt),
    outcome: row.state.outcome ?? 'running',
    calendar_version: row.calendarVersion,
  };
}

/** Every round of a ticket, oldest first. */
export async function readRounds(place: DeskClockPlace, ticket: string): Promise<DeskClockRow[]> {
  const rows = (await place.db
    .selectFrom(place.rule.tables.clocks as never)
    .selectAll()
    .where('ticket_id' as never, '=', ticket as never)
    .orderBy('started_at' as never)
    .orderBy('id' as never)
    .execute()) as Row[];
  return rows.map(roundOfRow).filter((row): row is DeskClockRow => row !== null);
}

/**
 * A round written: a new one made, a kept one changed. One already stopped is
 * refused, whatever is asked of it.
 */
export async function saveRound(place: DeskClockPlace, row: DeskClockRow): Promise<void> {
  const kept = (await place.db
    .selectFrom(place.rule.tables.clocks as never)
    .selectAll()
    .where('ticket_id' as never, '=', row.ticket as never)
    .where('name' as never, '=', row.name as never)
    .where('round' as never, '=', row.round as never)
    .execute()) as Row[];
  const values = valuesOf(place, row);
  if (kept.length === 0) {
    await place.db.insertInto(place.rule.tables.clocks as never).values(values as never).execute();
    return;
  }
  const was = roundOfRow(kept[0]!);
  if (was !== null && was.state.stoppedAt !== null) throw new DeskRoundFinishedError(row.ticket, row.name, row.round);
  await place.db
    .updateTable(place.rule.tables.clocks as never)
    .set(values as never)
    .where('ticket_id' as never, '=', row.ticket as never)
    .where('name' as never, '=', row.name as never)
    .where('round' as never, '=', row.round as never)
    // Held to a row still running, so two writers cannot both finish it.
    .where('stopped_at' as never, 'is', null as never)
    .execute();
}

/** The ticket's stamps written from its live rounds, under its calendar. */
export async function stampTicket(place: DeskClockPlace, ticket: string, calendar: WorkingCalendar, rounds?: readonly DeskClockRow[]): Promise<deskCore.DeskTicketStamps> {
  const kept = rounds ?? (await readRounds(place, ticket));
  const stamps = deskCore.ticketStamps(
    calendar,
    kept.map((row) => row.state),
  );
  const table = tableOf(place, place.view.model.tables.find((one) => one.desk === place.rule)?.id ?? '');
  const at = (column: string, value: number | null) => instant(place, table, column, value);
  await place.db
    .updateTable(table.id as never)
    .set({ sla_risk_at: at('sla_risk_at', stamps.riskAt), sla_miss_at: at('sla_miss_at', stamps.missAt), sla_due_at: at('sla_due_at', stamps.dueAt), sla_running: flag(place, table, 'sla_running', stamps.running) } as never)
    .where('id' as never, '=', ticket as never)
    .execute();
  return stamps;
}

/** The rows a calendar is made from, as they stand. */
interface CalendarRows {
  hours: Row | null;
  spans: Row[];
  closures: Row[];
}

async function calendarRows(place: DeskClockPlace, hoursId: string): Promise<CalendarRows> {
  const { tables } = place.rule;
  const hours = (await place.db.selectFrom(tables.hours as never).selectAll().where('id' as never, '=', hoursId as never).execute()) as Row[];
  const spans = (await place.db.selectFrom(tables.spans as never).selectAll().where('hours_id' as never, '=', hoursId as never).execute()) as Row[];
  const closures = (await place.db.selectFrom(tables.closures as never).selectAll().where('hours_id' as never, '=', hoursId as never).execute()) as Row[];
  return { hours: hours[0] ?? null, spans, closures };
}

/** A calendar's input from its rows: the zone, each weekday's spans, the closed days. */
export function calendarInputOf(rows: CalendarRows): WorkingCalendarInput {
  return {
    zone: deskCore.knownZone(text(rows.hours?.['time_zone'])),
    week: deskCore.weekFromSpans(rows.spans.map((row) => ({ weekday: row['weekday'], starts: row['starts'], ends: row['ends'] }))),
    closed: rows.closures.map((row) => dayOf(row['day'])).filter((day): day is string => day !== null),
  };
}

/** The hours a desk counts on when a ticket's team names none: its first. */
async function firstHours(place: DeskClockPlace): Promise<string | null> {
  const rows = (await place.db.selectFrom(place.rule.tables.hours as never).select('id' as never).orderBy('id' as never).limit(1).execute()) as Row[];
  return text(rows[0]?.['id']);
}

/** The hours a team counts on: its own, or the desk's first. */
export async function hoursOfTeam(place: DeskClockPlace, team: string | null): Promise<string | null> {
  if (team !== null) {
    const rows = (await place.db.selectFrom(place.rule.tables.teams as never).select('hours_id' as never).where('id' as never, '=', team as never).execute()) as Row[];
    const own = text(rows[0]?.['hours_id']);
    if (own !== null) return own;
  }
  return firstHours(place);
}

/** A desk's calendar for a set of hours, and the version it is at. No hours at all: a calendar with no working time. */
export async function calendarOf(place: DeskClockPlace, hoursId: string | null): Promise<{ calendar: WorkingCalendar; input: WorkingCalendarInput; version: number | null }> {
  if (hoursId === null) {
    const input: WorkingCalendarInput = { zone: 'UTC', week: {}, closed: [] };
    return { calendar: deskCore.workingCalendar(input), input, version: null };
  }
  const rows = await calendarRows(place, hoursId);
  const input = calendarInputOf(rows);
  return { calendar: deskCore.workingCalendar(input), input, version: whole(rows.hours?.['version']) };
}

// ─── An edit to hours, closed days or targets ────────────────────────────────

export const DESK_CLOCKS_REPLAN_JOB = 'desk.clocks-replan';

const calendarInputShape = z.object({
  zone: z.string().max(64),
  week: z.record(z.string(), z.array(z.tuple([z.string().max(5), z.string().max(5)])).max(24)),
  closed: z.array(z.string().max(10)).max(5000),
});

export const replanPayload = z.discriminatedUnion('kind', [
  // The calendar of a set of hours changed: running rounds counted on it fold in what they had, under the calendar as it was.
  z.object({ kind: z.literal('hours'), connectionId: z.string().min(1), ticketTable: z.string().min(1), hoursId: z.string().min(1).max(64), at: z.number().int(), before: calendarInputShape }),
  // A priority's targets changed: its tickets' live rounds take the new target from then on.
  z.object({ kind: z.literal('targets'), connectionId: z.string().min(1), ticketTable: z.string().min(1), priority: z.string().min(1).max(64), at: z.number().int() }),
]);
export type ReplanPayload = z.infer<typeof replanPayload>;
/** The same, with the calendar as it was in the core's own terms. */
export type ReplanInput = Exclude<ReplanPayload, { kind: 'hours' }> | (Omit<Extract<ReplanPayload, { kind: 'hours' }>, 'before'> & { before: WorkingCalendarInput });

const PAGE = 200;

/** The rows of a calendar as they were before one row of it was written. */
function rowsBefore(rows: CalendarRows, key: 'hours' | 'spans' | 'closures', before: Row | null, after: Row | null): CalendarRows {
  if (key === 'hours') return { ...rows, hours: before ?? rows.hours };
  const idOf = (row: Row | null) => (row === null ? null : text(row['id']));
  const gone = idOf(after);
  const kept = rows[key].filter((row) => text(row['id']) !== gone && text(row['id']) !== idOf(before));
  const hoursId = text(rows.hours?.['id']);
  return { ...rows, [key]: before !== null && text(before['hours_id']) === hoursId ? [...kept, before] : kept };
}

/**
 * The job's work for one edit: every ticket with a live round that counts on
 * the edited hours, or has the edited priority, in pages by ticket id. A
 * ticket whose rounds all stopped is never looked at.
 */
export async function replanClocks(place: DeskClockPlace, payload: ReplanInput): Promise<{ tickets: number }> {
  const ticketTable = payload.ticketTable;
  const teams = (await place.db.selectFrom(place.rule.tables.teams as never).select(['id', 'hours_id'] as never).execute()) as Row[];
  const teamHours = new Map(teams.map((row) => [String(row['id']), text(row['hours_id'])]));
  const fallback = await firstHours(place);
  const hoursOf = (team: string | null): string | null => (team === null ? fallback : (teamHours.get(team) ?? fallback));
  const calendars = new Map<string | null, WorkingCalendar>();
  const calendarFor = async (hoursId: string | null): Promise<WorkingCalendar> => {
    if (!calendars.has(hoursId)) calendars.set(hoursId, (await calendarOf(place, hoursId)).calendar);
    return calendars.get(hoursId)!;
  };
  const before = payload.kind === 'hours' ? deskCore.workingCalendar(payload.before) : null;
  const version = payload.kind === 'hours' ? (await calendarOf(place, payload.hoursId)).version : null;
  let target: Row | null = null;
  if (payload.kind === 'targets') {
    const rows = (await place.db.selectFrom(place.rule.tables.targets as never).selectAll().where('priority' as never, '=', payload.priority as never).execute()) as Row[];
    target = rows[0] ?? null;
  }

  let after: unknown = null;
  let tickets = 0;
  for (;;) {
    // The tickets with a live round, a page at a time: one whose rounds all stopped is never looked at.
    let query = place.db
      .selectFrom(place.rule.tables.clocks as never)
      .select('ticket_id' as never)
      .distinct()
      .where('stopped_at' as never, 'is', null as never)
      .orderBy('ticket_id' as never)
      .limit(PAGE);
    if (after !== null) query = query.where('ticket_id' as never, '>', after as never);
    const ids = ((await query.execute()) as Row[]).map((row) => row['ticket_id']);
    if (ids.length === 0) break;
    after = ids[ids.length - 1];
    let found = place.db
      .selectFrom(ticketTable as never)
      .select(['id', 'team_id', 'priority'] as never)
      .where('id' as never, 'in', ids as never);
    if (payload.kind === 'targets') found = found.where('priority' as never, '=', payload.priority as never);
    const page = (await found.orderBy('id' as never).execute()) as Row[];
    for (const ticket of page) {
      const id = String(ticket['id']);
      const hoursId = hoursOf(text(ticket['team_id']));
      if (payload.kind === 'hours' && hoursId !== payload.hoursId) continue;
      const rounds = await readRounds(place, id);
      const live = rounds.filter((row) => row.state.stoppedAt === null);
      if (live.length === 0) continue;
      const now = await calendarFor(hoursId);
      const moved: DeskClockRow[] = [];
      for (const row of live) {
        let state = row.state;
        if (payload.kind === 'hours') {
          // A round counted on the clock's own days is not on any hours.
          if (state.basis !== 'business') continue;
          state = deskCore.checkpoint(before!, state, payload.at);
          moved.push({ ...row, state, calendarVersion: version });
        } else {
          if (state.basis !== 'business' || target === null) continue;
          const minutes = whole(target[TARGET_COLUMN[row.name]]);
          if (minutes === null || minutes <= 0 || minutes === state.target) continue;
          state = deskCore.checkpoint(now, state, payload.at);
          // Past the new target already: missed from this moment, and kept so.
          const missAt = state.missAt ?? (state.used > minutes ? deskCore.onMinute(payload.at) : null);
          moved.push({ ...row, state: { ...state, target: minutes, missAt } });
        }
      }
      for (const row of moved) await saveRound(place, row);
      const merged = rounds.map((row) => moved.find((one) => one.name === row.name && one.round === row.round) ?? row);
      await stampTicket(place, id, now, merged);
      tickets += 1;
    }
  }
  return { tickets };
}

/** The desk whose setup table this is, and which of its tables. */
function deskOfSetup(model: Pick<EffectiveModel, 'tables'>, tableId: string): { ticketTable: string; rule: TableDeskRule; key: 'hours' | 'spans' | 'closures' | 'targets' } | null {
  for (const table of model.tables ?? []) {
    const rule = table.desk;
    if (rule === undefined) continue;
    for (const key of ['hours', 'spans', 'closures', 'targets'] as const) if (rule.tables[key] === tableId) return { ticketTable: table.id, rule, key };
  }
  return null;
}

/**
 * What hears every write: a change to a desk's hours, closed days or targets
 * queues the job, with the calendar as it stood before the change. Never
 * throws.
 */
export function createDeskClockWatch(deps: {
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase>; dialect: Dialect }>;
  enqueue: (input: { kind: string; payload: Record<string, unknown>; maxAttempts: number }) => Promise<unknown>;
  now?: () => number;
  warn?: (fields: Record<string, unknown>, message: string) => void;
}): { onRecordEvent(event: RecordWriteEvent): Promise<void> } {
  return {
    async onRecordEvent(event) {
      try {
        const view = await deps.viewFor(event.connectionId);
        if (view === null) return;
        const desk = deskOfSetup(view.model, event.table.id);
        if (desk === null) return;
        const at = event.occurredAt ?? deps.now?.() ?? Date.now();
        const base = { connectionId: event.connectionId, ticketTable: desk.ticketTable, at };
        if (desk.key === 'targets') {
          const priorities = new Set([text(event.before?.['priority']), text(event.after?.['priority'])].filter((one): one is string => one !== null));
          for (const priority of priorities) await deps.enqueue({ kind: DESK_CLOCKS_REPLAN_JOB, payload: { ...base, kind: 'targets', priority }, maxAttempts: 5 });
          return;
        }
        const ids = new Set(
          (desk.key === 'hours' ? [text(event.before?.['id']), text(event.after?.['id'])] : [text(event.before?.['hours_id']), text(event.after?.['hours_id'])]).filter((one): one is string => one !== null),
        );
        const { db, dialect } = await deps.data(event.connectionId);
        const place: DeskClockPlace = { view, rule: desk.rule, db, dialect };
        for (const hoursId of ids) {
          // The calendar's version goes up with each edit, so a round knows which it was counted on. Written by the
          // watch itself, beside the edit: it is no person's write, and no rule hears it.
          await db
            .updateTable(desk.rule.tables.hours as never)
            .set({ version: sql`coalesce(${sql.ref('version')}, 0) + 1` } as never)
            .where('id' as never, '=', hoursId as never)
            .execute();
          const rows = await calendarRows(place, hoursId);
          const was = rowsBefore(rows, desk.key, event.before, event.after);
          await deps.enqueue({ kind: DESK_CLOCKS_REPLAN_JOB, payload: { ...base, kind: 'hours', hoursId, before: calendarInputOf(was) }, maxAttempts: 5 });
        }
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'desk: running clocks could not be planned again after an edit to hours or targets');
      }
    },
  };
}

/** The job, registered: one edit's running rounds planned again, as the system. */
export function registerDeskClocksJob(
  registry: { registerJobHandler: (kind: string, schema: z.ZodType<ReplanPayload>, run: (payload: ReplanPayload) => Promise<Record<string, unknown>>, options: { internal: true }) => void },
  deps: { viewFor: (connectionId: string) => Promise<SnapshotView | null>; data: (connectionId: string) => Promise<{ db: Kysely<SourceDatabase>; dialect: Dialect }> },
): void {
  registry.registerJobHandler(
    DESK_CLOCKS_REPLAN_JOB,
    replanPayload,
    async (payload) => {
      const view = await deps.viewFor(payload.connectionId);
      const rule = view?.model.tables.find((table) => table.id === payload.ticketTable)?.desk;
      // The desk went away, or its app did: nothing is left to plan.
      if (view === null || rule === undefined) return { tickets: 0 };
      const { db, dialect } = await deps.data(payload.connectionId);
      return replanClocks({ view, rule, db, dialect }, payload);
    },
    { internal: true },
  );
}
