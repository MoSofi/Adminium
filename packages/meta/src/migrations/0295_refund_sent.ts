// SPDX-License-Identifier: MIT
/**
 * Wave 0295 — when a refund was asked of the payment service, whether
 * anything was sent at all, and whether it was given up without an answer.
 *
 * A payment service remembers the key of a request for a day or so. A refund
 * whose answer was lost is asked again with the same key only within that
 * time: later the service would take it for a new one, and pay twice.
 *
 *  - `refunds.sent_at`: when it was first asked, by the service's own clock
 *    where that is known. Null for a refund from before this wave: the day the
 *    row was made counts then.
 *  - `refunds.sent_as`: the key it is asked with since, where the service said
 *    that the first request never became a refund. Null for its own key.
 *  - `refunds.unsent`: true while nothing was sent, because the service could
 *    not be asked. Null for every other.
 *  - `refunds.failed_as`: why it is closed, as a fixed word, where that is not
 *    the service's refusal: `no-answer` for one that may have been made,
 *    `not-sent` for one that never went out. Null for every other,
 *    and for a refund from before this wave.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const refunds = metaTable('refunds');
  if (!(await columnExists(db, c.dialect, refunds, 'sent_at'))) await db.schema.alterTable(refunds).addColumn('sent_at', c.ts).execute();
  if (!(await columnExists(db, c.dialect, refunds, 'sent_as'))) await db.schema.alterTable(refunds).addColumn('sent_as', c.str(80)).execute();
  if (!(await columnExists(db, c.dialect, refunds, 'unsent'))) await db.schema.alterTable(refunds).addColumn('unsent', c.bool).execute();
  if (!(await columnExists(db, c.dialect, refunds, 'failed_as'))) await db.schema.alterTable(refunds).addColumn('failed_as', c.str(40)).execute();
}
