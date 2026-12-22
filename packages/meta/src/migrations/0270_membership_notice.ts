// SPDX-License-Identifier: MIT
/**
 * Wave 0270 — the day a notice ends a membership.
 *
 * `adminium_memberships.notice_end`: where a plan lets a member leave with
 * some months' notice once the first term is over, the moment a cancel ends
 * it, before what is paid for does. Null for every other cancel. A membership
 * ended by it carries `withdrawal` = `notice`: the days paid for after that
 * moment are owed back, whenever their charge is confirmed.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'notice_end'))) await db.schema.alterTable(memberships).addColumn('notice_end', c.ts).execute();
}
