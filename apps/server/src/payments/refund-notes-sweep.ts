// SPDX-License-Identifier: MIT
/**
 * MOVES THAT GIVE MONEY BACK, LEFT WITHOUT THEIR REFUND.
 *
 * A note (`refund-notes.ts`) still there a while after its move is of a server
 * that stopped, or of a save that was rolled back. The record says which. Its
 * row is held for the look, so a save still open is waited out, and then:
 *
 *  - it is in the state the move set: the save was kept, and its refund is
 *    asked for now, as it would have been;
 *  - it is in the state the move started from: the save was rolled back, or
 *    the move undone since. The note is thrown away, and nothing is given;
 *  - it is in another state, gone, or not to be read for a day: nobody can
 *    tell what is owed. Nothing is sent; its payments are marked "Refund owed"
 *    and a person looks.
 *
 * Nor is anything sent by itself for a note an hour old or dated ahead, where
 * the sum the app works out is another by now, or where the payment service
 * cannot say what it gave back: somebody may have settled it by hand.
 *
 * One case is the save's own: a payment was still being written down as its
 * record was cancelled. Once it is, a job looks (`giveOnceRecorded`), and it
 * is given back as the save would have: without asking the service, within a
 * minute of the cancellation (`RECORDED_AT_ONCE_MS`). Later, somebody may have
 * given it back at the service, and what kept the payment from being written
 * down keeps the news of that away too: a person looks, as for any other note.
 * The look leaves it to that job at first.
 * Run at the start of a server and every few minutes, on any number of servers
 * at once: a move is seen to once.
 */
import { compareAmounts } from '@adminium/add-on-contracts';
import { paymentAttemptsRepo, refundNotesRepo, type RefundNote } from '@adminium/meta';
import { z } from 'zod';

import type { Row } from '../crud/mask.js';
import type { JobRegistry } from '../jobs/registry.js';
import { tellOwed } from './owed.js';
import { pkOfRowKey } from './payables.js';
import { sumToGive } from './refund-judge.js';
import { actOnMove, NOTE_BY_ITSELF_MS, PAYMENTS_RECORDED_LATE_JOB, RECORDED_AT_ONCE_MS } from './refund-moves.js';
import { laterSum, onItsWay, refOf } from './refund-notes.js';
import type { RefundDeps } from './refunds.js';
import { profileOf } from './row-left.js';

/** A note younger than this is left to the server that wrote it. */
export const NOTE_LEFT_MS = 60_000;
/** A record that cannot be read for this long (its database switched off, or never back) is a person's to look at. */
const NOTE_UNREAD_MS = 24 * 60 * 60_000;
const PAGE = 100;
const MOST = 2_000;
/** A move dated further ahead than this was written by a clock that ran ahead: nobody knows when it was. */
const AHEAD_MS = 5 * 60_000;
/** Where a look that saw as many as it may stopped: the next one goes on from there. */
const WENT_ON = new WeakMap<object, RefundNote>();
/** A sum as the smallest unit of any currency here holds it. */
const FINEST = 6;

/** Runs steps one after the other, each whatever became of the ones before it. */
export async function eachOnItsOwn(steps: readonly (readonly [failed: string, run: () => Promise<unknown>])[], warn: (fields: Record<string, unknown>, message: string) => void): Promise<void> {
  for (const [failed, run] of steps) {
    try {
      await run();
    } catch (error) {
      warn({ err: error }, failed);
    }
  }
}

export type NoteSeen = 'asked' | 'person' | 'back' | 'waits';

/** Sees to every note left by a moment. `atStart`: whatever its age, for whoever wrote it may have been this server. */
export async function pickUpRefundNotes(deps: RefundDeps & { warn?: (fields: Record<string, unknown>, message: string) => void }, how: { atStart?: boolean; most?: number } = {}): Promise<Record<NoteSeen, number>> {
  const out: Record<NoteSeen, number> = { asked: 0, person: 0, back: 0, waits: 0 };
  const now = (deps.now ?? Date.now)();
  const until = how.atStart === true ? Number.MAX_SAFE_INTEGER : now - NOTE_LEFT_MS;
  const notes = refundNotesRepo(deps.meta);
  const size = Math.min(PAGE, how.most ?? MOST);
  let after = WENT_ON.get(deps.meta.db);
  WENT_ON.delete(deps.meta.db);
  for (let read = 0; ; read += size) {
    if (read >= (how.most ?? MOST) && after !== undefined) {
      WENT_ON.set(deps.meta.db, after);
      break;
    }
    const page = await notes.upTo(until, size, after, now + AHEAD_MS);
    for (const note of page) {
      try {
        out[await seeTo(deps, note, how.atStart === true ? null : 'young')] += 1;
      } catch (error) {
        // Its database is away, or its row held for long: the note stays, and is looked at again.
        out.waits += 1;
        deps.warn?.({ err: error, table: note.tableName }, 'payments: a refund left by a move could not be looked at yet');
      }
    }
    after = page.at(-1);
    if (page.length < size) break;
  }
  return out;
}

/** A payment was written down that a move of its record waited for: given back now. Throws while the record is held by a save, to be tried again. */
export async function giveOnceRecorded(deps: RefundDeps, attemptId: string): Promise<NoteSeen | 'nothing'> {
  const attempt = await paymentAttemptsRepo(deps.meta).byId(attemptId);
  const { connectionId = null, tableName = null, rowKey = '' } = attempt?.payable ?? {};
  if (attempt === null || attempt.state !== 'recorded' || connectionId === null || tableName === null) return 'nothing';
  const note = await refundNotesRepo(deps.meta).of({ connectionId, tableName, rowKey });
  return note?.waitsFor?.includes(attempt.id) === true ? seeTo(deps, note, { recorded: attempt.id }) : 'nothing';
}

export function registerRecordedLateHandler(registry: JobRegistry, deps: RefundDeps): void {
  registry.registerJobHandler(PAYMENTS_RECORDED_LATE_JOB, z.object({ attemptId: z.string().min(1).max(64) }).strict(), async (payload) => ({ outcome: await giveOnceRecorded(deps, payload.attemptId) }), { internal: true });
}

/** `young`: a payment written down within the last minute is left to its own job. `recorded`: that job. */
async function seeTo(deps: RefundDeps, note: RefundNote, how: 'young' | { recorded: string } | null): Promise<NoteSeen> {
  const { meta } = deps;
  const { connectionId, tableName, rowKey } = note;
  const profile = await profileOf(meta, connectionId, tableName);
  const mapping = profile?.mapping ?? null;
  const status = mapping?.status?.column;
  const now = (deps.now ?? Date.now)();
  const age = now - note.movedAt;
  const unread = (error: unknown): null => {
    if (age < NOTE_UNREAD_MS) throw error;
    return null;
  };
  const ref = refOf(profile, connectionId, tableName, rowKey);
  // Only right after the move: later it is a note like any other. A clock that ran ahead or behind says nothing of it.
  const recorded = how !== null && how !== 'young' && Math.abs(age) <= RECORDED_AT_ONCE_MS ? how.recorded : undefined;
  // Read before the record: one still being written down may be what its sum waits for.
  const online = await paymentAttemptsRepo(meta).forPayable(ref, 50);
  if (how === 'young' && online.some((one) => note.waitsFor?.includes(one.id) === true && one.recordedAt !== null && now - one.recordedAt < NOTE_LEFT_MS)) return 'waits';
  const amount = mapping?.refundOn?.amount;
  const row = await rowNow(deps, note, status, amount === undefined ? undefined : { column: amount.column, unit: mapping!.amount.unit ?? null, open: online.some(onItsWay) }).catch(unread);
  if (row === 'back') return 'back';
  const column = mapping?.refundOn?.amount?.column;
  const unit = mapping?.amount.unit ?? null;
  // Its sum was not worked out yet as the row was written: it is what the record says of it now, for a person.
  const sum = laterSum(note) && row !== null && column !== undefined ? (row[column] ?? null) : note.amount;
  const stood = row !== null && status !== undefined && String(row[status] ?? '') === note.toState;
  // The sum is the move's own: worked out anew since, it is not known which of the two is owed.
  const same = laterSum(note) || (note.amount === null) === (column === undefined) && (column === undefined || (stood && alike(sumToGive(row[column], unit, FINEST), sumToGive(note.amount, unit, FINEST))));
  const look = !stood || !same;
  // The app may have been updated since: a move it gives nothing back for now is a person's.
  const still = mapping?.refundOn?.moves.some((one) => one.to === note.toState && (one.from === undefined || one.from.includes(note.fromState))) === true;
  const byItself = note.verdict === 'refund' || (note.verdict === 'refund-later' && recorded !== undefined);
  const asks = !look && byItself && still && age < NOTE_BY_ITSELF_MS && age > -AHEAD_MS;
  // What the app says now, of a record that stands as the move left it: it counts a payment that was only written down since.
  const says = stood && column !== undefined ? row![column] : undefined;
  const { keyColumn, key } = (await keyOf(deps, note).catch(unread)) ?? { keyColumn: '', key: {} };
  const done = await actOnMove(deps, { connectionId, tableId: tableName, profile, ref, online, to: note.toState, asks, late: true, recorded, at: Math.min(note.movedAt, now), ...(sum === null ? {} : { sum }), keyColumn, row: { ...key, ...(row ?? {}) }, note, ...(look ? { look: true as const } : {}), ...(says == null ? {} : { says }) });
  if (done === 'waits') return 'waits';
  if (asks) return 'asked';
  // Told at once: the watch that tells of marks may be days behind on a server that stood still.
  for (const one of online) await tellOwed(deps, one.id).catch(() => 0);
  return 'person';
}

const alike = (one: string | null, other: string | null): boolean => (one === null || other === null ? one === other : compareAmounts(one, other) === 0);

/** The key the note names, typed as its table has it; as the note has it where the table is gone. */
async function keyOf(deps: RefundDeps, note: RefundNote): Promise<{ keyColumn: string; key: Row }> {
  const table = (await gone(deps, note)) ? null : ((await deps.sources.table(note.connectionId, note.tableName))?.table ?? null);
  return { keyColumn: table?.primaryKey[0] ?? '', key: table === null ? {} : (pkOfRowKey(table, note.rowKey) ?? {}) };
}

/** Whether the database the note names is no longer connected at all; one that is only away throws where it is read. */
const gone = async (deps: RefundDeps, note: RefundNote): Promise<boolean> => (await deps.meta.db.selectFrom('adminium_connections').select('id').where('id', '=', note.connectionId).executeTakeFirst()) === undefined;

/**
 * The record as it is, read holding its row, so no save of it is half done:
 * `back` where it reads as before the move, or its sum
 * was to be worked out yet and is nothing, with no payment `open` that may
 * still be a part of it (its note is thrown away while the row is held,
 * before anybody moves it again), null where it is gone.
 */
async function rowNow(deps: RefundDeps, note: RefundNote, status: string | undefined, amount: { column: string; unit: 'units' | 'minor' | null; open: boolean } | undefined): Promise<Row | 'back' | null> {
  if (await gone(deps, note)) return null;
  const found = await deps.sources.table(note.connectionId, note.tableName);
  const pk = found === null ? null : pkOfRowKey(found.table, note.rowKey);
  if (found === null || pk === null) return null;
  const { db, dialect } = found.target;
  const [first] = found.table.primaryKey;
  return db.transaction().execute(async (tx) => {
    if (dialect === 'sqlite') {
      // Its one writer: the row set to itself waits for a save another process has open.
      let own = tx.updateTable(found.table.id as never).set((eb: { ref: (column: string) => unknown }) => ({ [first!]: eb.ref(first!) }) as never) as unknown as { where: (column: unknown, op: '=', value: unknown) => typeof own; execute: () => Promise<unknown> };
      for (const [column, value] of Object.entries(pk)) own = own.where(tx.dynamic.ref(column), '=', value);
      await own.execute();
    }
    let query = tx.selectFrom(found.table.id as never).selectAll() as unknown as { where: (column: unknown, op: '=', value: unknown) => typeof query; forUpdate: () => typeof query; noWait: () => typeof query; execute: () => Promise<unknown[]> };
    for (const [column, value] of Object.entries(pk)) query = query.where(tx.dynamic.ref(column), '=', value);
    // Held by a save that is still open: looked at again in a few minutes, so nothing waits here.
    if (dialect !== 'sqlite') query = query.forUpdate().noWait();
    const [row] = (await query.execute()) as Row[];
    if (row === undefined) return null;
    const nothing = laterSum(note) && amount !== undefined && !amount.open && sumToGive(row[amount.column], amount.unit, FINEST) === null;
    if (!nothing && (status === undefined || String(row[status] ?? '') !== note.fromState)) return row;
    await refundNotesRepo(deps.meta).take(note);
    return 'back';
  });
}
