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
 * A removed person cannot be looked up any more, so their rows are told by
 * what a removal leaves:
 *  - on a people table, a row whose address, name and number are all blank,
 *    or one with the app's own "deleted at" stamp;
 *  - every copy that links to such a row, as the erasure finds them;
 *  - a copy with no link (a sample asked for on a page), when its address,
 *    name and number are all blank.
 * A row that never had a name looks the same as an emptied one. So where
 * nothing else says "removed" (the stamp, the value or the words an erasure
 * writes), only a row whose worked-out text still says something its blank
 * fields no longer do is touched: that text is what was left behind.
 *
 * A column is worked out again only when everything of theirs it reads is
 * blank, and never filled where it was empty. A table the law keeps stays as
 * the erasure leaves it, and a row on hold is not touched.
 *
 * ─── The log ──────────────────────────────────────────────────────────────
 *
 * The audit log and the removed rows lose the old text of those columns, as
 * they do in a removal. One entry a database says how many rows it was, and
 * nothing of what they said.
 */
import { randomUUID } from 'node:crypto';

import type { Dialect } from '@adminium/engine';
import { auditEntityKeyPart, auditRepo, connectionTenantConfig, holdsRepo, isRowHeld, packJson, readJson, type HeldKeys, type MetaDb, type SettingValue } from '@adminium/meta';
import { BUILTIN_LOCALE_IDS } from '@adminium/i18n';
import { sql, type Kysely } from 'kysely';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import type { ColumnFormula } from '../crud/column-rules.js';
import { touchedFormulas } from '../crud/formulas.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import type { EmailLogger } from '../email/send.js';
import { CLAIM_MS, onceState } from '../meta/once-state.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredCopy, DeclaredPeopleTable } from '../people/declared.js';
import { peopleTablesOf } from '../people/tables-of.js';
import { forgetOf, forgetsOn } from '../public-api/forgets-on.js';
import { again } from './again.js';
import { phoneColumnsOf } from './copy-rows.js';
import { nullColumns, scrubAuditImages, type ImageTarget } from './erase-meta.js';
import { appsByDatabase, findPersonRows, formulasFor, isText, ownColumns, pkOf, workedOut } from './erase-rows.js';
import { alreadyBlank, canBlank, columnFacts, isErasedToken, type ErasedRole } from './erase-values.js';
import { tableOf, type RowTarget } from './reading.js';
import { erasedNameOf, keptTablesOf } from './sources.js';

const SETTING = 'privacy.workedOutAgain';
type State = NonNullable<SettingValue<typeof SETTING>>;
type Db = Kysely<SourceDatabase>;
type Roles = ReadonlyMap<string, ErasedRole>;

/** How many rows are read at a time. */
export const PORTION = 200;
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
interface Left {
  /** What is written, bound for the database. */
  values: Row;
  /** The texts worked out from what is blank: the log loses them. */
  told: string[];
  /** A text says something its blank fields do not: nothing but a removal leaves one. */
  stale: boolean;
}
const NOTHING: Left = { values: {}, told: [], stale: false };

const EMPTY = (value: unknown): boolean => value === null || value === undefined;

/** The roles of declared copies, by column. */
const rolesOf = (table: ResolvedTable, copies: readonly DeclaredCopy[]): Map<string, ErasedRole> =>
  new Map(copies.flatMap((copy) => (table.columns.has(copy.column) ? [[copy.column, copy.json === true ? 'json' : copy.holds === 'email' ? 'email' : copy.holds === 'name' ? 'name' : 'other'] as const] : [])));

/** Of what is theirs, the columns nobody works out: what the others are worked out from. */
const typed = (table: ResolvedTable, roles: Roles): Map<string, ErasedRole> => {
  const made = new Set(formulasFor(table).map(({ column }) => column));
  return new Map([...roles].filter(([column]) => !made.has(column)));
};

/** Whether something is worked out from what is theirs. */
const toldBy = (table: ResolvedTable, roles: Roles): boolean => touchedFormulas(formulasFor(table), typed(table, roles).keys()).length > 0;

/** The columns that say who somebody is: a full name worked out from two others is those two. */
function whoColumns(table: ResolvedTable, columns: readonly (string | null | undefined)[], roles: Roles): Map<string, ErasedRole> {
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
class Reading {
  constructor(
    readonly connectionId: string,
    readonly view: SnapshotView,
    readonly db: Db,
    readonly dialect: Dialect,
    readonly currency: string | null,
    /** "Erased person" in every language: the install's may have changed since. */
    readonly names: readonly string[],
    readonly held: HeldKeys,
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

  /** One row, read again holding it and written: whether anything of it still was as it was found. */
  async write(table: ResolvedTable, pk: Row, roles: Roles): Promise<boolean> {
    return again(() =>
      this.db.transaction().execute(async (trx) => {
        let query = trx.selectFrom(table.id as never).selectAll();
        for (const [column, value] of Object.entries(pk)) query = query.where(sql.ref(column), '=', value as never);
        if (this.dialect !== 'sqlite') query = query.forUpdate();
        const row = (await query.executeTakeFirst()) as Row | undefined;
        const { values } = row === undefined ? NOTHING : this.left(table, row, roles);
        if (Object.keys(values).length === 0) return false;
        let update = trx.updateTable(table.id as never).set(values as never);
        for (const [column, value] of Object.entries(pk)) update = update.where(sql.ref(column), '=', value as never);
        await update.execute();
        return true;
      }),
    );
  }
}

interface Counts {
  rows: number;
  audit: number;
  removedRows: number;
  held: number;
}

/** Another server has taken the work over. */
class TakenOver extends Error {}

export function createWorkedOutAgain(deps: WorkedOutAgainDeps): { settle(): Promise<void> } {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const once = onceState(meta, SETTING, now);

  /** One database looked through. `turn`: between two portions. */
  async function lookThrough(connectionId: string, turn: () => Promise<void>): Promise<Counts> {
    const counts: Counts = { rows: 0, audit: 0, removedRows: 0, held: 0 };
    const apps = (await appsByDatabase(meta, undefined)).get(connectionId) ?? [];
    if (apps.length === 0) return counts;
    const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
    const declared = await peopleTablesOf(meta).all(connectionId, view.model);
    /** What of a table is theirs, whoever declares it. */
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
    const reads = (table: ResolvedTable | null): boolean => {
      const roles = table === null ? undefined : theirs.get(table.id)?.roles;
      return table !== null && roles !== undefined && toldBy(table, roles);
    };
    // Most databases work nothing out of what is a person's.
    if (![...theirs.values()].some(({ table }) => reads(table))) return counts;

    const { db, dialect } = await deps.manager.data(connectionId);
    const names = await Promise.all(BUILTIN_LOCALE_IDS.map((locale) => erasedNameOf(meta, locale)));
    const here = new Reading(connectionId, view, db, dialect, (await connectionTenantConfig(meta, connectionId))?.currency ?? null, [...new Set(names)], await holdsRepo(meta).heldKeys());
    const kept = await keptTablesOf(meta, connectionId, apps, view);

    /** Writes the rows of one table and takes the old text from the log. `sure`: they are a removed person's whatever they say. */
    const mend = async (table: ResolvedTable, rows: readonly { row: Row; roles: Roles; sure: boolean }[]): Promise<void> => {
      const columns = new Map<string, readonly string[]>();
      for (const { row, roles, sure } of rows) {
        const left = here.left(table, row, roles);
        if (left.told.length + Object.keys(left.values).length === 0 || !(sure || left.stale)) continue;
        const key = rowKeyOf(table, row);
        if (isRowHeld(here.held, connectionId, table.id, key)) {
          if (Object.keys(left.values).length > 0) counts.held += 1;
          continue;
        }
        if (Object.keys(left.values).length > 0 && (await here.write(table, pkOf(table, row), roles))) counts.rows += 1;
        if (left.told.length > 0) columns.set(key, left.told);
      }
      if (columns.size > 0) counts.audit += await scrubAuditImages(meta, [{ connectionId, table: table.id, keys: [...columns.keys()], columns, own: false } satisfies ImageTarget]);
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
    counts.removedRows = await removedRows();
    return counts;

    /** The removed people of one table, with everything that links to them. */
    async function theirRows(entry: DeclaredPeopleTable, own: ResolvedTable): Promise<void> {
      const roles = ownColumns(view, own, entry, forgets);
      const first = entry.firstName !== null && typeof entry.firstName === 'object' ? entry.firstName.column : null;
      const who = whoColumns(own, [entry.email, entry.signIn, entry.name, first, ...phoneColumnsOf(own, entry.phone)], roles);
      const stamp = forgetOf(forgets, own.id)?.stamp;
      const stamped = stamp !== undefined && own.columns.has(stamp) ? stamp : null;
      if (who.size === 0 && stamped === null) return;
      const conditions = [...(who.size === 0 ? [] : [here.whereGone(own, who)]), ...(stamped === null ? [] : [sql<boolean>`${sql.ref(stamped)} is not null`])];
      for await (const page of here.portions(own, sql<boolean>`(${sql.join(conditions, sql` or `)})`)) {
        const sure: RowTarget[] = [];
        const maybe: RowTarget[] = [];
        for (const row of page) {
          const is = here.gone(own, row, who);
          const byStamp = stamped !== null && !EMPTY(row[stamped]);
          if (!is.gone && !byStamp) continue;
          (is.sure || byStamp || (!kept.has(own.id) && here.left(own, row, roles).stale) ? sure : maybe).push({ connectionId, table: own.id, key: rowKeyOf(own, row) });
        }
        // Nobody knows whether these ever were anybody, and most apps have many (a sale to nobody).
        if (!entry.copies.some((copy) => behind.has(tableOf(view, copy.table)?.id ?? ''))) maybe.length = 0;
        for (const [people, known] of [[sure, true], [maybe, false]] as const) {
          if (people.length === 0) continue;
          const found = await findPersonRows({ meta, manager: deps.manager, erasedName: names[0]!, now }, { address: '', rows: people, except: [] }, undefined, true);
          for (const database of found.databases) {
            // A row that goes whole is no row to work out again.
            for (const source of database.sources) if (source.whole !== true) await mend(source.table, source.rows.map((one) => ({ row: one.before, roles: one.roles, sure: known })));
          }
          await turn();
        }
      }
    }

    /** Copies with no link to a person: the row alone says that they are gone. */
    async function unlinkedCopies(entry: DeclaredPeopleTable): Promise<void> {
      const tables = new Map<string, DeclaredCopy[]>();
      for (const copy of entry.copies) if (copy.path === undefined && copy.through === undefined) tables.set(copy.table, [...(tables.get(copy.table) ?? []), copy]);
      for (const [id, all] of tables) {
        const table = tableOf(view, id);
        const copies = table !== null && kept.has(table.id) ? all.filter((copy) => copy.evenIfKept === true) : all;
        if (table === null || table.primaryKey.length === 0 || copies.length === 0 || !reads(table)) continue;
        const roles = rolesOf(table, copies);
        const who = whoColumns(table, all.filter((copy) => copy.json !== true && copy.holds !== 'details').map((copy) => copy.column), rolesOf(table, all));
        if (who.size === 0) continue;
        if (!kept.has(table.id)) for (const column of table.columns.values()) if (column.masked && !column.secret && !column.isPrimaryKey && !roles.has(column.name)) roles.set(column.name, 'other');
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

    /** Rows deleted since: the row kept of one says by itself that a text was left behind. */
    async function removedRows(): Promise<number> {
      let changed = 0;
      for (const { table, roles } of theirs.values()) {
        if (!reads(table) || kept.has(table.id)) continue;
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
            if (image === null || typeof image !== 'object') continue;
            const left = here.left(table, image, roles);
            if (!left.stale || isRowHeld(here.held, connectionId, table.id, entityId) || !nullColumns(image, new Set(left.told))) continue;
            await again(() => meta.db.updateTable('adminium_removed_rows').set({ image: packJson(image) }).where('id', '=', id).execute(), meta.db);
            changed += 1;
            columns.set(entityId, left.told);
          }
          if (columns.size > 0) counts.audit += await scrubAuditImages(meta, [{ connectionId, table: table.id, keys: [...columns.keys()], columns, own: false }]);
          await turn();
          if (rows.length < PORTION) break;
          last = rows.at(-1)!.id;
        }
      }
      return changed;
    }
  }

  async function run(): Promise<void> {
    const seen = await once.read();
    if (seen.state !== null && seen.state.left.length === 0) return;
    if (seen.state?.by != null && now() - seen.state.by.at < CLAIM_MS) return;
    const databases = (await meta.db.selectFrom('adminium_connections').select('id').orderBy('id').execute()).map((row) => row.id);
    // Those there are at the first start; one connected later has nobody removed before.
    let state: State = { left: seen.state === null ? databases : seen.state.left.filter((id) => databases.includes(id)), by: null };
    const by = randomUUID();
    let at = now();
    let stamp = seen.stamp;
    const write = async (next: State): Promise<void> => {
      const moved = await once.write(next, stamp);
      if (moved === null) throw new TakenOver();
      [state, stamp, at] = [next, moved, now()];
    };
    const claimed = (left: string[]): State => ({ left, by: left.length === 0 ? null : { id: by, at: now() } });
    await write(claimed(state.left));
    // SQLite answers without a pause: the server's other work gets its turn between portions.
    const turn = async (): Promise<void> => {
      await new Promise((next) => setImmediate(next));
      if (now() - at >= BEAT_MS) await write(claimed(state.left));
    };
    for (const connectionId of state.left) {
      try {
        const counts = await lookThrough(connectionId, turn);
        const after = Object.fromEntries(Object.entries(counts).filter(([, count]) => count > 0));
        if (Object.keys(after).length > 0) {
          await auditRepo(meta).append({ actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: WORKED_OUT_AGAIN, connectionId, changes: { after } }, now());
          deps.logger?.info?.({ connectionId, ...after }, 'privacy: what was worked out from people removed earlier was worked out again');
        }
        await write(claimed(state.left.filter((id) => id !== connectionId)));
      } catch (error) {
        if (error instanceof TakenOver) throw error;
        deps.logger?.warn({ err: error, connectionId }, 'privacy: a database could not be looked through for people removed earlier; it is tried again');
      }
    }
    // What could not be read is another run's.
    if (state.by !== null) await write({ ...state, by: null });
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
