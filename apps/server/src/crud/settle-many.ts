// SPDX-License-Identifier: MIT
/**
 * MANY ROWS' TOTALS SETTLED AT ONCE.
 *
 * `settleParent` (`write-service.ts`) puts one row right after one of its
 * totals moved: the total, the formulas over it, the balances, the formulas
 * over those. A save of a thousand bills has a thousand rows with nine totals
 * each to put right, and asked for each apart that is tens of thousands of
 * statements. Here the same steps run once for all of them: every total of
 * every row in one statement, then the formulas, the balances, the formulas
 * over those.
 *
 * WHEN THE ANSWER IS THE SAME. Every step works a column out from what is
 * stored, so a row is right once each step ran after the last change of what
 * it reads, however often it ran before. One round in that order does it
 * unless a step reads what a later one writes; {@link settlesTogether} says
 * where that can be, and there the rows are settled one total at a time as
 * they always were:
 *
 * - a total between two dates of the row (`within`): a date may be worked out;
 * - a band: what it copies in may move the number another band is picked by;
 * - a balance taken from another balance, or from a formula over one;
 * - a total or a formula that writes the row's own currency, which every other
 *   figure's places are read from;
 * - a table that adds up its own rows.
 *
 * - a total whose link no index of the rows below begins with: each row's own
 *   rows would be looked for by reading that whole table, once per row and
 *   total inside one statement, which a large table does not finish in time.
 *
 * A ROW IS KNOWN BY ITS KEY AS THE DATABASE GIVES IT BACK, never by the
 * spelling a caller sent: a GUID in capitals, a number a driver rounds. Every
 * row of a group is read first, and one that is not found under its own key
 * ends the group ({@link SettledApart}): its rows are settled one at a time,
 * where the database alone compares keys.
 *
 * WHAT IT LOCKS. The caller holds the rows, as it holds one, in the order of
 * their keys. On MySQL each statement also names the index it goes by: left
 * to choose, MySQL reads a small table whole and locks every row it passes,
 * another save's too, and two saves that share nothing then wait for each
 * other.
 */
import { sql, type Kysely, type RawBuilder } from 'kysely';
import type { Dialect } from '@adminium/engine';
import { rollupValue } from '@adminium/manifest';

import type { SourceDatabase } from '../connections/manager.js';
import type { RollupInto, TableBalance } from './column-rules.js';
import type { ClimbCurrency as CurrencyOf } from './climb.js';
import { evaluateAll, placesFor, touchedFormulas } from './formulas.js';
import type { Row } from './mask.js';
import { MANY_ROWS } from './one-save.js';

type Db = Kysely<SourceDatabase>;
type Expression = RawBuilder<unknown>;

/** Whole numbers, or the places of the row's currency. */
type Scale = RollupInto['scale'];

/** Rows a statement names at once: well under every engine's limit on bound values. */
const AT_ONCE = 400;

/** Postgres rounds only a numeric; MySQL and SQLite round what they are given. */
export function roundedSql(dialect: Dialect, value: Expression, places: number): Expression {
  return dialect === 'postgres' ? sql`round(cast(${value} as numeric), ${sql.lit(places)})` : sql`round(${value}, ${sql.lit(places)})`;
}

/** Work a row's balances out, `of − Σminus − total`, from the columns as they are stored. */
export function balanceSet(dialect: Dialect, balances: readonly TableBalance[], places: (scale: Scale) => number): Record<string, Expression> {
  const set: Record<string, Expression> = {};
  for (const balance of balances) {
    const parts = [balance.total, ...balance.minus].map((column) => sql` - coalesce(${sql.ref(column)}, 0)`);
    set[balance.column] = roundedSql(dialect, sql`coalesce(${sql.ref(balance.of)}, 0)${sql.join(parts, sql``)}`, places(balance.scale));
  }
  return set;
}

/** The formulas that read one of these balances, and the ones over those, in order. */
export function overBalances(formulas: RollupInto['formulas'], balances: readonly TableBalance[]): RollupInto['formulas'] {
  return balances.length === 0 ? [] : touchedFormulas(formulas, balances.map((balance) => balance.column));
}

/** Whether these balances come out right in one round: none is taken from another, nor from a formula over one. */
function balancesSettleTogether(balances: readonly TableBalance[], formulas: RollupInto['formulas'], currencyColumn: string | undefined): boolean {
  const over = overBalances(formulas, balances);
  const late = new Set([...balances.map((balance) => balance.column), ...over.map((formula) => formula.column)]);
  return (currencyColumn === undefined || !late.has(currencyColumn)) && balances.every((balance) => ![balance.of, balance.total, ...balance.minus].some((column) => late.has(column)));
}

const together = new WeakMap<RollupInto, boolean>();

/** Whether these totals of one parent table, and all that is worked out over them, come out the same settled in one round. */
export function settlesTogether(rollups: readonly RollupInto[]): boolean {
  return MANY_ROWS.atOnce && rollups.every((rollup) => {
    let sound = together.get(rollup);
    if (sound === undefined) {
      sound =
        rollup.viaIndex !== undefined &&
        rollup.within === undefined &&
        rollup.bands.length === 0 &&
        rollup.child !== rollup.parent &&
        (rollup.currencyColumn === undefined || ![rollup.column, rollup.latest?.row, ...rollup.derived].includes(rollup.currencyColumn)) &&
        balancesSettleTogether(rollup.balances, rollup.formulas, rollup.currencyColumn);
      together.set(rollup, sound);
    }
    return sound;
  });
}

/** Whether a table's balances, settled alone, come out the same for many rows at once. */
export function balancesTogether(balances: readonly TableBalance[], opts: { currencyColumn?: string | undefined; formulas?: RollupInto['formulas'] | undefined }): boolean {
  return MANY_ROWS.atOnce && balancesSettleTogether(balances, opts.formulas ?? [], opts.currencyColumn);
}

/**
 * A statement for many rows was refused for what one row's own is not, or may
 * be refused for too: the rows are settled one at a time after all, so what a
 * person reads is what the single way says. Never a lost lock or connection:
 * that ends the write.
 */
export function maySettleApart(error: unknown): boolean {
  if (error instanceof SettledApart) return true;
  const e = error as { code?: unknown; errno?: unknown };
  if (typeof e.code !== 'string') return false;
  // Postgres: a value that does not fit, a rule of the table's, two columns it does not compare, or a statement out of its time (an index dropped since).
  if (/^(22|23|42)[0-9A-Z]{3}$/.test(e.code) || e.code === '57014') return true;
  if (e.code.startsWith('SQLITE_CONSTRAINT') || e.code === 'SQLITE_ERROR' || e.code === 'SQLITE_MISMATCH') return true;
  // MySQL: out of range, a check, a null, a key taken, a text that is no number, two collations it does not compare, an index that is gone.
  return typeof e.errno === 'number' && [1048, 1062, 1176, 1264, 1265, 1267, 1292, 1366, 1690, 3819, 3854, 4025].includes(e.errno);
}

/** A row is not found under the key it was asked for by: the group is settled one at a time. */
class SettledApart extends Error {
  override readonly name = 'SettledApart';
}

/** What to settle a parent table's rows by: every one of `keys` by every one of `rollups` (one parent's, {@link settlesTogether}). */
export interface SettleMany {
  rollups: readonly RollupInto[];
  keys: readonly unknown[];
  balances: readonly TableBalance[];
}

/** {@link SettleMany}, run: the totals, the formulas over them, the balances, the formulas over those. */
export async function settleParents(db: Db, dialect: Dialect, many: SettleMany, currency: CurrencyOf, read: 'locking' | 'plain' = 'locking'): Promise<void> {
  const first = many.rollups[0]!;
  const derived = new Set(many.rollups.flatMap((rollup) => rollup.derived));
  const parent: ManyRows = { db, dialect, table: first.parent, keyColumn: first.parentKey, currencyColumn: first.currencyColumn, currency };
  for (const keys of inParts(many.keys)) {
    const alike = await byPlaces(parent, keys, [...many.rollups.map((rollup) => rollup.scale), ...many.balances.map((balance) => balance.scale)]);
    for (const { keys: some, places } of alike) await totalsStatement(parent, many.rollups, some, places, read);
    await formulasStatement(parent, first.formulas.filter((formula) => derived.has(formula.column)), keys);
    for (const { keys: some, places } of alike) await updateRows(parent, balanceSet(dialect, many.balances, places), some);
    await formulasStatement(parent, overBalances(first.formulas, many.balances), keys);
  }
}

/** Many rows' balances worked out again, then the formulas over them (`settleBalances`, for many rows). */
export async function settleBalancesOf(
  db: Db,
  dialect: Dialect,
  table: string,
  keyColumn: string,
  balances: readonly TableBalance[],
  keys: readonly unknown[],
  opts: { currencyColumn?: string | undefined; currency: CurrencyOf; formulas?: RollupInto['formulas'] | undefined },
): Promise<void> {
  if (balances.length === 0) return;
  const rows: ManyRows = { db, dialect, table, keyColumn, currencyColumn: opts.currencyColumn, currency: opts.currency };
  for (const part of inParts(keys)) {
    for (const { keys: some, places } of await byPlaces(rows, part, balances.map((balance) => balance.scale))) await updateRows(rows, balanceSet(dialect, balances, places), some);
    await formulasStatement(rows, overBalances(opts.formulas ?? [], balances), part);
  }
}

interface ManyRows {
  db: Db;
  dialect: Dialect;
  table: string;
  keyColumn: string;
  currencyColumn: string | undefined;
  currency: CurrencyOf;
}

function* inParts(keys: readonly unknown[]): Generator<readonly unknown[]> {
  for (let from = 0; from < keys.length; from += AT_ONCE) yield keys.slice(from, from + AT_ONCE);
}

/** These rows by their keys. MySQL goes by the key's own index, so it reads and locks these rows alone, in the order of their keys. */
async function updateRows(rows: ManyRows, set: Record<string, unknown>, keys: readonly unknown[]): Promise<void> {
  const columns = Object.entries(set);
  if (columns.length === 0 || keys.length === 0) return;
  if (rows.dialect === 'mysql') {
    const values = sql.join(columns.map(([column, value]) => sql`${sql.ref(column)} = ${value}`));
    await sql`update ${sql.table(rows.table)} force index (primary) set ${values} where ${sql.ref(rows.keyColumn)} in (${sql.join(keys)})`.execute(rows.db);
    return;
  }
  await rows.db
    .updateTable(rows.table)
    .set(set as never)
    .where((eb) => eb(rows.db.dynamic.ref(rows.keyColumn), 'in', keys as never))
    .execute();
}

/**
 * Every row of a group as it is stored now, held, by its key as text: read as
 * the rows' own statements read them, past what MySQL's snapshot shows. Throws
 * {@link SettledApart} unless each key asked for is answered by one row under
 * that very key: what a caller sent may be spelled otherwise than what is
 * stored, and two keys may read back as one.
 */
async function rowsAsStored(rows: ManyRows, keys: readonly unknown[], columns: readonly string[] | null): Promise<Map<string, Row>> {
  const { db, dialect, table, keyColumn } = rows;
  let found: Row[];
  if (dialect === 'mysql') {
    const what = columns === null ? sql`*` : sql.join([...new Set([keyColumn, ...columns])].map((column) => sql.ref(column)));
    found = (await sql<Row>`select ${what} from ${sql.table(table)} force index (primary) where ${sql.ref(keyColumn)} in (${sql.join(keys)}) order by ${sql.ref(keyColumn)} for update`.execute(db)).rows;
  } else {
    const from = db.selectFrom(table);
    let query = (columns === null ? from.selectAll() : from.select([...new Set([keyColumn, ...columns])] as never))
      .where((eb) => eb(db.dynamic.ref(keyColumn), 'in', keys as never))
      .orderBy(keyColumn as never);
    if (dialect === 'postgres') query = query.forNoKeyUpdate();
    found = (await query.execute()) as Row[];
  }
  const stored = new Map(found.map((row) => [String(row[keyColumn]), row]));
  if (stored.size !== found.length || stored.size !== keys.length || keys.some((key) => !stored.has(String(key)))) throw new SettledApart(table);
  return stored;
}

/** The rows grouped by the places their figures keep: one group, unless a `currency` scale reads each row's own currency. */
async function byPlaces(rows: ManyRows, keys: readonly unknown[], scales: readonly Scale[]): Promise<{ keys: readonly unknown[]; places: (scale: Scale) => number }[]> {
  const { currencyColumn } = rows;
  const byCurrency = scales.includes('currency');
  // One row alone, and nothing to read off it: its own statement finds it however its key is spelled, and holds it.
  if (keys.length === 1 && !byCurrency) return [{ keys, places: (scale) => (typeof scale === 'number' ? scale : 2) }];
  const stored = await rowsAsStored(rows, keys, byCurrency && currencyColumn !== undefined ? [currencyColumn] : []);
  if (!byCurrency) return [{ keys, places: (scale) => (typeof scale === 'number' ? scale : 2) }];
  const groups = new Map<string, { own: unknown; keys: unknown[] }>();
  for (const key of keys) {
    // The connection's currency is for a row that was read and names none, never for one that was not found.
    const currency = currencyColumn === undefined ? null : ofKey(rows, stored, key)[currencyColumn];
    const name = typeof currency === 'string' && currency.trim() !== '' ? currency : '';
    const group = groups.get(name) ?? { own: currency, keys: [] };
    group.keys.push(key);
    groups.set(name, group);
  }
  const out: { keys: readonly unknown[]; places: (scale: Scale) => number }[] = [];
  for (const [name, group] of groups) {
    const connection = name === '' ? await rows.currency() : null;
    out.push({ keys: group.keys, places: (scale) => placesFor(scale, { currency: group.own }, 'currency', connection) });
  }
  return out;
}

/** What is known of a row by its key; a key nothing is known of ends the group. */
function ofKey<T>(rows: ManyRows, known: ReadonlyMap<string, T>, key: unknown): T {
  const one = known.get(String(key));
  if (one === undefined) throw new SettledApart(rows.table);
  return one;
}

/**
 * What each percentage of a parent's rows (or of several parents', with
 * `via`) comes to, under the columns' own names: exact on Postgres and MySQL.
 * SQLite adds decimals as floats, so it hands its rows over as they are. On
 * MySQL the rows are read with shared locks, unless `plain` (see
 * `rollupStatement`); whoever settles holds the parent.
 */
export async function sumsByPercent(
  db: Db,
  dialect: Dialect,
  rollup: Pick<RollupInto, 'child' | 'via' | 'sum'> & { percentBy: string },
  where: Expression,
  read: 'locking' | 'plain',
  many: { via?: boolean; from?: Expression } = {},
): Promise<Row[]> {
  const by = sql.join([...(many.via === true ? [rollup.via] : []), rollup.percentBy].map((column) => sql.ref(column)));
  const from = many.from ?? sql.table(rollup.child);
  if (dialect === 'sqlite') return (await sql<Row>`select ${by}, ${sql.ref(rollup.sum)} from ${from} where ${where}`.execute(db)).rows;
  const held = dialect === 'mysql' && read === 'locking' ? sql` lock in share mode` : sql``;
  return (await sql<Row>`select ${by}, sum(${sql.ref(rollup.sum)}) as ${sql.id(rollup.sum)} from ${from} where ${where} group by ${by}${held}`.execute(db)).rows;
}

/** Every total of every row, in one statement: each reads the rows below its own row, as `rollupStatement` reads one's. */
async function totalsStatement(rows: ManyRows, rollups: readonly RollupInto[], keys: readonly unknown[], places: (scale: Scale) => number, read: 'locking' | 'plain'): Promise<void> {
  const { db, dialect } = rows;
  const set: Record<string, Expression> = {};
  const exact: RollupInto[] = [];
  // MySQL is told the index of the link, so it locks the rows below these parents and no others.
  const below = (rollup: RollupInto): Expression =>
    dialect === 'mysql' && typeof rollup.viaIndex === 'string' ? sql`${sql.table(rollup.child)} force index (${sql.id(rollup.viaIndex)})` : sql`${sql.table(rollup.child)}`;
  for (const rollup of rollups) {
    const conditions = sql.join(
      [
        sql`${sql.ref(`${rollup.child}.${rollup.via}`)} = ${sql.ref(`${rollup.parent}.${rollup.parentKey}`)}`,
        ...conditionsOf(dialect, rollup),
      ],
      sql` and `,
    );
    const { latest } = rollup;
    if (latest !== undefined) {
      const order = latest.key === '' ? sql`${sql.ref(latest.by)} desc` : sql`${sql.ref(latest.by)} desc, ${sql.ref(latest.key)} desc`;
      const newest = (column: string) => sql`(select ${sql.ref(column)} from ${below(rollup)} where ${conditions} and ${sql.ref(latest.by)} is not null order by ${order} limit 1)`;
      set[rollup.column] = newest(latest.of);
      if (latest.row !== undefined && latest.key !== '') set[latest.row] = newest(latest.key);
    } else if (rollup.count === true) {
      set[rollup.column] = sql`(select count(*) from ${below(rollup)} where ${conditions})`;
    } else if (dialect === 'sqlite' || rollup.percentBy !== undefined) {
      // A tax by rate is rounded for each rate, and added up here on every engine. SQLite adds decimals as floats: its rows are read, and added up exactly here (see `rollupStatement`).
      exact.push(rollup);
    } else {
      const amount = rollup.times === undefined ? sql`${sql.ref(rollup.sum)}` : sql`${sql.ref(rollup.sum)} * ${sql.ref(rollup.times)}`;
      set[rollup.column] = sql`(select ${roundedSql(dialect, sql`coalesce(sum(${amount}), 0)`, places(rollup.scale))} from ${below(rollup)} where ${conditions})`;
    }
  }
  // A catch-up on MySQL adds up with a plain read and writes the figures (see `rollupStatement`).
  if (read === 'plain' && dialect === 'mysql') {
    const columns = Object.entries(set);
    const found = columns.length === 0 ? null : ((await db
      .selectFrom(rows.table)
      .select([sql<unknown>`${sql.ref(`${rows.table}.${rows.keyColumn}`)}`.as('adm_key'), ...columns.map(([, value], index) => value.as(`adm_${String(index)}`))])
      .where((eb) => eb(db.dynamic.ref(rows.keyColumn), 'in', keys as never))
      .execute()) as Row[]);
    if (found !== null) await writeWorked(rows, new Map(found.map((row) => [String(row['adm_key']), Object.fromEntries(columns.map(([column], index) => [column, row[`adm_${String(index)}`]]))])), keys);
  } else {
    await updateRows(rows, set, keys);
  }
  if (exact.length === 0) return;
  const worked = new Map<string, Row>(keys.map((key) => [String(key), {}]));
  for (const rollup of exact) {
    const columns = [...new Set([rollup.via, rollup.sum, ...(rollup.percentBy === undefined ? [] : [rollup.percentBy]), ...(rollup.times === undefined ? [] : [rollup.times])])];
    const conditions = sql.join([sql`${sql.ref(rollup.via)} in (${sql.join(keys)})`, ...conditionsOf(dialect, rollup)], sql` and `);
    const found =
      rollup.percentBy === undefined
        ? (await sql<Row>`select ${sql.join(columns.map((column) => sql.ref(column)))} from ${sql.table(rollup.child)} where ${conditions}`.execute(db)).rows
        : await sumsByPercent(db, dialect, { ...rollup, percentBy: rollup.percentBy }, conditions, read, { via: true, from: below(rollup) });
    const lists = new Map<string, Row[]>(keys.map((key) => [String(key), []]));
    for (const row of found) {
      ofKey(rows, lists, row[rollup.via]).push(row);
    }
    for (const [key, list] of lists) worked.get(key)![rollup.column] = rollupValue(list, { sum: rollup.sum, times: rollup.times, percentBy: rollup.percentBy }, places(rollup.scale));
  }
  await writeWorked(rows, worked, keys);
}

/** The rows a total leaves out: `unlessSet`, `where`. */
function conditionsOf(dialect: Dialect, rollup: RollupInto): Expression[] {
  const eq = rollup.where?.eq;
  return [
    ...(rollup.unlessSet === undefined ? [] : [sql`${sql.ref(`${rollup.child}.${rollup.unlessSet}`)} is null`]),
    ...(rollup.where === undefined ? [] : [sql`${sql.ref(`${rollup.child}.${rollup.where.column}`)} = ${dialect === 'sqlite' && typeof eq === 'boolean' ? (eq ? 1 : 0) : eq}`]),
  ];
}

/** Each row's formulas worked out from the row as it is now stored, read holding it (see `formulaStatement`). */
async function formulasStatement(rows: ManyRows, formulas: RollupInto['formulas'], keys: readonly unknown[]): Promise<void> {
  if (formulas.length === 0 || keys.length === 0) return;
  const { currencyColumn } = rows;
  const stored = await rowsAsStored(rows, keys, null);
  const byCurrency = formulas.some((formula) => formula.scale === 'currency');
  const worked = new Map<string, Row>();
  for (const [key, row] of stored) {
    const own = currencyColumn === undefined ? null : row[currencyColumn];
    const needsConnection = byCurrency && !(typeof own === 'string' && own.trim() !== '');
    worked.set(key, evaluateAll(formulas, row, currencyColumn, needsConnection ? await rows.currency() : null));
  }
  await writeWorked(rows, worked, keys);
}

/** What was worked out here, written: one statement for all the rows it is the same for. */
async function writeWorked(rows: ManyRows, worked: ReadonlyMap<string, Row>, keys: readonly unknown[]): Promise<void> {
  const groups = new Map<string, { set: Row; keys: unknown[] }>();
  for (const key of keys) {
    const set = ofKey(rows, worked, key);
    const name = JSON.stringify(Object.entries(set).map(([column, value]) => [column, value instanceof Date ? 'date' : typeof value, value]));
    const group = groups.get(name) ?? { set, keys: [] };
    group.keys.push(key);
    groups.set(name, group);
  }
  for (const { set, keys: same } of groups.values()) await updateRows(rows, set, same);
}
