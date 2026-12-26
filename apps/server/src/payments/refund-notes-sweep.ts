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
 * Nor is anything sent by itself for a note an hour old, or where the sum the
 * app works out is another by now: somebody may have settled it by hand.
 * Run at the start of a server and every few minutes, on any number of servers
 * at once: a move is seen to once.
 */
import { compareAmounts } from '@adminium/add-on-contracts';
import { paymentAttemptsRepo, refundNotesRepo, type RefundNote } from '@adminium/meta';

import type { Row } from '../crud/mask.js';
import { tellOwed } from './owed.js';
import { pkOfRowKey } from './payables.js';
import { sumToGive } from './refund-judge.js';
import { actOnMove, NOTE_BY_ITSELF_MS } from './refund-moves.js';
import { refOf } from './refund-notes.js';
import type { RefundDeps } from './refunds.js';
import { profileOf } from './row-left.js';

/** A note younger than this is left to the server that wrote it. */
export const NOTE_LEFT_MS = 60_000;
/** A record that cannot be read for this long (its database switched off, or never back) is a person's to look at. */
const NOTE_UNREAD_MS = 24 * 60 * 60_000;
const PAGE = 100;
const MOST = 2_000;
/** A sum as the smallest unit of any currency here holds it. */
const FINEST = 6;

export type NoteSeen = 'asked' | 'person' | 'back' | 'waits';

/** Sees to every note left by a moment. `atStart`: whatever its age, for whoever wrote it may have been this server. */
export async function pickUpRefundNotes(deps: RefundDeps & { warn?: (fields: Record<string, unknown>, message: string) => void }, how: { atStart?: boolean } = {}): Promise<Record<NoteSeen, number>> {
  const out: Record<NoteSeen, number> = { asked: 0, person: 0, back: 0, waits: 0 };
  const until = (deps.now ?? Date.now)() - (how.atStart === true ? 0 : NOTE_LEFT_MS);
  const notes = refundNotesRepo(deps.meta);
  let after: RefundNote | undefined;
  for (let read = 0; read < MOST; read += PAGE) {
    const page = await notes.upTo(until, PAGE, after);
    for (const note of page) {
      try {
        out[await seeTo(deps, note)] += 1;
      } catch (error) {
        // Its database is away, or its row held for long: the note stays, and is looked at again.
        out.waits += 1;
        deps.warn?.({ err: error, table: note.tableName }, 'payments: a refund left by a move could not be looked at yet');
      }
    }
    after = page.at(-1);
    if (page.length < PAGE) break;
  }
  return out;
}

async function seeTo(deps: RefundDeps, note: RefundNote): Promise<NoteSeen> {
  const { meta } = deps;
  const { connectionId, tableName, rowKey } = note;
  const profile = await profileOf(meta, connectionId, tableName);
  const mapping = profile?.mapping ?? null;
  const status = mapping?.status?.column;
  const age = (deps.now ?? Date.now)() - note.movedAt;
  const unread = (error: unknown): null => {
    if (age < NOTE_UNREAD_MS) throw error;
    return null;
  };
  const row = await rowNow(deps, note, status).catch(unread);
  if (row === 'back') return 'back';
  const stood = row !== null && status !== undefined && String(row[status] ?? '') === note.toState;
  const column = mapping?.refundOn?.amount?.column;
  const unit = mapping?.amount.unit ?? null;
  // The sum is the move's own: worked out anew since, it is not known which of the two is owed.
  const same = (note.amount === null) === (column === undefined) && (column === undefined || (stood && alike(sumToGive(row[column], unit, FINEST), sumToGive(note.amount, unit, FINEST))));
  const look = !stood || !same;
  const asks = !look && note.verdict === 'refund' && mapping?.refundOn !== undefined && age < NOTE_BY_ITSELF_MS;
  const ref = refOf(profile, connectionId, tableName, rowKey);
  const online = await paymentAttemptsRepo(meta).forPayable(ref, 50);
  const { keyColumn, key } = (await keyOf(deps, note).catch(unread)) ?? { keyColumn: '', key: {} };
  const done = await actOnMove(deps, { connectionId, tableId: tableName, profile, ref, online, to: note.toState, asks, at: note.movedAt, ...(note.amount === null ? {} : { sum: note.amount }), keyColumn, row: { ...key, ...(row ?? {}) }, note, ...(look ? { look: true as const } : {}) });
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
 * `back` where it reads as before the move (its note is thrown away while the
 * row is held, before anybody moves it again), null where it is gone.
 */
async function rowNow(deps: RefundDeps, note: RefundNote, status: string | undefined): Promise<Row | 'back' | null> {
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
    if (status === undefined || String(row[status] ?? '') !== note.fromState) return row;
    await refundNotesRepo(deps.meta).take(note);
    return 'back';
  });
}
