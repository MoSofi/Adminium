// SPDX-License-Identifier: MIT
/**
 * Wave 0291 — an app's days, on their way to the books.
 *
 *  - `books_matches.rate_bp`: the rate of the tax code a line was matched with,
 *    as the company had it then. A price with the tax inside is split at it.
 *  - `books_notes`: an order of which something was noticed on a day that is
 *    not its own (a tip changed, a deposit kept), so that this day books it.
 *    `id` is what it says, by its digest: the same thing is noted once.
 *  - `books_files`: a file made for an adviser, kept as it was made. Its bytes
 *    never change: a second download is the same file.
 *  - `outside_parts.owner`: the order whose matter a row was when it went:
 *    the app, its kind of takings and the order's key. A payment that is moved
 *    to another order, or deleted, is still known as that one's.
 *  - `books_rules.done_to`: the last day up to which an app's days were put
 *    together, without a gap.
 *  - `books_real`: an order whose only money is a test payment, and somebody
 *    says that it is a real sale.
 *  - `books_seen`: a line that the comparison of the books with the app shows,
 *    and a person has seen to by hand: which one, with which figures, who and
 *    when. `parts` are the figures that count as entered by hand since.
 *  - `outside_sends`: the orders a stuck one is stuck for, by number
 *    (`blamed`); the page of its document in the service (`remote_url`); and
 *    what the nightly look found changed there (`drift_as`, the same for the
 *    same change) with the last such change a person has seen, who and when;
 *    and how often the service refused to make it (`key_turn`): a service may
 *    remember its answer to a request, so the next one is another request.
 *  - `outside_channels.compared`: what the last comparison of a whole month
 *    came to, in counts, and when.
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { columnExists, createIndexUnlessMade } from './probe.js';

/** An app on its database, a kind of its takings, and an order's key. */
export const OUTSIDE_OWNER_WIDTH = 400;
/** Six numbers of at most 64 characters, one a line. */
export const OUTSIDE_BLAMED_WIDTH = 400;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const matches = metaTable('books_matches');
  if (!(await columnExists(db, c.dialect, matches, 'rate_bp'))) await db.schema.alterTable(matches).addColumn('rate_bp', c.int).execute();

  const rules = metaTable('books_rules');
  if (!(await columnExists(db, c.dialect, rules, 'done_to'))) await db.schema.alterTable(rules).addColumn('done_to', c.str(10)).execute();

  const parts = metaTable('outside_parts');
  const owner = c.dialect === 'mysql' ? sql.raw(`varchar(${String(OUTSIDE_OWNER_WIDTH)}) character set utf8mb4 collate utf8mb4_bin`) : c.str(OUTSIDE_OWNER_WIDTH);
  if (!(await columnExists(db, c.dialect, parts, 'owner'))) await db.schema.alterTable(parts).addColumn('owner', owner as never).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_outside_parts_owner', parts, ['channel_id', 'owner']);

  const channels = metaTable('outside_channels');
  if (!(await columnExists(db, c.dialect, channels, 'compared'))) await db.schema.alterTable(channels).addColumn('compared', c.str(500)).execute();

  const sends = metaTable('outside_sends');
  for (const [name, type] of [
    ['blamed', c.str(OUTSIDE_BLAMED_WIDTH)],
    ['remote_url', c.str(500)],
    ['drift_as', c.str(80)],
    ['drift_seen', c.str(80)],
    ['drift_seen_by', c.str(200)],
    ['drift_seen_at', c.ts],
    ['key_turn', c.int],
  ] as const) {
    if (!(await columnExists(db, c.dialect, sends, name))) await db.schema.alterTable(sends).addColumn(name, type).execute();
  }

  await db.schema
    .createTable(metaTable('books_real'))
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('place', c.str(64), (col) => col.notNull())
    .addColumn('entry', c.str(64), (col) => col.notNull())
    .addColumn('row_key', c.str(255), (col) => col.notNull())
    .addColumn('set_by', c.id, (col) => col.notNull())
    /** Kept beside the id: who said it stays readable when that person is gone. */
    .addColumn('set_name', c.str(200), (col) => col.notNull())
    .addColumn('set_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_books_real_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_books_real_place', metaTable('books_real'), ['channel_id', 'place']);

  await db.schema
    .createTable(metaTable('books_seen'))
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('place', c.str(64), (col) => col.notNull())
    .addColumn('scope', c.str(10), (col) => col.notNull())
    .addColumn('why', c.str(40), (col) => col.notNull())
    .addColumn('connection_id', c.str(36), (col) => col.notNull())
    .addColumn('table_name', c.str(191), (col) => col.notNull())
    .addColumn('row_key', c.str(255), (col) => col.notNull())
    .addColumn('owner', c.str(OUTSIDE_OWNER_WIDTH))
    .addColumn('label', c.str(255), (col) => col.notNull())
    .addColumn('currency', c.str(3), (col) => col.notNull())
    .addColumn('figures', c.text, (col) => col.notNull())
    .addColumn('parts', c.text)
    .addColumn('seen', c.str(64), (col) => col.notNull())
    .addColumn('nth', c.int, (col) => col.notNull())
    .addColumn('note', c.str(500))
    .addColumn('set_by', c.id, (col) => col.notNull())
    .addColumn('set_name', c.str(200), (col) => col.notNull())
    .addColumn('set_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_books_seen_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_books_seen_place', metaTable('books_seen'), ['channel_id', 'place']);

  await db.schema
    .createTable(metaTable('books_notes'))
    .ifNotExists()
    .addColumn('id', c.str(64), (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('place', c.str(64), (col) => col.notNull())
    .addColumn('day', c.str(10), (col) => col.notNull())
    /** The entry of the app's takings, and the order's key. */
    .addColumn('entry', c.str(64), (col) => col.notNull())
    .addColumn('row_key', c.str(255), (col) => col.notNull())
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_books_notes_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_books_notes_day', metaTable('books_notes'), ['channel_id', 'place', 'day']);

  await db.schema
    .createTable(metaTable('books_files'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('service', c.str(80), (col) => col.notNull())
    .addColumn('name', c.str(255), (col) => col.notNull())
    .addColumn('from_day', c.str(10), (col) => col.notNull())
    .addColumn('to_day', c.str(10), (col) => col.notNull())
    /** The kinds of document in it, with commas; and which file of these days it is: 2 is what came after the first was given away. */
    .addColumn('kinds', c.str(80), (col) => col.notNull())
    .addColumn('part', c.int, (col) => col.notNull())
    /** Base64. */
    .addColumn('bytes', c.text, (col) => col.notNull())
    .addColumn('sha256', c.str(64), (col) => col.notNull())
    .addColumn('line_count', c.int, (col) => col.notNull())
    .addColumn('made_by', c.str(64))
    .addColumn('made_at', c.ts, (col) => col.notNull())
    /** Somebody said that the adviser has it. From then on it stays as it is. */
    .addColumn('handed_by', c.str(64))
    .addColumn('handed_at', c.ts)
    .addForeignKeyConstraint('fk_adminium_books_files_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  /** What its writer says of it as a whole. */
  if (!(await columnExists(db, c.dialect, metaTable('books_files'), 'notes'))) await db.schema.alterTable(metaTable('books_files')).addColumn('notes', c.text).execute();
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_books_files_channel', metaTable('books_files'), ['channel_id', 'made_at']);
}
