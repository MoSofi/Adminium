// SPDX-License-Identifier: MIT
/**
 * WHETHER A WITHDRAWAL ON RECORD IS STILL ADMINIUM'S TO FINISH.
 *
 * A buyer's withdrawal is written in two steps: the withdrawal row, then the
 * purchase's move. A buyer whose second step was lost asks again, and it is
 * made then, whatever the days say since: they withdrew in time. That holds
 * only where the first step was the buyer's own. A row that staff entered, or
 * have changed since, and a purchase that was moved already and put back, are
 * staff's to settle.
 *
 * The audit log says which it is: the buyer's own step is in it by name, with
 * who and when, and so is every change after it. Where the log no longer
 * holds it, the withdrawal is staff's.
 */
import { auditEntityKeyOf, type MetaDb } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';

/** The buyer's withdrawal row, in the audit log. */
export const WITHDRAW_MADE = 'public.withdraw.made';
/** The purchase's move that follows it. */
export const WITHDRAW_MOVED = 'public.withdraw.moved';

/** Who the look that finishes a withdrawal is, in the audit log. */
export const WITHDRAW_LOOK = 'Withdrawal';

type Row = Record<string, unknown>;

interface OnRecord {
  connectionId: string;
  withdrawals: ResolvedTable;
  withdrawal: Row;
}

const logOf = (meta: MetaDb, connectionId: string, table: ResolvedTable, row: Row) => {
  const keys = auditEntityKeyOf({ table: table.id, pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])) });
  return meta.db.selectFrom('adminium_audit_log').select(['action', 'createdAt']).where('connectionId', '=', connectionId).where('entityTable', '=', keys.entityTable).where('entityId', '=', keys.entityId);
};

/** When the buyer made this withdrawal here, or null: not by the log. */
export async function withdrawalMadeAt(meta: MetaDb, input: OnRecord): Promise<number | null> {
  const made = await logOf(meta, input.connectionId, input.withdrawals, input.withdrawal).where('action', '=', WITHDRAW_MADE).orderBy('createdAt', 'desc').limit(1).executeTakeFirst();
  return made === undefined ? null : Number(made.createdAt);
}

type Purchase = { connectionId: string; purchases: ResolvedTable; purchase: Row; since: number };

/** Whether the door or the look moved the purchase, by the log, since then. */
async function movedHere(meta: MetaDb, input: Purchase): Promise<boolean> {
  const moved = await logOf(meta, input.connectionId, input.purchases, input.purchase)
    .where((eb) => eb.or([eb('action', '=', WITHDRAW_MOVED), eb.and([eb('actorKind', '=', 'system'), eb('actorLabel', '=', WITHDRAW_LOOK)])]))
    .where('createdAt', '>=', input.since)
    .limit(1)
    .executeTakeFirst();
  return moved !== undefined;
}

/** Whether a person, or a program with a key, changed the purchase since then. */
export async function changedByHand(meta: MetaDb, input: Purchase): Promise<boolean> {
  const theirs = await logOf(meta, input.connectionId, input.purchases, input.purchase).where('actorKind', 'in', ['user', 'api-key']).where('createdAt', '>=', input.since).limit(1).executeTakeFirst();
  return theirs !== undefined;
}

/** Whether a purchase that stands withdrawn was moved there by a person: they may have given the money back another way. */
export async function movedByHand(meta: MetaDb, input: Purchase): Promise<boolean> {
  return !(await movedHere(meta, input)) && (await changedByHand(meta, input));
}

/**
 * When a withdrawal began that Adminium still has to finish, or null: it is
 * staff's. `expected`: a look queued before the row was written, at this
 * moment, says the buyer began it, also where the log lost that.
 */
export async function withdrawalBegunHere(meta: MetaDb, input: OnRecord & { purchases: ResolvedTable; purchase: Row; expected?: number }): Promise<number | null> {
  const began = (await withdrawalMadeAt(meta, input)) ?? input.expected ?? null;
  if (began === null) return null;
  // Changed since by a person, or a program with a key: decided by them. What a rule of the app does as the row is made is part of making it.
  const changed = await logOf(meta, input.connectionId, input.withdrawals, input.withdrawal).where('action', '!=', WITHDRAW_MADE).where('actorKind', 'in', ['user', 'api-key']).where('createdAt', '>=', began).limit(1).executeTakeFirst();
  if (changed !== undefined) return null;
  // Moved once already, by the door or the look: a purchase that is paid again was put back.
  return (await movedHere(meta, { ...input, since: began })) ? null : began;
}
