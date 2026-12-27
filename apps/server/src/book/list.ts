// SPDX-License-Identifier: MIT
/**
 * THE WAITING LIST MOVES ON. A person joins a full class's list; when a place
 * frees, this books the first in line who holds something that pays, as
 * themself: `bookPlace`, the same judge, locks and save as if they had pressed
 * the button, their row on the list settled in that very save. A crash leaves
 * either both or neither.
 *
 * Who holds nothing that pays, and may buy the class singly, is OFFERED the
 * place for so many minutes: once a class, however it ends, so nobody can keep
 * a place dark by letting offers go by. Never at night nor into it, and never
 * more offers than free places: counted again under the class's lock.
 *
 * A TEST MEMBERSHIP pays here as at the door: for whoever joined the list in
 * their rehearsal, and for nobody else (`rehearsed.ts`).
 *
 * Whoever cannot be booked is PASSED OVER, told why once, and goes on waiting:
 * they are asked again when a place next frees. Only a refusal passes somebody
 * over; a fault (a lock not got, the database away) ends the pass, and the
 * minute's look tries again.
 *
 * AT NIGHT somebody is booked only if they can still say no after they are
 * told in the morning; else the place is open to everybody.
 */
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { placesLock } from '../crud/capacity/judge.js';
import { isUniqueViolation } from '../crud/decided-columns.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { PaymentInFlight, StateMoveRefused } from '../crud/states.js';
import type { RecordWriteService, WriteContext } from '../crud/write-service.js';
import { everyRow, holdsAll, rowsAmong, rowsOf } from '../public-api/enrol.js';
import { takesPlace, type BookAt } from './at.js';
import { readBook, type BookFor, type BookKnows, type BookRead } from './facts.js';
import { isGuardian, type BookHome } from './home.js';
import { fullFor, spotFor, stoppedBy, waysOf, type BookReason, type Spot } from './judge.js';
import { lineOf, lineOn, lineRows, lineSettings, lineTimes, movesNow, movesUntil, offersNow, openOffers, type Line, type LineSettings, type LineTimes } from './line.js';
import { bookPlace, BookRefused, doorContext, lookAt, personLock, targetOf, type BookDeps } from './place.js';
import { enterRehearsed, forgetRehearsed, rehearsedRow } from './rehearsed.js';
import { placesOf, spotsOf, whole } from './spots.js';
import { tellBooked, type BookTeller } from './tell.js';

type Db = Kysely<SourceDatabase>;

/** How long after an offer has ended the place it is being paid for still waits for the payment. */
const PAYING_MS = 5 * 60_000;
/** How many people a pass asks that somebody is waiting for on a page; one of Adminium's own asks everybody. */
const TRIES_IN_LINE = 10;
/** The list moves on as Adminium itself, whoever's press made it look. */
export const LIST_CONTEXT: WriteContext = { origin: 'automation', hops: 0, actor: { id: null, label: 'Bookings', kind: 'system' }, request: null };

const ms = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;
const text = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
const iso = (moment: number): string => new Date(moment).toISOString();

export interface ListInput {
  at: BookAt;
  /** The pool. */
  db: Db;
  knows: BookKnows;
  home: BookHome | null;
  context: WriteContext;
}

/** Nothing pays: a refusal somebody can meet by buying the class. */
const UNPAID: ReadonlySet<BookReason> = new Set(['nothing', 'no-membership', 'starts', 'ends', 'cover', 'week', 'month', 'no-pack', 'pack-cover', 'pack-from', 'pack-ends', 'used-up', 'pack', 'ask', 'opens']);

/** Rows of the list written, one save each, told as any is. Null: it was moved meanwhile. */
async function writeRow(deps: BookDeps, input: Pick<ListInput, 'at' | 'db' | 'context'>, line: Line, row: Row, values: Row, how: { teller?: BookTeller; by?: 'door' | 'desk' | 'job'; locks?: Parameters<RecordWriteService['update']>[0]['locks']; inside?: (trx: Db) => Promise<void>; entered?: (row: Row) => Promise<void> } = {}): Promise<Row | null> {
  const { at, db } = input;
  const { rule } = line;
  try {
    const outcome = await deps.writes.update({
      target: { ...targetOf(at, db), table: line.table },
      pk: { [line.key]: row[line.key] },
      before: row,
      values,
      context: doorContext(at, input.context, how.by ?? 'job', null),
      ...(how.locks === undefined ? {} : { locks: how.locks }),
      refine: (query) => query.where((eb) => eb(eb.ref(rule.state.column as never), '=', row[rule.state.column] as never)),
      skipIfNone: true,
      ...(how.inside === undefined ? {} : { inside: how.inside }),
      announce: async () => undefined,
    });
    if (outcome.count === 0 || outcome.after === null) return null;
    await how.entered?.(outcome.after);
    await tellBooked(deps, at, how.teller ?? { by: 'job' }, { table: line.table, action: 'update', before: outcome.before ?? row, after: outcome.after });
    return outcome.after;
  } catch (error) {
    // Somebody else moved it on first.
    if (error instanceof StateMoveRefused) return null;
    throw error;
  }
}

const classOf = async (input: Pick<ListInput, 'at'>, db: Db, session: string): Promise<Row | undefined> =>
  (await rowsOf({ db: db as never, view: input.at.view, dialect: input.at.dialect }, input.at.sessions.table, [{ column: input.at.sessions.key, op: 'eq', value: session as never }], 1))[0];

const bookingsOf = (at: BookAt, db: Db, session: string): Promise<Row[]> => everyRow({ db: db as never, view: at.view, dialect: at.dialect }, at.table, [{ column: at.rule.session.column, op: 'eq', value: session as never }]);

/**
 * How many places anybody could book online now, every open offer left out: below nothing, more was offered than there is.
 * `least`: what the caller asks for at all; below it the room's spots are not looked at, as they only make it less.
 */
async function freePlaces(at: BookAt, line: Line, db: Db, session: Row, now: number, least = 1): Promise<{ free: number; taken: Row[]; gone: Row[] }> {
  const key = String(session[at.sessions.key]);
  const rows = await bookingsOf(at, db, key);
  const taken = rows.filter((row) => takesPlace(at, row));
  const online = taken.filter((row) => String(row[at.rule.channel.column]) !== at.rule.channel.desk).length;
  const offered = (await openOffers(at, line, db, key, new Set(taken.map((row) => String(row[at.key]))), now)).length;
  const most = at.rule.session.online === undefined ? null : whole(session[at.rule.session.online]);
  const left = (spots: readonly Spot[] | null) => Math.min(placesOf(at, session, spots) - taken.length, (most ?? Number.MAX_SAFE_INTEGER) - online) - offered;
  let free = left(null);
  if (free >= least) free = left((await spotsOf(at, db, [session]))[0] ?? null);
  return { free, taken, gone: rows.filter((row) => !takesPlace(at, row)) };
}

export interface Pass {
  booked: number;
  offered: number;
  passed: number;
  /** Offers that were let go by, and rows closed with the class. */
  ended: number;
  /** When the next offer ends: looked at again then. */
  next: number | null;
}

/**
 * One class's list, moved on: offers that have ended, then the closing, then —
 * while a place is free — the next in line. `except`: who is pressing "book"
 * at this moment; nobody behind them goes first.
 */
export async function moveOn(deps: BookDeps, input: ListInput, session: string, opts: { except?: string | undefined; tries?: number | undefined; /** Only those not passed over yet: a look in between. */ fresh?: boolean | undefined; now?: (() => number) | undefined } = {}): Promise<Pass> {
  const { at, db } = input;
  const pass: Pass = { booked: 0, offered: 0, passed: 0, ended: 0, next: null };
  const line = lineOf(at);
  if (line === null) return pass;
  const clock = opts.now ?? Date.now;
  const row = await classOf(input, db, session);
  if (row === undefined) return pass;
  const settings = await lineSettings(line, db);
  const times = lineTimes(at, line, row, settings);
  let waiting = await lineRows(at, line, db, session, settings, clock());
  if (waiting.length === 0) return pass;

  // ── offers answered, or let go by ──
  for (const one of waiting.filter((entry) => String(entry[line.rule.state.column]) === line.rule.state.offered || text(entry[line.rule.booking]) !== null)) {
    const next = await endOffer(deps, input, line, one, clock());
    if (next === 'ended') pass.ended += 1;
    else if (typeof next === 'number') pass.next = pass.next === null ? next : Math.min(pass.next, next);
  }

  // ── the list closes: with the class, or before it ──
  const open = holdsAll(row, at.rule.session.where) && clock() < times.cutoff;
  if (!open) {
    for (const one of await lineRows(at, line, db, session, settings, clock())) {
      // (One that is being paid for ends by its own clock.)
      if (String(one[line.rule.state.column]) === line.rule.state.offered && holdsAll(row, at.rule.session.where) && (ms(one[line.rule.until]) ?? 0) > clock()) continue;
      if ((await writeRow(deps, input, line, one, { [line.rule.state.column]: line.rule.state.closed })) !== null) pass.ended += 1;
    }
    return pass;
  }

  // ── the next in line, while a place is free ──
  if (!lineOn(line, row) || !movesNow(times, settings, clock(), at.zone)) return pass;
  let { free, gone } = await freePlaces(at, line, db, row, clock());
  if (free < 1) return pass;
  waiting = (await lineRows(at, line, db, session, settings, clock())).filter((one) => String(one[line.rule.state.column]) === line.rule.state.waiting);
  let tries = opts.tries ?? Infinity;
  for (const one of waiting) {
    if (free < 1 || tries < 1) break;
    if (opts.except !== undefined && String(one[line.rule.person]) === opts.except) break;
    if (opts.fresh === true && ms(one[line.rule.passed.at]) !== null) continue;
    tries -= 1;
    const done = await next(deps, input, line, one, { row, times, settings, prefer: freedSpot(at, gone), now: clock });
    if (done === 'stop') break;
    if (done === 'booked') pass.booked += 1;
    if (done === 'offered') {
      pass.offered += 1;
      const until = clock() + settings.claim;
      pass.next = pass.next === null ? until : Math.min(pass.next, until);
    }
    if (done === 'passed') pass.passed += 1;
    if (done === 'booked' || done === 'offered') ({ free, gone } = await freePlaces(at, line, db, row, clock()));
  }
  return pass;
}

/** Whether anybody waits for a class, or was offered a place in it. */
export async function anybodyWaits(at: BookAt, db: Db, session: string): Promise<boolean> {
  const line = lineOf(at);
  if (line === null) return false;
  const { rule } = line;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  return (await rowsOf(store, line.table, [{ column: rule.session, op: 'eq', value: session as never }, { column: rule.state.column, op: 'in', value: [rule.state.waiting, rule.state.offered] as never }], 1)).length > 0;
}

/** Whether a pass would find anything to do: an offer to look at, a list to close, or a place free with somebody to ask. `fresh`: somebody nobody asked yet. */
export async function turnIn(at: BookAt, db: Db, session: string, opts: { fresh?: boolean | undefined } = {}): Promise<boolean> {
  const line = lineOf(at);
  if (line === null) return false;
  const { rule } = line;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const rows = await everyRow(store, line.table, [{ column: rule.session, op: 'eq', value: session as never }, { column: rule.state.column, op: 'in', value: [rule.state.waiting, rule.state.offered] as never }]);
  if (rows.length === 0) return false;
  if (rows.some((row) => String(row[rule.state.column]) === rule.state.offered || text(row[rule.booking]) !== null)) return true;
  const row = await classOf({ at }, db, session);
  if (row === undefined) return false;
  const settings = await lineSettings(line, db);
  const times = lineTimes(at, line, row, settings);
  const now = Date.now();
  if (now >= times.cutoff || !holdsAll(row, at.rule.session.where)) return true;
  if (!lineOn(line, row) || !movesNow(times, settings, now, at.zone)) return false;
  if (opts.fresh === true && rows.every((one) => ms(one[rule.passed.at]) !== null)) return false;
  return (await freePlaces(at, line, db, row, now)).free > 0;
}

/** The spot given up last: whoever moves up sits there, if it is still free. */
function freedSpot(at: BookAt, gone: readonly Row[]): string | null {
  const column = at.rule.spot?.column;
  if (column === undefined) return null;
  return gone.map((row) => text(row[column])).filter((spot): spot is string => spot !== null).at(-1) ?? null;
}

/** An offer whose person booked, whose time is over, or whose payment never came. Answers when it is over, for one still open. */
async function endOffer(deps: BookDeps, input: ListInput, line: Line, row: Row, now: number): Promise<'ended' | number | null> {
  const { at, db } = input;
  const { rule } = line;
  const until = ms(row[rule.until]) ?? 0;
  const linked = text(row[rule.booking]);
  const [booking] = linked === null ? [] : await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, at.table, [{ column: at.key, op: 'eq', value: linked as never }], 1);
  const held = booking !== undefined && String(booking[at.rule.state.column]) === at.rule.state.held;
  if (booking !== undefined && takesPlace(at, booking) && !held) {
    // Paid for: they are in.
    await writeRow(deps, input, line, row, { [rule.state.column]: rule.state.booked });
    return null;
  }
  if (String(row[rule.state.column]) !== rule.state.offered) return null;
  if (now < until + (held ? PAYING_MS : 0)) return until + (held ? PAYING_MS : 0);
  if (held) {
    // The offer is over and nobody paid: the place is let go, unless a payment is on its way this moment.
    const to = at.rule.state.lapsed!;
    try {
      const outcome = await deps.writes.update({
        target: targetOf(at, db),
        pk: { [at.key]: booking![at.key] },
        before: booking!,
        values: { [at.rule.state.column]: to },
        context: { ...doorContext(at, input.context, 'job', null), declared: { from: at.rule.state.held!, to } },
        refine: (query) => query.where((eb) => eb(eb.ref(at.rule.state.column as never), '=', at.rule.state.held as never)),
        skipIfNone: true,
        announce: async () => undefined,
      });
      if (outcome.count === 0) return null;
      await tellBooked(deps, at, { by: 'job' }, { table: at.table, action: 'update', before: outcome.before ?? booking!, after: outcome.after, postings: outcome.postings });
    } catch (error) {
      if (error instanceof PaymentInFlight || error instanceof StateMoveRefused) return null;
      throw error;
    }
  }
  const after = await writeRow(deps, input, line, row, {
    [rule.state.column]: rule.state.waiting,
    [rule.lapsed]: iso(now),
    [rule.booking]: null,
    ...(ms(row[rule.passed.at]) === null ? { [rule.passed.at]: iso(now), [rule.passed.why]: 'offer' } : {}),
  });
  return after === null ? null : 'ended';
}

/** Who books for somebody who waits: whoever put them on the list, while they still may; else the person. */
async function whoFor(input: ListInput, line: Line, row: Row, session: string): Promise<BookFor> {
  const person = String(row[line.rule.person]);
  const by = text(row[line.rule.by]);
  if (by === null || by === person || !(await isGuardian(input.at, input.db, input.home, by, person))) return { session, person, caller: person };
  // One the business has blocked since books for nobody: the person goes on as themself.
  const { people } = input.at;
  const [guardian] = await rowsOf({ db: input.db as never, view: input.at.view, dialect: input.at.dialect }, people.table, [{ column: people.key, op: 'eq', value: by as never }], 1);
  return { session, person, caller: guardian !== undefined && holdsAll(guardian, input.at.rule.person.where) ? by : person };
}

/** One person asked: booked, offered the place, passed over; `stop` when there is no place after all. */
async function next(deps: BookDeps, input: ListInput, line: Line, row: Row, on: { row: Row; times: LineTimes; settings: LineSettings; prefer: string | null; now: () => number }): Promise<'booked' | 'offered' | 'passed' | 'gone' | 'stop'> {
  const { at, db } = input;
  const { rule } = line;
  const session = String(on.row[at.sessions.key]);
  const who = await whoFor(input, line, row, session);
  const rehearsed = await rehearsedRow(deps.meta, at, db, line.table, row);
  const knows: BookKnows = { ...input.knows, rehearsing: rehearsed !== null };
  try {
    await bookPlace(deps, {
      at,
      db,
      knows,
      who,
      ask: { by: 'list', want: { way: 'best' }, spot: { prefer: on.prefer } },
      context: input.context,
      teller: { by: 'job' },
      key: null,
      promoted: { freeUntil: on.times.freeUntil },
      ...(rehearsed === null ? {} : { entered: (rows) => enterRehearsed(deps.meta, at, db, rehearsed, rows).catch((error: unknown) => deps.app?.log.warn({ err: error }, 'rehearsal: a booking could not be entered as sample data')) }),
      ...(who.caller === who.person ? {} : { mayBookFor: (trx: Db) => isGuardian(at, trx, input.home, who.caller, who.person) }),
    });
    return 'booked';
  } catch (error) {
    if (!(error instanceof BookRefused)) throw error;
    const { reason } = error;
    if (reason === 'full' || reason === 'closed' || reason === 'started' || reason === 'spot-needed' || reason === 'spot-taken') return 'stop';
    if (reason === 'booked') {
      // They are in already, and only the list does not say so.
      const [own] = (await bookingsOf(at, db, session)).filter((one) => String(one[at.rule.person.column]) === who.person && takesPlace(at, one));
      if (own !== undefined && String(own[at.rule.state.column]) !== at.rule.state.held) await writeRow(deps, input, line, row, { [rule.state.column]: rule.state.booked, [rule.booking]: own[at.key] });
      return 'gone';
    }
    if (UNPAID.has(reason as BookReason) && ms(row[rule.offered]) === null && offersNow(on.times, on.settings, on.now(), at.zone)) {
      const offered = await offer(deps, { ...input, knows }, line, row, who, on);
      if (offered !== null) return offered;
    }
    // Told once, however often they are asked.
    if (ms(row[rule.passed.at]) === null) await writeRow(deps, input, line, row, { [rule.passed.at]: iso(on.now()), [rule.passed.why]: reason });
    return 'passed';
  }
}

/** The place offered, where the class is sold singly and whoever would pay may buy it now; null: it is not for them. */
async function offer(deps: BookDeps, input: ListInput, line: Line, row: Row, who: BookFor, on: { row: Row; times: LineTimes; settings: LineSettings; prefer: string | null; now: () => number }): Promise<'offered' | 'gone' | 'stop' | null> {
  const { at, db, knows } = input;
  const { rule } = line;
  const looked = await lookAt(at, db, knows, who, 'list');
  if (looked === null || !waysOf(looked.read.facts, { by: 'list' }).some((way) => way.way === 'single' && way.ok)) return null;
  const spot = spotFor(looked.read.facts, { by: 'list', want: { way: 'single' }, spot: { prefer: on.prefer } }, null);
  if (!spot.ok) return 'stop';
  const now = on.now();
  const lock = placesLock(targetOf(at, db), at.rule.session.column, who.session);
  try {
    const after = await writeRow(
      deps,
      input,
      line,
      row,
      { [rule.state.column]: rule.state.offered, [rule.offered]: iso(now), [rule.until]: iso(now + on.settings.claim), [rule.booking]: null, ...(rule.spot === undefined ? {} : { [rule.spot]: spot.spot }) },
      {
        ...(lock === null ? {} : { locks: [lock] }),
        // Under the class's lock, with this offer counted: never more promised than there is.
        inside: async (trx) => {
          const fresh = await classOf(input, trx, who.session);
          if (fresh === undefined || !holdsAll(fresh, at.rule.session.where) || (await freePlaces(at, line, trx, fresh, now, 0)).free < 0) throw new BookRefused('full');
        },
      },
    );
    return after === null ? 'gone' : 'offered';
  } catch (error) {
    if (error instanceof BookRefused) return 'stop';
    throw error;
  }
}

/** Those who wait go first: the list is moved on before somebody who presses is judged, a few people at most. A fault is logged and stops nobody. */
export async function firstInLine(deps: BookDeps, input: Omit<ListInput, 'knows' | 'context'> & { session: string; except: string; knows: () => Promise<BookKnows> }, log?: { warn(data: Record<string, unknown>, message: string): void }): Promise<void> {
  const { session, except, at, db, home } = input;
  try {
    if (!(await turnIn(at, db, session))) return;
    // Judged as the list's own look judges, whoever presses and however.
    const rest: ListInput = { at, db, home, knows: await input.knows(), context: LIST_CONTEXT };
    const pass = await moveOn(deps, rest, session, { except, tries: TRIES_IN_LINE });
    // So many who hold nothing before them: those nobody asked yet are not left out for it.
    if (pass.passed >= TRIES_IN_LINE) await moveOn(deps, rest, session, { except, tries: TRIES_IN_LINE, fresh: true });
  } catch (error) {
    log?.warn({ err: error, session }, 'bookings: the waiting list could not move on before a booking');
  }
}

/** Why somebody cannot wait, beside what stops a booking. */
export type WaitReason = 'list-off' | 'list-over' | 'list-most' | 'not-full' | 'not-waiting';

export class WaitRefused extends Error {
  override readonly name = 'WaitRefused';
  constructor(
    readonly reason: WaitReason | BookReason,
    readonly params: Record<string, unknown> = {},
  ) {
    super(`Not waiting: ${reason}.`);
  }
}

/** Puts somebody on the class's list, or answers the place they have there. Under the person's lock and the class's. */
export async function joinList(deps: BookDeps, input: ListInput, who: BookFor, how: { by: 'door' | 'desk'; teller: BookTeller; mayWaitFor?: ((db: Db) => Promise<boolean>) | undefined; /** Joined in a rehearsal: the row is entered as one before anybody is told. */ entered?: ((row: Row) => Promise<void>) | undefined }): Promise<{ row: Row; joined: boolean }> {
  const { at, db, knows } = input;
  const line = lineOf(at);
  if (line === null) throw new WaitRefused('list-off');
  const { rule } = line;
  const target = { ...targetOf(at, db), table: line.table };
  const context = doorContext(at, input.context, how.by, null);
  const lock = placesLock(targetOf(at, db), at.rule.session.column, who.session);
  const locks = [...new Set([who.person, who.caller])].map((one) => personLock(at, one)).concat(lock === null ? [] : [lock]);
  const mine = async (on: Db): Promise<Row | undefined> =>
    (await rowsOf({ db: on as never, view: at.view, dialect: at.dialect }, line.table, [{ column: rule.session, op: 'eq', value: who.session as never }, { column: rule.person, op: 'eq', value: who.person as never }], 1))[0];
  const waits = (row: Row | undefined): boolean => row !== undefined && [rule.state.waiting, rule.state.offered].includes(String(row[rule.state.column]));
  const judged = async (on: Db): Promise<void> => {
    if (how.mayWaitFor !== undefined && !(await how.mayWaitFor(on))) throw new WaitRefused('person');
    // (What they hold is asked when a place frees: nobody needs anything to wait.)
    const read = await readBook(at, on, { ...knows, packs: null }, who, null);
    if (read === null) throw new WaitRefused('closed');
    await mayWait(at, line, on, read, how.by);
  };
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const before = await mine(db);
    if (waits(before)) return { row: before!, joined: false };
    await judged(db);
    const values: Row = { [rule.by]: who.caller, [rule.joined]: iso(Date.now()), [rule.state.column]: rule.state.waiting };
    try {
      if (before === undefined) {
        const outcome = await deps.writes.createTree({
          root: { name: 'waiting', target, values: { ...values, [rule.session]: who.session, [rule.person]: who.person }, at: [], children: [] },
          context,
          mode: 'save',
          tellsMoved: true,
          locks,
          checks: async (trx) => judged(trx),
          mapError: (error) => {
            throw error;
          },
          announce: async () => undefined,
        });
        await how.entered?.(outcome.root);
        await tellBooked(deps, at, how.teller, { table: line.table, action: 'create', before: null, after: outcome.root });
        await outcome.tellMoved?.();
        return { row: outcome.root, joined: true };
      }
      // (Joined for real this time: a rehearsal's turn once taken on the same row is over.)
      const entered = how.entered ?? ((row: Row) => forgetRehearsed(deps.meta, at, db, line.table, row));
      // Back on the list: last in line, passed over by nobody yet. An offer they once had is never made again.
      const after = await writeRow(deps, input, line, before, { ...values, [rule.booking]: null, [rule.passed.at]: null, [rule.passed.why]: null }, { teller: how.teller, by: how.by, locks, inside: judged, entered });
      if (after !== null) return { row: after, joined: true };
    } catch (error) {
      // Pressed twice: the other one's row is theirs.
      if (!isUniqueViolation(error) && !(error instanceof StateMoveRefused)) throw error;
    }
  }
  throw new WaitRefused('list-off');
}

/** Refuses somebody who may not wait for a class now. */
async function mayWait(at: BookAt, line: Line, db: Db, read: BookRead, by: 'door' | 'desk'): Promise<void> {
  const { rule } = line;
  const { facts } = read;
  const settings = await lineSettings(line, db);
  const times = lineTimes(at, line, read.session, settings);
  if (!lineOn(line, read.session)) throw new WaitRefused('list-off');
  const stopped = stoppedBy(facts, { by });
  if (stopped !== null) throw new WaitRefused(stopped.reason, stopped.params);
  if (facts.now >= times.cutoff) throw new WaitRefused('list-over');
  // (Places left at the desk alone are no reason to be turned away here.)
  if (!fullFor(facts, 'door', { all: facts.taken.length, online: facts.taken.filter((one) => one.online).length })) throw new WaitRefused('not-full');
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  const others = (await everyRow(store, line.table, [{ column: rule.person, op: 'eq', value: facts.person.key as never }, { column: rule.state.column, op: 'in', value: [rule.state.waiting, rule.state.offered] as never }])).filter((row) => String(row[rule.session]) !== facts.session.key);
  if (others.length === 0) return;
  const classes = await rowsAmong(store, at.sessions.table, at.sessions.key, others.map((row) => row[rule.session]));
  const ahead = classes.filter((row) => (ms(row[at.rule.session.starts]) ?? 0) > facts.now);
  const beside = ahead.find((row) => (ms(row[at.rule.session.starts]) ?? 0) < facts.session.endsAt && (ms(row[at.rule.session.ends]) ?? 0) > facts.session.startsAt);
  if (beside !== undefined) throw new WaitRefused('overlap', { session: String(beside[at.sessions.key]) });
  if (settings.most > 0 && ahead.length >= settings.most) throw new WaitRefused('list-most', { most: settings.most });
}

/** Takes somebody off the list. An offer they had goes to the next. */
export async function leaveList(deps: BookDeps, input: ListInput, who: Pick<BookFor, 'session' | 'person'>, how: { by: 'door' | 'desk'; teller: BookTeller }): Promise<Row> {
  const { at, db } = input;
  const line = lineOf(at);
  if (line === null) throw new WaitRefused('not-waiting');
  const { rule } = line;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const [row] = await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, line.table, [{ column: rule.session, op: 'eq', value: who.session as never }, { column: rule.person, op: 'eq', value: who.person as never }], 1);
    if (row === undefined) throw new WaitRefused('not-waiting');
    const state = String(row[rule.state.column]);
    if (state === rule.state.left) return row;
    if (state !== rule.state.waiting && state !== rule.state.offered) throw new WaitRefused('not-waiting');
    const after = await writeRow(deps, input, line, row, { [rule.state.column]: rule.state.left }, how);
    if (after !== null) return after;
  }
  throw new WaitRefused('not-waiting');
}

/** Where somebody stands on a class's list, as the page and the desk say it. */
export interface WaitView {
  state: 'waiting' | 'offered';
  /** 1: the next in line. */
  position: number;
  since: string | null;
  /** A place kept for them until then, and which spot. */
  offer: { until: string; at: string | null; spot: string | null } | null;
  /** They let an offer go by, or it went to somebody else: it is not made again. */
  ended: 'late' | 'taken' | null;
  /** Passed over once, and why. */
  passed: string | null;
}

export interface LineView {
  on: boolean;
  waiting: number;
  /** The last moment a place that frees still books the next in line. Null: it no longer moves. */
  until: string | null;
  me: WaitView | null;
}

/** A class's list for a page: how many wait, until when it moves on, and where the person stands. */
export async function lineView(at: BookAt, db: Db, session: Row, person: string, now: number): Promise<LineView | null> {
  const line = lineOf(at);
  if (line === null) return null;
  const { rule } = line;
  const settings = await lineSettings(line, db);
  const times = lineTimes(at, line, session, settings);
  const rows = await lineRows(at, line, db, String(session[at.sessions.key]), settings, now);
  const waiting = rows.filter((row) => String(row[rule.state.column]) === rule.state.waiting);
  const until = movesUntil(times, settings, at.zone);
  const on = lineOn(line, session) && holdsAll(session, at.rule.session.where) && now < times.cutoff;
  const own = rows.find((row) => String(row[rule.person]) === person);
  const { free } = await freePlaces(at, line, db, session, now);
  return { on, waiting: waiting.length, until: on && until > now ? iso(until) : null, me: own === undefined ? null : waitView(line, own, waiting, free, now) };
}

function waitView(line: Line, row: Row, waiting: readonly Row[], free: number, now: number): WaitView {
  const { rule } = line;
  const until = ms(row[rule.until]);
  const offered = String(row[rule.state.column]) === rule.state.offered && until !== null && until > now;
  const over = !offered && ms(row[rule.offered]) !== null;
  return {
    state: offered ? 'offered' : 'waiting',
    position: Math.max(0, waiting.findIndex((one) => one === row)) + 1,
    since: ms(row[rule.joined]) === null ? null : iso(ms(row[rule.joined])!),
    offer: offered ? { until: iso(until!), at: ms(row[rule.offered]) === null ? null : iso(ms(row[rule.offered])!), spot: rule.spot === undefined ? null : text(row[rule.spot]) } : null,
    ended: over ? (free < 1 ? 'taken' : 'late') : null,
    passed: text(row[rule.passed.why]),
  };
}

/** Everybody on a class's list, for the desk: in line, with what each would be booked by. */
export async function lineFor(input: ListInput, session: Row, now: number): Promise<{ id: string; person: string; view: WaitView; books: boolean; reason: BookReason | null; way: string | null; holding: string | null }[]> {
  const { at, db, knows } = input;
  const line = lineOf(at);
  if (line === null) return [];
  const settings = await lineSettings(line, db);
  const key = String(session[at.sessions.key]);
  const rows = await lineRows(at, line, db, key, settings, now);
  const waiting = rows.filter((row) => String(row[line.rule.state.column]) === line.rule.state.waiting);
  const { free } = await freePlaces(at, line, db, session, now);
  const out = [];
  for (const row of rows) {
    const who = await whoFor(input, line, row, key);
    const looked = await lookAt(at, db, { ...knows, rehearsing: (await rehearsedRow(knows.meta, at, db, line.table, row)) !== null }, who, 'list');
    const pays = looked === null ? null : wouldPay(looked.read);
    out.push({ id: String(row[line.key]), person: who.person, view: waitView(line, row, waiting, free, now), books: pays?.ok === true, reason: pays?.reason ?? null, way: pays?.way ?? null, holding: pays?.name ?? null });
  }
  return out;
}

/**
 * What the list would book somebody with, as their page says it: before they
 * join, what it would be if they did now; once they wait, by the turn they
 * have. A test membership is named only to whoever joined, or would join, in
 * a rehearsal: what is promised here is what happens.
 */
export async function paysOnList(at: BookAt, db: Db, knows: BookKnows, read: BookRead): Promise<ReturnType<typeof wouldPay>> {
  const line = lineOf(at);
  const { rule } = line ?? {};
  const who: BookFor = { session: read.facts.session.key, person: read.facts.person.key, caller: read.facts.caller.key };
  const [row] = line === null ? [] : await rowsOf({ db: db as never, view: at.view, dialect: at.dialect }, line.table, [{ column: rule!.session, op: 'eq', value: who.session as never }, { column: rule!.person, op: 'eq', value: who.person as never }, { column: rule!.state.column, op: 'in', value: [rule!.state.waiting, rule!.state.offered] as never }], 1);
  const rehearsing = row === undefined ? knows.rehearsing : (await rehearsedRow(knows.meta, at, db, line!.table, row)) !== null;
  const looked = rehearsing === knows.rehearsing ? null : await lookAt(at, db, { ...knows, rehearsing }, who, 'list');
  return wouldPay(looked?.read ?? read);
}

/** What somebody who waits would be booked by, if a place freed now; or why not. */
export function wouldPay(read: BookRead): { ok: boolean; way: string | null; name: string | null; reason: BookReason | null } {
  const stopped = stoppedBy(read.facts, { by: 'list' });
  if (stopped !== null) return { ok: false, way: null, name: null, reason: stopped.reason };
  const ways = waysOf(read.facts, { by: 'list' }).filter((way) => way.way !== 'single');
  const best = ways.find((way) => way.ok);
  if (best !== undefined) return { ok: true, way: best.way, name: best.way === 'membership' || best.way === 'pack' ? best.held.name : null, reason: null };
  return { ok: false, way: null, name: null, reason: ways[0]?.reason ?? 'nothing' };
}
