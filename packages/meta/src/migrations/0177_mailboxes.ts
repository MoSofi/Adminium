// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0177 — the mailboxes this server reads mail from.
 *
 * One row per connected mailbox. `account_key` is what its stored mail is
 * filed under (`adminium_inbound_events.account`): it changes when the row is
 * pointed at another account, so mail from the old one can never be taken
 * for a repeat of the new one's.
 *
 * Where reading stands, kept so a crash or a restart loses nothing:
 * - `uid_validity` and `last_uid`: the mailbox's numbering and the last UID
 *   stored. Advanced only after the store. A first connect sets `last_uid` to
 *   the newest UID there is, so mail already in the mailbox is never read.
 * - `paused_reason`: a person must decide (the numbering changed, or reading
 *   stopped long enough that older mail waits). Nothing is read until then.
 *
 * Health: when it was last asked and last answered, the last failure as a
 * stable code with at most 200 characters of the server's own words, since
 * when it has failed, and when the admins were told.
 *
 * The plus-address test: a hash of the test's secret (never the secret), when
 * it was sent, the UID it was sent after, and when each copy arrived.
 *
 * `sealed_secret` is an `enc:v1:` value under the key salted
 * `adminium:mailbox-secret:v1`. The person who connected it is a named,
 * table-level foreign key, SET NULL so removing them keeps the mailbox.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const table = metaTable('mailboxes');
  await db.schema
    .createTable(table)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('revision', c.int, (col) => col.notNull())
    // `imap` today.
    .addColumn('kind', c.str(16), (col) => col.notNull())
    .addColumn('address', c.str(254), (col) => col.notNull())
    .addColumn('account_key', c.str(40), (col) => col.notNull())
    .addColumn('host', c.str(253), (col) => col.notNull())
    .addColumn('port', c.int, (col) => col.notNull())
    .addColumn('username', c.str(254), (col) => col.notNull())
    .addColumn('sealed_secret', c.text, (col) => col.notNull())
    // The app that reads its mail; null: none yet, and nothing is read.
    .addColumn('reader', c.str(64))
    .addColumn('paused_reason', c.str(32))
    .addColumn('paused_at', c.ts)
    .addColumn('paused_count', c.int)
    .addColumn('uid_validity', c.str(10))
    .addColumn('last_uid', c.bigint)
    .addColumn('uid_next', c.bigint)
    .addColumn('baseline_at', c.ts, (col) => col.notNull())
    .addColumn('moved_at', c.ts, (col) => col.notNull())
    .addColumn('checked_at', c.ts)
    .addColumn('ok_at', c.ts)
    .addColumn('last_message_at', c.ts)
    .addColumn('backlog', c.int, (col) => col.notNull())
    .addColumn('held_back', c.str(16))
    .addColumn('error_code', c.str(32))
    .addColumn('error_step', c.str(16))
    .addColumn('error_detail', c.str(200))
    .addColumn('error_at', c.ts)
    .addColumn('failing_since', c.ts)
    .addColumn('alerted_at', c.ts)
    // `unknown`, `yes` or `no`.
    .addColumn('plus_addressing', c.str(8), (col) => col.notNull())
    .addColumn('test_hash', c.str(64))
    .addColumn('test_sent_at', c.ts)
    .addColumn('test_from_uid', c.bigint)
    .addColumn('test_plain_at', c.ts)
    .addColumn('test_plus_at', c.ts)
    .addColumn('created_by', c.id)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_mailboxes_created_by', ['created_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_mailboxes_address', table, ['address'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_mailboxes_account', table, ['account_key'], { unique: true });
}
