// SPDX-License-Identifier: MIT
/**
 * KEEPING THE ROWS OF A TIMETABLE IN STEP WITH ITS SLOTS (`table.timetable`).
 *
 * ─── When ───────────────────────────────────────────────────────────────────
 *
 * On a new day of the venue, and whenever something a timetable reads has
 * been written by any door: a slot, a closure, a rule of a kind of class, a
 * teacher's pay rule, a dated row that may have freed a room. Each write
 * leaves a new mark on the connection (`adminium_timetable_runs`) and queues
 * the job; the minute's tick queues it again while the mark is not done, so
 * no mark is lost with a job or a server.
 *
 * ─── One at a time ──────────────────────────────────────────────────────────
 *
 * One job per connection across every instance: the jobs store's dedupe key
 * is the lock, as it is for the timed moves. The run reads the mark first and
 * writes it down as done last; another mark by then is another round. No lock
 * on the source database is held across rows.
 *
 * ─── How ────────────────────────────────────────────────────────────────────
 *
 * The plan (`plan.ts`) is written one row a write, through the write service
 * every door uses: the row's teacher and room under their locks, its places,
 * its states, the copies and the bookings that follow it, and it is announced
 * as any change is ("Timetable" in the audit log). Before a slot's rows are
 * written the slot is read again: one saved meanwhile is left to the next
 * round. A change carries what it was planned on in its own statement — still
 * to come, its marks still unset, nobody in it when that mattered — so what a
 * person did in between always stands.
 *
 * A row that is refused is written down once a slot and day, and stays as it
 * was, bar what does not place it. It is tried again at every run, and the
 * note goes when it is made. Between two writes the job gives way to other
 * work: on SQLite every write runs in this process's own thread.
 */
import type { FastifyInstance } from 'fastify';
import type { EnqueueJobInput, MetaDb } from '@adminium/meta';
import { connectionTenantConfig, timetableRunsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { z } from 'zod';

import { listMadeRow, sampleListsNaming } from '../apps/sample-ledger.js';
import type { ConnectionManager } from '../connections/manager.js';
import { afterRecordWrite, lettingGoFiles, type RecordWriteEvent } from '../crud/after-record-write.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import { isWriteConflict } from '../crud/db-errors.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { fetchByPk, pkLabel } from '../crud/records.js';
import { venueClock } from '../crud/venue-time.js';
import { bindValue, type RecordWriteService, type UpdateOutcome, type WriteContext, type WriteTarget } from '../crud/write-service.js';
import { AppError, isConnectionWideError } from '../errors.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellPostings } from '../ledgers/announce.js';
import { announceEffects } from '../states/effects.js';
import { overlapping, resourcesOf } from './clash.js';
import { isClosed, isOpenRow, keyColumn, planTimetable, readFacts, refreshedCopies, refreshOf, timetableTables, timetableTarget, type TimetableFacts, type TimetableStep, type TimetableTarget } from './plan.js';
import { emptyValue, holdsSame, isHeld, isYes } from './rule.js';
import { VisitorMap } from '../demo/per-visitor.js';

export const TIMETABLE_JOB_KIND = 'app.timetable';
export const TIMETABLE_SCHEDULE_NAME = 'app-timetable';
export const TIMETABLE_JITTER_MS = 10_000;
/** How many times one job looks again before it leaves the rest to the next minute. */
const ROUNDS = 5;
/** Who the timetable is, in the audit log. */
export const TIMETABLE_ACTOR = { kind: 'system' as const, id: null, label: 'Timetable' };
/** Refusals that pass: tried again at the next round. */
const TRANSIENT = new Set(['WRITE_CONFLICT', 'CAPACITY_BUSY', 'NUMBER_BUSY', 'BOOKING_BUSY']);

interface Logger {
  info(data: Record<string, unknown>, message: string): void;
  warn(data: Record<string, unknown>, message: string): void;
}

export interface TimetableDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  viewFor: (connectionId: string) => Promise<SnapshotView | null>;
  writes: RecordWriteService;
  /** Where a change is announced; absent, nothing is announced but the write. */
  app?: FastifyInstance | undefined;
  log?: Logger | undefined;
  now?: (() => Date) | undefined;
}

export interface TimetableRound {
  made: number;
  changed: number;
  removed: number;
  refused: number;
  /** Something was in the way for a moment, or changed meanwhile: another round finds it. */
  again: boolean;
}

/** Let everything else that waits run first. */
const giveWay = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** What this job already wrote on each row: the same again is a value its column keeps otherwise, never to be written round after round. */
type Written = Map<string, string>;

/** Every timetable of one connection, looked at once. */
export async function runTimetables(deps: TimetableDeps, connectionId: string, now: Date = new Date(), written: Written = new Map()): Promise<TimetableRound> {
  const total: TimetableRound = { made: 0, changed: 0, removed: 0, refused: 0, again: false };
  const view = await deps.viewFor(connectionId);
  if (view === null) return total;
  const tables = timetableTables(view);
  // A database Adminium only reads is never written, here neither.
  if (tables.length === 0 || (await deps.manager.mustFind(connectionId)).readOnly) return total;
  const { db, dialect } = await deps.manager.data(connectionId);
  const zone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
  for (const { table, rule } of tables) {
    const one = await runOne(deps, timetableTarget({ connectionId, view, table, rule, db, dialect, zone }), now, written);
    total.made += one.made;
    total.changed += one.changed;
    total.removed += one.removed;
    total.refused += one.refused;
    total.again ||= one.again;
  }
  return total;
}

/** A row that could not be placed: its slot, its day, and why. */
interface Refused {
  slot: Row;
  day: string;
  reason: string;
  detail: string;
}

const ORDER: Record<TimetableStep['do'], number> = { remove: 0, change: 1, make: 2, keep: 3 };

async function runOne(deps: TimetableDeps, target: TimetableTarget, now: Date, written: Written): Promise<TimetableRound> {
  const facts = await readFacts(target, now);
  // What frees a room or a teacher first, then what moves, then what is new.
  const steps = planTimetable(target, facts).sort((a, b) => ORDER[a.do] - ORDER[b.do]);
  const round: TimetableRound = { made: 0, changed: 0, removed: 0, refused: 0, again: false };
  const refused: Refused[] = [];
  const slotTable = target.view.table(target.rule.slots.table);
  for (const step of steps) {
    if (step.do === 'keep') continue;
    if (step.slot !== null && !(await slotStands(target, slotTable, step.slot))) {
      round.again = true;
      continue;
    }
    try {
      if (step.do === 'make') {
        await makeRow(deps, target, step);
        round.made += 1;
      } else if (step.do === 'remove') {
        if (await removeRow(deps, target, step.row)) round.removed += 1;
        else round.again = true;
      } else {
        const values = { ...step.placed, ...step.rest };
        const name = `${target.table.id}\u0000${String(step.row[keyColumn(target.table)])}`;
        const said = JSON.stringify(values);
        if (written.get(name) === said) {
          deps.log?.warn({ connectionId: target.connectionId, table: target.table.id, row: name, columns: Object.keys(values) }, 'timetable: a row does not keep what is written to it; left as it is');
          continue;
        }
        if (await changeRow(deps, target, step, values)) {
          written.set(name, said);
          round.changed += 1;
        } else round.again = true;
      }
    } catch (error) {
      if (isConnectionWideError(error)) throw error;
      if (passes(error) && !(step.do === 'make' && isUniqueViolation(error) && !(await isMade(target, step.slot, step.day)))) round.again = true;
      else {
        const why = refusalOf(target, facts, step, error);
        deps.log?.warn({ connectionId: target.connectionId, table: target.table.id, step: step.do, day: 'day' in step ? step.day : null, code: why.code, ...(why.known ? {} : { err: error }) }, 'timetable: a row could not be written');
        if (step.do !== 'remove' && step.slot !== null) {
          round.refused += 1;
          refused.push({ slot: step.slot, day: step.day, reason: why.reason, detail: why.detail });
        }
        // Its new place was refused: what does not place it is still its due.
        if (step.do === 'change' && Object.keys(step.placed).length > 0) {
          const rest = Object.keys(step.rest).length > 0 ? step.rest : refreshOf(target, facts, step.row, step.row, step.slot);
          if (Object.keys(rest).length > 0) {
            const alone = await changeRow(deps, target, { ...step, placed: {} }, rest).catch((again: unknown) => {
              if (isConnectionWideError(again)) throw again;
              if (passes(again)) round.again = true;
              return true;
            });
            if (!alone) round.again = true;
          }
        }
      }
    }
    await giveWay();
  }
  await writeRefusals(deps, target, facts, refused);
  return round;
}

/** A refusal of the moment: a lock held too long, two writers at once, a row another server made a moment ago. */
function passes(error: unknown): boolean {
  return isWriteConflict(error) || isUniqueViolation(error) || (error instanceof AppError && TRANSIENT.has(error.code));
}

/** Whether a slot has a row of a day: made by another server a moment ago. */
async function isMade(target: TimetableTarget, slot: Row, day: string): Promise<boolean> {
  const { rule, db, table } = target;
  const key = target.view.table(rule.slots.table).primaryKey[0]!;
  const found = await db
    .selectFrom(table.id)
    .select(sql<number>`1`.as('one'))
    .where((eb) => eb(db.dynamic.ref(rule.slots.link), '=', slot[key] as never))
    .where((eb) => eb(db.dynamic.ref(rule.slots.day), '=', day as never))
    .limit(1)
    .executeTakeFirst();
  return found !== undefined;
}

/** Whether a slot is still what the plan was made on. */
async function slotStands(target: TimetableTarget, table: ResolvedTable, slot: Row): Promise<boolean> {
  const key = table.primaryKey[0]!;
  const now = await fetchByPk(target.db, table, { [key]: slot[key] });
  return now !== undefined && [...table.columns.keys()].every((column) => holdsSame(table, column, slot[column], now[column]));
}

const contextOf = (declared?: WriteContext['declared']): WriteContext => ({ origin: 'automation', hops: 0, actor: TIMETABLE_ACTOR, request: null, timetable: true, ...(declared === undefined ? {} : { declared }) });
const writeTarget = (target: TimetableTarget, table: ResolvedTable = target.table): WriteTarget => ({ connectionId: target.connectionId, view: target.view, table, db: target.db, dialect: target.dialect, timezone: target.zone });

async function announce(deps: TimetableDeps, target: TimetableTarget, table: ResolvedTable, action: 'create' | 'update' | 'delete', before: Row | null, after: Row | null, outcome?: UpdateOutcome): Promise<void> {
  if (deps.app === undefined) return;
  const row = after ?? before!;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  await afterRecordWrite(deps.app, {
    request: null,
    actor: TIMETABLE_ACTOR,
    meta: deps.meta,
    connectionId: target.connectionId,
    table,
    action,
    entity: { connectionId: target.connectionId, table: table.id, pk, label: pkLabel(table, pk) },
    before,
    after,
    origin: 'automation',
    timetable: true,
    ...lettingGoFiles(deps.app),
  });
  if (outcome === undefined) return;
  await announceEffects(deps.app, { connectionId: target.connectionId, view: target.view, effects: outcome.effects, origin: 'automation', actor: TIMETABLE_ACTOR });
  await tellPostings(deps.app, { connectionId: target.connectionId, view: target.view, postings: outcome.postings, origin: 'automation', actor: TIMETABLE_ACTOR });
}

async function makeRow(deps: TimetableDeps, target: TimetableTarget, step: Extract<TimetableStep, { do: 'make' }>): Promise<void> {
  const { rule, table } = target;
  const slots = target.view.table(rule.slots.table);
  const slotKey = slots.primaryKey[0]!;
  // A column that is never empty is left to its default where the slot says nothing.
  const values = Object.fromEntries(Object.entries({ ...step.values, [rule.slots.link]: step.slot[slotKey] }).filter(([column, value]) => value !== null || table.columns.get(column)?.nullable !== false));
  await deps.writes.create({
    target: writeTarget(target),
    values,
    context: contextOf(),
    announce: async (made) => {
      await listOfSlot(deps, target, table, made, slots, step.slot);
      await announce(deps, target, table, 'create', null, made);
    },
  });
}

/** A row of a sample slot is the sample's: it goes when the sample goes, and never keeps its slot from going. Entered before anybody hears of it. */
async function listOfSlot(deps: TimetableDeps, target: TimetableTarget, table: ResolvedTable, made: Row, slots: ResolvedTable, slot: Row): Promise<void> {
  const from = { table: slots, pk: { [slots.primaryKey[0]!]: slot[slots.primaryKey[0]!] } };
  try {
    const lists = await sampleListsNaming(deps.meta, target.db, target.connectionId, slots, from.pk);
    if (lists.length > 0) await listMadeRow(deps.meta, { ...target, table }, { [keyColumn(table)]: made[keyColumn(table)] }, lists, Date.now(), [from]);
  } catch (error) {
    deps.log?.warn({ connectionId: target.connectionId, table: table.id, err: error }, 'timetable: a row of a sample slot could not be entered as sample data');
  }
}

/** Whether the row was still there to change, as it was planned. */
async function changeRow(deps: TimetableDeps, target: TimetableTarget, step: Extract<TimetableStep, { do: 'change' }>, values: Row): Promise<boolean> {
  const { rule, table, dialect } = target;
  const pk = { [keyColumn(table)]: step.row[keyColumn(table)] };
  const no = bindValue(dialect, false);
  const marks = [
    ...(rule.time.start in values || rule.time.end in values ? [rule.time.byHand] : []),
    ...(rule.carries ?? []).filter((group) => group.columns.some((pair) => pair.column in values)).map((group) => group.byHand),
  ];
  const outcome = await deps.writes.update({
    target: writeTarget(target),
    pk,
    values,
    before: step.row,
    context: contextOf(),
    skipIfNone: true,
    refine: (query) => {
      let out = query.where((eb) => eb(eb.ref(rule.state.column as never), '=', rule.state.open as never));
      for (const mark of marks) out = out.where((eb) => eb.or([eb(eb.ref(mark as never), 'is', null), eb(eb.ref(mark as never), '=', no as never)]));
      if (step.whileEmpty) for (const column of rule.held) out = out.where((eb) => eb.or([eb(eb.ref(column as never), 'is', null), eb(eb.ref(column as never), '<=', 0 as never)]));
      const person = rule.person?.column;
      if (person !== undefined && person in values) {
        const stood = step.row[person];
        out = out.where((eb) => (emptyValue(stood) ? eb(eb.ref(person as never), 'is', null) : eb(eb.ref(person as never), '=', stood as never)));
      }
      return out;
    },
    announce: async (moved) => announce(deps, target, table, 'update', moved.before, moved.after, moved),
  });
  if (outcome.count === 0) return false;
  return true;
}

/** An empty row gone — or cancelled, while old rows (a booking somebody took back) still name it. */
async function removeRow(deps: TimetableDeps, target: TimetableTarget, row: Row): Promise<boolean> {
  const { rule, table } = target;
  const pk = { [keyColumn(table)]: row[keyColumn(table)] };
  const empty = <Q extends { where: (expression: never) => Q }>(query: Q): Q => {
    let out = query.where(((eb: never) => (eb as unknown as (a: unknown, op: string, b: unknown) => unknown)(target.db.dynamic.ref(rule.state.column), '=', rule.state.open)) as never);
    for (const column of rule.held) out = out.where(sql<boolean>`coalesce(${sql.ref(column)}, 0) <= 0` as never);
    return out;
  };
  if (!(await isNamed(target, pk[keyColumn(table)]))) {
    const gone = await deps.writes.delete({ target: writeTarget(target), pk, before: row, context: contextOf(), skipIfNone: true, refine: empty as never, announce: async (count, before) => (count > 0 ? announce(deps, target, table, 'delete', before ?? row, null) : undefined) });
    return gone > 0;
  }
  const outcome = await deps.writes.update({
    target: writeTarget(target),
    pk,
    values: { [rule.state.column]: rule.state.cancelled },
    before: row,
    context: contextOf({ from: rule.state.open, to: rule.state.cancelled }),
    skipIfNone: true,
    refine: empty as never,
    announce: async (moved) => announce(deps, target, table, 'update', moved.before, moved.after, moved),
  });
  return outcome.count > 0;
}

/** Whether any row of another table names this one. */
async function isNamed(target: TimetableTarget, key: unknown): Promise<boolean> {
  for (const relation of target.view.model.relations) {
    if (relation.through !== null || relation.to.tableId !== target.table.id || relation.from.columns.length !== 1) continue;
    const found = await target.db
      .selectFrom(relation.from.tableId)
      .select(sql<number>`1`.as('one'))
      .where((eb) => eb(target.db.dynamic.ref(relation.from.columns[0]!), '=', key as never))
      .limit(1)
      .executeTakeFirst();
    if (found !== undefined) return true;
  }
  return false;
}

/** Why a row was refused, as the app's own table says it; and in a few words, what is in the way. */
function refusalOf(target: TimetableTarget, facts: TimetableFacts, step: TimetableStep, error: unknown): { reason: string; detail: string; code: string; known: boolean } {
  const { rule } = target;
  const known = error instanceof AppError && error.statusCode < 500;
  const code = String((error as { code?: unknown } | null)?.code ?? '');
  if (known && error.code === 'BOOKING_TAKEN') {
    const taken = resourcesOf(target.table);
    const resource = String((error.details as { resource?: unknown } | undefined)?.resource ?? taken[0] ?? '');
    const reason = rule.refusals.reasons.find((one) => one.resource === resource)?.value;
    if (reason !== undefined && (step.do === 'make' || step.do === 'change')) {
      const wanted = step.do === 'make' ? { ...step.values, [rule.time.start]: step.start, [rule.time.end]: step.end } : { ...step.row, ...step.placed };
      const other = overlapping(target.table, facts.rows, wanted, resource, step.do === 'change' ? step.row : null);
      return { reason, detail: other === undefined ? '' : tellOf(target, other, wanted, step.slot), code, known };
    }
  }
  return { reason: rule.refusals.other, detail: known ? error.message : '', code, known };
}

/**
 * The row in the way, by its name and its time — only when it is at the same
 * place: whoever reads the refusal may read their own place's rows alone.
 */
function tellOf(target: TimetableTarget, other: Row, wanted: Row, slot: Row | null): string {
  const { rule, table, zone } = target;
  if (rule.place !== undefined) {
    const here = rule.slots.place === undefined || slot === null ? wanted[rule.place] : slot[rule.slots.place];
    if (emptyValue(here) || String(other[rule.place]) !== String(here)) return '';
  }
  const at = (value: unknown) => {
    const instant = readInstant(value);
    if (instant === null) return '';
    const { minute } = venueClock(instant, zone);
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  };
  const name = table.table.keyField === undefined ? '' : String(other[table.table.keyField] ?? '');
  return [name, `${at(other[rule.time.start])}–${at(other[rule.time.end])}`].filter((part) => part !== '').join(' · ');
}

/** The refusals written down: one row a slot and day to come, gone once the row is made or no longer wanted. */
async function writeRefusals(deps: TimetableDeps, target: TimetableTarget, facts: TimetableFacts, refused: readonly Refused[]): Promise<void> {
  const { rule, db } = target;
  const spec = rule.refusals;
  const table = target.view.table(spec.table);
  if (table.primaryKey.length !== 1) return;
  const slotKey = target.view.table(rule.slots.table).primaryKey[0]!;
  const nameOf = (slot: unknown, day: string | null) => `${String(slot)}\u0000${day ?? ''}`;
  const standing = (await db
    .selectFrom(table.id)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(spec.day), '>=', facts.today as never))
    .execute()) as Row[];
  const wanted = new Map(refused.map((one) => [nameOf(one.slot[slotKey], one.day), one]));
  const cut = (text: string): string | null => {
    const most = table.table.columns.find((column) => column.name === spec.detail)?.maxLength ?? 200;
    return text === '' ? null : text.slice(0, most);
  };
  const attempt = async (write: () => Promise<unknown>): Promise<void> => {
    try {
      await write();
    } catch (error) {
      if (isConnectionWideError(error)) throw error;
      // Another server wrote the same one, or the slot has gone: the next run says it again.
      if (!passes(error)) deps.log?.warn({ connectionId: target.connectionId, table: table.id, err: error }, 'timetable: a refusal could not be written down');
    }
    await giveWay();
  };
  for (const row of standing) {
    const name = nameOf(row[spec.link], readDay(row[spec.day]));
    const now = wanted.get(name);
    const pk = { [table.primaryKey[0]!]: row[table.primaryKey[0]!] };
    if (now === undefined) {
      if (stillWaits(target, facts, row)) continue;
      await attempt(() => deps.writes.delete({ target: writeTarget(target, table), pk, before: row, context: contextOf(), skipIfNone: true, announce: async (count, gone) => (count > 0 ? announce(deps, target, table, 'delete', gone ?? row, null) : undefined) }));
      continue;
    }
    wanted.delete(name);
    const values: Row = {};
    if (String(row[spec.reason]) !== now.reason) values[spec.reason] = now.reason;
    if (spec.detail !== undefined && (row[spec.detail] ?? null) !== cut(now.detail)) values[spec.detail] = cut(now.detail);
    if (Object.keys(values).length === 0) continue;
    // Another thing is in the way now: it is news again.
    if (spec.seen !== undefined && isYes(row[spec.seen])) values[spec.seen] = false;
    await attempt(() => deps.writes.update({ target: writeTarget(target, table), pk, values, before: row, context: contextOf(), skipIfNone: true, announce: async (moved) => announce(deps, target, table, 'update', moved.before, moved.after, moved) }));
  }
  for (const one of wanted.values()) {
    const values: Row = { [spec.link]: one.slot[slotKey], [spec.day]: one.day, [spec.reason]: one.reason, ...(spec.detail === undefined ? {} : { [spec.detail]: cut(one.detail) }) };
    await attempt(async () => {
      await deps.writes.create({
        target: writeTarget(target, table),
        values,
        context: contextOf(),
        announce: async (row) => {
          await listOfSlot(deps, target, table, row, target.view.table(rule.slots.table), one.slot);
          await announce(deps, target, table, 'create', null, row);
        },
      });
    });
  }
}

/** A refusal this run had no say in: of a day past the weeks made ahead, for a slot that still wants it. */
function stillWaits(target: TimetableTarget, facts: TimetableFacts, refusal: Row): boolean {
  const { rule } = target;
  const day = readDay(refusal[rule.refusals.day]);
  const slotKey = target.view.table(rule.slots.table).primaryKey[0]!;
  const slot = facts.slots.find((one) => String(one[slotKey]) === String(refusal[rule.refusals.link]));
  if (slot === undefined || day === null) return false;
  if (facts.rows.some((row) => String(row[rule.slots.link]) === String(refusal[rule.refusals.link]) && readDay(row[rule.slots.day]) === day)) return false;
  const last = new Date(Date.parse(`${facts.today}T00:00:00Z`) + facts.ahead * 7 * 86_400_000).toISOString().slice(0, 10);
  return day > last && !isClosed(rule, facts.closures, rule.slots.place === undefined ? null : slot[rule.slots.place], day);
}

// ── the job, the tick and the watch ─────────────────────────────────────────

const payloadSchema = z.object({ connectionId: z.string().min(1).max(64) }).strict();

/** Every timetable of a connection brought into step, round after round until nothing asks for more. */
export async function keepInStep(deps: TimetableDeps, connectionId: string): Promise<TimetableRound> {
  const runs = timetableRunsRepo(deps.meta);
  const total: TimetableRound = { made: 0, changed: 0, removed: 0, refused: 0, again: false };
  const written: Written = new Map();
  for (let n = 0; n < ROUNDS; n += 1) {
    const mark = (await runs.read(connectionId))?.wanted ?? (await runs.ask(connectionId));
    const now = deps.now?.() ?? new Date();
    const zone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
    const round = await runTimetables(deps, connectionId, now, written);
    total.made += round.made;
    total.changed += round.changed;
    total.removed += round.removed;
    total.refused = round.refused;
    total.again = round.again;
    // A room freed by this round may be what another row of it waited for.
    const freed = round.refused > 0 && round.changed + round.removed > 0;
    if (!round.again && !freed) {
      await runs.finish(connectionId, mark, venueClock(now, zone).day);
      if ((await runs.read(connectionId))?.wanted === mark) break;
    }
  }
  if (total.made + total.changed + total.removed > 0) deps.log?.info({ connectionId, made: total.made, changed: total.changed, removed: total.removed, refused: total.refused }, 'timetable brought into step');
  return total;
}

export function registerTimetableHandler(registry: JobRegistry, deps: TimetableDeps): void {
  registry.registerJobHandler(TIMETABLE_JOB_KIND, payloadSchema, async (payload) => ({ ...(await keepInStep(deps, payload.connectionId)) }), { internal: true });
}

type Enqueue = (input: EnqueueJobInput) => Promise<unknown>;
const jobOf = (connectionId: string): EnqueueJobInput => ({ kind: TIMETABLE_JOB_KIND, payload: { connectionId }, dedupeKey: `${TIMETABLE_JOB_KIND}:${connectionId}`, maxAttempts: 1 });

/** The minute's look: a job for each connection whose timetables have work, or a new day. */
export async function enqueueTimetables(deps: TimetableDeps & { enqueue: Enqueue }): Promise<number> {
  let queued = 0;
  for (const connection of await deps.manager.connections.list()) {
    if (connection.disabled || connection.readOnly) continue;
    const view = await deps.viewFor(connection.id).catch(() => null);
    if (view === null || timetableTables(view).length === 0) continue;
    const state = await timetableRunsRepo(deps.meta).read(connection.id);
    const zone = (await connectionTenantConfig(deps.meta, connection.id))?.timezone ?? 'UTC';
    if (state !== null && state.wanted === state.done && state.day === venueClock(deps.now?.() ?? new Date(), zone).day) continue;
    await deps.enqueue(jobOf(connection.id));
    queued += 1;
  }
  return queued;
}

/**
 * The tables whose rows are the people in a dated row (its bookings, its
 * waiting list): the totals `held` names, by the table they count. A booking
 * made asks for nothing; one that ends may leave a class nobody is in, kept
 * only because somebody was.
 */
interface Counted {
  table: ResolvedTable;
  rule: TimetableTarget['rule'];
  via: string;
}
const counters = new WeakMap<object, ReadonlyMap<string, readonly Counted[]>>();

function countersOf(view: SnapshotView): ReadonlyMap<string, readonly Counted[]> {
  const known = counters.get(view.model);
  if (known !== undefined) return known;
  const out = new Map<string, Counted[]>();
  for (const { table, rule } of timetableTables(view)) {
    for (const column of rule.held) {
      const rollup = table.table.columns.find((one) => one.name === column)?.rollup;
      if (rollup === undefined) continue;
      out.set(rollup.from, [...(out.get(rollup.from) ?? []), { table, rule, via: rollup.via }]);
    }
  }
  counters.set(view.model, out);
  return out;
}

/** Which columns of which tables a connection's timetables read; `null` for a table whose every change counts. */
const watched = new WeakMap<object, ReadonlyMap<string, ReadonlySet<string> | null>>();

function watchedOf(view: SnapshotView): ReadonlyMap<string, ReadonlySet<string> | null> {
  const known = watched.get(view.model);
  if (known !== undefined) return known;
  const out = new Map<string, Set<string> | null>();
  const add = (table: string, columns: readonly (string | undefined)[]) => {
    const held = out.get(table);
    if (held === null) return;
    const set = held ?? new Set<string>();
    for (const column of columns) if (column !== undefined) set.add(column);
    out.set(table, set);
  };
  for (const { table, rule } of timetableTables(view)) {
    out.set(rule.slots.table, null);
    if (rule.closures !== undefined) out.set(rule.closures.table, null);
    if (typeof rule.ahead !== 'number') add(rule.ahead.table, [rule.ahead.column]);
    const runtime = timetableTarget({ connectionId: '', view, table, rule, db: undefined as never, dialect: 'sqlite', zone: 'UTC' });
    for (const one of runtime.runtime.worked) {
      const levels = one.kind === 'opens' ? [...one.days, ...(one.weekly === undefined ? [] : [one.weekly.when, one.weekly.weekday, one.weekly.time])] : one.levels;
      for (const level of levels) add(level.table, [level.column]);
    }
    for (const copy of refreshedCopies({ view, table, rule })) add(copy.toTable, [copy.from]);
    // A row moved, cancelled or given back: what it held may be what another waits for.
    add(table.id, [rule.time.start, rule.time.end, rule.state.column, rule.slots.link, ...resourcesOf(table), ...rule.held, rule.time.byHand, ...(rule.carries ?? []).flatMap((group) => [group.byHand, ...group.columns.map((pair) => pair.column)])]);
  }
  watched.set(view.model, out);
  return out;
}


export interface TimetableWatch {
  onRecordEvent(event: RecordWriteEvent): Promise<void>;
  /** Rows came or went by a door that announces none of them (a sample). */
  ask(connectionId: string): Promise<void>;
}

/**
 * Hears every announced write: one of something a timetable reads asks for a
 * run. The timetable's own writes ask for none. Never throws.
 */
export function createTimetableWatch(deps: Pick<TimetableDeps, 'meta' | 'manager' | 'viewFor'> & { enqueue: Enqueue; warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined }): TimetableWatch {
  /** One ask in flight a connection, and at most one more behind it: a bulk change of two hundred rows is two marks, not two hundred. */
  const asking = new VisitorMap<string, { now: Promise<void>; next: Promise<void> | null }>();
  const askOnce = async (connectionId: string): Promise<void> => {
    await timetableRunsRepo(deps.meta).ask(connectionId);
    await deps.enqueue(jobOf(connectionId));
  };
  const ask = (connectionId: string): Promise<void> => {
    const flying = asking.get(connectionId);
    if (flying === undefined) {
      const entry: { now: Promise<void>; next: Promise<void> | null } = { now: Promise.resolve(), next: null };
      entry.now = askOnce(connectionId).finally(() => {
        if (entry.next === null) asking.delete(connectionId);
      });
      asking.set(connectionId, entry);
      return entry.now;
    }
    flying.next ??= flying.now.catch(() => undefined).then(() => {
      asking.delete(connectionId);
      return ask(connectionId);
    });
    return flying.next;
  };
  return {
    async ask(connectionId) {
      try {
        const view = await deps.viewFor(connectionId);
        if (view !== null && timetableTables(view).length > 0) await ask(connectionId);
      } catch (error) {
        deps.warn?.({ err: error, connectionId }, 'timetable: a run could not be asked for');
      }
    },
    async onRecordEvent(event) {
      if (event.timetable === true || event.cause === 'settled') return;
      try {
        const view = await deps.viewFor(event.connectionId);
        if (view === null) return;
        // A booking that ended (or moved): one look at its class by key, and a run only when nobody is left in a slot's class to come.
        const { before: was } = event;
        if (event.action !== 'create' && was !== null) {
          for (const { table, rule, via } of countersOf(view).get(event.table.id) ?? []) {
            if (emptyValue(was[via])) continue;
            const { db } = await deps.manager.data(event.connectionId);
            const row = await fetchByPk(db, table, { [keyColumn(table)]: was[via] });
            if (row !== undefined && !emptyValue(row[rule.slots.link]) && isOpenRow(rule, row, new Date()) && !isHeld(rule, row)) {
              await ask(event.connectionId);
              return;
            }
          }
        }
        const columns = watchedOf(view).get(event.table.id);
        if (columns === undefined) return;
        const { before, after } = event;
        if (columns !== null && before !== null && after !== null && ![...columns].some((column) => !holdsSame(event.table, column, before[column], after[column]))) return;
        await ask(event.connectionId);
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'timetable: a change could not be heard');
      }
    },
  };
}
