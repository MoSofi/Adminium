// SPDX-License-Identifier: MIT
/**
 * refundNotesRepo — adminium_refund_notes (0289): a move that gives money
 * back, written down before the save that makes it is kept, and gone once its
 * refund was asked for or marked for a person. One a record: a later move of
 * it takes the row over, under a token of its own, so what was read of an
 * earlier one is never taken for it.
 */
import { createHash } from 'node:crypto';
import type { Selectable } from 'kysely';

import type { MetaDb } from '../connect.js';
import { newId } from '../ids.js';
import type { AdminiumRefundNotesTable } from '../schema/tables.js';
import { affected, packJson, readJsonOrNull } from './util.js';

export interface RefundNoteOf {
  connectionId: string;
  /** The table's id in the snapshot. */
  tableName: string;
  rowKey: string;
}
export interface RefundNoteInput extends RefundNoteOf {
  fromState: string;
  toState: string;
  /**
   * `later`: what goes back is worked out only once the save's further rows are in, and read nothing yet.
   * `refund-later`: the same, given back by itself once a payment that is just being written down is.
   */
  verdict: 'refund' | 'owed' | 'later' | 'refund-later';
  /** What the app worked out goes back, as its column says it; null where everything does, or where that is not known yet. */
  amount: string | null;
  movedAt: number;
}
export interface RefundNote extends RefundNoteInput {
  id: string;
  token: string;
  /** The payments still to be seen to; null for all of them. */
  waitsFor: string[] | null;
}

const idOf = (of: RefundNoteOf): string => createHash('sha256').update(JSON.stringify([of.connectionId, of.tableName, of.rowKey])).digest('hex');
const VERDICTS: readonly string[] = ['refund', 'later', 'refund-later'];
/** Anything else is a person's. */
const decode = (row: Selectable<AdminiumRefundNotesTable>): RefundNote => ({ ...row, verdict: VERDICTS.includes(row.verdict) ? (row.verdict as RefundNote['verdict']) : 'owed', waitsFor: readJsonOrNull<string[]>(row.waitsFor), movedAt: Number(row.movedAt) });

export function refundNotesRepo(meta: MetaDb) {
  const { db } = meta;
  const table = 'adminium_refund_notes' as const;
  return {
    /** Writes the move down, in place of an earlier one of the same record. */
    async put(input: RefundNoteInput): Promise<RefundNote> {
      const note: RefundNote = { id: idOf(input), token: newId('rfn'), connectionId: input.connectionId, tableName: input.tableName, rowKey: input.rowKey, fromState: input.fromState, toState: input.toState, verdict: input.verdict, amount: input.amount, waitsFor: null, movedAt: input.movedAt };
      const { id: _id, waitsFor: _all, ...said } = note;
      const rest = { ...said, waitsFor: null };
      const insert = db.insertInto(table).values({ id: note.id, ...rest });
      await (meta.dialect === 'mysql' ? insert.onDuplicateKeyUpdate(rest) : insert.onConflict((conflict) => conflict.column('id').doUpdateSet(rest))).execute();
      return note;
    },

    /** The move written down of a record, if any. */
    async of(of: RefundNoteOf): Promise<RefundNote | null> {
      const row = await db.selectFrom(table).selectAll().where('id', '=', idOf(of)).executeTakeFirst();
      return row === undefined ? null : decode(row);
    },

    /** Whether the row is still this move's. */
    async stands(note: Pick<RefundNote, 'id' | 'token'>): Promise<boolean> {
      return (await db.selectFrom(table).select('id').where('id', '=', note.id).where('token', '=', note.token).executeTakeFirst()) !== undefined;
    },

    /** Takes the row away. False where it was taken already, or is another move's by now. */
    async take(note: Pick<RefundNote, 'id' | 'token'>): Promise<boolean> {
      return affected((await db.deleteFrom(table).where('id', '=', note.id).where('token', '=', note.token).executeTakeFirst()).numDeletedRows) > 0;
    },

    /** Takes away what is written down of a record that stands in the state its move started from: that move was not kept, or was undone. */
    async takeUnmade(of: RefundNoteOf, state: string): Promise<boolean> {
      return affected((await db.deleteFrom(table).where('id', '=', idOf(of)).where('fromState', '=', state).executeTakeFirst()).numDeletedRows) > 0;
    },

    /** All but these payments was seen to. */
    async leave(note: Pick<RefundNote, 'id' | 'token'>, waitsFor: readonly string[]): Promise<boolean> {
      return affected((await db.updateTable(table).set({ waitsFor: packJson(waitsFor) }).where('id', '=', note.id).where('token', '=', note.token).executeTakeFirst()).numUpdatedRows) > 0;
    },

    /** The moves written down by a moment, or for one after `ahead` (by a clock that ran ahead), the oldest first; `after`: the last one read before. */
    async upTo(at: number, limit: number, after?: Pick<RefundNote, 'id' | 'movedAt'>, ahead?: number): Promise<RefundNote[]> {
      let query = db.selectFrom(table).selectAll().where((eb) => eb.or([eb('movedAt', '<=', at), ...(ahead === undefined ? [] : [eb('movedAt', '>', ahead)])]));
      if (after !== undefined) query = query.where((eb) => eb.or([eb('movedAt', '>', after.movedAt), eb.and([eb('movedAt', '=', after.movedAt), eb('id', '>', after.id)])]));
      return (await query.orderBy('movedAt').orderBy('id').limit(limit).execute()).map(decode);
    },
  };
}

export type RefundNotesRepo = ReturnType<typeof refundNotesRepo>;
