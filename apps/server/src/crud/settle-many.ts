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
 * The caller holds the rows, as it holds one.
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
  // Postgres: a value that does not fit, a rule of the table's, or two columns it does not compare.
  if (/^(22|23|42)[0-9A-Z]{3}$/.test(e.code)) return true;
  if (e.code.startsWith('SQLITE_CONSTRAINT') || e.code === 'SQLITE_ERROR' || e.code === 'SQLITE_MISMATCH') return true;
  // MySQL: out of range, a check, a null, a key taken, a text that is no number, two collations it does not compare.
  return typeof e.errno === 'number' && [1048, 1062, 1264, 1265, 1267, 1292, 1366, 1690, 3819, 3854, 4025].includes(e.errno);
}

/** Rows that cannot be told apart by their key as text: settled one at a time. */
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

async function updateRows(rows: ManyRows, set: Record<string, unknown>, keys: readonly unknown[]): Promise<void> {
  if (Object.keys(set).length === 0 || keys.length === 0) return;
  await rows.db
    .updateTable(rows.table)
    .set(set as never)
    .where((eb) => eb(rows.db.dynamic.ref(rows.keyColumn), 'in', keys as never))
    .execute();
}

/** The rows grouped by the places their figures keep: one group, unless a `currency` scale reads each row's own currency. */
async function byPlaces(rows: ManyRows, keys: readonly unknown[], scales: readonly Scale[]): Promise<{ keys: readonly unknown[]; places: (scale: Scale) => number }[]> {
  if (!scales.includes('currency')) return [{ keys, places: (scale) => (typeof scale === 'number' ? scale : 2) }];
  const own = new Map<string, unknown>();
  if (rows.currencyColumn !== undefined) {
    const found = (await rows.db
      .selectFrom(rows.table)
      .select([sql<unknown>`${sql.ref(rows.keyColumn)}`.as('adm_key'), sql<unknown>`${sql.ref(rows.currencyColumn)}`.as('currency')])
      .where((eb) => eb(rows.db.dynamic.ref(rows.keyColumn), 'in', keys as never))
      .execute()) as { adm_key: unknown; currency: unknown }[];
    for (const row of found) own.set(String(row.adm_key), row.currency);
  }
  const groups = new Map<string, { own: unknown; keys: unknown[] }>();
  for (const key of keys) {
    const currency = own.get(String(key)) ?? null;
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

/** Every total of every row, in one statement: each reads the rows below its own row, as `rollupStatement` reads one's. */
async function totalsStatement(rows: ManyRows, rollups: readonly RollupInto[], keys: readonly unknown[], places: (scale: Scale) => number, read: 'locking' | 'plain'): Promise<void> {
  const { db, dialect } = rows;
  const set: Record<string, Expression> = {};
  const exact: RollupInto[] = [];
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
      const newest = (column: string) => sql`(select ${sql.ref(column)} from ${sql.table(rollup.child)} where ${conditions} and ${sql.ref(latest.by)} is not null order by ${order} limit 1)`;
      set[rollup.column] = newest(latest.of);
      if (latest.row !== undefined && latest.key !== '') set[latest.row] = newest(latest.key);
    } else if (rollup.count === true) {
      set[rollup.column] = sql`(select count(*) from ${sql.table(rollup.child)} where ${conditions})`;
    } else if (dialect === 'sqlite') {
      // SQLite adds decimals as floats: its rows are read, and added up exactly here (see `rollupStatement`).
      exact.push(rollup);
    } else {
      const amount = rollup.times === undefined ? sql`${sql.ref(rollup.sum)}` : sql`${sql.ref(rollup.sum)} * ${sql.ref(rollup.times)}`;
      set[rollup.column] = sql`(select ${roundedSql(dialect, sql`coalesce(sum(${amount}), 0)`, places(rollup.scale))} from ${sql.table(rollup.child)} where ${conditions})`;
    }
  }
  // A catch-up on MySQL adds up with a plain read and writes the figures (see `rollupStatement`).
  if (read === 'plain' && dialect === 'mysql') {
    const columns = Object.entries(set);
    if (columns.length === 0) return;
    const found = (await db
      .selectFrom(rows.table)
      .select([sql<unknown>`${sql.ref(`${rows.table}.${rows.keyColumn}`)}`.as('adm_key'), ...columns.map(([, value], index) => value.as(`adm_${String(index)}`))])
      .where((eb) => eb(db.dynamic.ref(rows.keyColumn), 'in', keys as never))
      .execute()) as Row[];
    await writeWorked(rows, new Map(found.map((row) => [String(row['adm_key']), Object.fromEntries(columns.map(([column], index) => [column, row[`adm_${String(index)}`]]))])), keys);
    return;
  }
  await updateRows(rows, set, keys);
  if (exact.length === 0) return;
  const worked = new Map<string, Row>(keys.map((key) => [String(key), {}]));
  for (const rollup of exact) {
    const columns = [...new Set([rollup.via, rollup.sum, ...(rollup.times === undefined ? [] : [rollup.times])])];
    const conditions = sql.join([sql`${sql.ref(rollup.via)} in (${sql.join(keys)})`, ...conditionsOf(dialect, rollup)], sql` and `);
    const found = (await sql<Row>`select ${sql.join(columns.map((column) => sql.ref(column)))} from ${sql.table(rollup.child)} where ${conditions}`.execute(db)).rows;
    const below = new Map<string, Row[]>(keys.map((key) => [String(key), []]));
    for (const row of found) {
      const list = below.get(String(row[rollup.via]));
      if (list === undefined) throw new SettledApart(rollup.child);
      list.push(row);
    }
    for (const [key, list] of below) worked.get(key)![rollup.column] = rollupValue(list, { sum: rollup.sum, times: rollup.times }, places(rollup.scale));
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
  const { db, dialect, currencyColumn } = rows;
  let query = db
    .selectFrom(rows.table)
    .selectAll()
    .where((eb) => eb(db.dynamic.ref(rows.keyColumn), 'in', keys as never))
    .orderBy(rows.keyColumn as never);
  if (dialect !== 'sqlite') query = dialect === 'postgres' ? query.forNoKeyUpdate() : query.forUpdate();
  const stored = (await query.execute()) as Row[];
  const named = new Set(keys.map(String));
  const byCurrency = formulas.some((formula) => formula.scale === 'currency');
  const worked = new Map<string, Row>();
  for (const row of stored) {
    const key = String(row[rows.keyColumn]);
    if (!named.has(key)) throw new SettledApart(rows.table);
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
    const set = worked.get(String(key));
    if (set === undefined) continue;
    const name = JSON.stringify(Object.entries(set).map(([column, value]) => [column, value instanceof Date ? 'date' : typeof value, value]));
    const group = groups.get(name) ?? { set, keys: [] };
    group.keys.push(key);
    groups.set(name, group);
  }
  for (const { set, keys: same } of groups.values()) await updateRows(rows, set, same);
}
