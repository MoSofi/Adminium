// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0181 — the Resend account this server receives mail through.
 *
 * At most one row: one Resend API key is one Resend team, and every mail the
 * team receives is read, whichever of its addresses it came to (forwarded mail
 * keeps the address it was first sent to, so a filter by address would lose
 * it). `account_key` is what its stored mail is filed under
 * (`adminium_inbound_events.account`): a key for another team gets a new one,
 * so mail from the old team is never taken for a repeat of the new one's.
 *
 * Where reading stands: `watermark_at` and `watermark_id` are the received
 * time and id of the newest mail stored with every earlier one stored too
 * (in the order of received time, then id). Reading lists what Resend
 * received since then and reads only what comes after it. A first connect
 * sets it to "now", so mail Resend already held is never read.
 *
 * The webhook: the one Adminium registered at Resend to say mail arrived, so
 * reading need not wait for the next minute. Its id, to delete it again, and
 * its signing secret, sealed. Both null on a server Resend cannot call.
 *
 * Health: as a mailbox's (`0177`), plus `waiting_since`, the received time of
 * the oldest mail that waits at Resend unread, because Resend keeps received
 * mail only so long, and `window_alerted_at`, when the admins were told.
 *
 * Gmail's forwarding code: shown to the owner, who has no inbox at a Resend
 * address to read it in. Sealed, and cleared once mail is forwarded or after a
 * day.
 *
 * `sealed_key` and the other sealed columns are `enc:v1:` values under the key
 * salted `adminium:resend-key:v1`.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('resend_accounts');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    // Always `resend`: keeps the one row one, by a unique index.
    .addColumn('slot', c.str(16), (col) => col.notNull())
    .addColumn('revision', c.int, (col) => col.notNull())
    .addColumn('account_key', c.str(40), (col) => col.notNull())
    .addColumn('sealed_key', c.text, (col) => col.notNull())
    // The key's last four characters, to tell two keys apart. Never more.
    .addColumn('key_hint', c.str(8), (col) => col.notNull())
    // The address the owner gave: what customers' mail is sent or forwarded to.
    .addColumn('address', c.str(254))
    .addColumn('webhook_id', c.str(64))
    .addColumn('sealed_webhook_secret', c.text)
    // The app that reads its mail; null: none yet, and the mail waits at Resend.
    .addColumn('reader', c.str(64))
    .addColumn('baseline_at', c.ts, (col) => col.notNull())
    .addColumn('watermark_at', c.ts, (col) => col.notNull())
    // The id of the mail stored at `watermark_at`, so two received in the same millisecond are told apart.
    .addColumn('watermark_id', c.str(64))
    .addColumn('checked_at', c.ts)
    .addColumn('ok_at', c.ts)
    .addColumn('last_message_at', c.ts)
    .addColumn('waiting_since', c.ts)
    .addColumn('backlog', c.int, (col) => col.notNull())
    .addColumn('held_back', c.str(16))
    .addColumn('error_code', c.str(32))
    .addColumn('error_detail', c.str(200))
    .addColumn('error_at', c.ts)
    .addColumn('failing_since', c.ts)
    .addColumn('alerted_at', c.ts)
    .addColumn('window_alerted_at', c.ts)
    .addColumn('sealed_gmail_code', c.text)
    .addColumn('gmail_code_at', c.ts)
    .addColumn('created_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_resend_accounts_created_by', ['created_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_resend_accounts_slot', table, ['slot'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_resend_accounts_account', table, ['account_key'], { unique: true });
}
