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
 * a copy, and a parent column worked out from the child's own totals. A copy
 * of one of the row's OTHER totals (an enrolment's count of its course's
 * lessons) is brought along where that total is added up
 * ({@link followTotals}), and what it writes is added up nowhere. More than {@link FOLLOW_MAX} child rows refuse the whole
 * write (409 `FOLLOW_TOO_MANY`) rather than leave some behind.
 */
import type { Kysely } from 'kysely';
import type { Dialect } from '@adminium/engine';

import { ConflictError } from '../errors.js';
import type { SourceDatabase } from '../connections/manager.js';
import { mayRaiseRevision, raisedRevision } from './booking-revision.js';
import { tableRulesFor, type FollowOut, type RollupInto, type TableRules, type TotalFollows } from './column-rules.js';
import { followedMomentColumns, followedMoments, followedStamps } from './decide.js';
import { evaluateAll, touchedFormulas } from './formulas.js';
import type { ResolvedTable, SnapshotView } from './identifiers.js';
import type { Row } from './mask.js';
import { momentSettings } from './moments.js';
import { bindValue, sameValue } from './write-values.js';
import { refusedOn } from './refusal-table.js';

type Db = Kysely<SourceDatabase>;

/** The most child rows one change moves: a show's tickets, a stay's extras, a list's lines. */
export const FOLLOW_MAX = 50_000;

/**
 * …of which so many take values no other of them takes (an amount worked out
 * from each row's own number): each is a statement of its own, and the rows
 * stay held until the last is written. Everybody else who writes them waits
 * ten seconds and is then refused, so all of it has to be done well before.
 */
export const FOLLOW_EACH_MAX = 10_000;

/**
 * The most child rows that follow the rows of one multi-row write together: it is one save too. Past it the write is
 * refused before anything is written, since rows saved first and followers after could be left apart by a stop.
 */
export const FOLLOW_BATCH_MAX = FOLLOW_MAX;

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
  /** The dates and times worked out again from a followed copy: by key, as they stood. */
  times: { pk: Row; before: Row }[];
}

/** The follows of `rules`, by child table. */
function byChild(rules: Pick<TableRules, 'follows'>): Map<string, FollowOut[]> {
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
export function followColumns(view: SnapshotView, rules: Pick<TableRules, 'follows'> | null): Map<string, string[]> {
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

/** The refusal of a change more rows follow than one change moves. About the followers: how many there are is told to whoever reads them. */
function tooMany(table: ResolvedTable, count: number): ConflictError {
  return refusedOn(
    new ConflictError(`More ${table.name} rows follow this row than one change moves; change them in smaller steps.`, 'FOLLOW_TOO_MANY', { table: table.id, count }),
    table.id,
  );
}

const spelled = (count: number): string => count.toLocaleString('en-US');

/** …and of a change too many of whose followers take a value of their own: seen part of the way, and all of it taken back. */
function tooManyOwn(table: ResolvedTable, batch: boolean): ConflictError {
  return refusedOn(
    new ConflictError(
      `More than ${spelled(FOLLOW_EACH_MAX)} ${table.name} rows would each take a value of their own in this one save, so nothing was changed. ${batch ? 'Change fewer rows at once.' : 'Change them in smaller steps.'}`,
      'FOLLOW_TOO_MANY',
      { table: table.id, max: FOLLOW_EACH_MAX },
    ),
    table.id,
  );
}

/** Refuse, before anything is written, a multi-row write more than `max` child rows follow together. */
export async function refuseTooManyTogether(db: Db, view: SnapshotView, rules: TableRules | null, table: ResolvedTable, rows: BatchRows, max: number): Promise<void> {
  const followers = await countFollowers(db, view, rules, table, rows);
  const count = followers.reduce((sum, one) => sum + one.count, 0);
  if (count <= max) return;
  const most = followers.reduce((a, b) => (b.count > a.count ? b : a));
  throw refusedOn(
    new ConflictError(
      `${spelled(count)} rows${followers.length === 1 ? ` of ${most.table.name}` : ''} follow the ${spelled(rows.length)} rows changed here, and one save moves ${spelled(max)} at most, so nothing was changed. Change fewer rows at once.`,
      'FOLLOW_TOO_MANY',
      { table: most.table.id, count, max },
    ),
    most.table.id,
  );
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

type BatchRows = readonly { pk?: Row | undefined; values?: Row | undefined }[];

/** How many child rows follow all the changed rows of one write, at most, per child table: counted without holding them. */
async function countFollowers(db: Db, view: SnapshotView, rules: TableRules | null, table: ResolvedTable, rows: BatchRows): Promise<{ table: ResolvedTable; count: number }[]> {
  const seen = new Set<string>();
  const out: { table: ResolvedTable; count: number }[] = [];
  for (const follow of rules?.follows ?? []) {
    const id = `${follow.child}\u0000${follow.via}`;
    const moved = rows.filter((row) => row.pk !== undefined && row.values !== undefined && Object.prototype.hasOwnProperty.call(row.values, follow.from));
    if (moved.length === 0 || seen.has(id)) continue;
    seen.add(id);
    const [only, ...more] = table.primaryKey;
    if (only === undefined || more.length > 0) continue;
    const keys = moved.map((row) => row.pk![only]);
    const child = view.table(follow.child);
    const counted = (await db
      .selectFrom(child.id)
      .select((eb) => eb.fn.countAll().as('n'))
      .where((eb) =>
        eb(
          db.dynamic.ref(follow.via),
          'in',
          follow.key === only ? (keys as never) : (eb.selectFrom(table.id).select(follow.key as never).where(only as never, 'in', keys as never) as never),
        ),
      )
      .executeTakeFirst()) as { n?: unknown } | undefined;
    out.push({ table: child, count: Number(counted?.n ?? 0) });
  }
  return out;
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
  rules: Pick<TableRules, 'follows'> | null;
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
  /** The statements a multi-row write has made for its followers so far, over all its rows; absent, this change's own are counted. */
  statements?: { made: number } | undefined;
  /** Writes the same changed columns to child rows by their keys (the write service's own statement): at most {@link FOLLOW_CHUNK} of them. */
  write: (table: ResolvedTable, pks: Row[], set: Row) => Promise<void>;
  /** Told of the rows just written, whole, as they were and as they are: at most {@link FOLLOW_CHUNK} at a time. */
  wrote?: ((table: ResolvedTable, rows: readonly { record: Row; before: Row }[]) => Promise<void>) | undefined;
}): Promise<Followed[]> {
  const { db, dialect, view, rules, before, after } = input;
  if (rules?.follows === undefined) return [];
  const out: Followed[] = [];
  const statements = input.statements ?? { made: 0 };
  const counted = input.statements !== undefined || input.max === undefined;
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
      const all = (await db
        .selectFrom(table.id)
        .select((eb) => eb.fn.countAll().as('n'))
        .where((eb) => eb(db.dynamic.ref(via), '=', key))
        .executeTakeFirst()) as { n?: unknown } | undefined;
      throw tooMany(table, Number(all?.n ?? keys.length));
    }
    const written: Followed['rows'] = [];
    const times: Followed['times'] = [];
    // A save keeps of each row only the links its totals are found by; a quote shows the rows, and keeps them whole.
    const links = (childRules?.rollupsInto ?? []).map((rollup) => rollup.via);
    const kept = (row: Row): Row => (input.hold === false ? row : Object.fromEntries(links.map((column) => [column, row[column]])));
    let currency: string | null | undefined;
    let asked: Promise<string | undefined> | undefined;
    const zoneOnce = () => (asked ??= input.zone?.(childRules) ?? Promise.resolve(undefined));
    const timed = input.zone === undefined || followedMomentColumns(childRules, follows.map((follow) => follow.column)).length === 0 ? null : { db, zone: (await input.zone(childRules)) ?? 'UTC', settings: momentSettings(db) };
    for (let at = 0; at < keys.length; at += FOLLOW_CHUNK) {
      const rows = await rowsOf(db, table, keys.slice(at, at + FOLLOW_CHUNK), { column: via, key }, hold && dialect === 'mysql');
      // Rows that take the same values take them in one statement: one show's door time is the same on each of its tickets.
      const alike = new Map<string, { set: Row; pks: Row[] }>();
      const whole: { record: Row; before: Row }[] = [];
      for (const row of rows) {
        const next: Row = {};
        for (const follow of follows) {
          if (!sameValue(row[follow.column], after[follow.from])) next[follow.column] = after[follow.from] ?? null;
        }
        if (Object.keys(next).length === 0) continue;
        // A date counted from a copied one, worked out again when the stamp says so (`stamp.follows`); none without the word.
        Object.assign(next, await followedStamps(childRules, table, row, { ...row, ...next }, Object.keys(next), zoneOnce));
        if (timed !== null) Object.assign(next, await followedMoments(childRules, table, row, next, timed));
        const again = Object.keys(next).filter((column) => !follows.some((follow) => follow.column === column));
        if (again.length > 0) times.push({ pk: Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])), before: Object.fromEntries(again.map((column) => [column, row[column]])) });
        const formulas = touchedFormulas(childRules?.formulas ?? [], Object.keys(next));
        if (formulas.length > 0) {
          if (currency === undefined) currency = formulas.some((formula) => formula.scale === 'currency') ? await input.currency() : null;
          Object.assign(next, evaluateAll(formulas, { ...row, ...next }, childRules?.currencyColumn, currency));
        }
        const spelled = JSON.stringify(next, (_name, value: unknown) => (typeof value === 'bigint' ? `${String(value)}n` : value));
        const group = alike.get(spelled) ?? { set: next, pks: [] };
        group.pks.push(Object.fromEntries(table.primaryKey.map((column) => [column, row[column]])));
        alike.set(spelled, group);
        const record = { ...row, ...next };
        written.push({ record: kept(record), before: kept(row) });
        if (input.wrote !== undefined) whole.push({ record, before: row });
      }
      statements.made += alike.size;
      if (counted && statements.made > FOLLOW_EACH_MAX) throw tooManyOwn(table, input.statements !== undefined);
      for (const { set, pks } of alike.values()) await input.write(table, pks, set);
      if (whole.length > 0) await input.wrote!(table, whole);
    }
    if (written.length > 0) out.push({ table, rules: childRules, rows: written, times });
  }
  return out;
}

/** Writes the same changed columns to child rows by their keys, as a settle writes: Adminium's own columns, judged by no state or seal. */
export function writeFollowers(db: Db, dialect: Dialect): (table: ResolvedTable, pks: Row[], set: Row) => Promise<void> {
  return async (table, pks, set) => {
    const bound = Object.fromEntries(Object.entries(set).map(([column, value]) => [column, bindValue(dialect, value)]));
    const only = table.primaryKey.length === 1 ? table.primaryKey[0]! : null;
    if (only !== null && !mayRaiseRevision(table, set)) {
      await db.updateTable(table.id).set(bound as never).where((eb) => eb(db.dynamic.ref(only), 'in', pks.map((pk) => pk[only]) as never)).execute();
      return;
    }
    for (const pk of pks) {
      // A booking whose length follows its service: a calendar must hear of that too.
      let update = db.updateTable(table.id).set((await raisedRevision(db, table, set, pk, bound)) as never);
      for (const [column, value] of Object.entries(pk)) update = update.where((eb) => eb(db.dynamic.ref(column), '=', value));
      await update.execute();
    }
  };
}

/** What a save adds to the follow of a total: who is told, in which time zone, and how many rows it may move. */
export interface TotalFollowers {
  /** The venue's time zone, for a child table's moments counted from a copied column. */
  zone: (rules: TableRules | null) => Promise<string | undefined>;
  /** The rows just brought along, whole: what their new values set off is worked out here. */
  wrote: (table: ResolvedTable, rows: readonly { record: Row; before: Row }[]) => Promise<void>;
  /** What was worked out again from a copy, and the tables whose rows moved, once per parent row. */
  done: (followed: readonly Followed[]) => void;
  /** Counted over all of the save: the rows moved, and the statements made for rows with a value of their own. Absent, no limit holds. */
  spent?: { rows: number; made: number } | undefined;
  /** Whether the parent was made in this same save, after the rows under it took their copies. */
  fresh?: ((table: string, key: unknown) => boolean) | undefined;
}

/** The parent's columns a follow of its totals reads. */
export function totalFollowReads(follows: TotalFollows): string[] {
  return [...new Set(follows.out.flatMap((follow) => [follow.key, follow.from]))];
}

/**
 * The copies that follow a total of one row, brought into step once the total
 * has been added up again (`before` and `after`: the row as the settle found
 * it and as it left it, held). Nothing above is settled after it: what it
 * writes is added up nowhere.
 */
export async function followTotals(input: {
  db: Db;
  dialect: Dialect;
  follows: TotalFollows;
  parent: string;
  before: Row;
  after: Row;
  currency: () => Promise<string | null>;
  hold: boolean;
  followers?: TotalFollowers | undefined;
}): Promise<void> {
  const { follows, after, followers } = input;
  const view = follows.view();
  if (view === undefined) return;
  const fresh = followers?.fresh?.(input.parent, after[follows.out[0]!.key]) === true;
  const before = fresh ? {} : input.before;
  const moved = follows.out.filter((follow) => !sameValue(before[follow.from], after[follow.from]));
  if (moved.length === 0) return;
  // One link of a child table at a time: two links to the same table each have rows of their own.
  const byLink = new Map<string, FollowOut[]>();
  for (const follow of moved) {
    const link = `${follow.child}\u0000${follow.via}`;
    byLink.set(link, [...(byLink.get(link) ?? []), follow]);
  }
  for (const link of [...byLink.keys()].sort()) {
    const spent = followers?.spent;
    const followed = await followChanged({
      db: input.db,
      dialect: input.dialect,
      view,
      rules: { follows: byLink.get(link)! },
      before,
      after,
      currency: input.currency,
      hold: input.hold,
      max: spent === undefined ? Number.POSITIVE_INFINITY : Math.max(0, FOLLOW_MAX - spent.rows),
      statements: spent,
      write: writeFollowers(input.db, input.dialect),
      ...(followers === undefined ? {} : { zone: followers.zone, wrote: followers.wrote }),
    });
    if (spent !== undefined) for (const one of followed) spent.rows += one.rows.length;
    followers?.done(followed);
  }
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
    Object.assign(next, await followedStamps(rules, table, stored ?? {}, { ...values, ...next }, Object.keys(next), zone));
    if (followedMomentColumns(rules, Object.keys(next)).length > 0) Object.assign(next, await followedMoments(rules, table, values, next, { db, zone: (await zone()) ?? 'UTC', settings: momentSettings(db) }));
  }
  const formulas = touchedFormulas(rules?.formulas ?? [], Object.keys(next));
  if (formulas.length > 0) {
    const currency = formulas.some((formula) => formula.scale === 'currency') ? await input.currency() : null;
    Object.assign(next, evaluateAll(formulas, { ...values, ...next }, rules?.currencyColumn, currency));
  }
  return { ...values, ...next };
}
