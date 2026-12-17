// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0231 — when a member first had what their membership opens (plan 92
 * LA27).
 *
 * `adminium_memberships.first_access_at`: stamped once, the first time a
 * gated read returned rows through the membership (`public-api/holds.ts`).
 * A plan that sells recorded content only ends the right of withdrawal there
 * when the member asked to start before the period ended (§ 356(5) BGB).
 * Null on every membership there is, and until that first read.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'first_access_at'))) await db.schema.alterTable(memberships).addColumn('first_access_at', c.ts).execute();
}
