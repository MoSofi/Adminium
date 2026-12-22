// SPDX-License-Identifier: MIT
/** WHERE PLACES ARE BOOKED: a table's booking rule (`table.book`) with its tables found, and what its states say of a booking. */
import type { Dialect } from '@adminium/engine';
import { bookLimit, type Book } from '@adminium/manifest';

import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';

/** Where a table is booked: its rule, and its tables as they are in this database. */
export interface BookAt {
  connectionId: string;
  view: SnapshotView;
  dialect: Dialect;
  zone: string;
  table: ResolvedTable;
  rule: Book;
  /** The tables the bookings' own links name, each with its key column. */
  sessions: { table: ResolvedTable; key: string };
  people: { table: ResolvedTable; key: string };
  members: { table: ResolvedTable; key: string } | null;
  /** The bookings' key column. */
  key: string;
  /** How many places a class has, and the states that take one. */
  limit: { size: string; takes: ReadonlySet<string> };
}

/** The table a one-column link names, with the column it points at. */
export function linked(view: SnapshotView, from: ResolvedTable, column: string): { table: ResolvedTable; key: string } | null {
  const relation = view.model?.relations?.find((r) => r.through === null && r.from.tableId === from.id && r.from.columns.length === 1 && r.from.columns[0] === column && r.to.columns.length === 1);
  if (relation === undefined) return null;
  const table = view.linkTable(relation.to.tableId);
  return table === null ? null : { table, key: relation.to.columns[0]! };
}

/** A table's booking rule with its tables found; null when it has none, or a table it needs is gone from the schema. */
export function bookAt(input: { connectionId: string; view: SnapshotView; dialect: Dialect; zone: string; table: ResolvedTable }): BookAt | null {
  const rule = input.table.table.book;
  if (rule === undefined || input.table.primaryKey.length !== 1) return null;
  const sessions = linked(input.view, input.table, rule.session.column);
  const people = linked(input.view, input.table, rule.person.column);
  const limit = bookLimit(input.table.table.capacityRules as unknown, rule.session.column);
  if (sessions === null || people === null || limit === null) return null;
  return {
    ...input,
    rule,
    sessions,
    people,
    members: rule.membership === undefined ? null : linked(input.view, input.table, rule.membership.column),
    key: input.table.primaryKey[0]!,
    limit: { size: limit.size, takes: new Set(limit.takes) },
  };
}

export const standsNow = (at: BookAt, row: Row): boolean => !at.rule.returned.in.some((value) => String(value) === String(row[at.rule.returned.column]));
export const takesPlace = (at: BookAt, row: Row): boolean => at.limit.takes.has(String(row[at.rule.state.column]));
