// SPDX-License-Identifier: MIT
/**
 * WHAT ADMINIUM WORKED OUT FROM PEOPLE REMOVED BEFORE 0.4.20, WORKED OUT
 * AGAIN ONCE.
 *
 * Up to 0.4.19 removing a person (by staff, or by themselves on an app's
 * page) emptied their fields and left what Adminium had worked out from them:
 * a short name still said who it was, an address joined into one line still
 * said where. From 0.4.20 a removal works it out again (`erase-rows.ts`).
 * This does it for the people removed before, once for each database, in
 * portions, after the first start.
 *
 * ─── Whose rows ────────────────────────────────────────────────────────────
 *
 * A removed person cannot be looked up any more. By itself this writes only
 * where a removal left a sure sign:
 *  - on a people table, the value or the words an erasure alone writes, or
 *    the "deleted at" stamp of an app that made the table itself;
 *  - every copy that links to such a row, as the erasure finds them;
 *  - a copy with no link (a sample asked for on a page) that holds such a
 *    value or such words itself.
 *
 * Blank fields beside a text that says more are NO such sign: another program
 * may have written the text, or it stood in the owner's own table before an
 * app was put over it ("Acme Ltd", with no first and no last name). An old
 * short name left standing is less bad than a customer's name deleted. Such
 * rows are only listed, by their keys (`maybe`), and a person decides on the
 * privacy page (`maybe-removed.ts`).
 *
 * A column is worked out again only when everything of theirs it reads is
 * blank, and never filled where it was empty. A table the law keeps stays as
 * the erasure leaves it. A row on hold is not touched; its database is looked
 * through once more when a hold there has ended (`held`).
 *
 * ─── Which databases ───────────────────────────────────────────────────────
 *
 * Never one Adminium doesn't write to, nor a paused one; and none without an
 * app, or with one whose install or update is not finished. Each waits
 * (`left`) and is asked after in the meta store alone.
 *
 * A row the database refuses is passed over and counted, and the database is
 * looked through again at the next hour, {@link TRIES} times in all. Then it
 * is done, and what was refused stands on the list.
 *
 * ─── The log ──────────────────────────────────────────────────────────────
 *
 * The audit log and the removed rows lose the old text of those columns, as
 * they do in a removal: the log inside the row's own transaction, before it
 * commits, so a row that is refused keeps both and a server that stops
 * half-way leaves no name behind. One entry a database says how many rows it
 * was, and nothing of what they said.
 */
import { randomUUID } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { appTablesRepo, auditEntityKeyPart, auditRepo, connectionTenantConfig, holdsRepo, isRowHeld, packJson, readJson, realTableOf, type HeldKeys, type MetaDb, type SettingValue } from '@adminium/meta';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { writableConnections } from '../connections/own-writes.js';
import type { ColumnFormula } from '../crud/column-rules.js';
import { touchedFormulas } from '../crud/formulas.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { EmailLogger } from '../email/send.js';
import { tableIdOrNull } from '../installs/table-id.js';
import { CLAIM_MS, onceState } from '../meta/once-state.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredCopy, DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { forgetOf, forgetsOn } from '../public-api/forgets-on.js';
import { again } from './again.js';
import { phoneColumnsOf } from './copy-rows.js';
import { nullColumns, scrubAuditImages, scrubRemovedRows, type ImageTarget } from './erase-meta.js';
import { appsByDatabase, copyLinks, findPersonRows, formulasFor, isText, ownColumns, pkOf, workedOut } from './erase-rows.js';
import { alreadyBlank, canBlank, columnFacts, isErasedToken, type ErasedRole } from './erase-values.js';
import { PRESENT, rowsByKey, tableOf, type RowTarget } from './reading.js';
import type { AppScope } from './scope.js';
import { erasedNameOf, keptTablesOf } from './sources.js';

export const SETTING = 'privacy.workedOutAgain';
export type State = NonNullable<SettingValue<typeof SETTING>>;
type Db = Kysely<SourceDatabase>;
export type Roles = ReadonlyMap<string, ErasedRole>;

/** How many rows are read at a time. */
export const PORTION = 200;
/** How often a database is looked through that refuses a row, or cannot be read to its end. */
export const TRIES = 5;
/** How many rows of one database the list for a person holds; the rest is counted, and looked for again once these are decided. */
export const LISTED = 500;
/** What the one entry a database is given is called. */
export const WORKED_OUT_AGAIN = 'privacy.erase.worked-out-again';
/** How often a server at work says it still is. */
const BEAT_MS = CLAIM_MS / 5;

export interface WorkedOutAgainDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  logger?: (EmailLogger & { info?: ((data: unknown, message: string) => void) | undefined }) | undefined;
  now?: (() => number) | undefined;
}

/** What one row still says of somebody removed. */
export interface Left {
  /** What is written, bound for the database. */
  values: Row;
  /** The texts worked out from what is blank: the log loses them. */
  told: string[];
  /** A text says something its blank fields do not: a removal leaves one, and so does another program. */
  stale: boolean;
}
const NOTHING: Left = { values: {}, told: [], stale: false };

const EMPTY = (value: unknown): boolean => value === null || value === undefined;

/** The roles of declared copies, by column. */
export const rolesOf = (table: ResolvedTable, copies: readonly DeclaredCopy[]): Map<string, ErasedRole> =>
  new Map(copies.flatMap((copy) => (table.columns.has(copy.column) ? [[copy.column, copy.json === true ? 'json' : copy.holds === 'email' ? 'email' : copy.holds === 'name' ? 'name' : 'other'] as const] : [])));

/** Of what is theirs, the columns nobody works out: what the others are worked out from. */
export const typed = (table: ResolvedTable, roles: Roles): Map<string, ErasedRole> => {
  const made = new Set(formulasFor(table).map(({ column }) => column));
  return new Map([...roles].filter(([column]) => !made.has(column)));
};

/** Whether something is worked out from what is theirs. */
const toldBy = (table: ResolvedTable, roles: Roles): boolean => touchedFormulas(formulasFor(table), typed(table, roles).keys()).length > 0;

/** The columns that say who somebody is: a full name worked out from two others is those two. */
export function whoColumns(table: ResolvedTable, columns: readonly (string | null | undefined)[], roles: Roles): Map<string, ErasedRole> {
  const out = new Map<string, ErasedRole>();
  const add = (column: string, seen: ReadonlySet<string>): void => {
    if (seen.has(column) || !table.columns.has(column)) return;
    const formula = formulasFor(table).find((one) => one.column === column);
    if (formula === undefined) out.set(column, roles.get(column) ?? 'other');
    else for (const read of formula.reads) if (roles.has(read)) add(read, new Set([...seen, column]));
  };
  for (const column of columns) if (typeof column === 'string') add(column, new Set());
  return out;
}

/** One database as this reads it. */
export class Reading {
  constructor(
    readonly connectionId: string,
    readonly view: SnapshotView,
    readonly db: Db,
    readonly dialect: Dialect,
    readonly currency: string | null,
    /** "Erased person" in every language: the install's may have changed since. */
    readonly names: readonly string[],
    /** The holds there were when they were last read; `write` asks for its own row once more. */
    public held: HeldKeys,
    /** The log is in the same SQLite file, which takes one writer at a time. */
    private readonly oneFile: boolean,
  ) {}

  /** The words an erasure writes for a name that may not be empty, as this column holds them. */
  namesIn(table: ResolvedTable, column: string): string[] {
    const most = columnFacts(table, column)?.maxLength ?? null;
    return this.names.map((name) => (most === null ? name : name.slice(0, most)));
  }

  blank(table: ResolvedTable, column: string, role: ErasedRole, value: unknown): boolean {
    const facts = columnFacts(table, column);
    return facts !== null && (alreadyBlank(value, facts, role, '') || (role === 'name' && !facts.nullable && typeof value === 'string' && this.namesIn(table, column).includes(value)));
  }

  /** What an erasure alone writes: a value of its own on a unique column, "Erased person" for a name. */
  written(table: ResolvedTable, column: string, role: ErasedRole, value: unknown): boolean {
    const facts = columnFacts(table, column);
    if (facts === null || facts.nullable || typeof value !== 'string' || value === '') return false;
    return facts.unique ? isErasedToken(value, role, facts.maxLength) : role === 'name' && this.namesIn(table, column).includes(value);
  }

  /** The formulas that read something of theirs (`roles`, typed), and of it only what is blank on `row`. */
  private emptied(table: ResolvedTable, row: Row, roles: Roles): { blank: string[]; formulas: ColumnFormula[] } {
    const theirs = new Map([...roles].filter(([column, role]) => {
      const facts = columnFacts(table, column);
      return facts !== null && facts.logicalType !== 'boolean' && canBlank(facts, role);
    }));
    const blank = [...theirs].flatMap(([column, role]) => (this.blank(table, column, role, row[column]) ? [column] : []));
    if (blank.length === 0) return { blank, formulas: [] };
    // One that reads another reads what that one reads.
    const filled = [...theirs.keys()].filter((column) => !blank.includes(column));
    const kept = new Set(touchedFormulas(formulasFor(table), filled).map(({ column }) => column));
    return { blank, formulas: touchedFormulas(formulasFor(table), blank).filter(({ column }) => !kept.has(column)) };
  }

  left(table: ResolvedTable, row: Row, all: Roles): Left {
    const roles = typed(table, all);
    const { blank, formulas } = this.emptied(table, row, roles);
    if (formulas.length === 0) return NOTHING;
    const now = workedOut(table, row, Object.fromEntries(blank.map((column) => [column, row[column]])), roles, this.dialect, this.currency);
    const columns = new Set(formulas.map(({ column }) => column));
    // Never filled where it was empty: nothing of theirs is in it.
    const values = Object.fromEntries(
      Object.entries(now)
        .filter(([column]) => columns.has(column) && !EMPTY(row[column]))
        // One that is itself theirs is emptied, not filled again from what stays.
        .map(([column, value]) => [column, all.has(column) && table.columns.get(column)!.nullable ? null : value]),
    );
    return { values, told: [...columns].filter((column) => isText(table, column)), stale: Object.keys(values).some((column) => isText(table, column)) };
  }

  /** The columns that say who somebody is, all blank on a row; `sure`: one holds what an erasure alone writes. */
  gone(table: ResolvedTable, row: Row, who: Roles): { gone: boolean; sure: boolean } {
    const gone = who.size > 0 && [...who].every(([column, role]) => this.blank(table, column, role, row[column]));
    return { gone, sure: gone && [...who].some(([column, role]) => this.written(table, column, role, row[column])) };
  }

  /** The same, asked of the database: a little more than is meant, and judged again. */
  whereGone(table: ResolvedTable, who: Roles) {
    return sql<boolean>`(${sql.join(
      [...who].map(([column, role]) => {
        const ref = sql.ref(column);
        if (!isText(table, column)) return sql<boolean>`${ref} is null`;
        const names = role === 'name' ? sql` or ${ref} in (${sql.join(this.namesIn(table, column))})` : sql``;
        return sql<boolean>`(${ref} is null or ${ref} = '' or ${ref} like 'erased-%'${names})`;
      }),
      sql` and `,
    )})`;
  }

  /** Rows with something of theirs blank and a text worked out from it: a little more than is meant, and judged again. */
  whereTold(table: ResolvedTable, roles: Roles) {
    const given = typed(table, roles);
    const texts = touchedFormulas(formulasFor(table), given.keys()).filter(({ column }) => isText(table, column));
    if (texts.length === 0) return null;
    const some = (parts: ReturnType<typeof sql<boolean>>[]) => sql<boolean>`(${sql.join(parts, sql` or `)})`;
    return sql<boolean>`(${some(texts.map(({ column }) => sql<boolean>`${sql.ref(column)} is not null`))} and ${some([...given].map(([column, role]) => this.whereGone(table, new Map([[column, role]]))))})`;
  }

  /** The rows that match, a portion at a time, by their key. */
  async *portions(table: ResolvedTable, where: ReturnType<typeof sql<boolean>>): AsyncGenerator<Row[]> {
    const [key, ...more] = table.primaryKey;
    let last: unknown;
    for (;;) {
      let query = this.db.selectFrom(table.id as never).selectAll().where(where);
      // A key of several columns is read at once: such a table names nobody but by the way.
      if (key !== undefined && more.length === 0) {
        if (last !== undefined) query = query.where(sql<boolean>`${sql.ref(key)} > ${last as never}`);
        query = query.orderBy(key as never).limit(PORTION);
      }
      const rows = (await query.execute()) as Row[];
      if (rows.length > 0) yield rows;
      if (key === undefined || more.length > 0 || rows.length < PORTION) return;
      last = rows.at(-1)![key];
    }
  }

  /**
   * One row, read again holding it and written, with the log's entries about
   * it: both or neither. `only`: these columns and no others. A hold is asked
   * for with the row in hand, so one placed a moment ago is kept to. Answers
   * whether anything of it still was as it was found, and the log entries changed.
   */
  async write(meta: MetaDb, table: ResolvedTable, pk: Row, roles: Roles, only?: ReadonlySet<string>): Promise<{ written: boolean; audit: number; held: boolean }> {
    const key = rowKeyOf(table, pk);
    const isHeld = (): Promise<boolean> => holdsRepo(meta).holdsRow(this.connectionId, table.id, key);
    const log = (told: readonly string[]): Promise<number> =>
      told.length === 0 ? Promise.resolve(0) : scrubAuditImages(meta, [{ connectionId: this.connectionId, table: table.id, keys: [key], columns: new Map([[key, told]]), own: false }]);
    const now = (row: Row | undefined): Left => {
      const left = row === undefined ? NOTHING : this.left(table, row, roles);
      return only === undefined ? left : { ...left, values: Object.fromEntries(Object.entries(left.values).filter(([column]) => only.has(column))), told: left.told.filter((column) => only.has(column)) };
    };
    const read = async (db: Db, hold: boolean): Promise<Left> => {
      let query = db.selectFrom(table.id as never).selectAll();
      for (const [column, value] of Object.entries(pk)) query = query.where(sql.ref(column), '=', value as never);
      if (hold && this.dialect !== 'sqlite') query = query.forUpdate();
      return now((await query.executeTakeFirst()) as Row | undefined);
    };
    let audit = 0;
    let held = false;
    if (this.oneFile) {
      if (await isHeld()) return { written: false, audit, held: true };
      audit += await log((await read(this.db, false)).told);
    }
    const written = await again(() =>
      this.db.transaction().execute(async (trx) => {
        const { values, told } = await read(trx, true);
        held = await isHeld();
        if (held) return false;
        if (Object.keys(values).length === 0) return false;
        let update = trx.updateTable(table.id as never).set(values as never);
        for (const [column, value] of Object.entries(pk)) update = update.where(sql.ref(column), '=', value as never);
        await update.execute();
        if (!this.oneFile) audit += await log(told);
        return true;
      }),
    );
    return { written, audit, held };
  }
}

/** Whether two SQLite handles are one file. */
async function isOneFile(meta: MetaDb, db: Db, dialect: Dialect): Promise<boolean> {
  if (dialect !== 'sqlite' || meta.dialect !== 'sqlite') return false;
  const fileOf = async (one: Kysely<never>): Promise<string> => (await sql<{ name: string; file: string | null }>`PRAGMA database_list`.execute(one)).rows.find((row) => row.name === 'main')?.file ?? '';
  const [here, there] = [await fileOf(db as never), await fileOf(meta.db as never)];
  return here !== '' && here === there;
}

/** One database, with what of each table is a person's. */
export interface Look {
  view: SnapshotView;
  here: Reading;
  declared: DeclaredPeopleTable[];
  /** What of a table is theirs, whoever declares it. */
  theirs: ReadonlyMap<string, { table: ResolvedTable; roles: Roles }>;
  forgets: Awaited<ReturnType<typeof forgetsOn>>;
  kept: Awaited<ReturnType<typeof keptTablesOf>>;
  names: readonly string[];
}

/** Whether something of this table is worked out from what is theirs on it. */
const readsOn = (theirs: Look['theirs'], table: ResolvedTable | null): boolean => {
  const roles = table === null ? undefined : theirs.get(table.id)?.roles;
  return table !== null && roles !== undefined && toldBy(table, roles);
};

/** A database as this work reads it, or null where nothing is worked out of what is a person's. `scope`: only what these installs declare. */
export async function lookAt(deps: Pick<WorkedOutAgainDeps, 'meta' | 'manager'>, connectionId: string, scope?: AppScope): Promise<Look | null> {
  const { meta } = deps;
  const apps = (await appsByDatabase(meta, scope)).get(connectionId) ?? [];
  if (apps.length === 0) return null;
  const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
  const all = await peopleTablesOf(meta).all(connectionId, view.model);
  const declared = scope === undefined || scope === null ? all : all.filter((entry) => apps.some((app) => app.appKey === entry.appKey));
  const theirs = new Map<string, { table: ResolvedTable; roles: Map<string, ErasedRole> }>();
  const forgets = await forgetsOn(meta, connectionId);
  const add = (table: ResolvedTable, roles: Roles) => {
    const held = theirs.get(table.id) ?? { table, roles: new Map<string, ErasedRole>() };
    for (const [column, role] of roles) if (!held.roles.has(column)) held.roles.set(column, role);
    theirs.set(table.id, held);
  };
  for (const entry of declared) {
    const own = tableOf(view, entry.table);
    if (own !== null) add(own, ownColumns(view, own, entry, forgets));
    for (const copy of entry.copies) {
      const table = tableOf(view, copy.table);
      // What is marked personal goes with a person's copies on the row.
      if (table !== null) add(table, new Map([...rolesOf(table, [copy]), ...[...table.columns.values()].flatMap((column) => (column.masked && !column.secret ? [[column.name, 'other'] as const] : []))]));
    }
  }
  // Most databases work nothing out of what is a person's.
  if (![...theirs.values()].some(({ table }) => readsOn(theirs, table))) return null;
  const { db, dialect } = await deps.manager.data(connectionId);
  const names = await erasedNames(meta);
  const here = new Reading(connectionId, view, db, dialect, (await connectionTenantConfig(meta, connectionId))?.currency ?? null, names, await holdsRepo(meta).heldKeys(), await isOneFile(meta, db, dialect));
  return { view, here, declared, theirs, forgets, kept: await keptTablesOf(meta, connectionId, apps, view), names };
}

/** What says who somebody is on a people table. */
export function whoOf({ view, forgets }: Pick<Look, 'view' | 'forgets'>, entry: DeclaredPeopleTable, own: ResolvedTable): Map<string, ErasedRole> {
  const first = entry.firstName !== null && typeof entry.firstName === 'object' ? entry.firstName.column : null;
  return whoColumns(own, [entry.email, entry.signIn, entry.name, first, ...phoneColumnsOf(own, entry.phone)], ownColumns(view, own, entry, forgets));
}

/** The app's "deleted their details at" column of a people table. */
export function stampOf({ forgets }: Pick<Look, 'forgets'>, own: ResolvedTable): string | null {
  const stamp = forgetOf(forgets, own.id)?.stamp;
  return stamp !== undefined && own.columns.has(stamp) ? stamp : null;
}

/** What was done, kept from one try to the next. */
interface Done {
  rows: number;
  audit: number;
  removedRows: number;
}
/** What one look found and left. */
interface Found {
  held: number;
  /** Rows the database refused. */
  refused: Maybe[];
  /** Rows that may be a removed person's, and how many of them the list has no room for. */
  maybe: Maybe[];
  more: number;
}
/** A row for the list: its key, and the columns whose texts may be left behind. */
export type Maybe = NonNullable<State['maybe']>[number];

/** Another server has taken the work over. */
class TakenOver extends Error {}
/** The database does not answer. */
class Away extends Error {}

/** One row of the list, by where it is. */
export const listId = (row: Pick<Maybe, 'connection' | 'table' | 'key'>): string => JSON.stringify([row.connection, row.table, row.key]);

/** Whether a database may be looked through again: what somebody said of its rows is remembered until then. */
export const looksAgain = (state: Pick<State, 'left' | 'held' | 'more'>, connectionId: string): boolean => state.left.includes(connectionId) || [...(state.held ?? []), ...(state.more ?? [])].some((one) => one.connection === connectionId);

/**
 * Whether the people a row is about still have no details: on a people
 * table the row itself says so, on a copy each person it links to. One
 * that names nobody is judged by its own blank fields (`Reading.left`).
 */
async function isAboutNobody(look: Look, table: ResolvedTable, row: Row): Promise<boolean> {
  const says: boolean[] = [];
  const isGone = (entry: Look['declared'][number], own: ResolvedTable, person: Row): boolean => {
    const stamp = stampOf(look, own);
    return look.here.gone(own, person, whoOf(look, entry, own)).gone || (stamp !== null && person[stamp] !== null && person[stamp] !== undefined);
  };
  for (const entry of look.declared) {
    const own = tableOf(look.view, entry.table);
    if (entry.kind !== 'people' || own === null) continue;
    if (own.id === table.id) says.push(isGone(entry, own, row));
    const links = new Set(entry.copies.flatMap((copy) => (tableOf(look.view, copy.table)?.id === table.id && copy.via !== null && copy.path === undefined && copy.through === undefined ? [copy.via] : [])));
    for (const via of links) {
      if (row[via] === null || row[via] === undefined) continue;
      const person = (await rowsByKey(look.here.db, own, String(row[via])))[0];
      // Somebody whose row is gone altogether has no details either.
      says.push(person === undefined || isGone(entry, own, person));
    }
  }
  return says.length === 0 || says.includes(true);
}

/** What a listed row still says, or null when there is nothing to decide on it. */
export async function stillSays(look: Look, one: Maybe): Promise<{ table: ResolvedTable; row: Row; columns: string[]; values: Row } | null> {
  const table = tableOf(look.view, one.table);
  const theirs = table === null ? undefined : look.theirs.get(table.id);
  if (table === null || theirs === undefined || look.kept.has(table.id) || isRowHeld(look.here.held, one.connection, table.id, one.key)) return null;
  const row = (await rowsByKey(look.here.db, table, one.key))[0];
  if (row === undefined || !(await isAboutNobody(look, table, row))) return null;
  const { values } = look.here.left(table, row, theirs.roles);
  const columns = one.columns.filter((column) => column in values);
  return columns.length === 0 ? null : { table, row, columns, values };
}

/** Rows once each, with every column named for them. */
function onceEach(rows: readonly Maybe[]): Maybe[] {
  const by = new Map<string, Maybe>();
  for (const row of rows) {
    const id = listId(row);
    const held = by.get(id);
    by.set(id, held === undefined ? row : { ...held, columns: [...new Set([...held.columns, ...row.columns])] });
  }
  return [...by.values()];
}

/** The databases that can be looked through now: Adminium writes to them, and every app on them is there whole. */
export async function readyDatabases(meta: MetaDb): Promise<ReadonlySet<string>> {
  const statuses = new Map<string, string[]>();
  for (const { connectionId, status } of await meta.db.selectFrom('adminium_manifests').select(['connectionId', 'status']).where('kind', '=', 'app').execute()) {
    if (connectionId !== null) statuses.set(connectionId, [...(statuses.get(connectionId) ?? []), status]);
  }
  return new Set([...(await writableConnections(meta))].filter((id) => statuses.get(id)?.every((status) => PRESENT.has(status)) === true));
}

/** "Erased person" in every language. */
export const erasedNames = async (meta: MetaDb): Promise<string[]> => [...new Set(await Promise.all(BUILTIN_LOCALE_IDS.map((locale) => erasedNameOf(meta, locale))))];

/** The tables an app made itself: on one that was there before, a stamp may be another program's. */
export const madeTables = async (meta: MetaDb, connectionId: string, view: SnapshotView): Promise<ReadonlySet<string>> =>
  new Set((await appTablesRepo(meta).forConnection(connectionId)).flatMap((record) => (record.owned ? (tableIdOrNull(view.model, realTableOf(record)) ?? []) : [])));

export function createWorkedOutAgain(deps: WorkedOutAgainDeps): { settle(): Promise<void> } {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const once = onceState(meta, SETTING, now);

  /**
   * One database looked through; what is done is counted in `done` as it goes.
   * `right`: the rows somebody said are right, left alone. `pause`: between two portions.
   */
  async function lookThrough(connectionId: string, done: Done, right: ReadonlySet<string>, pause: () => Promise<void>): Promise<Found> {
    const out: Found = { held: 0, refused: [], maybe: [], more: 0 };
    const alive = async (): Promise<void> => {
      try {
        await sql`SELECT 1`.execute((await deps.manager.data(connectionId)).db);
      } catch (error) {
        throw new Away('away', { cause: error });
      }
    };
    await alive();
    const look = await lookAt(deps, connectionId);
    if (look === null) return out;
    const { view, here, declared, theirs, forgets, kept, names } = look;
    const reads = (table: ResolvedTable | null): boolean => readsOn(theirs, table);
    const made = await madeTables(meta, connectionId, view);
    // A look at a big database takes minutes: a hold placed meanwhile counts from the next portion on.
    const turn = async (): Promise<void> => {
      await pause();
      here.held = await holdsRepo(meta).heldKeys();
    };
    const isHeld = (table: ResolvedTable, key: string): boolean => isRowHeld(here.held, connectionId, table.id, key);
    const list = (table: ResolvedTable, key: string, left: Left): void => {
      if (out.maybe.length < LISTED * 2) out.maybe.push({ connection: connectionId, table: table.id, key, columns: Object.keys(left.values) });
      else out.more += 1;
    };

    /** Writes the rows of one table and takes the old text from the log. Not `sure`: a row whose text says more is only listed. */
    const mend = async (table: ResolvedTable, rows: readonly { row: Row; roles: Roles; sure: boolean }[]): Promise<void> => {
      const columns = new Map<string, readonly string[]>();
      for (const { row, roles, sure } of rows) {
        const left = here.left(table, row, roles);
        const behind = Object.keys(left.values).length > 0;
        if (left.told.length === 0 && !behind) continue;
        if (!sure && !left.stale) continue;
        const key = rowKeyOf(table, row);
        if (right.has(listId({ connection: connectionId, table: table.id, key }))) continue;
        if (isHeld(table, key)) {
          if (behind) out.held += 1;
          continue;
        }
        if (!sure) {
          list(table, key, left);
          continue;
        }
        if (!behind) {
          columns.set(key, left.told);
          continue;
        }
        try {
          const { written, audit, held } = await here.write(meta, table, pkOf(table, row), roles);
          if (written) done.rows += 1;
          if (held) out.held += 1;
          done.audit += audit;
        } catch (error) {
          await alive();
          // Never the error itself: a database repeats the row in it.
          if (out.refused.length === 0) deps.logger?.warn({ connectionId, table: table.id, code: (error as { code?: unknown } | null)?.code }, 'privacy: the database refused a row of somebody removed earlier; it is passed over');
          out.refused.push({ connection: connectionId, table: table.id, key, columns: Object.keys(left.values) });
        }
      }
      if (columns.size > 0) done.audit += await scrubAuditImages(meta, [{ connectionId, table: table.id, keys: [...columns.keys()], columns, own: false } satisfies ImageTarget]);
    };

    /** The tables with a text left behind on some row: whoever nothing else says is gone is looked up only for these. */
    const behind = new Set<string>();
    for (const { table, roles } of theirs.values()) {
      const where = table.primaryKey.length === 0 ? null : here.whereTold(table, roles);
      if (where === null) continue;
      for await (const page of here.portions(table, where)) {
        await turn();
        if (!page.some((row) => here.left(table, row, roles).stale)) continue;
        behind.add(table.id);
        break;
      }
    }

    for (const entry of declared) {
      const own = tableOf(view, entry.table);
      if (entry.kind === 'people' && own !== null && own.primaryKey.length > 0) {
        if (reads(own) || entry.copies.some((copy) => reads(tableOf(view, copy.table))) || entry.posted !== undefined) await theirRows(entry, own);
      }
      await unlinkedCopies(entry);
    }
    await removedRows();
    const maybe = onceEach(out.maybe);
    return { ...out, maybe: maybe.slice(0, LISTED), more: out.more + Math.max(0, maybe.length - LISTED) };

    /** Whether a row says by itself that its person was removed. */
    function isSure(own: ResolvedTable, row: Row, who: Roles): boolean {
      const stamp = stampOf({ forgets }, own);
      return here.gone(own, row, who).sure || (stamp !== null && made.has(own.id) && !EMPTY(row[stamp]));
    }

    /** The removed people of one table, with everything that links to them. */
    async function theirRows(entry: DeclaredPeopleTable, own: ResolvedTable): Promise<void> {
      const who = whoOf({ view, forgets }, entry, own);
      const stamped = stampOf({ forgets }, own);
      if (who.size === 0 && stamped === null) return;
      const conditions = [...(who.size === 0 ? [] : [here.whereGone(own, who)]), ...(stamped === null ? [] : [sql<boolean>`${sql.ref(stamped)} is not null`])];
      for await (const page of here.portions(own, sql<boolean>`(${sql.join(conditions, sql` or `)})`)) {
        const sure: RowTarget[] = [];
        const maybe: RowTarget[] = [];
        for (const row of page) {
          if (!here.gone(own, row, who).gone && (stamped === null || EMPTY(row[stamped]))) continue;
          (isSure(own, row, who) ? sure : maybe).push({ connectionId, table: own.id, key: rowKeyOf(own, row) });
        }
        // Nobody knows whether these ever were anybody, and most apps have many (a sale to nobody).
        if (![own, ...entry.copies.map((copy) => tableOf(view, copy.table))].some((table) => table !== null && behind.has(table.id))) maybe.length = 0;
        for (const [people, known] of [[sure, true], [maybe, false]] as const) {
          if (people.length === 0) continue;
          const found = await findPersonRows({ meta, manager: deps.manager, erasedName: names[0]!, now }, { address: '', rows: people, except: [] }, undefined, true);
          for (const database of found.databases) {
            // A row that goes whole is no row to work out again.
            for (const source of database.sources) if (source.whole !== true) await mend(source.table, source.rows.map((one) => ({ row: one.before, roles: one.roles, sure: known })));
            if (known) await removedCopies(database);
          }
          await turn();
        }
      }
    }

    /** The tables of copies with no link to a person, each with what is theirs on it and what says who they are. */
    function unlinked(entry: DeclaredPeopleTable): { table: ResolvedTable; all: DeclaredCopy[]; roles: Map<string, ErasedRole>; who: Map<string, ErasedRole> }[] {
      const tables = new Map<string, DeclaredCopy[]>();
      for (const copy of entry.copies) if (copy.path === undefined && copy.through === undefined) tables.set(copy.table, [...(tables.get(copy.table) ?? []), copy]);
      return [...tables].flatMap(([id, all]) => {
        const table = tableOf(view, id);
        const copies = table !== null && kept.has(table.id) ? all.filter((copy) => copy.evenIfKept === true) : all;
        if (table === null || table.primaryKey.length === 0 || copies.length === 0 || !reads(table)) return [];
        const roles = rolesOf(table, copies);
        const who = whoColumns(table, all.filter((copy) => copy.json !== true && copy.holds !== 'details').map((copy) => copy.column), rolesOf(table, all));
        if (who.size === 0) return [];
        if (!kept.has(table.id)) for (const column of table.columns.values()) if (column.masked && !column.secret && !column.isPrimaryKey && !roles.has(column.name)) roles.set(column.name, 'other');
        return [{ table, all, roles, who }];
      });
    }

    /** Copies with no link to a person: the row alone says that they are gone. */
    async function unlinkedCopies(entry: DeclaredPeopleTable): Promise<void> {
      for (const { table, all, roles, who } of unlinked(entry)) {
        const links = [...new Set(all.flatMap((copy) => (copy.via === null || !table.columns.has(copy.via) ? [] : [copy.via])))];
        const where = sql<boolean>`(${sql.join([here.whereGone(table, who), ...links.map((via) => sql<boolean>`${sql.ref(via)} is null`)], sql` and `)})`;
        for await (const page of here.portions(table, where)) {
          await mend(table, page.flatMap((row) => {
            const is = here.gone(table, row, who);
            return is.gone ? [{ row, roles, sure: is.sure }] : [];
          }));
          await turn();
        }
      }
    }

    /** Copies deleted since, that linked to somebody removed: the row kept of each loses what was worked out. */
    async function removedCopies(database: Parameters<typeof copyLinks>[0]['databases'][number]): Promise<void> {
      const links = copyLinks({ databases: [database] }).flatMap((link) => {
        const [table, parent] = [tableOf(view, link.copyTable), tableOf(view, link.parentTable)];
        if (table === null || kept.has(table.id)) return [];
        const formulas = new Set(formulasFor(table).map(({ column }) => column));
        const columns = link.columns.filter((column) => formulas.has(column));
        const parentKeys = parent === null ? [] : link.parentKeys.filter((key) => !isHeld(parent, key));
        return columns.length === 0 || parentKeys.length === 0 ? [] : [{ ...link, columns, parentKeys }];
      });
      if (links.length === 0) return;
      const { changed, copies } = await scrubRemovedRows(meta, [], links);
      done.removedRows += changed;
      done.audit += await scrubAuditImages(meta, copies);
    }

    /** Rows of a removed person deleted since: only where the row kept of one says so by itself. */
    async function removedRows(): Promise<void> {
      const signs = new Map<string, ((image: Row) => boolean)[]>();
      const sign = (table: ResolvedTable, says: (image: Row) => boolean): void => void signs.set(table.id, [...(signs.get(table.id) ?? []), says]);
      for (const entry of declared) {
        const own = tableOf(view, entry.table);
        if (entry.kind === 'people' && own !== null) {
          const who = whoOf({ view, forgets }, entry, own);
          sign(own, (image) => isSure(own, image, who));
        }
        for (const { table, who } of unlinked(entry)) sign(table, (image) => here.gone(table, image, who).sure);
      }
      for (const { table, roles } of theirs.values()) {
        const says = signs.get(table.id);
        if (says === undefined || !reads(table) || kept.has(table.id)) continue;
        let last = '';
        for (;;) {
          const rows = await meta.db
            .selectFrom('adminium_removed_rows')
            .select(['id', 'entityId', 'image'])
            .where('connectionId', '=', connectionId)
            .where('entityTable', '=', auditEntityKeyPart(table.id))
            .where('id', '>', last)
            .orderBy('id')
            .limit(PORTION)
            .execute();
          const columns = new Map<string, readonly string[]>();
          for (const { id, entityId, image: stored } of rows) {
            const image = readJson<Row | null>(stored);
            if (image === null || typeof image !== 'object' || !says.some((one) => one(image))) continue;
            const left = here.left(table, image, roles);
            if (!left.stale || isHeld(table, entityId) || !nullColumns(image, new Set(left.told))) continue;
            await again(() => meta.db.updateTable('adminium_removed_rows').set({ image: packJson(image) }).where('id', '=', id).execute(), meta.db);
            done.removedRows += 1;
            columns.set(entityId, left.told);
          }
          if (columns.size > 0) done.audit += await scrubAuditImages(meta, [{ connectionId, table: table.id, keys: [...columns.keys()], columns, own: false }]);
          await turn();
          if (rows.length < PORTION) break;
          last = rows.at(-1)!.id;
        }
      }
    }
  }

  /** The databases with rows the list had no room for, once nothing on it is left to decide. */
  async function decidedOn(state: State): Promise<string[]> {
    const out: string[] = [];
    for (const { connection } of state.more ?? []) {
      try {
        const look = await lookAt(deps, connection);
        let open = false;
        for (const one of look === null ? [] : (state.maybe ?? [])) if (!open && one.connection === connection) open = (await stillSays(look!, one)) !== null;
        if (!open) out.push(connection);
      } catch {
        // Not to be read now, or not there any more: asked again at the next hour.
      }
    }
    return out;
  }

  /** The databases said to be away, once each. */
  const saidAway = new Set<string>();

  async function run(): Promise<void> {
    const seen = await once.read();
    if (seen.state?.by != null && now() - seen.state.by.at < CLAIM_MS) return;
    const holds = holdsRepo(meta);
    const before = seen.state?.held ?? [];
    const inForce = new Set(before.length === 0 ? [] : (await holds.active()).map((hold) => hold.id));
    const freed = before.filter((one) => one.holds.some((id) => !inForce.has(id))).map((one) => one.connection);
    const full = seen.state === null ? [] : await decidedOn(seen.state);
    if (seen.state !== null && seen.state.left.length === 0 && freed.length === 0 && full.length === 0) return;
    const databases = (await meta.db.selectFrom('adminium_connections').select('id').orderBy('id').execute()).map((row) => row.id);
    // Those there are at the first start; one connected later has nobody removed before.
    let left = seen.state === null ? databases : databases.filter((id) => seen.state!.left.includes(id) || freed.includes(id) || full.includes(id));
    const can = await readyDatabases(meta);
    const due = left.filter((id) => can.has(id));
    // Nothing to look through now: nothing is claimed, and nothing written every hour.
    if (seen.state !== null && due.length === 0) return;
    const there = (one: { connection: string }): boolean => databases.includes(one.connection);
    let held = before.filter((one) => there(one) && !freed.includes(one.connection));
    let maybe = (seen.state?.maybe ?? []).filter(there);
    let more = (seen.state?.more ?? []).filter(there);
    const right = (seen.state?.right ?? []).filter(there);
    const tries = new Map((seen.state?.tries ?? []).filter(there).map(({ connection, ...one }) => [connection, one]));
    const by = randomUUID();
    let at = now();
    let stamp = seen.stamp;
    const write = async (working: boolean): Promise<void> => {
      const begun = [...tries].filter(([, one]) => Object.values(one).some((count) => count > 0)).map(([connection, one]) => ({ connection, ...one }));
      const said = right.filter((one) => looksAgain({ left, held, more }, one.connection));
      const next: State = {
        left,
        by: working ? { id: by, at: now() } : null,
        ...(held.length === 0 ? {} : { held }),
        ...(begun.length === 0 ? {} : { tries: begun }),
        ...(maybe.length === 0 ? {} : { maybe }),
        ...(more.length === 0 ? {} : { more }),
        ...(said.length === 0 ? {} : { right: said }),
      };
      const moved = await once.write(next, stamp);
      if (moved === null) throw new TakenOver();
      [stamp, at] = [moved, now()];
    };
    await write(due.length > 0);
    // SQLite answers without a pause: the server's other work gets its turn between portions.
    const turn = async (): Promise<void> => {
      await new Promise((next) => setImmediate(next));
      if (now() - at >= BEAT_MS) await write(true);
    };
    for (const [index, connectionId] of due.entries()) {
      const mine = tries.get(connectionId) ?? { times: 0, rows: 0, audit: 0, removedRows: 0 };
      tries.set(connectionId, mine);
      const others = <T extends { connection: string }>(list: readonly T[]): T[] => list.filter((one) => one.connection !== connectionId);
      const inForceBefore = await holds.active();
      let found: Found | null = null;
      try {
        found = await lookThrough(connectionId, mine, new Set(right.map(listId)), turn);
      } catch (error) {
        if (error instanceof TakenOver) throw error;
        if (error instanceof Away) {
          // Nothing of it was read: asked again every hour, and said once.
          if (!saidAway.has(connectionId)) deps.logger?.warn({ err: error.cause, connectionId }, 'privacy: a database could not be looked through for people removed earlier; it is tried again');
          saidAway.add(connectionId);
          await write(index < due.length - 1);
          continue;
        }
        deps.logger?.warn({ err: error, connectionId }, 'privacy: a database could not be looked through to its end for people removed earlier');
      }
      saidAway.delete(connectionId);
      if (found === null || found.refused.length > 0) mine.times += 1;
      const over = (found !== null && found.refused.length === 0) || mine.times >= TRIES;
      if (found !== null) {
        const listed = onceEach([...found.maybe, ...(over ? found.refused : [])]);
        maybe = [...others(maybe), ...listed];
        more = [...others(more), ...(found.more === 0 ? [] : [{ connection: connectionId, count: found.more }])];
        // Those before and after: one placed or lifted meanwhile is among them.
        held = [...others(held), ...(found.held === 0 ? [] : [{ connection: connectionId, holds: [...new Set([...inForceBefore, ...(await holds.active())].map((hold) => hold.id))] }])];
      }
      if (over) {
        left = left.filter((id) => id !== connectionId);
        tries.delete(connectionId);
        const counts = { rows: mine.rows, audit: mine.audit, removedRows: mine.removedRows, held: found?.held ?? 0, refused: found?.refused.length ?? 0, unsure: found === null ? 0 : found.maybe.length + found.more };
        const after = Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));
        if (Object.keys(after).length > 0) {
          await auditRepo(meta).append({ actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: WORKED_OUT_AGAIN, connectionId, changes: { after } }, now());
          deps.logger?.info?.({ connectionId, ...after }, 'privacy: what was worked out from people removed earlier was worked out again');
        }
      }
      await write(index < due.length - 1);
    }
  }

  let running: Promise<void> | null = null;
  return {
    /** Looks through what is left to look through. Never throws. */
    settle: () =>
      (running ??= run()
        .catch((error: unknown) => {
          if (!(error instanceof TakenOver)) deps.logger?.warn({ err: error }, 'privacy: people removed earlier could not be looked through');
        })
        .finally(() => {
          running = null;
        })),
  };
}
