// SPDX-License-Identifier: MIT
/**
 * A PLACE GIVEN UP. In time or late is Adminium's to say, by the clock and
 * the booking's own moment, never the page's: a page that was told "free until
 * 17:00" and pressed a second after it is asked again, with what would be lost,
 * and nothing is written.
 *
 * What comes back is the booking's own rules at work in the same save: the
 * pack's use by its posting, a class of the week by the count, a price paid
 * online by the refund its payment starts. A late cancel keeps it, and stands.
 */
import { StateMoveRefused, PaymentInFlight } from '../crud/states.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { booleanOf } from '../crud/write-values.js';
import { writeConflict } from '../crud/db-errors.js';
import type { WriteContext } from '../crud/write-context.js';
import type { SourceDatabase } from '../connections/manager.js';
import { everyRow, rowsOf } from '../public-api/enrol.js';
import type { Kysely } from 'kysely';
import { standsNow, takesPlace, type BookAt } from './at.js';
import { wayOf } from './facts.js';
import { cancelIs, freeUntilOf } from './judge.js';
import { BookRefused, doorContext, targetOf, type BookDeps } from './place.js';
import { tellBooked, type BookTeller } from './tell.js';

type Db = Kysely<SourceDatabase>;

/** What a cancel now would keep: nothing, or what paid, with the mark and the fee of a membership's. */
export interface Loss {
  kind: 'credit' | 'count' | 'price' | null;
  mark: boolean;
  fee: string | null;
}

export interface CancelInput {
  at: BookAt;
  db: Db;
  session: string;
  person: string;
  /** What the page showed: `free` never costs anything. */
  accept: 'free' | 'late';
  /** The person says they have a reason they can show: a yes and when, never what. */
  reasonToShow?: boolean | undefined;
  /** At the desk: excused at once; or called off by the business, everything given back. */
  excused?: boolean | undefined;
  asStudio?: boolean | undefined;
  context: WriteContext;
  teller: BookTeller;
  by: 'door' | 'desk';
  now?: (() => number) | undefined;
}

export interface Cancelled {
  row: Row;
  late: boolean;
  /** What came back: a use of a pack, a class of the week or month, a price — by a refund that has started, or by the studio's own hand. */
  gaveBack: { kind: 'credit' | 'count' | 'price'; by: 'adminium' | 'studio' } | null;
  loses: Loss;
  /** Answered from a cancel already made. */
  already: boolean;
}

const KIND = { pack: 'credit', membership: 'count', single: 'price', free: null } as const;

/** What a late cancel of this booking costs, by how it was paid and the class's own fee. */
export function lossOf(at: BookAt, row: Row, session: Row): Loss {
  const way = wayOf(at, row);
  const fee = at.rule.session.fee;
  const charged = way === 'membership' && fee !== undefined && (booleanOf(session[fee.on]) === true || Number(session[fee.on]) === 1) && Number(session[fee.amount]) > 0;
  return { kind: way === null ? null : KIND[way], mark: way === 'membership' && at.rule.marks !== undefined, fee: charged ? String(session[fee!.amount]) : null };
}

const NO_LOSS: Loss = { kind: null, mark: false, fee: null };
const at_ = (value: unknown): number | null => readInstant(value)?.getTime() ?? null;

/** The booking's cancel as it would be now: free until when, whether that is over, and what it costs then. */
export function cancelNow(at: BookAt, row: Row, session: Row, now: number): { is: ReturnType<typeof cancelIs>; freeUntil: number; loses: Loss } {
  const { rule } = at;
  const startsAt = at_(session[rule.session.starts]) ?? 0;
  const cancelUntil = rule.session.cancelUntil === undefined ? null : at_(session[rule.session.cancelUntil]);
  const freeUntil = rule.freeUntil === undefined ? null : at_(row[rule.freeUntil]);
  const state = String(row[rule.state.column]);
  const is = cancelIs({ takes: takesPlace(at, row), held: state === rule.state.held, booked: state === rule.state.booked, freeUntil }, { startsAt, cancelUntil }, now);
  return { is, freeUntil: freeUntilOf(freeUntil, { startsAt, cancelUntil }), loses: is === 'late' ? lossOf(at, row, session) : NO_LOSS };
}

/** What a booking that gave everything back brought its person; `studio`: money the business took itself, and has to hand back. */
function backOf(at: BookAt, row: Row): Cancelled['gaveBack'] {
  const way = wayOf(at, row);
  const kind = way === null ? null : KIND[way];
  if (kind === null || standsNow(at, row)) return null;
  const owed = at.rule.single?.toGiveBack;
  return { kind, by: kind === 'price' && owed !== undefined && Number(row[owed] ?? 0) > 0 ? 'studio' : 'adminium' };
}

/** Cancels the person's booking of a class. Throws {@link BookRefused} with nothing written. */
export async function cancelPlace(deps: BookDeps, input: CancelInput): Promise<Cancelled> {
  const { at, db } = input;
  const { rule } = at;
  const store = { db: db as never, view: at.view, dialect: at.dialect };
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const [session] = await rowsOf(store, at.sessions.table, [{ column: at.sessions.key, op: 'eq', value: input.session as never }], 1);
    if (session === undefined) throw new BookRefused('not-booked');
    const rows = await everyRow(store, at.table, [
      { column: rule.session.column, op: 'eq', value: input.session as never },
      { column: rule.person.column, op: 'eq', value: input.person as never },
    ]);
    const row = rows.find((one) => takesPlace(at, one));
    if (row === undefined) {
      // The answer to a press that was lost: the newest is cancelled already.
      const newest = rows.at(-1);
      if (newest !== undefined && [rule.state.cancelled, rule.state.late, rule.state.lapsed].includes(String(newest[rule.state.column]))) {
        const late = String(newest[rule.state.column]) === rule.state.late;
        return { row: newest, late, gaveBack: backOf(at, newest), loses: late ? lossOf(at, newest, session) : NO_LOSS, already: true };
      }
      throw new BookRefused('not-booked');
    }
    const { is, loses } = cancelNow(at, row, session, (input.now ?? Date.now)());
    const studio = input.asStudio === true && rule.state.closed !== undefined;
    if (!studio) {
      if (is === 'started' || is === 'none') throw new BookRefused(is === 'started' ? 'started' : 'not-booked');
      if (is === 'late' && input.accept === 'free' && input.excused !== true) throw new BookRefused('late', { loses });
    }
    const to = studio ? rule.state.closed! : is === 'let-go' ? rule.state.lapsed! : is === 'late' ? rule.state.late : rule.state.cancelled;
    const values: Row = {
      [rule.state.column]: to,
      ...(rule.excused === undefined || is !== 'late' || studio ? {} : { ...(input.excused === true ? { [rule.excused.column]: true } : {}), ...(input.reasonToShow === true ? { [rule.excused.asked]: new Date().toISOString() } : {}) }),
    };
    try {
      const outcome = await deps.writes.update({
        target: targetOf(at, db),
        pk: { [at.key]: row[at.key] },
        before: row,
        values,
        context: doorContext(at, input.context, input.by, null),
        refine: (query) => query.where((eb) => eb(eb.ref(rule.state.column as never), '=', row[rule.state.column] as never)),
        skipIfNone: true,
        announce: async () => undefined,
      });
      if (outcome.count === 0 || outcome.after === null) continue;
      await tellBooked(deps, at, input.teller, { table: at.table, action: 'update', before: outcome.before ?? row, after: outcome.after, postings: outcome.postings });
      return { row: outcome.after, late: is === 'late' && !studio, gaveBack: backOf(at, outcome.after), loses: is === 'late' && !studio ? loses : NO_LOSS, already: false };
    } catch (error) {
      if (error instanceof PaymentInFlight) throw new BookRefused('paying');
      // The minute it was judged by passed, or it was moved meanwhile: looked at again.
      if (error instanceof StateMoveRefused) continue;
      throw error;
    }
  }
  throw writeConflict();
}
