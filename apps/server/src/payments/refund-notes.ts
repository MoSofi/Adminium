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
 *  - the save is rolled back: the note says a move the row never made, and is
 *    thrown away (`refund-notes-sweep.ts`);
 *  - the save is kept: the note goes in the step that asks for the refund or
 *    marks it for a person (`refund-moves.ts`). One still there later is a
 *    server that stopped, and is picked up.
 *
 * A move that gives nothing back is not written down, and costs nothing more:
 * what was read for it here is handed to the look after the save (`takeRead`),
 * which then does not read it again.
 */
import { payableProfilesRepo, paymentAttemptsRepo, refundNotesRepo, type MetaDb, type PayableProfile, type PayableRef, type PaymentAttempt, type RefundNote } from '@adminium/meta';

import type { InSave } from '../crud/in-save.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { settingsColumn } from '../crud/settings-row.js';
import type { WriteContext } from '../crud/write-context.js';
import { ConflictError } from '../errors.js';
import { rowKeyOf } from './payables.js';
import { judge, mayOwe, moverOf, sumToGive, type Mover, type RefundVerdict } from './refund-judge.js';

/** A payment taken and still being written down: it may owe in a moment. */
export const onItsWay = (attempt: PaymentAttempt): boolean => attempt.state === 'succeeded' || attempt.state === 'recording';

/** What the save of a move read and wrote down, for the look after it. */
export interface MoveRead {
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
export function refundNoteOf(meta: MetaDb): (target: MoveTarget, context: WriteContext, stored: Row, values: Row) => Promise<InSave | null> {
  return async (target, context, stored, values) => {
    const { connectionId, table, view } = target;
    const profiles = PROFILES.get(meta.db)?.get(connectionId) ?? (await payableProfilesRepo(meta).list(connectionId));
    const profile = profiles.find((one) => one.tableName === table.id);
    const mapping = profile?.mapping;
    const on = mapping?.refundOn;
    const status = mapping?.status;
    if (profile === undefined || mapping == null || on === undefined || status == null || !Object.prototype.hasOwnProperty.call(values, status.column)) return null;
    const from = String(stored[status.column] ?? '');
    const to = String(values[status.column] ?? '');
    if (from === to) return null;
    const rowKey = rowKeyOf(table, stored);
    const name = nameOf(connectionId, table.id, rowKey);
    const notes = refundNotesRepo(meta);
    // One of the record that was rolled back here and lies there still: the row is about to read otherwise, and would be taken to have made it.
    const forget = async (): Promise<void> => {
      const lying = readOf(meta).get(name)?.note;
      if (lying != null && lying.fromState === from) await notes.take(lying);
    };
    // An import writes down what was: it starts no refund.
    const move = context.origin === 'import' ? undefined : on.moves.find((one) => one.to === to && (one.from === undefined || one.from.includes(from)));
    if (move === undefined) return readOf(meta).has(name) ? forget : null;
    return async (db, written) => {
      try {
        const at = Date.now();
        const after = { ...stored, ...written };
        const online = await paymentAttemptsRepo(meta).forPayable(refOf(profile, connectionId, table.id, rowKey), 50);
        const { amount } = on;
        const sum = amount === undefined ? undefined : after[amount.column];
        const nothing = amount === undefined ? !online.some((one) => mayOwe(one) || onItsWay(one)) : sum !== undefined && sumToGive(sum, mapping.amount.unit, FINEST) === null;
        if (nothing) {
          await forget();
          return keep(meta, name, { to, online, note: null, at });
        }
        const mover = await moverOf(context, profile.ownerApp);
        // Read on the save's own handle: another connection would wait for it.
        const setting = async (_connection: string, settings: string, column: string): Promise<unknown> => {
          const found = tableIn(view, settings);
          return found === null || !found.columns.has(column) ? null : ((await settingsColumn(db, found.id, column)) ?? null);
        };
        const verdict = await judge({ setting }, connectionId, on, move, mover, after);
        if (verdict === 'none') await forget();
        const note = verdict === 'none' ? null : await notes.put({ connectionId, tableName: table.id, rowKey, fromState: from, toState: to, verdict, amount: sum === undefined || sum === null ? null : String(sum), movedAt: at });
        keep(meta, name, { to, online, note, judged: { mover, verdict }, at });
      } catch (error) {
        const refusal = new ConflictError('Its refund could not be prepared, so nothing was changed. Try again.', 'WRITE_CONFLICT', { retry: true, column: status.column });
        refusal.cause = error;
        throw refusal;
      }
    };
  };
}

function tableIn(view: SnapshotView, id: string): ResolvedTable | null {
  try {
    return view.table(id);
  } catch {
    return null;
  }
}
