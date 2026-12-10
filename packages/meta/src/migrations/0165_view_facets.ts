// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Wave 0165 — what strangers' counted views were, per door and day, by one
 * dimension at a time (plan 89 N6, V3): where they came from (`source`) and
 * the campaign their link named (`utm_source`, `utm_medium`, `utm_campaign`).
 *
 * One row per install, kind, door, day, dimension and value:
 *
 *  - `install_id`, `kind`: as `adminium_view_days` has them (0096);
 *  - `door`: the public place the views were counted at (`pages`, `forms`,
 *    `site:<app>`, `app:<app>`): breakdowns are per door and day, never per
 *    thing, so a busy site writes a few rows a day, not one per page;
 *  - `day`: `YYYY-MM-DD` in the business's own time zone, as text;
 *  - `dim`: the dimension; `value`: its value, normalised and capped where it
 *    is free text (a site's host, a campaign's words), the rest folded into
 *    `(other)`. Every view measured writes one value per dimension (`(direct)`,
 *    `(none)` included), so a dimension's rows sum to the views it was
 *    measured for;
 *  - `views`: the count, added to, never replaced.
 *
 * Every key column is NOT NULL (`''` for none: a NULL in a key never collides
 * on SQLite). The key is 457 characters, 1,828 bytes under utf8mb4: inside
 * InnoDB's 3,072. Written in chunks of 200 rows, each one statement with the
 * dialect's own upsert. Swept by day, one dimension's months at a time,
 * through the `(dim, day)` index.
 *
 * Each step asks first, so a run stopped part way on MySQL (which keeps every
 * statement before the stop) is finished by the next.
 */
import type { Kysely } from 'kysely';

import type { ColumnHelpers } from '../columns.js';
import { metaTable } from '../prefix.js';
import { VIEW_DAY_WIDTH, VIEW_INSTALL_WIDTH, VIEW_KIND_WIDTH } from './0096_view_days.js';
import { createIndexUnlessMade } from './probe.js';

/** The longest door: `site:` or `app:` and an app key of up to 80 characters, with room. */
export const FACET_DOOR_WIDTH = 96;
/** The longest dimension's name: `utm_campaign`, with room. */
export const FACET_DIM_WIDTH = 16;
/** The longest value: a host name is at most 253 characters. */
export const FACET_VALUE_WIDTH = 255;

export async function up(db: Kysely<unknown>, c: ColumnHelpers): Promise<void> {
  const facets = metaTable('view_facets');
  await db.schema
    .createTable(facets)
    .ifNotExists()
    .addColumn('install_id', c.str(VIEW_INSTALL_WIDTH), (col) => col.notNull())
    .addColumn('kind', c.str(VIEW_KIND_WIDTH), (col) => col.notNull())
    .addColumn('door', c.str(FACET_DOOR_WIDTH), (col) => col.notNull())
    .addColumn('day', c.str(VIEW_DAY_WIDTH), (col) => col.notNull())
    .addColumn('dim', c.str(FACET_DIM_WIDTH), (col) => col.notNull())
    .addColumn('value', c.str(FACET_VALUE_WIDTH), (col) => col.notNull())
    .addColumn('views', c.bigint, (col) => col.notNull())
    .addPrimaryKeyConstraint('pk_adminium_view_facets', ['install_id', 'kind', 'door', 'day', 'dim', 'value'])
    .execute();
  // The sweep: one dimension's days before its cutoff.
  await createIndexUnlessMade(db, c.dialect, 'ix_adminium_view_facets_dim_day', facets, ['dim', 'day']);
}
