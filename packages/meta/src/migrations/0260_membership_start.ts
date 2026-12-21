// SPDX-License-Identifier: MIT
/**
 * Wave 0260 — the day a membership starts, when that is not the day it was
 * made, and who pays for it, when that is not its member.
 *
 * `adminium_memberships.starts_at`: a membership joined without asking to
 * start inside the withdrawal period starts on the day after it. Until then
 * it is `scheduled`: held, not current, nothing charged. Its minimum term is
 * counted from here. Null for one that started when it was made. Never a
 * trial's end, which has a column and mails of its own.
 *
 * `adminium_memberships.joining_fee`: the joining fee agreed to at sign-up, on
 * one paid by link that starts later: charged on that day, whatever the plan
 * says by then. Null for every other.
 *
 * `adminium_memberships.payer_key`: the row of the person the contract is
 * with, a child's guardian, in the same table as the member's own. Null when
 * the member pays for themself.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { MEMBERSHIP_KEY_WIDTH } from './0186_memberships.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'starts_at'))) await db.schema.alterTable(memberships).addColumn('starts_at', c.ts).execute();
  if (!(await columnExists(db, c.dialect, memberships, 'joining_fee'))) await db.schema.alterTable(memberships).addColumn('joining_fee', c.str(40)).execute();
  if (!(await columnExists(db, c.dialect, memberships, 'payer_key'))) await db.schema.alterTable(memberships).addColumn('payer_key', c.str(MEMBERSHIP_KEY_WIDTH)).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_memberships_payer', memberships, ['connection_id', 'payer_key']);
}
