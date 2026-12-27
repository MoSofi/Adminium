// SPDX-License-Identifier: MIT
/**
 * A PLACE BOOKED, in one save with what pays for it: `bookPlace`, the one
 * function the person's door, the desk's and Adminium itself book through.
 *
 *   1. a retry of a booking already made answers it;
 *   2. the rows are read and judged on the pool: which way pays, whose, which
 *      spot — THE PLAN;
 *   3. the save takes its locks in one sorted call: the PERSON's (their week,
 *      their other classes, twice in one class), the CLASS's (its places, its
 *      spots), and the pack's own, named by the add-on's rule;
 *   4. under them the rows are read and judged AGAIN, on the save's own
 *      transaction. The same plan goes on; another one starts over from 2,
 *      with nothing written; a refusal is the answer;
 *   5. the row, its pack, the count of places, the price, the pack's use and
 *      the totals: all or nothing.
 *
 * A late cancel taken back is the same steps on its own row, and pays nothing:
 * what was kept is what pays.
 *
 * MySQL reads what is committed at each statement here (`committedReads`): a
 * save that waited for the class's row while it was called off must see so.
 */
import type { NamedLock } from '../crud/capacity/locks.js';
import { LockMoved } from '../crud/capacity/locks.js';
import { writeConflict } from '../crud/db-errors.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { StateMoveRefused } from '../crud/states.js';
import type { RecordWriteService, WriteContext, WriteTarget } from '../crud/write-service.js';
import type { SourceDatabase } from '../connections/manager.js';
import { AppError } from '../errors.js';
import type { Kysely } from 'kysely';
import { everyRow, rowsOf } from '../public-api/enrol.js';
import { readInstant } from '../crud/moments.js';
import { lineOf, waitedFor } from './line.js';
import type { BookAt } from './at.js';
import { askPacks, readBook, type BookFor, type BookKnows, type BookRead, type PackAnswers } from './facts.js';
import { judgeBook, type BookAsk, type BookPlan, type BookReason } from './judge.js';
import { tellBooked, type BookTeller, type TellDeps } from './tell.js';

type Db = Kysely<SourceDatabase>;

/** Why the door says no beside the judge's own reasons: a late cancel not agreed to, a retry key of another booking, nothing to cancel, money on its way, a total that moved. */
export type DoorReason = BookReason | 'late' | 'key' | 'not-booked' | 'paying' | 'total' | 'override';

export class BookRefused extends Error {
  override readonly name = 'BookRefused';
  constructor(
    readonly reason: DoorReason,
    readonly params: Record<string, unknown> = {},
  ) {
    super(`Not booked: ${reason}.`);
  }
}

/** What was planned is not what stands under the locks: planned again. */
class PlanMoved extends Error {
  override readonly name = 'PlanMoved';
}

/** How often a booking is planned before it gives up: somebody else was quicker each time. */
const TRIES = 4;

export interface BookDeps extends TellDeps {
  writes: RecordWriteService;
  /** Those who wait go first: the list is moved on before somebody else is judged (`list.ts`). Never throws. */
  first?: ((input: { at: BookAt; db: Db; knows: BookKnows; session: string; except: string }) => Promise<void>) | undefined;
}

export interface PlaceInput {
  at: BookAt;
  /** The pool. */
  db: Db;
  knows: BookKnows;
  who: BookFor;
  ask: BookAsk;
  context: WriteContext;
  teller: BookTeller;
  /** The retry key, hashed; null: none was sent. */
  key: string | null;
  /** The price the person was shown: another one refuses. */
  total?: string | undefined;
  /** Why the desk set a rule aside. */
  reason?: string | undefined;
  /** Whether those who wait and were not asked yet go first: judged under the locks. */
  inLine?: true | undefined;
  /** The rows just made, before anybody is told of them: a rehearsal's are entered as sample rows first, so no mail takes one for real. */
  entered?: ((rows: readonly { table: ResolvedTable; row: Row }[]) => Promise<void>) | undefined;
  /** Moved up from the waiting list: until when the place can be given back for nothing. */
  promoted?: { freeUntil: number } | undefined;
  /** Whether whoever books for somebody else still may: asked again under the locks, on the save's own transaction. */
  mayBookFor?: ((db: Db) => Promise<boolean>) | undefined;
}

export interface Placed {
  row: Row;
  /** A new booking; false for a retry answered, or a late cancel taken back. */
  created: boolean;
  replayed: boolean;
  plan: BookPlan | null;
  read: BookRead | null;
}

/** The lock of one person's bookings: their week, their month, their other classes. */
export const personLock = (at: BookAt, person: string): NamedLock => ({ name: `${at.connectionId}|${at.table.id}|book|person|${person}`, busy: 'CAPACITY_BUSY' });

/**
 * The turn of one sale's packs. Whoever books with one or takes a late cancel
 * of one back takes it first of all (the name sorts before every other), and a
 * withdrawal from the sale holds it from its beginning to its end: until then
 * the pack is out of use, and after it there is none.
 */
export const saleLock = (at: BookAt, order: string): NamedLock => ({ name: `!book|sale|${at.connectionId}|${at.rule.pack?.sold?.order.table ?? ''}|${order}`, busy: 'CAPACITY_BUSY' });
const turnsOf = (at: BookAt, who: BookFor, plan: BookPlan): NamedLock[] => [...(plan.order === null ? [] : [saleLock(at, plan.order)]), ...whoLocks(at, who)];

/** The person's, and whoever books for them: the places somebody holds unpaid are counted over everybody they book for. */
const whoLocks = (at: BookAt, who: BookFor): NamedLock[] => [...new Set([who.person, who.caller])].map((one) => personLock(at, one));

export const targetOf = (at: BookAt, db: Db): WriteTarget => ({ connectionId: at.connectionId, view: at.view, table: at.table, db, dialect: at.dialect, timezone: at.zone, committedReads: true });

/** The write's context as the booking door's own: who pays is proved, with the pack the judge settled is theirs to spend. */
export function doorContext(at: BookAt, context: WriteContext, by: BookAsk['by'] | 'job', pays: { payer: string; pack: string | null } | null): WriteContext {
  const base: WriteContext = { ...context, book: { by } };
  if (pays === null) return base;
  return {
    ...base,
    adjust: { ...context.adjust, proved: { table: at.table.id, column: at.rule.payer, link: pays.payer } },
    ...(pays.pack === null ? {} : { heldVouchers: new Set([pays.pack]) }),
  };
}

const samePlan = (a: BookPlan, b: BookPlan): boolean => (Object.keys(a) as (keyof BookPlan)[]).every((key) => a[key] === b[key]);

/** What a booking says of having come from the list. */
const promotedValues = (at: BookAt, promoted: PlaceInput['promoted']): Row =>
  promoted === undefined || at.rule.list === undefined ? {} : { [at.rule.list.promoted.column]: true, ...(at.rule.freeUntil === undefined ? {} : { [at.rule.freeUntil]: new Date(promoted.freeUntil).toISOString() }) };

/** What the new row holds, by the plan. */
function rowFor(at: BookAt, input: Pick<PlaceInput, 'who' | 'ask' | 'key' | 'reason'> & Partial<Pick<PlaceInput, 'promoted'>>, plan: Pick<BookPlan, 'way' | 'membership' | 'payer' | 'spot' | 'fills' | 'state'>): Row {
  const { rule } = at;
  return {
    [rule.session.column]: input.who.session,
    [rule.person.column]: input.who.person,
    [rule.by]: input.who.caller,
    [rule.payer]: plan.payer,
    [rule.way.column]: rule.way.values[plan.way],
    // (A walk-in is let in by a move of its own, once it is booked.)
    [rule.state.column]: plan.state === 'held' ? rule.state.held : rule.state.booked,
    [rule.channel.column]: input.ask.by === 'desk' ? rule.channel.desk : input.ask.by === 'list' ? rule.channel.list : rule.channel.online,
    ...(rule.membership === undefined || plan.membership === null ? {} : { [rule.membership.column]: plan.membership }),
    ...(rule.spot === undefined || plan.spot === null ? {} : { [rule.spot.column]: plan.spot }),
    ...(plan.fills === null ? {} : { [rule.fills]: plan.fills }),
    ...(input.key === null ? {} : { [rule.key]: input.key }),
    ...(rule.desk === undefined || input.reason === undefined ? {} : { [rule.desk.reason]: input.reason }),
    ...promotedValues(at, input.promoted),
  };
}

/** The booking the key made, when it is this person's on this class; a key of any other is refused. */
async function madeBy(at: BookAt, db: Db, who: BookFor, key: string | null): Promise<Row | null> {
  if (key === null) return null;
  const { rule } = at;
  const found = (await db.selectFrom(at.table.id).selectAll().where(db.dynamic.ref(rule.key), '=', key as never).limit(1).executeTakeFirst()) as Row | undefined;
  if (found === undefined) return null;
  if (String(found[rule.session.column]) !== who.session || String(found[rule.person.column]) !== who.person || String(found[rule.by]) !== who.caller) throw new BookRefused('key');
  return found;
}

/** The rows read on the pool, with the add-on's word on every pack that may pay. */
export async function lookAt(at: BookAt, db: Db, knows: BookKnows, who: BookFor, by: BookAsk['by'], now?: number): Promise<{ read: BookRead; answers: PackAnswers } | null> {
  const opts = now === undefined ? {} : { now };
  const first = await readBook(at, db, knows, who, null, opts);
  if (first === null) return null;
  const answers = await askPacks(at, knows, first, (payer) => rowFor(at, { who, ask: { by, want: { way: 'pack' } }, key: null, reason: undefined }, { way: 'pack', membership: null, payer, spot: null, fills: null, state: 'booked' }));
  if (answers.size === 0) return { read: first, answers };
  const packs = first.facts.packs.map((pack) => {
    const said = answers.get(pack.id);
    return said === undefined ? pack : { ...pack, reason: said.reason, from: said.from };
  });
  return { read: { ...first, facts: { ...first.facts, packs } }, answers };
}

/** The door's word for a refusal of the save's own: the add-on's on a pack, the limit's on the places; null for one it has no word for. */
function saidBySave(error: unknown): BookRefused | null {
  if (!(error instanceof AppError)) return null;
  const reason = (error.details as { reason?: unknown } | null | undefined)?.reason;
  if (error.code === 'CAPACITY_FULL') return new BookRefused('full');
  if (error.code === 'ADJUST_REFUSED') return new BookRefused(reason === 'used-up' ? 'used-up' : reason === 'not-for-these-items' ? 'pack-cover' : reason === 'expired' ? 'pack-ends' : reason === 'not-yet' ? 'pack-from' : 'pack');
  if (error.code === 'POSTING_REFUSED' && reason === 'used-up') return new BookRefused('used-up');
  return null;
}

const passes = (error: unknown): boolean => error instanceof BookRefused || error instanceof PlanMoved || error instanceof LockMoved;

/** Books one place, or takes a late cancel back. Throws {@link BookRefused} with nothing written. */
export async function bookPlace(deps: BookDeps, input: PlaceInput): Promise<Placed> {
  const { at, db, knows, who, ask } = input;
  if (input.reason === undefined && (ask.override?.size ?? 0) > 0) throw new BookRefused('override');
  const allowed = new Set(at.rule.desk?.may ?? []);
  for (const what of ask.override ?? []) if (ask.by !== 'desk' || !allowed.has(what)) throw new BookRefused('override', { what });
  let last: unknown = null;
  for (let attempt = 1; attempt <= TRIES; attempt += 1) {
    const before = await madeBy(at, db, who, input.key);
    if (before !== null) return { row: await finish(deps, input, before), created: false, replayed: true, plan: null, read: null };
    // A place that freed a second ago is the list's, not whoever pressed first.
    const inLine = ask.by === 'door' && at.rule.list !== undefined && deps.first !== undefined;
    if (inLine) await deps.first!({ at, db, knows, session: who.session, except: who.person });
    const looked = await lookAt(at, db, knows, who, ask.by);
    if (looked === null) throw new BookRefused('closed');
    const verdict = judgeBook(looked.read.facts, ask);
    if (!verdict.ok) throw new BookRefused(verdict.reason, verdict.params);
    try {
      // …and looked at again under the class's lock: one freed since then is asked about first, but for the last try.
      const asked = inLine && attempt < TRIES ? { ...input, inLine: true as const } : input;
      return verdict.plan.back === null ? await make(deps, asked, looked, verdict.plan) : await takeBack(deps, asked, looked, verdict.plan);
    } catch (error) {
      if (!(error instanceof PlanMoved)) throw error;
      last = error;
    }
  }
  void last;
  throw writeConflict();
}

/** The judge again, under the locks, on the save's own transaction: the same plan, or none of it. */
async function stillStands(input: PlaceInput, trx: Db, answers: PackAnswers, plan: BookPlan, was?: Row): Promise<BookRead> {
  const { at, knows, who, ask } = input;
  if (input.mayBookFor !== undefined && !(await input.mayBookFor(trx))) throw new BookRefused('person');
  const read = await readBook(at, trx, knows, who, answers, was === undefined ? {} : { was });
  if (read === null) throw new BookRefused('closed');
  const verdict = judgeBook(read.facts, ask);
  if (!verdict.ok) throw new BookRefused(verdict.reason, verdict.params);
  if (!samePlan(verdict.plan, plan)) throw new PlanMoved();
  if (input.inLine === true && read.facts.offer === null && (await waitedFor(at, trx, read.session, who.person, read.facts.now))) throw new PlanMoved();
  return read;
}

async function make(deps: BookDeps, input: PlaceInput, looked: { read: BookRead; answers: PackAnswers }, plan: BookPlan): Promise<Placed> {
  const { at, db, who, ask } = input;
  const { rule } = at;
  const target = targetOf(at, db);
  const context = doorContext(at, input.context, ask.by, { payer: plan.payer, pack: plan.pack });
  const values = rowFor(at, input, plan);
  const adjust = at.table.table.adjust;
  const codes = plan.pack === null ? undefined : adjust?.codes;
  if (plan.pack !== null && codes === undefined) throw new BookRefused('no-pack');
  let read = looked.read;
  let line = null as ListWritten | null;
  const outcome = await deps.writes.createTree({
    root: {
      name: 'booking',
      target,
      values,
      at: [],
      children: codes === undefined ? [] : [{ name: 'codes', target: { ...target, table: at.view.table(codes.table) }, values: { [codes.typed]: `held:${plan.pack!}` }, via: { column: codes.via, parentKey: at.key }, at: ['codes', 0], children: [] }],
    },
    context,
    mode: 'save',
    tellsMoved: true,
    locks: turnsOf(at, who, plan),
    replay: async (trx) => {
      const found = await madeBy(at, trx, who, input.key);
      return found === null ? null : { root: found, rows: [] };
    },
    checks: async (trx, node, row) => {
      if (node.at.length > 0) return;
      // What a project's own code changed on the way is not what was judged.
      for (const column of [rule.session.column, rule.person.column, rule.by, rule.payer, rule.way.column, ...(rule.membership === undefined ? [] : [rule.membership.column]), ...(rule.spot === undefined ? [] : [rule.spot.column])]) {
        if (String(row[column] ?? '') !== String(values[column] ?? '')) throw new BookRefused('closed', { changed: column });
      }
      read = await stillStands(input, trx, looked.answers, plan);
    },
    expect: async (trx, root, _rows, adjusted) => {
      if (plan.pack !== null) {
        const priced = adjusted?.find((one) => one.table === at.table.id);
        const heldBack = priced?.heldBack === undefined ? null : saidBySave(priced.heldBack);
        if (heldBack !== null) throw heldBack;
        const used = (priced?.uses ?? []).filter((use) => use.voucher !== null);
        const line = adjust?.lines.find((part) => 'self' in part);
        const left = line === undefined ? 0 : Number(root[line.price] ?? 0) - Number(root[adjust!.order.discount] ?? 0);
        // One use, of the pack that was judged, and nothing left to pay.
        if (used.length !== 1 || used[0]!.voucher !== plan.pack || left > 0.004) throw new BookRefused('pack');
      }
      if (plan.way === 'single' && input.total !== undefined && Math.abs(Number(root[rule.single!.total] ?? 0) - Number(input.total)) > 0.004) throw new BookRefused('total', { total: String(root[rule.single!.total] ?? '0') });
      line = await offTheList(deps, input, trx, root);
    },
    announce: async () => undefined,
    mapError: (error) => {
      if (passes(error)) throw error;
      const said = saidBySave(error);
      if (said !== null) throw said;
      // Somebody was quicker by a way that takes no lock, or the class moved on: looked at again, and said by the judge.
      if (isUniqueViolation(error) || error instanceof StateMoveRefused) throw new PlanMoved();
      throw error;
    },
  });
  if (outcome.replayed) return { row: await finish(deps, input, outcome.root), created: false, replayed: true, plan: null, read: null };
  await input.entered?.(outcome.rows.map((row) => ({ table: row.node.target.table, row: row.record })));
  await tellBooked(deps, at, input.teller, {
    table: at.table,
    action: 'create',
    before: null,
    after: outcome.root,
    postings: outcome.postings,
    below: outcome.rows.slice(1).map((row) => ({ table: row.node.target.table, row: row.record })),
  });
  await tellList(deps, input, line);
  // The figures the booking moved (how many are in the class), once it is known everywhere.
  await outcome.tellMoved?.();
  let row = outcome.root;
  // An add-on took the whole price off: there is nothing to pay, so nothing is waited for.
  if (plan.state === 'held' && Number(row[rule.single!.total] ?? 0) <= 0) row = await moveTo(deps, input, row, rule.state.booked);
  if (plan.state === 'came') row = await moveTo(deps, input, row, rule.state.came!);
  return { row, created: true, replayed: false, plan, read };
}

/** A press answered again: the step the first one still owed (its server gone between the two saves) is taken now. */
async function finish(deps: BookDeps, input: PlaceInput, row: Row): Promise<Row> {
  const { at, db, ask } = input;
  const { rule } = at;
  const state = String(row[rule.state.column]);
  let to: string | null = null;
  if (rule.state.held !== undefined && state === rule.state.held && rule.single !== undefined && Number(row[rule.single.total] ?? 0) <= 0) to = rule.state.booked;
  if (state === rule.state.booked && ask.by === 'desk' && ask.payByLink !== true && rule.state.came !== undefined) {
    const [session] = await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, at.sessions.table, [{ column: at.sessions.key, op: 'eq', value: input.who.session as never }], 1);
    const [starts, ends] = [readInstant(session?.[rule.session.starts])?.getTime() ?? Infinity, readInstant(session?.[rule.session.ends])?.getTime() ?? 0];
    // Pressed while the class runs, somebody booked at the desk is there.
    if (Date.now() >= starts && Date.now() < ends && String(row[rule.channel.column]) === rule.channel.desk) to = rule.state.came;
  }
  if (to === null) return row;
  try {
    return await moveTo(deps, input, row, to);
  } catch (error) {
    // Moved on by somebody else since: answered as it stands.
    if (error instanceof StateMoveRefused) return (await madeBy(at, db, input.who, input.key)) ?? row;
    throw error;
  }
}

/** The next step of a booking just made, as a save of its own; the row as it stands when it cannot be taken. */
async function moveTo(deps: BookDeps, input: PlaceInput, row: Row, state: string): Promise<Row> {
  const { at } = input;
  const context = doorContext(at, input.context, input.ask.by, null);
  const outcome = await deps.writes.update({ target: targetOf(at, input.db), pk: { [at.key]: row[at.key] }, before: row, values: { [at.rule.state.column]: state }, context, announce: async () => undefined });
  await tellBooked(deps, at, input.teller, { table: at.table, action: 'update', before: outcome.before ?? row, after: outcome.after, postings: outcome.postings });
  return outcome.after ?? row;
}

async function takeBack(deps: BookDeps, input: PlaceInput, looked: { read: BookRead; answers: PackAnswers }, plan: BookPlan): Promise<Placed> {
  const { at, db, who, ask } = input;
  const { rule } = at;
  const was = looked.read.own!;
  let read = looked.read;
  let line = null as ListWritten | null;
  let passed: { before: Row; after: Row }[] = [];
  // (A late cancel taken back stays late, whoever takes it back: nothing here says it can be given up for nothing again.)
  const values: Row = {
    [rule.state.column]: rule.state.booked,
    // It takes the place of whoever cancelled late meanwhile, as a new booking would.
    ...(plan.fills === null ? {} : { [rule.fills]: plan.fills }),
    ...(rule.spot === undefined ? {} : { [rule.spot.column]: plan.spot }),
    // The key of this ask, so its retry is answered: the first one made the booking and is long over.
    ...(input.key === null ? {} : { [rule.key]: input.key }),
  };
  const mapError = (error: unknown): never => {
    if (passes(error)) throw error;
    const said = saidBySave(error);
    if (said !== null) throw said;
    if (isUniqueViolation(error) || error instanceof StateMoveRefused) throw new PlanMoved();
    throw error;
  };
  const outcome = await deps.writes.update({
    target: targetOf(at, db),
    pk: { [at.key]: was[at.key] },
    before: was,
    values,
    context: doorContext(at, input.context, ask.by, null),
    locks: turnsOf(at, who, plan),
    // Still the late cancel that was looked at: not taken back by another press, and nobody has its place.
    refine: (query) => query.where((eb) => eb.and([eb(eb.ref(rule.state.column as never), '=', rule.state.late as never), eb(eb.ref(rule.stands as never), '=', 1 as never)])),
    skipIfNone: true,
    inside: async (trx, after) => {
      read = await stillStands(input, trx, looked.answers, plan, was);
      passed = await passOn(deps, input, trx, was);
      line = await offTheList(deps, input, trx, after);
    },
    mapError,
    announce: async () => undefined,
  });
  if (outcome.count === 0 || outcome.after === null) throw new PlanMoved();
  await tellBooked(deps, at, input.teller, { table: at.table, action: 'update', before: outcome.before ?? was, after: outcome.after, postings: outcome.postings });
  for (const one of passed) await tellBooked(deps, at, input.teller, { table: at.table, action: 'update', before: one.before, after: one.after });
  await tellList(deps, input, line);
  return { row: outcome.after, created: false, replayed: false, plan, read };
}

/**
 * A late cancel taken back is nobody's to fill any more: whoever had its place
 * and cancelled late too no longer names it, but the one it had filled itself.
 */
async function passOn(deps: BookDeps, input: PlaceInput, trx: Db, was: Row): Promise<{ before: Row; after: Row }[]> {
  const { at } = input;
  const { rule } = at;
  const out: { before: Row; after: Row }[] = [];
  for (const row of await everyRow({ db: trx as never, view: at.view, dialect: at.dialect }, at.table, [{ column: rule.session.column, op: 'eq', value: input.who.session as never }, { column: rule.fills, op: 'eq', value: was[at.key] as never }])) {
    const outcome = await deps.writes.update({ target: targetOf(at, trx), pk: { [at.key]: row[at.key] }, before: row, values: { [rule.fills]: was[rule.fills] ?? null }, context: doorContext(at, input.context, input.ask.by, null), announce: async () => undefined });
    if (outcome.after !== null) out.push({ before: outcome.before ?? row, after: outcome.after });
  }
  return out;
}

/** A waiting list's row changed in a booking's own save, told once that has committed. */
interface ListWritten {
  table: ResolvedTable;
  before: Row;
  after: Row;
}

/**
 * The person's own row on the class's waiting list, settled in the booking's
 * own save: they are in, and wait no longer. One whose place waits for its
 * payment keeps its offer until that is in (`list.ts`).
 */
async function offTheList(deps: BookDeps, input: PlaceInput, trx: Db, booking: Row): Promise<ListWritten | null> {
  const { at, who } = input;
  const line = lineOf(at);
  if (line === null) return null;
  const { rule } = line;
  const [row] = await rowsOf({ db: trx as never, view: at.view, dialect: at.dialect }, line.table, [
    { column: rule.session, op: 'eq', value: who.session as never },
    { column: rule.person, op: 'eq', value: who.person as never },
    { column: rule.state.column, op: 'in', value: [rule.state.waiting, rule.state.offered] as never },
  ], 1);
  if (row === undefined) return null;
  const held = String(booking[at.rule.state.column]) === at.rule.state.held;
  const outcome = await deps.writes.update({
    target: { ...targetOf(at, trx), table: line.table },
    pk: { [line.key]: row[line.key] },
    before: row,
    values: { [rule.booking]: booking[at.key], ...(held ? {} : { [rule.state.column]: rule.state.booked }) },
    context: doorContext(at, input.context, input.ask.by, null),
    announce: async () => undefined,
  });
  return outcome.after === null ? null : { table: line.table, before: outcome.before ?? row, after: outcome.after };
}

async function tellList(deps: BookDeps, input: PlaceInput, line: ListWritten | null): Promise<void> {
  if (line !== null) await tellBooked(deps, input.at, input.teller, { table: line.table, action: 'update', before: line.before, after: line.after });
}
