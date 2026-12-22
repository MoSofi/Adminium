// SPDX-License-Identifier: MIT
/**
 * Wave 0242 — pauses a member makes themself.
 *
 * `adminium_membership_pauses`: one row per pause asked for: from which
 * renewal, to which day, whether its days are added to the minimum term, the
 * fee it waits for, where it stands (`unpaid`, `booked`, `running`, `over`,
 * `dropped`) and the app's row that shows it. Kept once over: how many were
 * taken in the last twelve months is counted here. `open_slot` is unique while
 * one is open, so two asked at once are never both booked. A pause staff make
 * has no end and no row.
 *
 * `next_try_at`, `tries`: a membership whose card was declined on the day it
 * came back, tried again until then.
 *
 * `adminium_memberships.pause_until`: the day a member's pause ends, when the
 * membership resumes by itself. Null for a pause staff made.
 *
 * `adminium_memberships.term_moved_by`: the milliseconds its pauses added to
 * the minimum term, read wherever the term's end is worked out.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { MEMBERSHIP_KEY_WIDTH } from './0186_memberships.js';
import { columnExists, createIndexUnlessMade, tableExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'pause_until'))) await db.schema.alterTable(memberships).addColumn('pause_until', c.ts).execute();
  if (!(await columnExists(db, c.dialect, memberships, 'term_moved_by'))) await db.schema.alterTable(memberships).addColumn('term_moved_by', c.bigint).execute();

  const pauses = metaTable('membership_pauses');
  if (!(await tableExists(db, c.dialect, pauses))) {
    await db.schema
      .createTable(pauses)
      .addColumn('id', c.id, (col) => col.primaryKey())
      .addColumn('membership_id', c.id, (col) => col.notNull())
      .addColumn('connection_id', c.id, (col) => col.notNull())
      // The app's row; null until it is made.
      .addColumn('pause_key', c.str(MEMBERSHIP_KEY_WIDTH))
      .addColumn('periods', c.int, (col) => col.notNull())
      .addColumn('from_at', c.ts, (col) => col.notNull())
      .addColumn('until_at', c.ts, (col) => col.notNull())
      .addColumn('moves_term', c.bool, (col) => col.notNull())
      // Decimal text; null for a pause that costs nothing.
      .addColumn('fee', c.str(40))
      .addColumn('currency', c.str(3), (col) => col.notNull())
      .addColumn('attempt_id', c.id)
      .addColumn('state', c.str(16), (col) => col.notNull())
      .addColumn('open_slot', c.id)
      // When the payment service was told; null before, and for a pay link.
      .addColumn('told_at', c.ts)
      .addColumn('tries', c.int, (col) => col.notNull())
      .addColumn('next_try_at', c.ts)
      .addColumn('created_at', c.ts, (col) => col.notNull())
      .addColumn('updated_at', c.ts, (col) => col.notNull())
      .addColumn('ended_at', c.ts)
      .execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_membership_pauses_open', pauses, ['open_slot'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_pauses_membership', pauses, ['membership_id']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_pauses_state', pauses, ['connection_id', 'state']);
}
