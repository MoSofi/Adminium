// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0168 — the proof of what visitors were asked (plan 89 N8, PL-4): the
 * wording ledger of the visitor banner's groups.
 *
 * A visitor's answer lives in their own browser (the signed `adm_choice`
 * cookie, `apps/server/src/views/choice.ts`) and carries the version of the
 * group's words it answered. What this server keeps is what each version
 * was, when it was shown, and how many said yes and no on each day: enough
 * to show which words a cookie's answer was given to, without a row per
 * person.
 *
 *  - `adminium_view_ledger`: one row per group (`measure`, `remember`,
 *    `link`) and wording version: from when it was shown (`from_at`, epoch
 *    ms), until when (`to_at`, null while it is the group's current one), and
 *    the setting's part it covered then (`snapshot`, JSON as text: the
 *    group's measures, their asking and keeping, the places and regions that
 *    differ). Written when a version is first shown; a group's older version
 *    is closed then.
 *  - `adminium_view_ledger_days`: per group, version and day (`YYYY-MM-DD`,
 *    UTC), the answers counted: `yes_count`, `no_count`, added to, never
 *    replaced.
 *
 * Every key column is NOT NULL. The group column is `choice_group` (`group`
 * is a word every engine keeps for itself).
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { VIEW_DAY_WIDTH } from './0096_view_days.js';

/** The longest group: `remember`, with room. */
export const LEDGER_GROUP_WIDTH = 16;
/** The longest wording version: `g-` and 24 hex digits, with room. */
export const LEDGER_VERSION_WIDTH = 32;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  await db.schema
    .createTable(metaTable('view_ledger'))
    .ifNotExists()
    .addColumn('choice_group', c.str(LEDGER_GROUP_WIDTH), (col) => col.notNull())
    .addColumn('version', c.str(LEDGER_VERSION_WIDTH), (col) => col.notNull())
    .addColumn('from_at', c.bigint, (col) => col.notNull())
    .addColumn('to_at', c.bigint)
    .addColumn('snapshot', c.text, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_ledger', ['choice_group', 'version'])
    .execute();
  await db.schema
    .createTable(metaTable('view_ledger_days'))
    .ifNotExists()
    .addColumn('choice_group', c.str(LEDGER_GROUP_WIDTH), (col) => col.notNull())
    .addColumn('version', c.str(LEDGER_VERSION_WIDTH), (col) => col.notNull())
    .addColumn('day', c.str(VIEW_DAY_WIDTH), (col) => col.notNull())
    .addColumn('yes_count', c.bigint, (col) => col.notNull())
    .addColumn('no_count', c.bigint, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_ledger_days', ['choice_group', 'version', 'day'])
    .execute();
}
