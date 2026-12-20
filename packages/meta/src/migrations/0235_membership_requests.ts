// SPDX-License-Identifier: MIT
/**
 * Wave 0235 — a membership's cancel requests and price offers, and what
 * the law asks of a cancel nobody signed in for.
 *
 * `adminium_memberships.cancelled_by` and `cancel_received_at`: how a
 * cancel that stands reached the business (`form`: the public cancel page,
 * signed in or not; `letter`: a letter or an e-mail staff recorded) and when
 * it arrived. Null for a cancel the member made signed in, and once it is
 * taken back.
 *
 * `adminium_membership_settings.price_consent` and `us_notices`: whether a
 * dearer price waits for the member's yes, and whether the second price
 * notice of the US states that ask for one goes out: `on`, `off`, or null
 * for "as the business's country says" (Germany, the United States).
 *
 * `adminium_membership_cancel_requests`: an extraordinary cancel (a serious
 * reason) waiting for the owner's decision, from the cancel page or recorded
 * by staff. The reason and the address it came from are sealed.
 *
 * `adminium_membership_price_offers`: a dearer price offered to a member,
 * and when they accepted it. The record a consent is proved by.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade, tableExists } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const memberships = metaTable('memberships');
  if (!(await columnExists(db, c.dialect, memberships, 'cancelled_by'))) await db.schema.alterTable(memberships).addColumn('cancelled_by', c.str(8)).execute();
  if (!(await columnExists(db, c.dialect, memberships, 'cancel_received_at'))) await db.schema.alterTable(memberships).addColumn('cancel_received_at', c.ts).execute();
  const settings = metaTable('membership_settings');
  if (!(await columnExists(db, c.dialect, settings, 'price_consent'))) await db.schema.alterTable(settings).addColumn('price_consent', c.str(8)).execute();
  if (!(await columnExists(db, c.dialect, settings, 'us_notices'))) await db.schema.alterTable(settings).addColumn('us_notices', c.str(8)).execute();

  const requests = metaTable('membership_cancel_requests');
  if (!(await tableExists(db, c.dialect, requests))) {
    await db.schema
      .createTable(requests)
      .addColumn('id', c.id, (col) => col.primaryKey())
      .addColumn('membership_id', c.id, (col) => col.notNull())
      .addColumn('connection_id', c.id, (col) => col.notNull())
      .addColumn('app_key', c.str(255), (col) => col.notNull())
      .addColumn('members_table', c.str(128), (col) => col.notNull())
      .addColumn('source', c.str(8), (col) => col.notNull())
      .addColumn('reason', c.text, (col) => col.notNull())
      .addColumn('address', c.text)
      .addColumn('locale', c.str(16), (col) => col.notNull())
      .addColumn('received_at', c.ts, (col) => col.notNull())
      .addColumn('wished_on', c.ts)
      .addColumn('fallback_at', c.ts)
      .addColumn('state', c.str(16), (col) => col.notNull())
      .addColumn('ends_at', c.ts)
      .addColumn('refund', c.str(40))
      .addColumn('note', c.text)
      .addColumn('decided_by', c.id)
      .addColumn('decided_at', c.ts)
      .addColumn('done_at', c.ts)
      .addColumn('version', c.int, (col) => col.notNull())
      .addColumn('created_at', c.ts, (col) => col.notNull())
      .addColumn('updated_at', c.ts, (col) => col.notNull())
      .execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_cancel_requests_table', requests, ['connection_id', 'app_key', 'members_table', 'state']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_cancel_requests_membership', requests, ['membership_id']);

  const offers = metaTable('membership_price_offers');
  if (!(await tableExists(db, c.dialect, offers))) {
    await db.schema
      .createTable(offers)
      .addColumn('id', c.id, (col) => col.primaryKey())
      .addColumn('membership_id', c.id, (col) => col.notNull())
      .addColumn('amount', c.str(40), (col) => col.notNull())
      .addColumn('previous', c.str(40), (col) => col.notNull())
      .addColumn('currency', c.str(3), (col) => col.notNull())
      .addColumn('moves_from', c.ts, (col) => col.notNull())
      .addColumn('offered_by', c.id)
      .addColumn('offered_at', c.ts, (col) => col.notNull())
      .addColumn('accepted_at', c.ts)
      .addColumn('closed_at', c.ts)
      .execute();
  }
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_membership_price_offers_membership', offers, ['membership_id']);
}
