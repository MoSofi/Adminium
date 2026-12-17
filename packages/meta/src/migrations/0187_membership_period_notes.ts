// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0187 — what staff read of a membership's period beside its state.
 *
 * Two nullable columns on `membership_periods`: `failure_message`, the
 * service's own words for the last failed charge of the period (kept so the
 * member panel can say why a renewal failed, cleared when the period is
 * paid), and `disputed_at`, when the member's bank opened a dispute on its
 * charge. Null on every period written before this wave.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

/** The longest failure message kept: a service's decline text, cut. */
export const MEMBERSHIP_FAILURE_WIDTH = 300;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const periods = metaTable('membership_periods');
  if (!(await columnExists(db, c.dialect, periods, 'failure_message'))) await db.schema.alterTable(periods).addColumn('failure_message', c.str(MEMBERSHIP_FAILURE_WIDTH)).execute();
  if (!(await columnExists(db, c.dialect, periods, 'disputed_at'))) await db.schema.alterTable(periods).addColumn('disputed_at', c.ts).execute();
}
