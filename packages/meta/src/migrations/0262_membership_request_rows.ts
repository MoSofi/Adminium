// SPDX-License-Identifier: MIT
/**
 * Wave 0262 — a serious-reason cancel told to the app.
 *
 * `adminium_membership_cancel_requests.row_key`: the app's row that says the
 * request opened, and later that it was decided; null for an app that keeps
 * none, and until the row is made. `row_state`: what that row says (`open` or
 * `decided`), so an hourly run finds one still to be written.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { MEMBERSHIP_KEY_WIDTH } from './0186_memberships.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const requests = metaTable('membership_cancel_requests');
  if (!(await columnExists(db, c.dialect, requests, 'row_key'))) await db.schema.alterTable(requests).addColumn('row_key', c.str(MEMBERSHIP_KEY_WIDTH)).execute();
  if (!(await columnExists(db, c.dialect, requests, 'row_state'))) await db.schema.alterTable(requests).addColumn('row_state', c.str(16)).execute();
}
