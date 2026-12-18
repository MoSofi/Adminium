// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LINK FILLED BY MATCHING (`column.linkBy`, plan 92 LA38) — a foreign key
 * Adminium fills with the one row of another table whose `on` columns hold
 * what this row's `equals` columns hold: a lesson's progress linked to the
 * learner's enrolment on its course, by the person and the course. A total
 * over the link (lessons done) then adds up only what the learner did on that
 * enrolment, and nobody has to name the enrolment — least of all a learner
 * saving their own place, who could name someone else's.
 *
 * The `on` columns are a unique key of the matched table (the manifest says
 * so), so the pick is one row or none.
 *
 * WHEN it is picked:
 *
 *  - on a create, and on an update that sends an `equals` column, in RESOLVE
 *    after the copies (`decided-columns.ts`): a course copied in from the
 *    lesson is read the same write;
 *  - when a row of the matched table is made later, or its `on` columns move
 *    (an enrolment written after the learner's first lesson): the rows that
 *    name none, and those that named it, are picked again by a job, each
 *    through the write service, so the totals over the link settle as for
 *    any write (`link-fill/watch.ts`).
 *
 * Nobody else writes the link: a writer's value for it is dropped (an import
 * and an undo keep theirs, as history; the fill job carries Adminium's own
 * pick), and no public entry may list it.
 */
import type { Relation } from '@adminium/engine';
import type { Kysely } from 'kysely';

import type { EffectiveTable } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { Row } from './mask.js';

type Db = Kysely<SourceDatabase>;

/** A `column.linkBy` rule, compiled against the model. */
export interface ColumnLinkBy {
  /** This table's foreign key the match fills. */
  column: string;
  /** The matched table's id, and the key the link points at. */
  table: string;
  key: string;
  /** Pairs of a matched-table column and this row's column that hold the same. */
  on: readonly { column: string; equals: string }[];
}

/**
 * A table's matched links, compiled: each through a relation the snapshot
 * still has to the matched table (one it lost fills nothing).
 */
export function linkBysOf(table: Pick<EffectiveTable, 'id' | 'columns'>, model: { relations?: readonly Relation[] } | undefined): ColumnLinkBy[] {
  const ruled = table.columns.filter((column) => column.linkBy !== undefined);
  if (ruled.length === 0 || model?.relations === undefined) return [];
  const out: ColumnLinkBy[] = [];
  for (const column of ruled) {
    const rule = column.linkBy!;
    const relation = model.relations.find(
      (r) => r.through === null && r.from.tableId === table.id && r.from.columns.length === 1 && r.from.columns[0] === column.name && r.to.columns.length === 1,
    );
    if (relation === undefined || relation.to.tableId !== rule.table || rule.on.length === 0) continue;
    out.push({ column: column.name, table: rule.table, key: relation.to.columns[0] as string, on: rule.on.map((pair) => ({ ...pair })) });
  }
  return out;
}

/** Whether a write's values can move the match: a create always; an update that sends an `equals` column. */
export function linkByMoved(rule: Pick<ColumnLinkBy, 'on'>, action: 'create' | 'update', values: Readonly<Row>): boolean {
  return action === 'create' || rule.on.some((pair) => Object.prototype.hasOwnProperty.call(values, pair.equals));
}

/**
 * The row `row` matches, by its key, or null: a row with an empty `equals`
 * column matches nothing. `row` is the row as it will stand (the stored row
 * with the write's values over it), read on the write's own handle.
 */
export async function pickLink(db: Db, rule: Pick<ColumnLinkBy, 'table' | 'key' | 'on'>, row: Readonly<Row>): Promise<unknown> {
  let query = db.selectFrom(rule.table as never).select((eb) => eb.ref(rule.key as never).as('key'));
  for (const pair of rule.on) {
    const value = row[pair.equals];
    if (value === null || value === undefined) return null;
    query = query.where((eb) => eb(db.dynamic.ref(pair.column), '=', value as never));
  }
  // Unique by the manifest; a database whose index was dropped answers none rather than one of two.
  const found = (await query.limit(2).execute()) as { key?: unknown }[];
  return found.length === 1 ? (found[0]!.key ?? null) : null;
}

/** The links Adminium matches on this table: a writer's value for one is dropped, unless the write brings history or is the fill's own. */
export function withoutMatched(links: readonly Pick<ColumnLinkBy, 'column'>[], values: Row): Row {
  if (!links.some((link) => Object.prototype.hasOwnProperty.call(values, link.column))) return values;
  const out = { ...values };
  for (const link of links) delete out[link.column];
  return out;
}
