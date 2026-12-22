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

type Row = Record<string, unknown>;

export async function withdrawalBegunHere(meta: MetaDb, input: { connectionId: string; withdrawals: ResolvedTable; withdrawal: Row; purchases: ResolvedTable; purchase: Row }): Promise<boolean> {
  const log = (table: ResolvedTable, row: Row) => {
    const keys = auditEntityKeyOf({ table: table.id, pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])) });
    return meta.db.selectFrom('adminium_audit_log').select(['action', 'createdAt']).where('connectionId', '=', input.connectionId).where('entityTable', '=', keys.entityTable).where('entityId', '=', keys.entityId);
  };
  const made = await log(input.withdrawals, input.withdrawal).where('action', '=', WITHDRAW_MADE).orderBy('createdAt', 'desc').limit(1).executeTakeFirst();
  if (made === undefined) return false;
  // Changed since by a person, or a program with a key: decided by them. What a rule of the app does as the row is made is part of making it.
  const changed = await log(input.withdrawals, input.withdrawal).where('action', '!=', WITHDRAW_MADE).where('actorKind', 'in', ['user', 'api-key']).where('createdAt', '>=', made.createdAt).limit(1).executeTakeFirst();
  if (changed !== undefined) return false;
  // Moved once already: a purchase that is paid again was put back.
  return (await log(input.purchases, input.purchase).where('action', '=', WITHDRAW_MOVED).where('createdAt', '>=', made.createdAt).limit(1).executeTakeFirst()) === undefined;
}
