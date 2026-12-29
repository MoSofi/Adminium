// SPDX-License-Identifier: MIT
/**
 * REFUNDS THAT START BY THEMSELVES (`refundOn`, plan 72 Q4, Q10, Q11).
 *
 * A payable may name the moves after which its online money goes back in
 * full by itself: a show cancelled, a customer's free cancellation. Judged at
 * the move, on the server, by who made it:
 *
 *  - `customer`: the customer's own move, through the app's public side;
 *  - `system`: Adminium's own timed move (an unpaid hold lapsing);
 *  - `refund-right`: a staff member who may refund (the install's right, or
 *    the app's own);
 *  - `staff`: any signed-in person's own move at the studio, whether or not
 *    they may refund (a front desk cancelling for the studio: the customer
 *    did nothing wrong, and is owed it whoever pressed the button).
 *
 * Anyone else's move (a kitchen cancelling, a rule) refunds nothing: the
 * payment is flagged "Refund owed" for someone who may refund. So is a move
 * while the app's own switch ("Refund free cancellations automatically") is
 * off. A move past the app's late window (`before`, a clinic) refunds nothing
 * and owes nothing: the app's own rules keep that money. With `before.binds`
 * the window holds only those movers to it (a customer's late cancel keeps
 * the deposit; the studio's own cancel never does). Moves the mapping
 * does not name (`from`) never refund: a row once handed over, checked in or
 * seen is never in a state such a move starts from.
 *
 * The refund itself runs in a job after the move committed, once per payment
 * (`auto:<attempt>`), for what is still refundable:
 *
 *  - the column model: Adminium's own refund, as a person's would be;
 *  - the rows model: Adminium writes the app's refund row as the system,
 *    with the app's own `auto` values, through the payments-table guard, then
 *    sends the money back for that row (`app-refunds.ts`). The row carries a
 *    mark (`auto:<attempt>`) in its reference column until the provider's
 *    own reference replaces it, so a run that died after writing it finds it
 *    and never writes a second.
 *
 * Each one is in Activity. The payment managers are told "Refunded
 * automatically" once the service took it, not before. One that is refused,
 * at once or days later, or that cannot be asked for, is marked "Refund owed"
 * with the service's reason, and told as that (`owed.ts`).
 *
 * With `amount`, a sum the app worked out goes back instead of everything: a
 * column's value on the row as the move left it. It is kept with the job and
 * with each payment, so what the app works out afterwards changes nothing. The
 * newest online payment gives first (`shares.ts`); what was not paid online is
 * marked "Refund owed" with its sum (`refund-amount.ts`). Nothing in the
 * column: nothing goes back, and nothing is owed. A payment is refunded by
 * itself once, so what a second move still gives of it is a person's.
 *
 * Without it, all that the payment still holds is owed (`still-owed.ts`): what a
 * person gave back meanwhile, or ticked off as paid another way, is not given
 * again. Money the bank took with a lost dispute is settled, and owed again
 * if the dispute is won after all. A run that comes late, after a server was
 * stopped, asks the payment service first what it gave back already.
 */
import { compareAmounts, decimalToMinor, DEMO_PAYMENT_KEY } from '@adminium/add-on-contracts';
import { currencyScale } from '@adminium/manifest';
import { isDuplicateKeyError, jobsRepo, payableProfilesRepo, paymentAttemptsRepo, refundNotesRepo, refundsRepo, sumAmounts, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt, type RefundNote, type RefundRow } from '@adminium/meta';
import { sql } from 'kysely';
import { z } from 'zod';

import { afterRecordWrite, type RecordWriteEvent } from '../crud/after-record-write.js';
import { pkLabel } from '../crud/records.js';
import { createWriteService } from '../crud/write-service.js';
import { writeStores } from '../crud/write-stores.js';
import { sampleListsNaming } from '../apps/sample-ledger.js';
import type { JobRegistry } from '../jobs/registry.js';
import { askAppRefund, stampOf } from './app-refunds.js';
import { byHandWords, owedWords, tellPaymentManagers } from './notices.js';
import { bankDecides, bankHasIt, isMarked, keepWait, markByHand, markOwed, REFUND_OWED, serviceSaid, smaller, waitedFor, type MarkDeps } from './owed.js';
import { exactAmount, resolvePayable, rowKeyOf } from './payables.js';
import { paidByHand } from './refund-amount.js';
import { judge, mayOwe, moverOf, refundable, sumToGive, type JudgeDeps } from './refund-judge.js';
import { onItsWay, refOf, takeRead } from './refund-notes.js';
import { limitSaid, type RefundLimit } from './refund-limit.js';
import { asAttemptWriter, AUTO_REFUND_MARK, givesBackByItself, recordBehind, mayGoByItself, refundsSaid, requestRefund, tellGivenByItself, type RefundDeps, type StillToGive } from './refunds.js';
import { AT_ONCE_MS, hasUnanswered, markAnew, owedOf, stands, type DueBack } from './still-owed.js';
import { profileOf } from './row-left.js';
import { enterOf } from './sample-money.js';
import { sharesOf, type SumOwed } from './shares.js';

export { REFUND_OWED } from './owed.js';
export { givesBackByItself } from './refunds.js';
export { moverOf, type Mover } from './refund-judge.js';

export const PAYMENTS_AUTO_REFUND_JOB = 'payments.auto-refund';

export interface RefundMoveDeps extends RefundDeps, Pick<JudgeDeps, 'setting'> {}

/** A note this old is a server that stood still, or a store put back from a backup: the money may have been settled by hand meanwhile, so a person gives it. */
export const NOTE_BY_ITSELF_MS = 60 * 60_000;

/**
 * How long after its move a payment that was still being written down then is
 * given back by itself, once it is. Later, somebody may have given it back at
 * the service without a word here, and it would be given twice.
 */
export const RECORDED_AT_ONCE_MS = 60_000;

/** A move of a record that gives money back, as it is acted on. */
export interface MoveToAct {
  connectionId: string;
  tableId: string;
  /** Null where the app no longer has it. */
  profile: PayableProfile | null;
  ref: PayableRef;
  online: PaymentAttempt[];
  to: string;
  /** By itself, or a person's to give. */
  asks: boolean;
  at: number;
  /** What the app worked out goes back, as its column says it; undefined where everything does. */
  sum?: unknown;
  /** The first column of its key, which its payments by hand link to. */
  keyColumn: string;
  /** The record's row, or as much as is known of it. */
  row: Record<string, unknown>;
  /** What the save wrote down of it: gone once it is seen to. Null for a move nothing was written down of. */
  note: RefundNote | null;
  /** The record is gone, or reads otherwise by now: a person looks whether anything is owed. */
  look?: true | undefined;
  /** Found by a look, not by the save's own step: nothing is sent unless the payment service says what it gave back. */
  late?: true | undefined;
  /** The payment that was just written down, as its record's move waited for: it is given back as the save itself would have, for `RECORDED_AT_ONCE_MS`. */
  recorded?: string | undefined;
  /** What the app works out by now, where the record stands as the move left it. */
  says?: unknown;
}

/** `late`: nothing is sent unless the payment service says what it gave back; `until`: from that moment on. */
type Late = { late?: true; until?: number };

/** A payment a move waited for is written down (`refund-notes-sweep.ts`). */
export const PAYMENTS_RECORDED_LATE_JOB = 'payments.recorded-late';

/**
 * Asks for the look at a payment written down just now, where a move of its
 * record waits to give it back: a job, so a server that stops here does it as
 * it starts again. Called once the payment is written down, and once a move
 * waits for one: whichever comes last finds the other done.
 */
export async function askOnceRecorded(deps: Pick<RefundDeps, 'meta' | 'enqueue'>, attempt: Pick<PaymentAttempt, 'id' | 'payable'>): Promise<boolean> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null || deps.enqueue === undefined) return false;
  const note = await refundNotesRepo(deps.meta).of({ connectionId, tableName, rowKey });
  if (note?.waitsFor?.includes(attempt.id) !== true) return false;
  try {
    await deps.enqueue({ kind: PAYMENTS_RECORDED_LATE_JOB, payload: { attemptId: attempt.id }, dedupeKey: `${PAYMENTS_RECORDED_LATE_JOB}:${attempt.id}:${note.token}`, maxAttempts: 5 });
  } catch (error) {
    // Another server asked for the same look in this moment: it is asked for.
    if (!isDuplicateKeyError(error)) throw error;
  }
  return true;
}

/**
 * Asks for the refund of a move, or marks its payments "Refund owed". What was
 * written down of the move (`refund-notes.ts`) goes as the last step of it, so
 * a server that stops anywhere before leaves it, and the whole is done again:
 * each step finds what an earlier run did. `waits`: a payment is just being
 * written down, and the note stays until it is.
 */
export async function actOnMove(deps: RefundDeps, move: MoveToAct): Promise<'done' | 'waits'> {
  const { meta } = deps;
  const { profile, note, asks, at, to, look } = move;
  const notes = refundNotesRepo(meta);
  if (note !== null && !(await notes.stands(note))) return 'done';
  // Those an earlier look saw to are left out; one just being written down is seen to once it is.
  const due = note?.waitsFor == null ? move.online : move.online.filter((one) => note.waitsFor!.includes(one.id));
  const waits = note === null ? [] : due.filter(onItsWay);
  // Written down after the move and marked for it already: a person has it.
  const paid = due.filter((one) => mayOwe(one) && !(note !== null && one.problem !== null && one.problem.code !== REFUND_OWED && one.recordedAt !== null && one.recordedAt >= at));
  /** Sent without asking the service first: by the save's own step, or right as the payment it waited for is written down. */
  const lateFor = (one: PaymentAttempt): Late => (move.late !== true ? {} : one.id === move.recorded ? { until: at + RECORDED_AT_ONCE_MS } : { late: true });
  /** The last step: the note goes, or stays for what is on its way. False where another server was first. */
  const seen = async (held: MetaDb = meta): Promise<boolean> => (waits.length === 0 ? refundNotesRepo(held).take(note!) : refundNotesRepo(held).leave(note!, waits.map((one) => one.id)));
  /** What waits may have been written down since it was read: that saw no move waiting for it. */
  const left = async (): Promise<'done' | 'waits'> => {
    for (const { id } of waits) {
      const now = await paymentAttemptsRepo(meta).byId(id);
      if (now !== null && mayOwe(now)) await askOnceRecorded(deps, now);
    }
    return waits.length === 0 ? 'done' : 'waits';
  };
  if (waits.length > 0) {
    await tellWaiting(deps, waits, at);
    if (paid.length === 0) {
      await seen();
      return left();
    }
  }
  if (move.sum !== undefined && profile?.mapping != null) {
    const acted = await actOnPart(deps, { ...move, profile, paid, waits: waits.length > 0, lateFor });
    // Another server is at it: the note is its to take, or there still should it stop.
    if (acted === 'elsewhere' || note === null) return 'done';
    // Nothing goes back yet: what is just being written down may change that.
    await seen();
    return left();
  }
  if (asks) {
    // Asked for once for each payment, however often this is run.
    for (const attempt of paid) await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id, since: at, ...lateFor(attempt) }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
    if (note !== null) await seen();
    return left();
  }
  for (const [nth, attempt] of paid.entries()) {
    const message = look === true ? lookMessage(attempt.payableLabel, to) : `${attempt.payableLabel} moved to ${to}: its online payment is owed a refund. Someone who may refund gives it back.`;
    await asAttemptWriter(meta, attempt.id, async (held, now) => {
      // Marked by a run that stopped before the last one, and maybe seen to since.
      if (note !== null && now.flaggedAt !== null && now.flaggedAt >= at && (now.problem === null || now.problem.code === REFUND_OWED)) return;
      // The note goes with the last mark, or neither does; one that is gone was seen to by another server.
      if (note !== null && nth === paid.length - 1 && !(await seen(held))) return;
      // Marked now, whenever it moved: how long the managers are told of it counts from here.
      if (refundable(now)) await markAnew(held, now, { code: REFUND_OWED, message, ...(look === true ? { look } : {}) }, Math.max(at, (deps.now ?? Date.now)()));
      await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: now.id, person: true }, amount: now.takenAmount ?? now.amount });
    });
  }
  if (note !== null) await seen();
  return left();
}

/** A payment that cannot be written down for so long, on a record whose money goes back: the managers are told once that it is owed. It is marked once it is written down. */
async function tellWaiting(deps: RefundDeps, waits: readonly PaymentAttempt[], at: number): Promise<void> {
  if (deps.notices === undefined || (deps.now ?? Date.now)() - at < NOTE_BY_ITSELF_MS) return;
  for (const attempt of waits) {
    if (attempt.provider === DEMO_PAYMENT_KEY || attempt.takenAmount === null) continue;
    await tellPaymentManagers(deps.notices, { kind: 'payments.needs-look', about: `refund-unrecorded:${attempt.id}:${String(at)}`, urgent: attempt.mode === 'live', actionUrl: '/studio/payments?tab=activity', words: (locale) => owedWords(attempt, attempt.takenAmount!, locale) });
  }
}

const lookMessage = (label: string, to: string): string => `${label} was moved to ${to} and has changed since, or is gone: its online payment was not given back. Someone who may refund looks whether it is owed.`;

/**
 * The sum kept with the payments of a move leaves out one that was still being
 * written down then, where the app counts what is paid. What it says now may
 * leave out what went back since, or not: so all of that payment is added, and
 * a person looks. Null where the sum is as it was.
 *
 * The same sum need not be the old one: where money of it went back since, and
 * the app takes that off, it may be what this payment brought.
 */
async function grownBy(deps: Pick<RefundDeps, 'meta'>, move: MoveToAct & { paid: readonly PaymentAttempt[] }, kept: SumOwed | undefined, amount: string, scale: number): Promise<SumOwed | null> {
  if (kept === undefined) return null;
  const since = move.paid.filter((one) => move.note?.waitsFor?.includes(one.id) === true && keptOwed(one)?.since !== kept.since);
  if (since.length === 0) return null;
  if (move.look !== true && compareAmounts(amount, kept.amount) === 0) {
    const others = move.online.filter((one) => !since.includes(one));
    const given = (await Promise.all(others.map((one) => refundsRepo(deps.meta).forAttempt(one.id)))).flat();
    if (!given.some((one) => stands(one) && one.createdAt >= kept.since)) return null;
  }
  const all = sumAmounts([kept.amount, ...since.map((one) => one.takenAmount ?? '0')]);
  return { ...kept, amount: exactAmount(all, scale) ?? all };
}

/** The sum the app worked out for the move: taken apart over the online payments, and what they cannot give marked for a person. */
async function actOnPart(deps: RefundDeps, move: MoveToAct & { profile: PayableProfile; paid: PaymentAttempt[]; waits: boolean; lateFor: (one: PaymentAttempt) => Late }): Promise<'done' | 'nothing' | 'elsewhere'> {
  const { profile, ref, online, paid, at, note, lateFor } = move;
  const { meta } = deps;
  const first = paid[0] ?? online.find(mayOwe);
  const payable = first === undefined ? await resolvePayable(deps.sources, ref, { taken: true }) : null;
  const currency = first === undefined ? (payable?.currency ?? '') : (first.takenCurrency ?? first.currency);
  const sumOf = (said: unknown): string | null => (currency === '' ? null : sumToGive(said, profile.mapping!.amount.unit, currencyScale(currency)));
  const asked = sumOf(move.sum);
  if (asked === null) return 'nothing';
  // An earlier run had kept the sum with the payments already, and with it the jobs.
  // Where a run was cut short as it raised the sum, the raised one.
  const kept = note === null ? undefined : online.flatMap((one) => keptOwed(one) ?? []).filter((one) => one.since === at).sort((a, b) => compareAmounts(b.amount, a.amount) ?? 0)[0];
  // The first of its payments, written down after the move. Worked out before it was on record (the rest was paid by hand), the sum leaves it out: what the app says now is what is due.
  const late = kept === undefined && paid.some((one) => note?.waitsFor?.includes(one.id) === true);
  // Money went back on it already, as the service told. Whether the app takes that off nobody can tell from here, so a person looks; it is named as if it did.
  const back = late ? (await Promise.all(paid.map((one) => refundsRepo(meta).forAttempt(one.id)))).flat().filter((one) => stands(one) && one.createdAt >= at) : [];
  const onBooks = back.filter((one) => one.appliedAt !== null || one.appRow !== null).map((one) => one.amount);
  // 0 is an answer: nothing more is due. A column that is gone or empty says nothing, and what it said before is named.
  const says = move.says === undefined || move.says === null || move.says === '' ? null : (sumOf(move.says) ?? '0');
  const all = sumAmounts([(late && (move.look === true || back.length > 0) ? says : null) ?? asked, ...onBooks]);
  const amount = exactAmount(all, currencyScale(currency)) ?? all;
  const grown = await grownBy(deps, move, kept, amount, currencyScale(currency));
  const [asks, look] = grown === null && back.length === 0 ? [move.asks, move.look] : [false, true as const];
  const owed = grown ?? kept ?? (await withEarlier(deps, profile, paid, amount, at, currencyScale(currency), note !== null));
  const { parts, left } = await sharesOf(meta, ref, owed, (one) => autoMark(one.id), true);
  // The service cannot be asked for a payment it gave no reference for: that one is a person's.
  const byItself = (one: PaymentAttempt): boolean => asks && one.paymentRef !== null;
  const payloadOf = (one: PaymentAttempt) => ({ attemptId: one.id, ...(byItself(one) ? { since: at, ...lateFor(one) } : { person: true }), owed });
  // Kept with each payment first: whatever happens to the job or to a refund later, this sum is what was owed.
  const unkept = kept === undefined ? paid : paid.filter((one) => keptOwed(one)?.since !== at);
  for (const [nth, payment] of unkept.entries()) {
    const held = await asAttemptWriter(meta, payment.id, async (held, now) => {
      // Another server is at it, or has seen to it.
      if (nth === 0 && note !== null && (keptOwed(now)?.since === at || !(await refundNotesRepo(held).stands(note)))) return false;
      const sum = now.owedWaits.find((one) => one.kind === PAYMENTS_AUTO_REFUND_JOB)?.amount ?? parts.find((one) => one.attempt.id === payment.id)?.amount ?? '0';
      await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: payloadOf(payment), amount: sum });
      if (nth > 0 || deps.enqueue === undefined) return true;
      // Every payment's job in the same step as the sum: a server that stops here leaves both, or neither.
      // A key of this move's own: a job that runs already may have read the sum of an earlier one. One for a person is marked right below; its job, a minute later, finds that done.
      for (const one of unkept) await jobsRepo(held).enqueue({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: payloadOf(one), ...(byItself(one) ? {} : { runAt: Date.now() + 60_000 }), dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${one.id}:${String(at)}`, maxAttempts: 20 });
      return true;
    });
    if (held === false) return 'elsewhere';
  }
  // The others' parts are of the same sum: written after the new one's, so a run cut short adds it once.
  for (const one of grown === null ? [] : online) {
    await asAttemptWriter(meta, one.id, async (held, now) => {
      const wait = now.owedWaits.find((each) => each.kind === PAYMENTS_AUTO_REFUND_JOB);
      if (wait !== undefined && keptOwed(now)?.since === at) await keepWait(held, now, { ...wait, payload: { ...wait.payload, owed } });
    });
  }
  for (const one of paid) {
    if (byItself(one)) continue;
    await owedPart(deps, one.id, owed, (attempt, sum) => (look === true ? lookMessage(attempt.payableLabel, move.to) : `${attempt.payableLabel} moved to ${move.to}: ${sum} ${attempt.takenCurrency ?? attempt.currency} of its online payment is owed back. Someone who may refund gives it back.`), look);
  }
  // What these cannot give may be in the one still being written down.
  if (move.waits || compareAmounts(left, '0') !== 1) return 'done';
  const byHand = smaller(left, await paidByHand(deps, profile.mapping!, ref, move.row[move.keyColumn], online, currency));
  if (compareAmounts(byHand, '0') !== 1) return 'done';
  // The note goes with the mark: run again after a person saw to it, it would be marked once more.
  if (first !== undefined) {
    await markByHand(deps, first.id, byHand, note === null ? undefined : (held) => refundNotesRepo(held).take(note));
    return 'done';
  }
  // Never paid online: there is no payment here to mark, so the managers are told, but never of a sample row.
  const found = await deps.sources.table(move.connectionId, move.tableId);
  if (deps.notices === undefined || found === null || (await sampleListsNaming(meta, found.target.db, move.connectionId, found.table, Object.fromEntries(found.table.primaryKey.map((column) => [column, move.row[column]])))).length > 0) return 'done';
  await tellPaymentManagers(deps.notices, {
    kind: 'payments.needs-look',
    about: `refund-by-hand:${move.connectionId}:${move.tableId}:${ref.rowKey}:${String(at)}`,
    urgent: true,
    words: (locale) => byHandWords(payable?.label ?? ref.rowKey, byHand, currency, locale),
  });
  return 'done';
}

/**
 * Hears a payable row's move: queues its automatic refund, or flags its
 * payments "Refund owed". Never throws: what the save wrote down of the move
 * is picked up again (`refund-notes-sweep.ts`).
 */
export function createRefundMoveWatch(deps: RefundMoveDeps & { warn?: (fields: Record<string, unknown>, message: string) => void }) {
  return {
    async onRecordEvent(event: RecordWriteEvent): Promise<void> {
      if (event.action !== 'update' || event.before === null || event.after === null) return;
      try {
        const profile = await profileOf(deps.meta, event.connectionId, event.table.id);
        const on = profile?.mapping?.refundOn;
        const status = profile?.mapping?.status;
        if (profile == null || on === undefined || status == null) return;
        const from = String(event.before[status.column] ?? '');
        const to = String(event.after[status.column] ?? '');
        if (from === to) return;
        const rowKey = rowKeyOf(event.table, event.after);
        const ref = refOf(profile, event.connectionId, event.table.id, rowKey);
        // What the save read of it is not read again, but for a move that gives money back. It held the row: that is the state it left.
        const read = takeRead(deps.meta, { connectionId: event.connectionId, table: event.table.id, rowKey, to });
        const left = read?.from ?? from;
        const move = on.moves.find((one) => one.to === to && (one.from === undefined || one.from.includes(left)));
        if (move === undefined) return;
        const online = read !== undefined && read.note === null ? read.online : await paymentAttemptsRepo(deps.meta).forPayable(ref, 50);
        const sum = on.amount === undefined ? undefined : event.after[on.amount.column];
        if (read?.note == null && !online.some(mayOwe) && on.amount === undefined) return;
        const written = read === undefined ? await refundNotesRepo(deps.meta).of({ connectionId: event.connectionId, tableName: event.table.id, rowKey }) : read.note;
        const note = written?.toState === to ? written : null;
        const mover = await moverOf(event, profile.ownerApp);
        const verdict = read?.judged?.mover === mover ? read.judged.verdict : await judge(deps, event.connectionId, on, move, mover, event.after);
        if (verdict === 'none') return void (note !== null && (await refundNotesRepo(deps.meta).take(note)));
        // The column is gone from the table, or has another name now: that is not "nothing is due". All of it is marked, for a person to look at.
        const lost = on.amount !== undefined && sum === undefined;
        await actOnMove(deps, { connectionId: event.connectionId, tableId: event.table.id, profile, ref, online, to, asks: verdict === 'refund' && !lost, at: note?.movedAt ?? (deps.now ?? Date.now)(), ...(sum === undefined ? {} : { sum }), keyColumn: event.table.primaryKey[0]!, row: event.after, note });
      } catch (error) {
        deps.warn?.({ err: error, table: event.table.id }, 'payments: a refund on a move could not be judged');
      }
    },
  };
}

/** Asks for the refund of what a payable row still holds, paid online: for a row whose money goes back by something else than a move. Asked twice, it is given once. */
export async function refundHeld(deps: RefundDeps & { enqueue?: RefundMoveDeps['enqueue'] }, input: { connectionId: string; table: RecordWriteEvent['table']; row: Record<string, unknown> }): Promise<void> {
  const profile = await payableProfilesRepo(deps.meta).byTable(input.connectionId, input.table.id);
  if (profile == null) return;
  const ref = { kind: profile.shape != null ? ('shape' as const) : ('profile' as const), connectionId: input.connectionId, tableName: input.table.id, rowKey: rowKeyOf(input.table, input.row) };
  const refunds = refundsRepo(deps.meta);
  for (const attempt of (await paymentAttemptsRepo(deps.meta).forPayable(ref, 50)).filter(mayOwe)) {
    if ((await refunds.forAttempt(attempt.id)).some((one) => one.source === 'auto')) continue;
    await deps.enqueue?.({ kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId: attempt.id, since: (deps.now ?? Date.now)() }, dedupeKey: `${PAYMENTS_AUTO_REFUND_JOB}:${attempt.id}`, maxAttempts: 20 });
  }
}

/** The mark an automatic refund row carries in its reference column until the provider's reference replaces it. */
const autoMark = (attemptId: string): string => `${AUTO_REFUND_MARK}${attemptId}`;

/**
 * The app's formula leaves out what its own books say went back before the move. A refund that is not on them yet (on
 * its way, or not written down) it cannot know of. So the sum kept is all that is to go back, with what the books say
 * added again, and every refund that stood counts towards it: one that fails later is owed again. One that failed
 * before, while the books still say it went back, is added too, and counts for nothing.
 */
async function withEarlier(deps: Pick<RefundDeps, 'meta' | 'sources'>, profile: PayableProfile, paid: readonly PaymentAttempt[], amount: string, since: number, scale: number, late = false): Promise<SumOwed> {
  // Worked out some time after the move: a refund made since is no part of what the books said then, and counts by its day.
  const made = (await Promise.all(paid.map((one) => refundsRepo(deps.meta).forAttempt(one.id)))).flat().filter((one) => !late || one.createdAt < since);
  const standing = made.filter(stands);
  // The app's own refund row is on its books from the start.
  const onBooks = standing.filter((one) => one.appliedAt !== null || one.appRow !== null);
  for (const one of made) if (one.state === 'failed' && (await stillOnBooks(deps, profile, one))) onBooks.push(one);
  const all = sumAmounts([amount, ...onBooks.map((one) => one.amount)]);
  return { amount: exactAmount(all, scale) ?? all, since, earlier: standing.map((one) => one.idempotencyKey) };
}

/** Whether the app's books still take off a refund that failed: its own row does not say so yet, or the payment it was written to does not. */
async function stillOnBooks(deps: Pick<RefundDeps, 'sources'>, profile: PayableProfile, refund: RefundRow): Promise<boolean> {
  if (refund.appRow === null) return recordBehind(refund);
  const rows = profile.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const row = rows === null ? null : await deps.sources.readRow(refund.appRow.connectionId, refund.appRow.table, refund.appRow.rowKey);
  return row !== null && row[rows!.state] !== stampOf(refund);
}

/** The sum kept with a payment that a move gives back a part of; null where everything goes back. */
const keptOwed = (attempt: PaymentAttempt): SumOwed | null => (attempt.owedWaits.find((one) => one.kind === PAYMENTS_AUTO_REFUND_JOB)?.payload['owed'] as SumOwed | undefined) ?? null;

/** Whether a payment is one of a record that a move gave back a part of. */
export const givesPart = (attempt: PaymentAttempt): boolean => keptOwed(attempt) !== null;

/** Keeps the sum with the payment where a mark that went took it along: without it, everything would read as owed. */
async function keepOwed(deps: Pick<RefundDeps, 'meta'>, attemptId: string, owed: SumOwed | null, person = true): Promise<void> {
  if (owed === null) return;
  await asAttemptWriter(deps.meta, attemptId, async (held, now) => {
    if (keptOwed(now) === null) await keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId, ...(person ? { person: true } : { since: owed.since }), owed }, amount: now.takenAmount ?? now.amount });
  });
}

/** What of an automatic refund a payment is still to give: its part of the sum, or all that it holds. */
async function dueOf(held: MetaDb, attempt: PaymentAttempt, owed: SumOwed | null): Promise<{ amount: string; unsure: boolean }> {
  if (owed === null) return { amount: (await owedOf(held, attempt, autoDue(attempt.id))).amount, unsure: false };
  const { parts } = await sharesOf(held, attempt.payable, owed, (one) => autoMark(one.id), true);
  const mine = parts.find((one) => one.attempt.id === attempt.id);
  return { amount: mine?.amount ?? '0', unsure: mine?.unsure ?? false };
}

/** Marks a payment's part of a sum for a person, and tells them. */
async function owedPart(deps: Pick<RefundDeps, 'meta' | 'notices' | 'now'>, attemptId: string, owed: SumOwed, message: (attempt: PaymentAttempt, amount: string) => string, look?: true): Promise<void> {
  await markOwed(deps, attemptId, { look, marked: () => false, raises: true, amount: async (held, attempt) => (await dueOf(held, attempt, owed)).amount, message, reason: async () => null, job: PAYMENTS_AUTO_REFUND_JOB, again: { attemptId, person: true, owed } });
}

/** Asks anew about every payment of a record whose money goes back in part: what one gave, or gave back too little of, changes the others' parts. False where this is no such record. */
export async function partsAskedAgain(meta: MetaDb, attempt: PaymentAttempt): Promise<boolean> {
  if (keptOwed(attempt) === null) return false;
  for (const one of await paymentAttemptsRepo(meta).forPayable(attempt.payable, 50)) {
    const wait = one.owedWaits.find((kept) => kept.kind === PAYMENTS_AUTO_REFUND_JOB);
    // Never left to a job that runs already: it may have read what is owed before this news.
    if (wait !== undefined && keptOwed(one) !== null) await jobsRepo(meta).enqueue({ kind: wait.kind, payload: wait.payload, maxAttempts: 20 });
  }
  return true;
}

/** All that the payment holds goes back. */
const autoDue = (attemptId: string): DueBack => ({ amount: null, since: null, key: autoMark(attemptId) });

/** An automatic refund that was not made, or came back: owed, for a person. `refund` null: it could not be asked for at all. */
export async function autoRefundOwed(deps: MarkDeps, attemptId: string, refund: RefundRow | null, why: string | null = null, limit: RefundLimit | null = null): Promise<void> {
  const seen = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const owed = seen === null ? null : keptOwed(seen);
  await markOwed(deps, attemptId, {
    marked: () => false,
    raises: true,
    amount: async (held, attempt) => (await dueOf(held, attempt, keptOwed(attempt))).amount,
    message: (attempt, amount) => `The automatic refund of ${attempt.payableLabel} was not made: ${amount} ${attempt.takenCurrency ?? attempt.currency}. Someone who may refund gives the money back.`,
    reason: async () => (refund === null ? why : serviceSaid(refund)),
    limit,
    job: PAYMENTS_AUTO_REFUND_JOB,
    // Once marked for a person, it is not asked for by itself any more.
    again: { attemptId, person: true, ...(owed === null ? {} : { owed }) },
  });
  await keepOwed(deps, attemptId, owed);
}

/** What the paid record reads now in its status column; null where it cannot be told. */
async function recordStatus(deps: Pick<RefundDeps, 'meta' | 'sources'>, attempt: PaymentAttempt): Promise<string | null> {
  const { connectionId, tableName, rowKey } = attempt.payable;
  if (connectionId === null || tableName === null) return null;
  const column = (await payableProfilesRepo(deps.meta).byTable(connectionId, tableName))?.mapping?.status?.column;
  if (column === undefined) return null;
  const row = await deps.sources.readRow(connectionId, tableName, rowKey);
  return row === null ? null : String(row[column] ?? '');
}

/** The bank decides a dispute on the payment: its automatic refund waits for that, and is told as owed meanwhile. */
async function autoRefundWaits(deps: RefundDeps, attempt: PaymentAttempt, was: string | null): Promise<void> {
  const status = was ?? (await recordStatus(deps, attempt));
  const owed = keptOwed(attempt);
  await markOwed(deps, attempt.id, {
    marked: (attempt) => isMarked(attempt) && attempt.check === null,
    amount: async (held, now) => (await dueOf(held, now, keptOwed(now))).amount,
    message: (now, amount) => `The automatic refund of ${now.payableLabel} waits until the dispute on its payment is decided: ${amount} ${now.takenCurrency ?? now.currency}.`,
    reason: async () => null,
    job: PAYMENTS_AUTO_REFUND_JOB,
    after: { attemptId: attempt.id, ...(status === null ? {} : { while: status }), ...(owed === null ? {} : { owed }) },
  });
  await keepOwed(deps, attempt.id, owed);
}

interface AutoRefundHow {
  since?: number | undefined;
  /** Found by a look, not asked for by the save's own step. */
  late?: true | undefined;
  /** Written down after the move: from this moment on it counts as found by a look. */
  until?: number | undefined;
  person?: true | undefined;
  /** The sum the app worked out for the move; absent, all that the payment holds. */
  owed?: SumOwed | undefined;
}

export type AutoRefundOutcome = 'refunded' | 'asked' | 'nothing' | 'refused' | 'waits';

/**
 * Gives an automatic refund: once per payment, for what it still holds.
 * `asked`: the service has not answered yet, and is asked again. Throws while
 * it cannot finish (a database away), so the job tries again; `last` is its
 * last try, after which the money is owed. `waits`: a dispute is open, and it
 * is asked for once the bank has decided. `was`: it waited for that, while the
 * record read so. `since`: when it became owed; asked for long after that (a
 * server was stopped), the payment service is asked first what it gave back.
 * `person`: marked for a person before, so it is marked for them again. `owed`:
 * the sum a move gives back of the record, of which this payment gives its part.
 */
export async function giveAutoRefund(deps: RefundDeps, attemptId: string, last = false, was: string | null = null, how: AutoRefundHow = {}): Promise<AutoRefundOutcome> {
  try {
    await keepOwed(deps, attemptId, how.owed ?? null, how.person === true);
    const outcome = await giveOnce(deps, attemptId, was, how);
    if (outcome === 'refunded' || outcome === 'asked') await settled(deps, attemptId);
    return outcome;
  } catch (error) {
    if (last) await autoRefundOwed(deps, attemptId, null);
    throw error;
  }
}

/**
 * Nothing is left to ask for: given, or on its way, or the bank's. Kept with the payment all the same: where a refund
 * fails later, or the bank gives back what it took, the money is owed, and told to a person.
 */
async function settled(deps: RefundDeps, attemptId: string, person = true): Promise<void> {
  const before = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const owed = before === null ? null : keptOwed(before);
  await waitedFor(deps, attemptId, PAYMENTS_AUTO_REFUND_JOB);
  await asAttemptWriter(deps.meta, attemptId, async (held, now) => keepWait(held, now, { kind: PAYMENTS_AUTO_REFUND_JOB, payload: { attemptId, ...(person ? { person: true } : {}), ...(owed === null ? {} : { owed }) }, amount: now.takenAmount ?? now.amount }));
}

async function giveOnce(deps: RefundDeps, attemptId: string, was: string | null, how: AutoRefundHow): Promise<AutoRefundOutcome> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  if (attempt === null) return 'nothing';
  const refunds = refundsRepo(deps.meta);
  const auto = async (): Promise<RefundRow | null> => (await refunds.forAttempt(attempt.id)).filter((one) => one.source === 'auto').at(-1) ?? null;
  const before = await auto();
  if (before !== null) {
    // Asked before by a run that stopped before it said so.
    if (givesBackByItself(before)) await sayHowItStands(deps, attempt, before);
    if (stands(before)) await settled(deps, attempt.id);
    // A payment is refunded by itself once: what a sum still asks of it is a person's.
    if (how.person === true || keptOwed(attempt) !== null) await autoRefundOwed(deps, attempt.id, null);
    return 'nothing';
  }
  if (!refundable(attempt)) {
    // Cancelled while the bank has the money: owed once the dispute is won after all.
    if (attempt.state === 'recorded' && attempt.takenAmount !== null) await settled(deps, attempt.id, how.person === true || !bankHasIt(attempt));
    return 'nothing';
  }
  if (how.person === true) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  if (await bankDecides(deps.meta, attempt, (deps.now ?? Date.now)())) {
    await autoRefundWaits(deps, attempt, was);
    return 'waits';
  }
  // Somebody moved the record elsewhere while the bank decided: what was cancelled may stand again, so a person looks.
  if (was !== null) {
    const now = await recordStatus(deps, attempt);
    if (now !== was) {
      await autoRefundOwed(deps, attempt.id, null);
      return 'refused';
    }
  }
  // A refund of it never got an answer: some of it may have gone back, so a person looks.
  if (await hasUnanswered(deps.meta, attempt.id)) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  // Somebody may have given it back at the payment service. Where that cannot say, only what the save itself asked for just now is sent: later, a server was stopped, and a person looks.
  const lateNow = was === null && (how.late === true || (how.until !== undefined && (deps.now ?? Date.now)() > how.until) || (how.since !== undefined && (deps.now ?? Date.now)() - how.since > AT_ONCE_MS));
  if (!(await mayGoByItself(() => refundsSaid(deps, attempt.id), lateNow))) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  const fresh = (await paymentAttemptsRepo(deps.meta).byId(attempt.id)) ?? attempt;
  const { amount, unsure } = await dueOf(deps.meta, fresh, keptOwed(fresh));
  if (compareAmounts(amount, '0') !== 1) {
    await settled(deps, attempt.id);
    return 'nothing';
  }
  // The service named money it gave back, and not when or what for: a part of it may have been this.
  if (unsure) {
    await autoRefundOwed(deps, attempt.id, null);
    return 'refused';
  }
  const still: StillToGive = async (held, now, sum) => compareAmounts((await dueOf(held, now, keptOwed(now))).amount, sum) === 0;
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;

  let why: string | null = null;
  let limit: RefundLimit | null = null;
  if (rows === null || payments === null || ref.connectionId === null) {
    // The column model: Adminium's own refund, as a person's.
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount, reason: 'requested_by_customer', note: null, key: autoMark(attempt.id), requestedBy: null, source: 'auto', still });
    // Another refund of this payment was just made: worked out anew.
    if (!answer.ok && answer.refusal.code === 'BUSY') throw new Error(answer.refusal.message);
    if (!answer.ok) [why, limit] = [answer.refusal.message, answer.refusal.limit ?? null];
  } else {
    // The rows model: the app's own refund row, written by Adminium as the system, then its money sent back.
    const answer = await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, amount, autoMark(attempt.id), null, 'auto', autoMark(attempt.id), still);
    if (typeof answer === 'object') limit = answer;
  }
  const made = await auto();
  if (made !== null) return sayHowItStands(deps, attempt, made);
  await autoRefundOwed(deps, attempt.id, null, why, limit);
  return 'refused';
}

/** Tells where an automatic refund stands, once: given, or owed. One the service has not answered yet is told when it does. */
async function sayHowItStands(deps: RefundDeps, attempt: PaymentAttempt, refund: RefundRow): Promise<Exclude<AutoRefundOutcome, 'nothing' | 'waits'>> {
  if (refund.state === 'requested') return 'asked';
  if (refund.state === 'failed' || refund.state === 'cancelled') {
    await autoRefundOwed(deps, attempt.id, refund);
    return 'refused';
  }
  await tellGivenByItself(deps, refund);
  return 'refunded';
}

type RowsRefunds = Extract<NonNullable<NonNullable<PayableProfile['mapping']>['refunds']>, { model: 'rows' }>;
type TablePayments = Extract<NonNullable<PayableProfile['mapping']>['payments'], { kind: 'table' }>;

/**
 * Writes the app's own refund row for an amount of a payment, as the system,
 * then asks its money back. The row carries `mark` in its reference column
 * until the provider's reference replaces it, so a second call finds the row
 * it wrote and never writes two. A row the app's own limit refuses sends
 * nothing: the limit's figures are answered, for the person who looks.
 */
async function refundAsAppRow(
  deps: RefundDeps,
  attempt: PaymentAttempt,
  place: { rows: RowsRefunds; payments: TablePayments; connectionId: string },
  amount: string,
  mark: string,
  requestedBy: string | null,
  source: 'app' | 'auto',
  key?: string,
  still?: StillToGive,
): Promise<'asked' | 'refused' | RefundLimit> {
  const { rows, payments } = place;
  const refundTable = await deps.sources.table(place.connectionId, rows.table);
  const paymentTable = await deps.sources.table(place.connectionId, payments.table);
  if (refundTable === null || paymentTable === null) return 'refused';
  const db = refundTable.target.db;
  const marked = (await db.selectFrom(refundTable.table.id as never).selectAll().where(sql.ref(rows.providerRef), '=', mark).limit(1).execute()) as Record<string, unknown>[];
  let row = marked[0] ?? null;
  if (row === null) {
    const paymentRow = ((await paymentTable.target.db.selectFrom(paymentTable.table.id as never).selectAll().where(sql.ref(payments.reference), '=', attempt.id).limit(1).execute()) as Record<string, unknown>[])[0];
    if (paymentRow === undefined || paymentTable.table.primaryKey.length !== 1) return 'refused';
    const scale = currencyScale(attempt.takenCurrency ?? attempt.currency);
    const value = payments.amountUnit === 'minor' ? decimalToMinor(amount, scale) : amount;
    if (value === null) return 'refused';
    const writes = deps.writes ?? createWriteService(writeStores(deps.meta));
    const actor = { kind: 'system' as const, id: null, label: 'Refund' };
    try {
      row = await writes.create({
        target: refundTable.target,
        values: { ...(rows.auto?.values ?? {}), [rows.payment]: paymentRow[paymentTable.table.primaryKey[0]!], [rows.amount]: value, [rows.providerRef]: mark, [rows.state]: 'asked' },
        context: { origin: 'payment', hops: 0, actor, request: null },
        // Told as any new row is (the audit row, the app's rules and mail); asked for below.
        announce: async (created) => {
          const pk = Object.fromEntries(refundTable.table.primaryKey.map((column) => [column, created[column]]));
          // The refund of a rehearsal's payment is the rehearsal's: entered before anybody hears of it, or its mail goes to whoever the row names.
          const paid = Object.fromEntries(paymentTable.table.primaryKey.map((column) => [column, paymentRow[column]]));
          const lists = await sampleListsNaming(deps.meta, paymentTable.target.db, place.connectionId, paymentTable.table, paid).catch(() => []);
          if (lists.length > 0) await enterOf(deps, refundTable, pk, lists, { kind: 'profile', connectionId: place.connectionId, tableName: paymentTable.table.id, rowKey: rowKeyOf(paymentTable.table, paymentRow) });
          if (deps.app === undefined) return;
          await afterRecordWrite(deps.app, {
            request: null,
            actor,
            meta: deps.meta,
            connectionId: refundTable.target.connectionId,
            table: refundTable.table,
            action: 'create',
            entity: { connectionId: refundTable.target.connectionId, table: refundTable.table.id, pk, label: pkLabel(refundTable.table, pk) },
            before: null,
            after: created,
            origin: 'payment',
          });
        },
      });
    } catch (error) {
      // No more goes back than was paid, by the app's own count: nothing was sent, and nothing is asked again.
      const limit = limitSaid(error, attempt, amount, payments.amountUnit === 'minor');
      if (limit === null) throw error;
      return limit;
    }
  }
  const outcome = await askAppRefund(deps, { connectionId: place.connectionId, table: refundTable.table.id, rowKey: rowKeyOf(refundTable.table, row) }, requestedBy, source, key, still);
  return outcome === 'not-sent' ? 'refused' : 'asked';
}

/**
 * A membership's refund, asked by the engine for a member's withdrawal or by
 * staff ending a membership now: Adminium's own refund, or, for an app that
 * keeps its refunds as rows, the app's own refund row written for it, so the
 * app's books say so. `still`: asked once more where the amount is held (`RefundRequest`).
 */
export async function membershipRefund(asked: RefundDeps, input: { attemptId: string; amount: string; key: string; note: string; requestedBy: string | null; byMember: boolean; still?: StillToGive | undefined }): Promise<boolean> {
  // Refused at once, it is owed: whoever asks marks it and tells so.
  const deps: RefundDeps = { ...asked, refusalTold: true };
  const attempt = await paymentAttemptsRepo(deps.meta).byId(input.attemptId);
  if (attempt === null) return false;
  // Asked by itself, and another refund of it never got an answer: some of it may have gone back, so a person looks.
  if (input.requestedBy === null && (await refundsRepo(deps.meta).byKey(input.key)) === null && (await hasUnanswered(deps.meta, attempt.id))) return false;
  const ref = attempt.payable;
  const profile = ref.kind === 'profile' && ref.connectionId !== null && ref.tableName !== null ? await payableProfilesRepo(deps.meta).byTable(ref.connectionId, ref.tableName) : null;
  const rows = profile?.mapping?.refunds?.model === 'rows' ? profile.mapping.refunds : null;
  const payments = profile?.mapping?.payments.kind === 'table' ? profile.mapping.payments : null;
  if (rows === null || payments === null || ref.connectionId === null) {
    const answer = await requestRefund(deps, { attemptId: attempt.id, amount: input.amount, key: input.key, reason: 'requested_by_customer', note: input.note, requestedBy: input.requestedBy, still: input.still, ...(input.byMember ? { source: 'member' as const } : {}) });
    return answer.ok;
  }
  // Asked before under this key: that refund stands for it, whatever the row's reference says now.
  const known = await refundsRepo(deps.meta).byKey(input.key);
  if (known !== null) return known.attemptId === attempt.id && known.state !== 'failed';
  if (!refundable(attempt)) return false;
  return (await refundAsAppRow(deps, attempt, { rows, payments, connectionId: ref.connectionId }, input.amount, `mbr:${input.key}`.slice(0, 60), input.requestedBy, 'auto', input.key, input.still)) === 'asked';
}

/** `while`: what its record read as it began to wait for a dispute. */
const autoRefundPayload = z.object({ attemptId: z.string().min(1).max(64), while: z.string().max(200).optional(), since: z.number().int().optional(), late: z.literal(true).optional(), until: z.number().int().optional(), person: z.literal(true).optional(), owed: z.object({ amount: z.string().min(1).max(32), since: z.number().int(), earlier: z.array(z.string().min(1).max(200)).max(500).optional() }).strict().optional() }).strict();

export function registerAutoRefundHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(PAYMENTS_AUTO_REFUND_JOB, autoRefundPayload, async (payload, ctx) => ({ outcome: await giveAutoRefund(deps, payload.attemptId, ctx.attempt >= ctx.maxAttempts, payload.while ?? null, payload) }), { internal: true });
}
