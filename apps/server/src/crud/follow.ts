// SPDX-License-Identifier: MIT
/**
 * FOLLOW — copies that keep in step with the row they copy from
 * (`copy {mode: 'always', follow: true}`): when a stay's nights or guests
 * change, each of its extras takes the new value, works its formulas out
 * again (breakfast = each × guests × nights), and its totals are settled
 * into the stay — in the same write, so the stay's total, tax and balance
 * are right when the change commits, or nothing is.
 *
 * It runs after the changed row's own statement, holding that row (every
 * writer takes a stay before its extras: the same order as a write to an
 * extra, which holds its stay first). The child rows are held too, read,
 * and each changed one written directly, like a settle's statements: the
 * columns it writes are Adminium's own (a copy and the formulas over it), so
 * the states guard and the seals do not judge them.
 *
 * One level only, and never a loop: the manifest refuses a copy that follows
 * a copy, and a parent column worked out from the child's own totals; the
 * settle after it writes totals, formulas and balances, which are never a
 * followed column. More than {@link FOLLOW_MAX} child rows refuse the whole
 * write (409 `FOLLOW_TOO_MANY`) rather than leave some behind.
 */
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';

import { ConflictError } from '../errors.js';
import type { SourceDatabase } from '../connections/manager.js';
import { tableRulesFor, type FollowOut, type RollupInto, type TableRules } from './column-rules.js';
import { followedMomentColumns, followedMoments, followedStamps } from './decide.js';
import { evaluateAll, touchedFormulas } from './formulas.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';
import { momentSettings } from './moments.js';
import { sameValue } from './write-values.js';

type Db = Kysely<SourceDatabase>;

/** The most child rows one change moves: a show's tickets, a stay's extras, a list's lines. */
export const FOLLOW_MAX = 50_000;

/** How many child rows are read, worked out and written at a time, within the one write. */
export const FOLLOW_CHUNK = 500;

/** Whether a change of these values can move a column a copy follows. */
export function followsFrom(rules: TableRules | null, values: Row): boolean {
  return (rules?.followReads ?? []).some((column) => Object.prototype.hasOwnProperty.call(values, column));
}

/** One child table a change moved: its rules, and each row written, before and after. */
export interface Followed {
  table: ResolvedTable;
  rules: TableRules | null;
  rows: { record: Row; before: Row }[];
}

/** The follows of `rules`, by child table. */
function byChild(rules: TableRules): Map<string, FollowOut[]> {
  const out = new Map<string, FollowOut[]>();
  for (const follow of rules.follows ?? []) out.set(follow.child, [...(out.get(follow.child) ?? []), follow]);
  return out;
}

/**
 * The columns a change of this table's rows may write in the child rows
 * that follow them, per child table: each followed copy, and the formulas
 * that read one. What the connection's role must be granted before the
 * write's first statement.
 */
export function followColumns(view: SnapshotView, rules: TableRules | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (rules === null) return out;
  for (const [child, follows] of byChild(rules)) {
    const childRules = rulesOf(view, child);
    const copied = follows.map((follow) => follow.column);
    // And the dates worked out again from a copied one (`stamp.follows`).
    const stamped = (childRules?.stamps ?? []).filter((stamp) => stamp.follows !== undefined && typeof stamp.set === 'object' && 'addDays' in stamp.set && copied.includes(stamp.set.addDays.date)).map((stamp) => stamp.column);
    // And the moments counted from one (the evening before the doors).
    stamped.push(...followedMomentColumns(childRules, copied));
    const formulas = touchedFormulas(childRules?.formulas ?? [], [...copied, ...stamped]).map((formula) => formula.column);
    out.set(child, [...new Set([...copied, ...stamped, ...formulas])]);
  }
  return out;
}

/**
 * The totals the rows that follow this table's rows add up into it (a stay's
 * extras into its extras total): what a follow settles, whose columns the
 * role must be granted, and whose balance a follow may take below zero.
 */
export function followedRollups(view: SnapshotView, rules: TableRules | null): RollupInto[] {
  if (rules === null) return [];
  const out: RollupInto[] = [];
  for (const [child, follows] of byChild(rules)) {
    for (const rollup of rulesOf(view, child)?.rollupsInto ?? []) {
      if (follows.some((follow) => follow.via === rollup.via) && !out.includes(rollup)) out.push(rollup);
    }
  }
  return out;
}

/** The follows of `rules` a change from `before` to `after` moves: a followed column that differs. */
export function movedFollows(rules: TableRules | null, after: Row, before: Row | null): FollowOut[] {
  return (rules?.follows ?? []).filter(
    (follow) => Object.prototype.hasOwnProperty.call(after, follow.from) && (before === null || !sameValue(before[follow.from], after[follow.from])),
  );
}

/** The refusal of a change more rows follow than one change moves. */
function tooMany(table: ResolvedTable, count: number): ConflictError {
  return new ConflictError(`More ${table.name} rows follow this row than one change moves; change them in smaller steps.`, 'FOLLOW_TOO_MANY', {
    table: table.id,
    count,
  });
}

/**
 * Refuse, before anything is written, a change of `row` more than
 * {@link FOLLOW_MAX} child rows follow (a multi-row write, whose follow runs
 * once its rows are written): counted without holding them.
 */
export async function refuseTooManyFollowers(db: Db, view: SnapshotView, moved: readonly FollowOut[], row: Row): Promise<void> {
  const seen = new Set<string>();
  for (const follow of moved) {
    const key = row[follow.key];
    if (key === null || key === undefined || seen.has(`${follow.child}\u0000${follow.via}`)) continue;
    seen.add(`${follow.child}\u0000${follow.via}`);
    const table = view.table(follow.child);
    const counted = (await db
      .selectFrom(table.id)
      .select((eb) => eb.fn.countAll().as('n'))
      .where((eb) => eb(db.dynamic.ref(follow.via), '=', key))
      .executeTakeFirst()) as { n?: unknown } | undefined;
    const count = Number(counted?.n ?? 0);
    if (count > FOLLOW_MAX) throw tooMany(table, count);
  }
}

function rulesOf(view: SnapshotView, tableId: string): TableRules | null {
  try {
    return tableRulesFor({ view, table: view.table(tableId) });
  } catch {
    return null;
  }
}

/** Child rows by their keys, as they are now, while they are still linked to the row they follow. */
async function rowsOf(db: Db, table: ResolvedTable, keys: Row[], link: { column: string; key: unknown }, hold: boolean): Promise<Row[]> {
  const [only, ...more] = table.primaryKey;
  let query = db
    .selectFrom(table.id)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(link.column), '=', link.key as never))
    .where((eb) =>
      more.length === 0
        ? eb(db.dynamic.ref(only!), 'in', keys.map((key) => key[only!]) as never)
        : eb.or(keys.map((key) => eb.and(table.primaryKey.map((column) => eb(db.dynamic.ref(column), '=', key[column] as never))))),
    );
  for (const column of table.primaryKey) query = query.orderBy(column as never);
  // MySQL reads what it read first unless the read holds: the row as it is now is wanted.
  if (hold) query = query.forUpdate();
  return (await query.execute()) as Row[];
}

/**
 * The child rows that follow a changed row, brought into step with it: held,
 * read, and each one whose followed columns (or the formulas over them) move
 * written by its key. `before` and `after` are the changed row as it was and
 * as it now is, read holding it. Returns what was written, per child table,
 * for the caller to settle into the row's totals. Nothing is written when no
 * followed column changed.
 */
export async function followChanged(input: {
  db: Db;
  dialect: Dialect;
  view: SnapshotView;
  rules: TableRules | null;
  before: Row;
  after: Row;
  /** The connection's currency, for a formula at a currency's places. */
  currency: () => Promise<string | null>;
  /** The venue's time zone, for a child table's moments counted from a copied column. Absent, they stay as they are. */
  zone?: (rules: TableRules | null) => Promise<string | undefined>;
  /** False for a quote: it reads the rows as they are, and holds none. */
  hold?: boolean;
  /** The most rows it moves before it refuses; a write whose rows were counted before they were written moves them all. */
  max?: number;
  /** Writes the same changed columns to child rows by their keys (the write service's own statement): at most {@link FOLLOW_CHUNK} of them. */
  write: (table: ResolvedTable, pks: Row[], set: Row) => Promise<void>;
}): Promise<Followed[]> {
  const { db, dialect, view, rules, before, after } = input;
  if (rules?.follows === undefined) return [];
  const out: Followed[] = [];
  // In table order: two writers moving two parents with the same child tables take them alike.
  const children = [...byChild(rules)].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [child, follows] of children) {
    const moved = follows.filter((follow) => !sameValue(before[follow.from], after[follow.from]));
    if (moved.length === 0) continue;
    const key = after[moved[0]!.key];
    if (key === null || key === undefined) continue;
    const table = view.table(child);
    const childRules = rulesOf(view, child);
    const via = moved[0]!.via;
    const hold = dialect !== 'sqlite' && input.hold !== false;
    // Every key first, so that all of them are held at once and in one order; then the rows themselves, some at a time.
    let query = db
      .selectFrom(table.id)
      .select(table.primaryKey as never)
      .where((eb) => eb(db.dynamic.ref(via), '=', key));
    for (const column of table.primaryKey) query = query.orderBy(column as never);
    const max = input.max ?? FOLLOW_MAX;
    if (Number.isFinite(max)) query = query.limit(max + 1);
    // Held as every row a write changes is (FOR NO KEY UPDATE on Postgres); SQLite has one writer.
    if (hold) query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
    const keys = (await query.execute()) as Row[];
    if (keys.length > max) {
      const counted = (await db
        .selectFrom(table.id)
        .select((eb) => eb.fn.countAll().as('n'))
        .where((eb) => eb(db.dynamic.ref(via), '=', key))
        .executeTakeFirst()) as { n?: unknown } | undefined;
      throw tooMany(table, Number(counted?.n ?? keys.length));
    }
    const written: Followed['rows'] = [];
    // A save keeps of each row only the links its totals are found by; a quote shows the rows, and keeps them whole.
    const links = (childRules?.rollupsInto ?? []).map((rollup) => rollup.via);
    const kept = (row: Row): Row => (input.hold === false ? row : Object.fromEntries(links.map((column) => [column, row[column]])));
    let currency: string | null | undefined;
    const timed = input.zone === undefined || followedMomentColumns(childRules, follows.map((follow) => follow.column)).length === 0 ? null : { db, zone: (await input.zone(childRules)) ?? 'UTC', settings: momentSettings(db) };
    for (let at = 0; at < keys.length; at += FOLLOW_CHUNK) {
      const rows = await rowsOf(db, table, keys.slice(at, at + FOLLOW_CHUNK), { column: via, key }, hold && dialect === 'mysql');
      // Rows that take the same values take them in one statement: one show's door time is the same on each of its tickets.
      const alike = new Map<string, { set: Row; pks: Row[] }>();
      for (const row of rows) {
        const next: Row = {};
        for (const follow of follows) {
          if (!sameValue(row[follow.column], after[follow.from])) next[follow.column] = after[follow.from] ?? null;
        }
        if (Object.keys(next).length === 0) continue;
        // A date counted from a copied one, worked out again when the stamp says so (`stamp.follows`); none without the word.
        Object.assign(next, followedStamps(childRules, table, row, { ...row, ...next }, Object.keys(next)));
        if (timed !== null) Object.assign(next, await followedMoments(childRules, table, row, next, timed));
        const formulas = touchedFormulas(childRules?.formulas ?? [], Object.keys(next));
        if (formulas.length > 0) {
          if (currency === undefined) currency = formulas.some((formula) => formula.scale === 'currency') ? await input.currency() : null;
          Object.assign(next, evaluateAll(formulas, { ...row, ...next }, childRules?.currencyColumn, currency));
        }
        const spelled = JSON.stringify(next, (_name, value: unknown) => (typeof value === 'bigint' ? `${String(value)}n` : value));
        const group = alike.get(spelled) ?? { set: next, pks: [] };
        group.pks.push(Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])));
        alike.set(spelled, group);
        written.push({ record: kept({ ...row, ...next }), before: kept(row) });
      }
      for (const { set, pks } of alike.values()) await input.write(table, pks, set);
    }
    if (written.length > 0) out.push({ table, rules: childRules, rows: written });
  }
  return out;
}

/**
 * A row that copies a column its parent row keeps in step (`copy.follow`),
 * read again from the parent as it is now, held for share, inside the
 * write: the copy was first read before anything was held, and a change of
 * the parent that committed in between (a stay's new departure) followed
 * every extra but this one, which was not written yet. Holding the parent
 * first also makes such a change wait for this row, and then follow it too.
 * Returns the values with each followed copy (and the formulas that read
 * one) brought up to the parent, or the same object when nothing moved.
 */
export async function followNow(input: {
  db: Db;
  dialect: Dialect;
  rules: TableRules | null;
  values: Row;
  /** The columns this write sets on a change; a create sets them all. */
  written?: readonly string[] | undefined;
  currency: () => Promise<string | null>;
  /**
   * The table written and its row as stored (null for a create): a date counted from a copy read again here is
   * worked out again too when its stamp says so (`stamp.follows`). Absent, only the copies and formulas move.
   */
  stamps?: { table: ResolvedTable; stored: Row | null; zone: () => Promise<string | undefined> } | undefined;
}): Promise<Row> {
  const { db, dialect, rules, values } = input;
  const copies = (rules?.copies ?? []).filter(
    (copy) => copy.follow === true && values[copy.via] !== null && values[copy.via] !== undefined && (input.written === undefined || input.written.includes(copy.via)),
  );
  if (copies.length === 0) return values;
  const next: Row = {};
  const byParent = new Map<string, typeof copies>();
  for (const copy of copies) {
    const key = `${copy.toTable}\u0000${copy.toColumn}\u0000${copy.via}`;
    byParent.set(key, [...(byParent.get(key) ?? []), copy]);
  }
  for (const group of byParent.values()) {
    const { toTable, toColumn, via } = group[0]!;
    let query = db
      .selectFrom(toTable)
      .select([...new Set(group.map((copy) => copy.from))] as never)
      .where((eb) => eb(db.dynamic.ref(toColumn), '=', values[via]));
    if (dialect !== 'sqlite') query = query.forShare();
    const parent = (await query.executeTakeFirst()) as Row | undefined;
    if (parent === undefined) continue;
    for (const copy of group) if (!sameValue(values[copy.column], parent[copy.from])) next[copy.column] = parent[copy.from] ?? null;
  }
  if (Object.keys(next).length === 0) return values;
  if (input.stamps !== undefined) {
    const { table, stored, zone } = input.stamps;
    Object.assign(next, followedStamps(rules, table, stored ?? {}, { ...values, ...next }, Object.keys(next)));
    if (followedMomentColumns(rules, Object.keys(next)).length > 0) Object.assign(next, await followedMoments(rules, table, values, next, { db, zone: (await zone()) ?? 'UTC', settings: momentSettings(db) }));
  }
  const formulas = touchedFormulas(rules?.formulas ?? [], Object.keys(next));
  if (formulas.length > 0) {
    const currency = formulas.some((formula) => formula.scale === 'currency') ? await input.currency() : null;
    Object.assign(next, evaluateAll(formulas, { ...values, ...next }, rules?.currencyColumn, currency));
  }
  return { ...values, ...next };
}
