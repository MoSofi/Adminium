// SPDX-License-Identifier: MIT
/**
 * A MOVE THAT GIVES MONEY BACK IS WRITTEN DOWN BEFORE IT IS KEPT.
 *
 * The refund a move starts (`refundOn`) is asked for once the save has
 * committed. A server that stopped in between would leave the record cancelled
 * and its money where it is, and nobody would know. So the move is written
 * into Adminium's own store (`adminium_refund_notes`) inside the save, holding
 * the row, and before its commit:
 *
 *  - it cannot be written: the save is refused, to be made again;
 *  - the save is rolled back: the note says a move the row never made. It is
 *    thrown away (`refund-notes-sweep.ts`), or by the next change of state;
 *  - the save is kept: the note goes in the step that asks for the refund or
 *    marks it for a person (`refund-moves.ts`). One still there later is a
 *    server that stopped, and is picked up.
 *
 * One case is left open: the server stopped before the step, and a save that
 * moved the record back and on again is rolled back. The note it wrote over the
 * first one's says a move that was never made, and goes with it.
 *
 * It is judged by the row as the save holds it (`InSave.asRead`). A change of
 * state that gives nothing back is not written down, and takes away what a save
 * that was never kept left there. What was read for it here is handed to the
 * look after the save (`takeRead`), which then does not read it again.
 */
import { payableProfilesRepo, paymentAttemptsRepo, refundNotesRepo, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt, type RefundNote, type RefundNoteOf, type RefundOn } from '@adminium/meta';

import type { InSave } from '../crud/in-save.js';
import { tableRulesFor } from '../crud/column-rules.js';
import { touchedFormulas } from '../crud/formulas.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { settingsColumn } from '../crud/settings-row.js';
import type { WriteContext } from '../crud/write-context.js';
import { ConflictError } from '../errors.js';
import { rowKeyOf } from './payables.js';
import { judge, mayOwe, moverOf, sumToGive, type Mover, type RefundVerdict } from './refund-judge.js';

/** A payment taken and still being written down: it may owe in a moment. */
export const onItsWay = (attempt: PaymentAttempt): boolean => attempt.state === 'succeeded' || attempt.state === 'recording';

/** What goes back is worked out only once more is written down. */
export const laterSum = (note: Pick<RefundNote, 'verdict'>): boolean => note.verdict === 'later' || note.verdict === 'refund-later';

/** What the save of a move read and wrote down, for the look after it. */
export interface MoveRead {
  /** The state it was in, as the save held it. */
  from: string;
  to: string;
  online: PaymentAttempt[];
  /** Null where the move gives nothing back. */
  note: RefundNote | null;
  /** Who made it and what was said of it; absent where nothing was to be judged. */
  judged?: { mover: Mover; verdict: RefundVerdict } | undefined;
  at: number;
}

/** Finer than any currency's places: which currency it is, is not asked here. */
const FINEST = 6;
/** What a save leaves here is taken right after it. A save that was rolled back leaves it lying. */
const KEEP_MS = 30 * 60_000;
const KEEP_MOST = 5_000;

const nameOf = (connectionId: string, table: string, rowKey: string): string => JSON.stringify([connectionId, table, rowKey]);
const READ = new WeakMap<object, Map<string, MoveRead>>();
const readOf = (meta: MetaDb): Map<string, MoveRead> => {
  const known = READ.get(meta.db);
  if (known !== undefined) return known;
  const made = new Map<string, MoveRead>();
  READ.set(meta.db, made);
  return made;
};

function keep(meta: MetaDb, name: string, read: MoveRead): void {
  const all = readOf(meta);
  all.delete(name);
  for (const [old, one] of all) {
    if (all.size < KEEP_MOST && read.at - one.at < KEEP_MS) break;
    all.delete(old);
  }
  all.set(name, read);
}

/** What the save of this move read; taken once. Undefined where this process did not make it through a save. */
export function takeRead(meta: MetaDb, of: { connectionId: string; table: string; rowKey: string; to: string }): MoveRead | undefined {
  const name = nameOf(of.connectionId, of.table, of.rowKey);
  const found = readOf(meta).get(name);
  if (found === undefined || found.to !== of.to) return undefined;
  readOf(meta).delete(name);
  return found;
}

/** The record a payable's payments name. */
export const refOf = (profile: PayableProfile | null, connectionId: string, table: string, rowKey: string): PayableRef => ({ kind: profile?.shape != null ? 'shape' : 'profile', connectionId, tableName: table, rowKey });

/** The profiles as a write read them last (`crud/payment-rows.ts`), by connection: read before nearly every write of a row, so not read again for this. */
const PROFILES = new WeakMap<object, Map<string, readonly PayableProfile[]>>();
export function profilesSeen(meta: MetaDb, connectionId: string, profiles: readonly PayableProfile[]): void {
  const known = PROFILES.get(meta.db) ?? new Map<string, readonly PayableProfile[]>();
  PROFILES.set(meta.db, known.set(connectionId, profiles));
}

export interface MoveTarget {
  connectionId: string;
  view: SnapshotView;
  table: ResolvedTable;
}

/** What a change of a record does in its own save, for a payable whose moves give money back; null for any other change. */
export function refundNoteOf(meta: MetaDb): (target: MoveTarget, context: WriteContext, stored: Row, values: Row, effect?: boolean) => Promise<InSave | null> {
  return async (target, context, stored, values, effect = false) => {
    const { connectionId, table } = target;
    const sets = (column: string): boolean => Object.prototype.hasOwnProperty.call(values, column);
    const profiles = PROFILES.get(meta.db)?.get(connectionId) ?? (await payableProfilesRepo(meta).list(connectionId));
    const profile = profiles.find((one) => one.tableName === table.id);
    const mapping = profile?.mapping;
    const status = mapping?.status?.column;
    if (profile === undefined || mapping?.refundOn === undefined || status === undefined || !sets(status)) return null;
    const { moves, before, amount } = mapping.refundOn;
    const anew = (row: Row): InSave => {
      const asRead: Row = { [status]: row[status] ?? null };
      const from = String(asRead[status] ?? '');
      const to = String(values[status] ?? '');
      if (from === to) return { asRead, run: null, anew };
      const of = { connectionId, tableName: table.id, rowKey: rowKeyOf(table, row) };
      const start = moves.filter((one) => one.from === undefined || one.from.includes(from));
      // An import writes down what was: it starts no refund.
      const move = context.origin === 'import' ? undefined : start.find((one) => one.to === to);
      if (move === undefined) {
        keep(meta, nameOf(connectionId, table.id, of.rowKey), { from, to, online: [], note: null, at: Date.now() });
        return { asRead, run: start.length === 0 ? null : () => orRefused(status, async () => void (await refundNotesRepo(meta).takeUnmade(of, from))), anew };
      }
      // What it is judged by besides: read of the same row, or written by this save.
      for (const column of [amount?.column, before?.column]) if (column !== undefined && !sets(column) && table.columns.has(column)) asRead[column] = row[column] ?? null;
      return { asRead, run: (db, written) => orRefused(status, () => writeDown(meta, { target, context, profile, move, of, from, to, effect }, db, { ...row, ...written })), anew };
    };
    return anew(stored);
  };
}

/** A save whose refund cannot be prepared is refused, to be made again. */
async function orRefused(column: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    const refusal = new ConflictError('Its refund could not be prepared, so nothing was changed. Try again.', 'WRITE_CONFLICT', { retry: true, column });
    refusal.cause = error;
    throw refusal;
  }
}

interface MoveMade {
  target: MoveTarget;
  context: WriteContext;
  profile: PayableProfile;
  move: RefundOn['moves'][number];
  of: RefundNoteOf;
  from: string;
  to: string;
  /** Another row's move made it, and may be one the sum adds up. */
  effect: boolean;
}

/** Writes a move down that gives money back. One that does not takes away what lies there of an earlier one that was never kept: the record would be taken to have made that. */
async function writeDown(meta: MetaDb, made: MoveMade, db: Parameters<NonNullable<InSave['run']>>[0], after: Row): Promise<void> {
  const { target, context, profile, move, of, from, to, effect } = made;
  const mapping = profile.mapping!;
  const on = mapping.refundOn!;
  const at = Date.now();
  const notes = refundNotesRepo(meta);
  const name = nameOf(of.connectionId, of.tableName, of.rowKey);
  const online = await paymentAttemptsRepo(meta).forPayable(refOf(profile, of.connectionId, of.tableName, of.rowKey), 50);
  const { amount } = on;
  const sum = amount === undefined ? undefined : after[amount.column];
  const owing = online.some((one) => mayOwe(one) || onItsWay(one));
  const empty = sum !== undefined && sumToGive(sum, mapping.amount.unit, FINEST) === null;
  // The further rows of the save are settled after this statement: what the sum hangs on may read otherwise by its end.
  // The row that moved this one is always such a row: even a sum there is now may not be the one it ends with.
  const later = (empty || effect) && owing && amount !== undefined && settledLater(target, amount.column);
  if (amount === undefined ? !owing : empty && !later) {
    // With nothing paid online, one that lies there has nothing to give either.
    if (owing) await notes.takeUnmade(of, from);
    return keep(meta, name, { from, to, online, note: null, at });
  }
  const mover = await moverOf(context, profile.ownerApp);
  // Read on the save's own handle: another connection would wait for it.
  const setting = async (_connection: string, settings: string, column: string): Promise<unknown> => {
    const found = tableIn(target.view, settings);
    return found === null || !found.columns.has(column) ? null : ((await settingsColumn(db, found.id, column)) ?? null);
  };
  const verdict = await judge({ setting }, of.connectionId, on, move, mover, after);
  if (verdict === 'none') await notes.takeUnmade(of, from);
  const note = verdict === 'none' ? null : await notes.put({ ...of, fromState: from, toState: to, verdict: later ? (verdict === 'refund' && online.some(onItsWay) ? 'refund-later' : 'later') : verdict, amount: later || sum === undefined || sum === null ? null : String(sum), movedAt: at });
  keep(meta, name, { from, to, online, note, judged: { mover, verdict }, at });
}

/** Whether a column is, or is worked out from, a total or a balance: set after the row's own statement. */
function settledLater(target: MoveTarget, column: string): boolean {
  const rules = tableRulesFor(target);
  const settled = [...(rules?.ownRollups ?? []), ...(rules?.balances ?? [])].map((one) => one.column);
  return settled.includes(column) || touchedFormulas(rules?.formulas ?? [], settled).some((one) => one.column === column);
}

function tableIn(view: SnapshotView, id: string): ResolvedTable | null {
  try {
    return view.table(id);
  } catch {
    return null;
  }
}
