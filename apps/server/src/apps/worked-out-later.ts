// SPDX-License-Identifier: MIT
/**
 * AN ADD-ON'S WORKED-OUT COLUMNS, FILLED FOR THE ROWS THAT WERE THERE BEFORE
 * ITS UPDATE.
 *
 * An add-on's new version may work out a column the version before did not: a
 * copy of a linked row's value, a formula, a total over the rows below. Every
 * row written from then on gets it. A row already there kept reading empty
 * (what is to be ordered, on a stock point nothing moved since), until
 * somebody happened to save it. An app's update fills such columns as a stage
 * of the update (`derived-fill.ts`); this does it for add-ons, and not inside
 * the update: a till sells while a shop's stock is worked out.
 *
 *  - BEFORE the version moves, the columns are written down by the install
 *    (`addOns.workedOutDue`): those the new version works out anew, and those
 *    that read one of them.
 *    An install over tables an earlier one left behind writes down all it
 *    works out: what that one did is not known any more.
 *  - AFTER it moved, they are worked out, each after what it reads, a page of
 *    rows at a time, every page a short transaction of its own. A column is
 *    struck off once its last page is done, so a server that stops in the
 *    middle goes on at its next start.
 *  - WHAT CANNOT BE FILLED stays written down, with what reads it, and the
 *    other columns go on. A row the database refuses for what it would hold
 *    is passed by.
 *  - ONCE, at the first start of a server that knows this file, each add-on
 *    installed before is looked through for the columns its released versions
 *    left empty ({@link LEFT_BEHIND}).
 *
 * A ROW THAT IS RIGHT IS NOT WRITTEN. Each page is read and worked out first;
 * only the rows that differ are read again, held, and written if they still
 * do. What is written is what the row's next save would write, by the rule as
 * it stands on the connection. It is Adminium's own figure and nobody's
 * change: no date of change moves, nothing is announced, no message, hook,
 * posting or automation comes of it.
 *
 * A COPY THAT DOES NOT FOLLOW ITS PARENT is what the parent said when the row
 * was written (the price on a line). It is only ever filled where it is
 * blank, and only when the column itself is new: never made again because the
 * parent's column was.
 */
import type { Dialect } from '@adminium/engine';
import { rollupValue, sameDecimal } from '@adminium/manifest';
import { appTablesRepo, connectionTenantConfig, manifestsRepo, settingsRepo, type InstalledManifest, type MetaDb } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import type { InstallCore } from '../add-ons/install-core.js';
import type { SourceDatabase } from '../connections/manager.js';
import { writableConnections } from '../connections/own-writes.js';
import { tableRulesFor, type RollupInto } from '../crud/column-rules.js';
import { retryLockRace } from '../crud/db-errors.js';
import { evaluateAll, placesFor } from '../crud/formulas.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { balanceSet } from '../crud/settle-many.js';
import { bindValue, storableValues } from '../crud/write-service.js';
import { sameValue } from '../crud/write-values.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { tableOfReal } from '../installs/table-id.js';
import { derivedAnew, fillDerivedColumns, workedOutAgain, type DerivedColumn } from './derived-fill.js';
import { ownWrite } from './sample-ledger.js';

type Db = Kysely<SourceDatabase>;
type Row = Record<string, unknown>;

const SETTING = 'addOns.workedOutDue';

/** How many rows are read, and put right, at a time. */
export const PAGE = 500;

/** How many rows are tried one by one before a column that takes none of them is left for later. */
const TRIES = 20;

/** How long an update waits for the fill: a small shop's is done by then, a large one's goes on by itself. */
const WAIT_MS = 5_000;

/**
 * The columns released versions worked out anew over rows already there,
 * before a server filled them. By the add-on's key, as `table.column`; what
 * reads one of them is worked out with it. A column an installed version does
 * not have (yet, or any more) is passed by.
 *
 * Left out on purpose, for the old row says more than today's answer would:
 * Inventory's `receipts.expected_on`, `late` and `days_late` (the order's day
 * may have been moved since) and `count_lines.set_aside` (what was set aside
 * when it was counted), and Deliveries' `stops.address_ok`.
 */
export const LEFT_BEHIND: Readonly<Record<string, readonly string[]>> = {
  // 1.0.63 to 1.0.65: goods set aside, blocked batches, what is to be ordered and what is made here.
  inventory: [
    'levels.set_aside',
    'levels.in_use',
    'levels.blocked_qty',
    'levels.blocked_aside',
    'stock_points.set_aside',
    'stock_points.waiting',
    'stock_points.coming',
    'stock_points.batches_here',
    'stock_points.blocked',
    'stock_points.blocked_aside',
    'stock_points.source',
    'stock_points.available',
    'stock_points.not_covered',
    'stock_points.to_order',
    'stock_points.to_reorder',
    'items.batches_here',
  ],
  // 1.0.47 (a group's members), 1.0.58 and 1.0.62 (points of a member who left, whose reward and points a mail was about).
  offers: ['groups.members', 'vouchers.points_owing', 'vouchers.points_below', 'vouchers.uses_kept', 'points_lots.lost', 'points_members.last_swap', 'messages.lot_member_id', 'messages.reward_member_id'],
};

export interface WorkedOutLaterDeps {
  meta: MetaDb;
  credentialCrypto: { encrypt(v: string): string; decrypt(v: string): string };
  /** The database an add-on's tables are in. Absent: nothing is filled here. */
  data?: ((connectionId: string) => Promise<unknown>) | undefined;
  log?: { info(obj: object, msg: string): void; warn(obj: object, msg: string): void } | undefined;
  /** How long `fill` waits before it answers (tests). */
  waitMs?: number | undefined;
}

/** One pass over a table's rows: a column, or formulas of one table that follow each other. */
interface Pass {
  table: ResolvedTable;
  columns: DerivedColumn[];
  /** The columns the pass may write. */
  writes: string[];
  /** What each row should hold, by its key as text; a row that is not in it is left as it is. */
  work: (db: Db, rows: readonly Row[]) => Promise<Map<string, Row>>;
}

interface Place {
  meta: MetaDb;
  connectionId: string;
  db: Db;
  dialect: Dialect;
  view: SnapshotView;
}

export function createWorkedOutLater(deps: WorkedOutLaterDeps): InstallCore['workedOut'] {
  const { meta } = deps;
  const settings = settingsRepo(meta);
  let stopped = false;
  /** The fill under way for each install: the next one waits for it. */
  const running = new Map<string, Promise<void>>();

  /** The list is one for all installs and all servers on this database: held while it changes, so no entry is lost. */
  const edit = (change: (due: Record<string, string[]>) => Record<string, string[]>): Promise<void> => settings.change(SETTING, (now) => change({ ...now }), { updatedBy: null });

  /** What is due for an install: what is written down, or, never looked at, what released versions left behind. */
  const dueOf = (due: Readonly<Record<string, readonly string[]>>, installId: string, key: string): readonly string[] => due[installId] ?? LEFT_BEHIND[key] ?? [];

  async function due(input: Parameters<InstallCore['workedOut']['due']>[0]): Promise<void> {
    const anew = [...derivedAnew(input.before, input.after), ...(input.added ?? [])];
    await edit((all) => ({ ...all, [input.installId]: [...new Set([...dueOf(all, input.installId, input.key), ...anew])] }));
  }

  async function run(installId: string): Promise<void> {
    if (stopped || deps.data === undefined) return;
    const manifests = manifestsRepo(meta, deps.credentialCrypto);
    const install = await manifests.findById(installId);
    if (install === null || install.row.kind !== 'add-on' || install.row.status !== 'installed') return;
    const key = install.row.manifestKey;
    const all = await settings.get(SETTING);
    const columns = workedOutAgain(install.document, dueOf(all, installId, key), { snapshotsStay: true });
    if (columns.length === 0) {
      if (all[installId] === undefined || all[installId].length > 0) await edit((now) => ({ ...now, [installId]: [] }));
      return;
    }
    const connectionId = install.row.connectionId;
    if (connectionId === null || !(await writableConnections(meta)).has(connectionId)) return;
    // Written down whole, first: a column whose rule changed is struck off after the ones that read it were known.
    await edit((now) => ({ ...now, [installId]: columns.map((one) => `${one.table}.${one.column}`) }));
    const { db, dialect } = (await deps.data(connectionId)) as { db: Db; dialect: Dialect };
    const view = await loadSnapshotView(meta, connectionId, { lists: true });
    const place: Place = { meta, connectionId, db, dialect, view };
    const real = await appTablesRepo(meta).realNames(connectionId, key);
    const currency = async (): Promise<string | null> => (await connectionTenantConfig(meta, connectionId))?.currency ?? null;
    const put: Record<string, number> = {};
    const passed: Record<string, string> = {};
    /** Columns that could not be filled this time, and all that read them: they stay written down. */
    const open = new Set<string>();
    const leaveOpen = (names: readonly string[]): void => {
      for (const one of [...names, ...workedOutAgain(install.document, names).map((column) => `${column.table}.${column.column}`)]) open.add(one);
    };
    /** What a column reads was not filled at all: worked out from it, it would be wrong. */
    const waits = new Set<string>();
    /** The version the columns were read from is still the one that runs. */
    const stands = async (): Promise<boolean> => {
      const now = await manifests.findById(installId);
      return !stopped && now !== null && now.row.status === 'installed' && now.row.version === install.row.version;
    };
    for (const whole of stepsOf(columns)) {
      const step = whole.filter((one) => !waits.has(`${one.table}.${one.column}`));
      if (step.length === 0) continue;
      const names = step.map((one) => `${one.table}.${one.column}`);
      const pass = passOf(place, step, real, currency);
      if (typeof pass === 'string') for (const name of names) passed[name] = pass;
      else {
        try {
          const done = await fillPass(place, pass, stands);
          if (done === null) return;
          if (done.put > 0) put[names.join(', ')] = done.put;
          if (done.refused > 0) passed[names.join(', ')] = `the database refused ${String(done.refused)} rows`;
          if (done.failed > 0) {
            passed[names.join(', ')] = `${String(done.failed)} rows could not be written; tried again at the next start or update`;
            leaveOpen(names);
          }
        } catch (error) {
          if (!(await stands())) return;
          deps.log?.warn({ err: error, addOn: key, connectionId, columns: names }, 'columns an add-on works out could not be filled for the rows already there; tried again at the next start or update');
          leaveOpen(names);
          for (const one of workedOutAgain(install.document, names)) waits.add(`${one.table}.${one.column}`);
        }
      }
      if (!(await stands())) return;
      await edit((now) => ({ ...now, [installId]: (now[installId] ?? []).filter((name) => !names.includes(name) || open.has(name)) }));
    }
    if (Object.keys(put).length > 0) deps.log?.info({ addOn: key, connectionId, rows: put }, 'columns an add-on works out were filled for the rows from before its update');
    if (Object.keys(passed).length > 0) deps.log?.warn({ addOn: key, connectionId, passed }, 'columns an add-on works out, left as they were');
  }

  function start(installId: string): Promise<void> {
    const mine = (running.get(installId) ?? Promise.resolve())
      .then(() => run(installId))
      .catch((error: unknown) => {
        if (!stopped) deps.log?.warn({ err: error, installId }, 'the columns an add-on works out could not all be filled for the rows already there; it goes on at the next start or update');
      });
    running.set(installId, mine);
    void mine.then(() => {
      if (running.get(installId) === mine) running.delete(installId);
    });
    return mine;
  }

  return {
    due,
    fill: async (installId) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([start(installId), new Promise<void>((resolve) => (timer = setTimeout(resolve, deps.waitMs ?? WAIT_MS)))]);
      clearTimeout(timer);
    },
    atStart: async () => {
      try {
        // Read before the installs are: an install made after this, by another server, is not taken for one that is gone.
        const listed = Object.keys(await settings.get(SETTING));
        const installs: InstalledManifest[] = await manifestsRepo(meta, deps.credentialCrypto).list('add-on');
        const ids = new Set(installs.map((install) => install.row.id));
        const gone = listed.filter((id) => !ids.has(id));
        if (gone.length > 0) await edit((now) => Object.fromEntries(Object.entries(now).filter(([id]) => !gone.includes(id))));
        // One after the other: a start has more to do than this.
        for (const install of installs) {
          if (stopped) return;
          await start(install.row.id);
        }
      } catch (error) {
        if (!stopped) deps.log?.warn({ err: error }, 'the add-ons could not be looked through for columns still to be worked out; tried again at the next start');
      }
    },
    stop: () => {
      stopped = true;
    },
  };
}

/** The columns in their order, formulas of one table that follow each other together: one reading of the rows does for all of them. */
function stepsOf(columns: readonly DerivedColumn[]): DerivedColumn[][] {
  const steps: DerivedColumn[][] = [];
  for (const one of columns) {
    const last = steps.at(-1);
    if (one.kind === 'formula' && last?.[0]!.kind === 'formula' && last[0]!.table === one.table) last.push(one);
    else steps.push([one]);
  }
  return steps;
}

/** How one step is worked out here, or why it is not. */
function passOf(place: Place, columns: DerivedColumn[], real: Readonly<Record<string, string>>, currency: () => Promise<string | null>): Pass | string {
  const { dialect, view } = place;
  const { table: ref, kind, column } = columns[0]!;
  const found = tableOfReal(view.model, real[ref] ?? ref);
  if (found === undefined) return 'its table is not there';
  const table = view.table(found.id);
  if (columns.some((one) => !table.columns.has(one.column))) return 'the column is not there';
  if (table.primaryKey.length !== 1) return 'the table has no key of one column';
  const key = table.primaryKey[0]!;
  const rules = tableRulesFor({ view, table });
  if (rules === null) return 'no rule on the table now';
  const pass = (writes: string[], work: Pass['work']): Pass => ({ table, columns, writes, work });

  if (kind === 'copy') {
    const copy = rules.copies?.find((one) => one.column === column);
    if (copy === undefined) return 'no copy rule on the column now';
    const blankOnly = copy.mode === 'default' || copy.follow !== true;
    return pass([column], async (db, rows) => {
      const linked = rows.filter((row) => !empty(row[copy.via]) && !(blankOnly && !empty(row[column])));
      if (linked.length === 0) return new Map();
      // Put together by the database, so a link spelled another way still finds its parent.
      const found = (
        await sql<Row>`select ${sql.ref(`adm_c.${key}`)} as adm_key, ${sql.ref(`adm_p.${copy.from}`)} as adm_value from ${sql.table(table.id)} as adm_c join ${sql.table(copy.toTable)} as adm_p on ${sql.ref(`adm_p.${copy.toColumn}`)} = ${sql.ref(`adm_c.${copy.via}`)} where ${sql.ref(`adm_c.${key}`)} in (${sql.join(linked.map((row) => row[key]))})`.execute(db)
      ).rows;
      const byKey = new Map(found.map((row) => [String(row['adm_key']), row['adm_value'] ?? null]));
      return new Map(linked.map((row) => [String(row[key]), { [column]: byKey.get(String(row[key])) ?? null }]));
    });
  }
  if (kind === 'formula') {
    const formulas = columns.flatMap((one) => rules.formulas?.filter((formula) => formula.column === one.column) ?? []);
    if (formulas.length === 0) return 'no formula on the column now';
    return pass(formulas.map((formula) => formula.column), async (_db, rows) => {
      const connection = formulas.some((formula) => formula.scale === 'currency') ? await currency() : null;
      return new Map(rows.map((row) => [String(row[key]), evaluateAll(formulas, row, rules.currencyColumn, connection)]));
    });
  }
  if (kind === 'rollup') {
    const rollup = (rules.ownRollups ?? []).find((one) => one.column === column || one.latest?.row === column);
    if (rollup === undefined) return 'no total on the column now';
    const writes = [rollup.column, ...(rollup.latest?.row === undefined ? [] : [rollup.latest.row])];
    return pass(writes, (db, rows) => totalsOf(db, dialect, rollup, rows, currency, WHOLE.has(table.columns.get(rollup.column)?.logicalType ?? '')));
  }
  if (kind === 'balance') {
    const balance = rules.balances?.find((one) => one.column === column);
    if (balance === undefined) return 'no balance on the column now';
    return pass([column], async (db, rows) => {
      const connection = balance.scale === 'currency' ? await currency() : null;
      const byPlaces = new Map<number, unknown[]>();
      for (const row of rows) {
        const places = WHOLE.has(table.columns.get(column)!.logicalType) ? 0 : placesFor(balance.scale, row, rules.currencyColumn, connection);
        byPlaces.set(places, [...(byPlaces.get(places) ?? []), row[key]]);
      }
      const out = new Map<string, Row>();
      for (const [places, keys] of byPlaces) {
        const value = balanceSet(dialect, [balance], () => places)[column]!;
        const found = (await sql<Row>`select ${sql.ref(key)} as adm_key, ${value} as adm_value from ${sql.table(table.id)} where ${sql.ref(key)} in (${sql.join(keys)})`.execute(db)).rows;
        for (const row of found) out.set(String(row['adm_key']), { [column]: row['adm_value'] });
      }
      return out;
    });
  }
  return numbersPass(place, table, columns, currency);
}

/** A number without gaps is given in one go, by the way an app's update gives it: the series is held while it counts. */
function numbersPass(place: Place, table: ResolvedTable, columns: DerivedColumn[], currency: () => Promise<string | null>): Pass {
  let given = false;
  return {
    table,
    columns,
    writes: [],
    work: async () => {
      if (!given) {
        const { meta, connectionId, view, db, dialect } = place;
        await retryLockRace(() =>
          ownWrite(meta, { connectionId, view, db, dialect }, [{ table }], (around) =>
            db.transaction().execute((tx) => around(tx, () => fillDerivedColumns({ db: tx, dialect, view, columns, realName: () => table.id, currency }))),
          ),
        );
      }
      given = true;
      return new Map();
    },
  };
}

/** Columns of whole numbers: Postgres takes no "2.00" for one, where a sum rounded in the statement itself is cast. */
const WHOLE: ReadonlySet<string> = new Set(['integer', 'bigint']);

/**
 * A row the database refuses for what it would hold (a rule or a trigger of
 * the shop's own, a figure or a text too large for its column). Anything else
 * (a statement it does not take, a trigger with a code of its own) may be
 * mended by somebody: the column stays due.
 */
function refusesTheRow(error: unknown): boolean {
  const { code, errno } = error as { code?: unknown; errno?: unknown };
  if (typeof code !== 'string') return false;
  return /^(2200[13]|23[0-9A-Z]{3}|P0001)$/.test(code) || code.startsWith('SQLITE_CONSTRAINT') || (typeof errno === 'number' && [1048, 1062, 1264, 1406, 1452, 1644, 1690, 3819, 4025].includes(errno));
}

const empty = (value: unknown): boolean => value === null || value === undefined;

/**
 * What a total comes to for each of these rows of its table, read for all of
 * them in one statement: the parents' own keys are what the rows below are put
 * together by, so a link spelled another way still finds its parent. The
 * rounding is `rollupValue`'s, as a save's is.
 */
async function totalsOf(db: Db, dialect: Dialect, rollup: RollupInto, rows: readonly Row[], currency: () => Promise<string | null>, whole: boolean): Promise<Map<string, Row>> {
  const below = (column: string) => sql.ref(`adm_c.${column}`);
  const own = (column: string) => sql.ref(`adm_p.${column}`);
  const key = own(rollup.parentKey);
  const from = sql`${sql.table(rollup.parent)} as adm_p join ${sql.table(rollup.child)} as adm_c on ${below(rollup.via)} = ${key}`;
  const where = sql.join(
    [
      sql`${key} in (${sql.join(rows.map((row) => row[rollup.parentKey]))})`,
      ...(rollup.unlessSet === undefined ? [] : [sql`${below(rollup.unlessSet)} is null`]),
      ...(rollup.where === undefined ? [] : [sql`${below(rollup.where.column)} = ${bindValue(dialect, rollup.where.eq)}`]),
      ...(rollup.within === undefined ? [] : [sql`${below(rollup.within.column)} >= ${own(rollup.within.from)}`, sql`${below(rollup.within.column)} <= ${own(rollup.within.to)}`]),
    ],
    sql` and `,
  );
  const out = new Map<string, Row>();
  const { latest } = rollup;
  if (latest !== undefined) {
    const order = latest.key === '' ? sql`${below(latest.by)} desc` : sql`${below(latest.by)} desc, ${below(latest.key)} desc`;
    const named = latest.key === '' ? sql`null` : below(latest.key);
    const newest = (await sql<Row>`select adm_key, adm_value, adm_row from (select ${key} as adm_key, ${below(latest.of)} as adm_value, ${named} as adm_row, row_number() over (partition by ${key} order by ${order}) as adm_nth from ${from} where ${where} and ${below(latest.by)} is not null) adm_newest where adm_nth = 1`.execute(db)).rows;
    const byKey = new Map(newest.map((row) => [String(row['adm_key']), row]));
    for (const row of rows) {
      const one = byKey.get(String(row[rollup.parentKey]));
      out.set(String(row[rollup.parentKey]), { [rollup.column]: one?.['adm_value'] ?? null, ...(latest.row === undefined || latest.key === '' ? {} : { [latest.row]: one?.['adm_row'] ?? null }) });
    }
    return out;
  }
  if (rollup.count === true) {
    const counted = (await sql<Row>`select ${key} as adm_key, count(*) as adm_value from ${from} where ${where} group by ${key}`.execute(db)).rows;
    const byKey = new Map(counted.map((row) => [String(row['adm_key']), Number(row['adm_value'])]));
    for (const row of rows) out.set(String(row[rollup.parentKey]), { [rollup.column]: byKey.get(String(row[rollup.parentKey])) ?? 0 });
    return out;
  }
  // SQLite adds decimals as floats: it hands its rows over, and they are added up exactly here.
  const percent = rollup.percentBy === undefined ? [] : [sql`${below(rollup.percentBy)} as adm_percent`];
  const amount = rollup.times === undefined || dialect === 'sqlite' ? below(rollup.sum) : sql`${below(rollup.sum)} * ${below(rollup.times)}`;
  const found =
    dialect === 'sqlite'
      ? (await sql<Row>`select ${sql.join([sql`${key} as adm_key`, sql`${amount} as adm_sum`, ...percent, ...(rollup.times === undefined ? [] : [sql`${below(rollup.times)} as adm_times`])])} from ${from} where ${where}`.execute(db)).rows
      : (await sql<Row>`select ${sql.join([sql`${key} as adm_key`, sql`sum(${amount}) as adm_sum`, ...percent])} from ${from} where ${where} group by ${sql.join([key, ...(rollup.percentBy === undefined ? [] : [below(rollup.percentBy)])])}`.execute(db)).rows;
  const lists = new Map<string, Row[]>();
  for (const row of found) {
    const list = lists.get(String(row['adm_key'])) ?? [];
    list.push(row);
    lists.set(String(row['adm_key']), list);
  }
  const connection = rollup.scale === 'currency' ? await currency() : null;
  const spec = { sum: 'adm_sum', ...(rollup.percentBy === undefined ? {} : { percentBy: 'adm_percent' }), ...(rollup.times !== undefined && dialect === 'sqlite' ? { times: 'adm_times' } : {}) };
  for (const row of rows) {
    const id = String(row[rollup.parentKey]);
    out.set(id, { [rollup.column]: rollupValue(lists.get(id) ?? [], spec, whole ? 0 : placesFor(rollup.scale, row, rollup.currencyColumn, connection)) });
  }
  return out;
}

const NUMBER = /^-?\d+(\.\d+)?$/;
/** More than any figure of an add-on is kept to. */
const PLACES = 12;

/** Whether a row holds this value already: two spellings of one number are one, whatever each was read from. */
function holds(table: ResolvedTable, column: string, stored: unknown, value: unknown): boolean {
  if (empty(stored) || empty(value)) return empty(stored) && empty(value);
  if (sameValue(stored, value)) return true;
  return table.columns.get(column)?.textish !== true && NUMBER.test(String(stored)) && NUMBER.test(String(value)) && sameDecimal(stored, value, PLACES);
}

/**
 * Every row of the pass's table looked at, and those that differ put right.
 * Null when the server is closing, or another version runs by now: asked
 * before each page, for the column may be a person's to type in that one.
 */
async function fillPass(place: Place, pass: Pass, stands: () => Promise<boolean>): Promise<{ put: number; refused: number; failed: number } | null> {
  const { meta, connectionId, view, db, dialect } = place;
  const { table, writes } = pass;
  const key = table.primaryKey[0]!;
  /** What each of these rows lacks: nothing, for a row in step. */
  const lacks = async (at: Db, rows: readonly Row[]): Promise<{ key: unknown; set: Row }[]> => {
    const right = await pass.work(at, rows);
    return rows.flatMap((row) => {
      const set = Object.fromEntries(Object.entries(right.get(String(row[key])) ?? {}).filter(([column, value]) => !holds(table, column, row[column], value)));
      return Object.keys(set).length === 0 ? [] : [{ key: row[key], set }];
    });
  };
  /**
   * Read again, held, for a save may have moved some meanwhile; then the rows
   * it is the same for, in one statement. THE HOLD IS THE TRANSACTION'S FIRST
   * STATEMENT: on MySQL the first plain read fixes what every later one sees,
   * and one made before the rows were waited for would work them out from the
   * lines as they stood before the save that held them.
   */
  const write = (keys: readonly unknown[]): Promise<number> =>
    retryLockRace(() =>
      ownWrite(meta, { connectionId, view, db, dialect }, [{ table, where: { column: key, values: keys }, set: new Set(writes) }], (around) =>
        db.transaction().execute(async (tx) => {
          let hold = tx.selectFrom(table.id).selectAll().where(key as never, 'in', keys as never).orderBy(key as never);
          if (dialect !== 'sqlite') hold = dialect === 'postgres' ? hold.forNoKeyUpdate() : hold.forUpdate();
          const held = (await hold.execute()) as Row[];
          return around(tx, async () => {
            const alike = new Map<string, { set: Row; keys: unknown[] }>();
            const behind = await lacks(tx, held);
            for (const one of behind) {
              const spelled = JSON.stringify(one.set);
              const group = alike.get(spelled) ?? { set: one.set, keys: [] };
              group.keys.push(one.key);
              alike.set(spelled, group);
            }
            for (const { set, keys: some } of alike.values()) await tx.updateTable(table.id).set(storableValues(table, set, dialect) as never).where(key as never, 'in', some as never).execute();
            return behind.length;
          });
        }),
      ),
    );
  let put = 0;
  let refused = 0;
  let failed = 0;
  let why: unknown;
  let last: unknown;
  const ended = (): { put: number; refused: number; failed: number } => {
    // Not one went through: it is not the rows, and what reads the column must wait for it.
    if (put === 0 && failed > 0) throw why;
    return { put, refused, failed };
  };
  for (;;) {
    if (!(await stands())) return null;
    let page = db.selectFrom(table.id).selectAll().orderBy(key as never).limit(PAGE);
    if (last !== undefined) page = page.where(key as never, '>', last as never);
    const rows = (await page.execute()) as Row[];
    if (rows.length === 0) return ended();
    last = rows.at(-1)![key];
    const behind = (await lacks(db, rows)).map((one) => one.key);
    if (behind.length > 0) {
      try {
        put += await write(behind);
      } catch {
        // One by one: a row that is not taken (a rule of the shop's own) is passed by, never the others with it.
        for (const one of behind) {
          try {
            put += await write([one]);
          } catch (error) {
            if (refusesTheRow(error)) refused += 1;
            else {
              failed += 1;
              why = error;
              if (put === 0 && failed >= TRIES) throw error;
            }
          }
        }
      }
    }
    if (rows.length < PAGE) return ended();
    // SQLite answers without a pause: the server's other work gets its turn between pages.
    await new Promise((turn) => setImmediate(turn));
  }
}
