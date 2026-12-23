// SPDX-License-Identifier: MIT
/**
 * Wave 0245 — a point to check, marked as checked.
 *
 * An app or an add-on says which of its choices the law of a country may see
 * differently (its manifest's `points`). `adminium_point_marks` holds what
 * the business did about them: per install, point and rev, who looked at it
 * (a name as it was typed: a lawyer's, a tax adviser's, the owner's own), on
 * which day, with a note, and who said so here.
 *
 * One row per rev, not one per point: an update that raises a point's rev
 * opens it again, the row before says who checked the wording before it, and
 * an install put back to the earlier version finds its mark again.
 *
 * The rows go with the install (ON DELETE CASCADE): they are about its texts,
 * and they name people. An update that drops the point keeps them.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';

/** A point's key, as its manifest names it. */
export const POINT_KEY_WIDTH = 64;
/** Who looked at it, as typed. */
export const POINT_CHECKED_BY_WIDTH = 200;
/** A day, `YYYY-MM-DD`. */
export const POINT_DAY_WIDTH = 10;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('point_marks'))
    .ifNotExists()
    .addColumn('manifest_id', c.id, (col) => col.notNull())
    .addColumn('point', c.str(POINT_KEY_WIDTH), (col) => col.notNull())
    .addColumn('rev', c.int, (col) => col.notNull())
    .addColumn('checked_by', c.str(POINT_CHECKED_BY_WIDTH), (col) => col.notNull())
    .addColumn('checked_on', c.str(POINT_DAY_WIDTH), (col) => col.notNull())
    .addColumn('note', c.text)
    .addColumn('marked_at', c.ts, (col) => col.notNull())
    .addColumn('marked_by', c.id)
    .addPrimaryKeyConstraint('pk_adminium_point_marks', ['manifest_id', 'point', 'rev'])
    .addForeignKeyConstraint('fk_adminium_point_marks_manifest', ['manifest_id'], metaTable('manifests'), ['id'], (cb) => cb.onDelete('cascade'))
    .addForeignKeyConstraint('fk_adminium_point_marks_by', ['marked_by'], metaTable('users'), ['id'], (cb) => cb.onDelete('set null'))
    .execute();
}
