// SPDX-License-Identifier: MIT
/**
 * Wave 0280 — things sent to an outside service exactly once.
 *
 * ─── Three tables ───────────────────────────────────────────────────────────
 *
 *  - `outside_channels`: one line from this install to one place outside (a
 *    company in a bookkeeping service). `(kind, remote_key)` is unique for
 *    ever: a place disconnected and connected again is the SAME row, so what
 *    was sent to it stays known. No foreign key to the add-on or the account:
 *    that history outlives both.
 *  - `outside_sends`: one thing to send. `(channel_id, kind, source)` is
 *    unique, so one source gives one send. `put_at` is written BEFORE a create
 *    is asked for, and stands for as long as nobody knows how it ended.
 *  - `outside_parts`: the app's rows inside a send. A row is in one send of a
 *    channel for each `aspect`, and the database enforces it: a sale cannot
 *    be both an invoice and a line in a day's total. An aspect is one matter
 *    about the row: the sale in it, the money in it, a later difference
 *    (`sale.2`). It is in the key from the start because a unique key is hard
 *    to widen. `figures` is what of the row was booked, in whole minor units
 *    by line, so that a later change of the row can be booked as a difference.
 *
 * What a send says about its document are figures and a digest. No customer's
 * name, address or line text is kept, and no words of the outside service.
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { CONNECTED_ROW_WIDTH, CONNECTED_TABLE_WIDTH } from './0100_connected_accounts.js';
import { createIndexUnlessMade } from './probe.js';

/** The longest id an outside service gives a place or a document. */
export const OUTSIDE_REMOTE_WIDTH = 191;
/** The longest key of a place: which service it is, and its id there. */
export const OUTSIDE_PLACE_WIDTH = 255;
/** The longest name of a source: a row's key, or a day. */
export const OUTSIDE_SOURCE_WIDTH = 191;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  /** Compared exactly on every engine: a MySQL collation would take `INV-a` for `INV-A`. */
  const exact = (width: number) => (c.dialect === 'mysql' ? sql.raw(`varchar(${String(width)}) character set utf8mb4 collate utf8mb4_bin`) : c.str(width));

  await db.schema
    .createTable(metaTable('outside_channels'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('kind', c.str(24), (col) => col.notNull())
    .addColumn('remote_key', exact(OUTSIDE_PLACE_WIDTH), (col) => col.notNull())
    .addColumn('remote_name', c.str(256), (col) => col.notNull())
    .addColumn('manifest_id', c.str(36))
    .addColumn('account_id', c.str(36))
    /** In every number and mark made for this channel. Never changes. */
    .addColumn('mark', c.str(8), (col) => col.notNull())
    /** The server that may send: another one holds until a person says so. */
    .addColumn('instance_id', c.str(64), (col) => col.notNull())
    .addColumn('origin', c.str(2048))
    .addColumn('start_day', c.str(10), (col) => col.notNull())
    .addColumn('state', c.str(8), (col) => col.notNull())
    .addColumn('hold', c.str(16))
    .addColumn('hold_since', c.ts)
    .addColumn('hold_told_at', c.ts)
    /** The number of the document outside that is the reason. */
    .addColumn('hold_about', c.str(64))
    .addColumn('trouble', c.str(16))
    .addColumn('trouble_since', c.ts)
    .addColumn('trouble_told_at', c.ts)
    /** Nothing is asked before this. */
    .addColumn('not_before', c.ts, (col) => col.notNull())
    .addColumn('lease', c.str(40))
    .addColumn('lease_until', c.ts)
    .addColumn('ticked_at', c.ts)
    /** After a time without ticks: since when it cannot be found out what went on outside. */
    .addColumn('away_since', c.ts)
    .addColumn('sent_at', c.ts)
    .addColumn('looked_at', c.ts)
    /** People were told that nobody could look for days. */
    .addColumn('look_told_at', c.ts)
    .addColumn('created_by', c.str(64))
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_outside_channels_place', metaTable('outside_channels'), ['kind', 'remote_key'], { unique: true });

  await db.schema
    .createTable(metaTable('outside_sends'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('kind', c.str(24), (col) => col.notNull())
    .addColumn('source', exact(OUTSIDE_SOURCE_WIDTH), (col) => col.notNull())
    .addColumn('number', exact(64), (col) => col.notNull())
    .addColumn('day', c.str(10), (col) => col.notNull())
    /** Another day than its own, chosen by a person: its month is closed. */
    .addColumn('as_day', c.str(10))
    .addColumn('currency', c.str(3), (col) => col.notNull())
    /** Whole minor units. */
    .addColumn('total', c.bigint, (col) => col.notNull())
    .addColumn('tax', c.bigint)
    /** What the outside document carries, so its maker is known. Made from what is sent, never from this row's id. */
    .addColumn('mark', c.str(32), (col) => col.notNull())
    .addColumn('body_hash', c.str(64), (col) => col.notNull())
    .addColumn('state', c.str(12), (col) => col.notNull())
    .addColumn('approved_by', c.str(64))
    .addColumn('approved_at', c.ts)
    .addColumn('needs_id', c.str(36))
    .addColumn('corrects_id', c.str(36))
    .addColumn('next_at', c.ts, (col) => col.notNull())
    /** Troubles in a row, for the waits between tries. */
    .addColumn('tries', c.int, (col) => col.notNull())
    .addColumn('claim', c.str(40))
    .addColumn('claim_until', c.ts)
    /** A create was asked for and its end is not known. */
    .addColumn('put_at', c.ts)
    /** Creates without an answer. */
    .addColumn('puts', c.int, (col) => col.notNull())
    .addColumn('code', c.str(24))
    .addColumn('part', c.str(16))
    .addColumn('ref', c.str(OUTSIDE_REMOTE_WIDTH))
    .addColumn('remote_id', c.str(OUTSIDE_REMOTE_WIDTH))
    .addColumn('remote_version', c.str(191))
    .addColumn('how', c.str(8))
    .addColumn('sent_at', c.ts)
    .addColumn('drift', c.str(12))
    .addColumn('drift_at', c.ts)
    .addColumn('looked_at', c.ts)
    .addColumn('told_at', c.ts)
    .addColumn('reason', c.str(500))
    .addColumn('settled_by', c.str(64))
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_outside_sends_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_outside_sends_source', metaTable('outside_sends'), ['channel_id', 'kind', 'source'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_outside_sends_state', metaTable('outside_sends'), ['channel_id', 'state', 'next_at']);
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_outside_sends_sent', metaTable('outside_sends'), ['channel_id', 'sent_at']);

  await db.schema
    .createTable(metaTable('outside_parts'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('send_id', c.id, (col) => col.notNull())
    .addColumn('connection_id', c.str(36), (col) => col.notNull())
    .addColumn('table_name', exact(CONNECTED_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('row_key', exact(CONNECTED_ROW_WIDTH), (col) => col.notNull())
    .addColumn('aspect', c.str(16), (col) => col.notNull())
    .addColumn('figures', c.json)
    .addForeignKeyConstraint('fk_adminium_outside_parts_send', ['send_id'], metaTable('outside_sends'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_outside_parts_row', metaTable('outside_parts'), ['channel_id', 'connection_id', 'table_name', 'row_key', 'aspect'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_outside_parts_send', metaTable('outside_parts'), ['send_id']);
}
