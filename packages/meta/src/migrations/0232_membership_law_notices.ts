// SPDX-License-Identifier: MIT
/**
 * Wave 0232 — what consumer law asks of a membership's cancel and its notices.
 *
 * `adminium_memberships.ends_on`: the end a member asked for on the cancel
 * page (§ 312k(2) Nr. 1 d BGB) when it lies past the period paid for. A
 * pay-link membership renews until the period that reaches it is paid, then
 * ends there. Null on every membership there is, and on one that asked for
 * the earliest end.
 *
 * `adminium_membership_settings.uk_rules`: whether the UK subscription rules
 * (DMCCA 2024 Part 4 Ch. 2) apply to the memberships of this member table
 * made from 1 January 2027: `on`, `off`, or null for "as the business's
 * country says".
 *
 * `adminium_membership_notices`: each notice the law asks for, sent once per
 * membership, kind and moment (the renewal or the end it is about). The
 * unique key is the once.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade, tableExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'ends_on'))) await db.schema.alterTable(memberships).addColumn('ends_on', c.ts).execute();
  const settings = metaTable('membership_settings');
  if (!(await columnExists(db, c.dialect, settings, 'uk_rules'))) await db.schema.alterTable(settings).addColumn('uk_rules', c.str(8)).execute();

  const notices = metaTable('membership_notices');
  if (!(await tableExists(db, c.dialect, notices))) {
    await db.schema
      .createTable(notices)
      .addColumn('id', c.id, (col) => col.primaryKey())
      .addColumn('membership_id', c.id, (col) => col.notNull())
      .addColumn('kind', c.str(32), (col) => col.notNull())
      .addColumn('about', c.bigint, (col) => col.notNull())
      .addColumn('sent_at', c.ts, (col) => col.notNull())
      .execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_notices_once', notices, ['membership_id', 'kind', 'about'], { unique: true });
}
