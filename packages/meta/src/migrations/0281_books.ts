// SPDX-License-Identifier: MIT
/**
 * Wave 0281 — what the owner says about the books.
 *
 *  - `books_matches`: where a line of an app's takings or invoices goes in one
 *    company's books: an account, and for a sale its tax code. A company has
 *    its own accounts, so a match belongs to its channel.
 *  - `books_rules`: the switches. One that has no row is OFF: nothing is
 *    written into anybody's books until a person turned it on.
 *  - `books_answers`: what only the owner knows ("everything here has one tax
 *    rate"), with their name and the moment, and what it was asked about.
 */
import { sql, type Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { OUTSIDE_REMOTE_WIDTH } from './0280_outside_sends.js';
import { createIndexUnlessMade } from './probe.js';

/** The longest name of a line or a switch. */
export const BOOKS_WORD_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const exact = (width: number) => (c.dialect === 'mysql' ? sql.raw(`varchar(${String(width)}) character set utf8mb4 collate utf8mb4_bin`) : c.str(width));

  await db.schema
    .createTable(metaTable('books_matches'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('line', exact(BOOKS_WORD_WIDTH), (col) => col.notNull())
    .addColumn('account', c.str(OUTSIDE_REMOTE_WIDTH), (col) => col.notNull())
    .addColumn('tax_code', c.str(OUTSIDE_REMOTE_WIDTH))
    .addColumn('set_by', c.str(64))
    .addColumn('set_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_books_matches_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_books_matches_line', metaTable('books_matches'), ['channel_id', 'line'], { unique: true });

  await db.schema
    .createTable(metaTable('books_rules'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('rule', exact(BOOKS_WORD_WIDTH), (col) => col.notNull())
    /** `off`, `first` (each waits for a press on Send) or `self`. */
    .addColumn('gear', c.str(8), (col) => col.notNull())
    /** Nothing of this rule before it. */
    .addColumn('since_day', c.str(10), (col) => col.notNull())
    .addColumn('set_by', c.str(64))
    .addColumn('set_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_books_rules_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_books_rules_rule', metaTable('books_rules'), ['channel_id', 'rule'], { unique: true });

  await db.schema
    .createTable(metaTable('books_answers'))
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('channel_id', c.id, (col) => col.notNull())
    .addColumn('question', exact(BOOKS_WORD_WIDTH), (col) => col.notNull())
    /** Null: asked, and nobody has answered. */
    .addColumn('answer', c.str(BOOKS_WORD_WIDTH))
    /** What it was asked about then, such as the tax rates in use. */
    .addColumn('about', c.str(191))
    .addColumn('set_by', c.str(64))
    /** The name as it was: it must still be read when the person has left. */
    .addColumn('set_name', c.str(200))
    .addColumn('set_at', c.ts)
    /** What people were last told that an answer is missing about. */
    .addColumn('told_about', c.str(191))
    .addColumn('told_at', c.ts)
    .addForeignKeyConstraint('fk_adminium_books_answers_channel', ['channel_id'], metaTable('outside_channels'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_books_answers_question', metaTable('books_answers'), ['channel_id', 'question'], { unique: true });
}
