// SPDX-License-Identifier: MIT
/**
 * CLOSING WHAT NOBODY WILL WORK OUT ANY MORE.
 *
 * A row kept without its add-on's answer may be put right by hand meanwhile:
 * a stock count has it in it already, a booking was typed in. Worked out
 * after that, it would count twice. So a person may close its receipt as it
 * is: nothing is written for the row, and nobody asks for it again.
 *
 * Only a receipt that Adminium does not ask for by itself is closed: one that
 * it may be asking for at this moment could be answered and closed at once.
 */
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedLedger } from './registry.js';

export async function closeReceipts(db: Kysely<SourceDatabase>, ledger: Pick<ResolvedLedger, 'id' | 'receipts'>, ids: readonly (string | number)[]): Promise<number> {
  if (ids.length === 0) return 0;
  const done = await db
    .updateTable(ledger.receipts.id as never)
    .set({ state: 'planned', rows: 0 } as never)
    .where(sql.ref(ledger.receipts.primaryKey[0] ?? 'id'), 'in', ids as never)
    .where(sql.ref('ledger'), '=', ledger.id as never)
    .where(sql.ref('state'), '=', 'unplanned' as never)
    .executeTakeFirst();
  return Number((done as { numUpdatedRows?: bigint } | undefined)?.numUpdatedRows ?? 0);
}
