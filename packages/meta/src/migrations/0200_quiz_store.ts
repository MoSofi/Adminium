// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0200 — a quiz's key, and each attempt's copy (plan 92, LA4).
 *
 * A quiz is a forms add-on's form of `kind: quiz`; its answer key is kept
 * here, never in the add-on's own tables, so no door, Forms role, export or
 * sample file of the source database carries it. Two tables, on a
 * connection:
 *
 * - `quiz_keys`: one key per form of one add-on (`add_on`, `form_key`: the
 *   form row's primary key), as JSON, with its hash, whether it came with an
 *   app's sample rows (a live exam refuses a sample key until it is edited),
 *   and who wrote it, when.
 * - `quiz_draws`: one copy per attempt, by the app's attempt row (`app`,
 *   `attempt_table`: the table's ref in the app, `attempt_key`), with the
 *   form it was drawn from: the questions as drawn and their key (`copy`),
 *   its hash (the attempt row carries the same), the student's saved
 *   answers, and the points a person gave the questions they grade. A form
 *   with a copy is a form with attempts: its key, its published copy, its
 *   kind and the row itself are then held.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { createIndexUnlessMade } from './probe.js';

export const QUIZ_ADD_ON_WIDTH = 64;
export const QUIZ_FORM_KEY_WIDTH = 64;
export const QUIZ_APP_WIDTH = 64;
export const QUIZ_ATTEMPT_TABLE_WIDTH = 64;
export const QUIZ_ATTEMPT_KEY_WIDTH = 64;
export const QUIZ_HASH_WIDTH = 64;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const keys = metaTable('quiz_keys');
  await db.schema
    .createTable(keys)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('add_on', c.str(QUIZ_ADD_ON_WIDTH), (col) => col.notNull())
    .addColumn('form_key', c.str(QUIZ_FORM_KEY_WIDTH), (col) => col.notNull())
    .addColumn('key', c.text, (col) => col.notNull())
    .addColumn('hash', c.str(QUIZ_HASH_WIDTH), (col) => col.notNull())
    .addColumn('sample', c.bool, (col) => col.notNull())
    .addColumn('updated_by', c.id)
    .addColumn('updated_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_quiz_keys_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_quiz_keys_user', ['updated_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_quiz_keys_form', keys, ['connection_id', 'add_on', 'form_key'], { unique: true });

  const draws = metaTable('quiz_draws');
  await db.schema
    .createTable(draws)
    .ifNotExists()
    .addColumn('id', c.id, (col) => col.primaryKey())
    .addColumn('connection_id', c.id, (col) => col.notNull())
    .addColumn('app', c.str(QUIZ_APP_WIDTH), (col) => col.notNull())
    .addColumn('attempt_table', c.str(QUIZ_ATTEMPT_TABLE_WIDTH), (col) => col.notNull())
    .addColumn('attempt_key', c.str(QUIZ_ATTEMPT_KEY_WIDTH), (col) => col.notNull())
    .addColumn('add_on', c.str(QUIZ_ADD_ON_WIDTH), (col) => col.notNull())
    .addColumn('form_key', c.str(QUIZ_FORM_KEY_WIDTH), (col) => col.notNull())
    .addColumn('copy', c.text, (col) => col.notNull())
    .addColumn('copy_hash', c.str(QUIZ_HASH_WIDTH), (col) => col.notNull())
    .addColumn('answers', c.text)
    .addColumn('saved_at', c.ts)
    .addColumn('graded', c.text)
    .addColumn('created_at', c.ts, (col) => col.notNull())
    .addForeignKeyConstraint('fk_adminium_quiz_draws_connection', ['connection_id'], metaTable('connections'), ['id'], (cb) => cb.onDelete('cascade'))
    .execute();
  await createIndexUnlessMade(db, c.dialect, 'uq_adminium_quiz_draws_attempt', draws, ['connection_id', 'app', 'attempt_table', 'attempt_key'], { unique: true });
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_quiz_draws_form', draws, ['connection_id', 'add_on', 'form_key']);
}
