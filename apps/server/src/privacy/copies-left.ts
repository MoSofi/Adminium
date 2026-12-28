// SPDX-License-Identifier: MIT
/**
 * WHAT AN ADD-ON STILL HOLDS OF PEOPLE REMOVED WHILE IT DIDN'T SAY WHAT ITS
 * ROWS HOLD, LOOKED FOR ONCE.
 *
 * An app hands an order to an add-on, and a removal reaches the add-on's rows
 * by what its manifest says they hold (`holdsPeople`). One that didn't say so,
 * or was switched off and too old while the app went on, kept the name, the
 * address and the door of whoever was removed meanwhile. Once a version says it,
 * this looks through the people removed already, one time for each add-on and
 * each time it says something else, and empties what is left of them.
 *
 * ─── What is certain ───────────────────────────────────────────────────────
 *
 * By itself this writes only what a removal today would have written, and only
 * where both rows say so:
 *  - the person was removed: their row holds nothing that says who they were,
 *    and a sign a removal alone leaves (`worked-out-again.ts`);
 *  - the row that was handed over is theirs, and says so too. It was emptied
 *    with them; or the law keeps it (or its app declares no copy on it), it still
 *    says the name that the add-on's row says, and it was last handed over before
 *    the app wrote down that they were removed.
 *
 * Whatever is less than that is on the list on "A person's data", for somebody
 * who may erase people to decide on (`maybe-removed.ts`): two orders in one stop,
 * an order that is gone, a sale whose fields are blank and nobody knows why.
 * A row handed over again with somebody's details since is nobody's of those.
 * The list has room for so many rows of an app, what was made of one order
 * always together. The rest is counted, and looked for again once those on it
 * are decided, until none is left; a row that was asked about once stays until
 * somebody decides, and new ones make room.
 *
 * A HOLD on the person, on the row handed over or on the add-on's keeps it all;
 * it is looked at again when one there ends. NEVER a database Adminium doesn't
 * write to, nor a paused one, nor a table the law keeps.
 *
 * What a row lets go of, its files and its words in the log, is written down
 * before the row is emptied (`let-go.ts`), so a server that stops in between
 * leaves none of it.
 */
import { createHash, randomUUID } from 'node:crypto';

import { auditRepo, connectionTenantConfig, holdsRepo, isRowHeld, sharedRowsRepo, type EnqueueJobInput, type HeldKeys, type SettingValue } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';

import { canonicalJson } from '../apps/canonical-json.js';
import type { SourceDatabase } from '../connections/manager.js';
import { withNamedLocks } from '../crud/capacity/locks.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { pkLabel } from '../crud/records.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { lastHandedOver, postedColumns, postedRole, postedRows, theirsOf, type PostedPeople, type PostedTable, type TheirSource } from '../ledgers/copies-by-receipt.js';
import { CLAIM_MS, onceState } from '../meta/once-state.js';
import { rowKeyOf } from '../payments/payables.js';
import type { DeclaredCopy, DeclaredPeopleTable } from '../people/declared.js';
import { createPeopleTables } from '../people/tables-of.js';
import { forgetsOn } from '../public-api/forgets-on.js';
import { holdsLock } from '../retention/hold-now.js';
import { inList, linkColumnsOf, theirCopyRows } from './copy-rows.js';
import { appsByDatabase, blankRow, pkOf } from './erase-rows.js';
import { canBlank, columnFacts, type ErasedRole } from './erase-values.js';
import type { ForgottenRow } from './forget-choice.js';
import { filesOf, letGoOf, noteLetGo, type LetGoDeps } from './let-go.js';
import { rowsByKey, tableOf } from './reading.js';
import type { AppScope } from './scope.js';
import { keptTablesOf } from './sources.js';
import { erasedNames, listId, LISTED, madeTables, Reading, readyDatabases, rolesOf, stampOf, TRIES, typed, whoColumns, whoOf, type Look, type WorkedOutAgainDeps } from './worked-out-again.js';

export const COPIES_LEFT = 'privacy.copiesLeft';
export type CopiesState = NonNullable<SettingValue<typeof COPIES_LEFT>>;
/** A row for the list: its key, the columns that may be somebody's, and the app's row it was made of. */
export type MaybeCopy = NonNullable<CopiesState['maybe']>[number];
/** What the entry of one look is called in the audit log. */
export const COPIES_EMPTIED = 'privacy.erase.copies-left';
const BEAT_MS = CLAIM_MS / 5;

export interface CopiesLeftDeps extends Pick<WorkedOutAgainDeps, 'meta' | 'manager' | 'logger' | 'now'> {
  letGo: Pick<LetGoDeps, 'storage' | 'calendars' | 'changed'>;
  enqueue: (job: EnqueueJobInput) => Promise<unknown>;
}

const isSet = (value: unknown): boolean => value !== null && value !== undefined && String(value).trim() !== '';
const said = (value: unknown): string => String(value).trim().toLowerCase();

/** One database as this reads it, with the people entries that are handed to an add-on. */
export interface CopiesLook extends Pick<Look, 'view' | 'forgets' | 'kept' | 'names'> {
  connectionId: string;
  here: Reading;
  declared: DeclaredPeopleTable[];
  made: ReadonlySet<string>;
}

/** Null where no app hands its people to an add-on that says what it holds. `scope`: only what these installs declare. */
export async function lookAtCopies(deps: Pick<CopiesLeftDeps, 'meta' | 'manager'>, connectionId: string, scope?: AppScope): Promise<CopiesLook | null> {
  const { meta } = deps;
  const apps = (await appsByDatabase(meta, scope)).get(connectionId) ?? [];
  if (apps.length === 0) return null;
  const view = await loadSnapshotView(meta, connectionId, { forPrivacy: true });
  // Read anew: an add-on may have been updated a moment ago.
  const declared = (await createPeopleTables(meta).all(connectionId, view.model)).filter((entry) => entry.kind === 'people' && (entry.posted ?? []).length > 0 && apps.some((app) => app.appKey === entry.appKey));
  if (declared.length === 0) return null;
  const { db, dialect } = await deps.manager.data(connectionId);
  const names = await erasedNames(meta);
  const here = new Reading(connectionId, view, db, dialect, (await connectionTenantConfig(meta, connectionId))?.currency ?? null, names, await holdsRepo(meta).heldKeys(), false);
  return { connectionId, view, here, declared, forgets: await forgetsOn(meta, connectionId), kept: await keptTablesOf(meta, connectionId, apps, view), names, made: await madeTables(meta, connectionId, view) };
}

/** Each add-on people are handed to, with a hash of what it says that its rows hold of them. */
export function saidByAddOns(look: CopiesLook): Map<string, string> {
  const by = new Map<string, unknown[]>();
  for (const entry of look.declared) {
    for (const posted of entry.posted!) by.set(posted.addOn, [...(by.get(posted.addOn) ?? []), [entry.appKey, entry.ref, posted.posting, posted.source, posted.tables.map(({ table, columns }) => [table, columns])]]);
  }
  return new Map([...by].map(([addOn, all]) => [addOn, createHash('sha256').update(canonicalJson(all)).digest('hex')]));
}

/** One of the add-on's rows that still says something. */
export interface Copy {
  table: ResolvedTable;
  row: Row;
  columns: Map<string, ErasedRole>;
  /** The row goes as a whole. */
  whole: boolean;
  /** Another order is on it as well, or nobody can say whose all of it is. */
  shared: boolean;
}
interface Found extends Copy {
  posted: PostedPeople;
  held: PostedTable;
  doubt: boolean;
  /** Made by a receipt of its own; the others only link to one that is. */
  own: boolean;
  /** Names the person's row by its key. */
  named: boolean;
  /** The key of the app's row it was made of. */
  from: string | null;
}

/** Whether anything goes when a row is emptied. */
const goes = (look: CopiesLook, table: ResolvedTable, row: Row, columns: ReadonlyMap<string, ErasedRole>): boolean =>
  Object.keys(blankRow(table, row, columns, look.here.dialect, look.names[0]!, new Map(), look.here.currency).values).length > 0;

/** What each text of a row becomes when it is emptied, for somebody to read; null: nothing. A column that can't be emptied is not there. */
export function wouldBe(look: CopiesLook, copy: Copy): Map<string, string | null> {
  if (copy.whole) return new Map([...copy.columns.keys()].map((column) => [column, null]));
  const { values } = blankRow(copy.table, copy.row, copy.columns, look.here.dialect, look.names[0]!, new Map(), look.here.currency);
  return new Map(Object.entries(values).map(([column, value]) => [column, copy.columns.get(column) === 'name' && isSet(value) ? String(value) : null]));
}

interface Handed {
  entry: DeclaredPeopleTable;
  posted: PostedPeople;
  /** The keys of the person's rows; none where nothing but the row handed over is known. */
  pks: readonly unknown[];
  /** The app's rows of a table that are theirs. */
  rowsOf: (tableId: string) => readonly TheirSource[];
}

/** The rows the add-on made of these, as far as they still say something. */
async function copiesOf(deps: Pick<CopiesLeftDeps, 'meta'>, look: CopiesLook, handed: Handed): Promise<Found[]> {
  const { view, here, connectionId } = look;
  const { entry, posted } = handed;
  const notes = sharedRowsRepo(deps.meta);
  const keys = new Set(handed.pks.map(String));
  const reached = await postedRows({
    db: here.db,
    view,
    posted,
    theirRowsOf: handed.rowsOf,
    othersOn: (id, row) => id === tableOf(view, entry.table)?.id || entry.copies.some((copy) => copy.table === id && copy.through === undefined && (copy.path !== undefined || (copy.via !== null && isSet(row[copy.via]) && !keys.has(String(row[copy.via]))))),
    tableOf: (id) => tableOf(view, id),
    address: '',
    pks: handed.pks,
    known: new Set(),
    own: new Set(),
    shared: { of: notes.of.bind(notes), where: notes.where.bind(notes), connectionId },
    detailsOf: (id, row) => entry.copies.flatMap((copy) => (copy.table === id && copy.through === undefined && ['name', 'email', 'phone'].includes(copy.holds) ? [row[copy.column]] : [])),
  });
  const out: Found[] = [];
  for (const { table, held, rows } of reached) {
    const all = postedColumns(table, held, linkColumnsOf(view, table.id));
    if (all.size === 0 || look.kept.has(table.id)) continue;
    const whole = held.columns === 'delete';
    for (const { row, part, unsure, from } of rows) {
      let columns = all;
      let doubt = unsure === true;
      if (part !== null) {
        // Never whole while somebody else is on it.
        if (whole) continue;
        let some = theirsOf(posted, held, [...all.keys()], row, part, keys);
        if (some.length === 0) {
          // What none of the others says is somebody's, and the row that said whose is empty.
          some = part.others === undefined ? [] : [...all.keys()].filter((column) => isSet(row[column]) && !part.others!.has(said(row[column])));
          doubt = true;
        }
        columns = new Map(some.map((column) => [column, all.get(column)!]));
      }
      if (columns.size === 0 || (!whole && !goes(look, table, row, columns))) continue;
      const mine = `${posted.sourceRef} `;
      out.push({
        posted,
        held,
        table,
        row,
        columns,
        whole,
        doubt,
        shared: part !== null || unsure === true,
        own: held.receipt && isSet(row['receipt_id']),
        named: held.names.some((pair) => row[pair.table] === posted.personRef && keys.has(String(row[pair.row]))),
        from: from?.startsWith(mine) === true ? from.slice(mine.length) : null,
      });
    }
  }
  return out;
}

/** Rows of one table by their key, as the receipts name them. */
async function rowsOf(look: CopiesLook, table: ResolvedTable, keys: readonly string[]): Promise<Map<string, Row>> {
  const pk = table.primaryKey[0]!;
  const out = new Map<string, Row>();
  if (keys.length === 0) return out;
  const rows = (await look.here.db.selectFrom(table.id as never).selectAll().where(sql<boolean>`(${sql.join(inList(pk, keys), sql` or `)})`).execute()) as Row[];
  for (const row of rows) out.set(String(row[pk]), row);
  return out;
}

/** What the add-on's row was filled with from the row handed over, of what says who somebody is: the pairs of columns. */
const mapped = (copy: Pick<Found, 'posted' | 'table' | 'columns' | 'own'>, source: ResolvedTable, who: boolean): [string, string][] =>
  copy.own ? [...copy.columns.keys()].flatMap((column) => (source.columns.has(copy.posted.map[column] ?? '') && (!who || ['name', 'email'].includes(postedRole(copy.table, column))) ? [[column, copy.posted.map[column]!] as [string, string]] : [])) : [];

/** The columns of the app's row that are the person's by what the app declares, and can be emptied. */
const theirsOn = (look: CopiesLook, entry: DeclaredPeopleTable, source: ResolvedTable): Map<string, ErasedRole> =>
  new Map([...typed(source, rolesOf(source, entry.copies.filter((copy) => copy.table === source.id && copy.through === undefined)))].filter(([column, role]) => {
    const facts = columnFacts(source, column);
    return facts !== null && facts.logicalType !== 'boolean' && canBlank(facts, role);
  }));

/** Whether the app's row was filled in again, and says of its person what the add-on's rows say: somebody who is there. */
function saysAgain(look: CopiesLook, theirs: ReadonlyMap<string, ErasedRole>, source: ResolvedTable, row: Row, copies: readonly Pick<Found, 'posted' | 'table' | 'columns' | 'own' | 'row'>[]): boolean {
  return copies.some((copy) => mapped(copy, source, false).some(([column, from]) => theirs.has(from) && isSet(row[from]) && !look.here.blank(source, from, theirs.get(from)!, row[from]) && isSet(copy.row[column]) && said(copy.row[column]) === said(row[from])));
}

type Verdict = 'empty' | 'list' | 'leave';

/** Whose rows are judged. `sure`: they were removed; `at`: when, as the app wrote it down. */
interface Whose {
  sure: boolean;
  at: number | null;
}

interface Judged {
  copies: Found[];
  verdict: Verdict;
  source: { table: string; key: string } | null;
}

/** Judges the rows found, together with all that was made of the same row of the app. */
async function judge(look: CopiesLook, entry: DeclaredPeopleTable, own: ResolvedTable | null, whose: Whose, found: readonly Found[], columnsOn: (tableId: string, key: string) => ReadonlySet<string> | null): Promise<Judged[]> {
  const out: Judged[] = [];
  const groups = new Map<string, Found[]>();
  for (const one of found) {
    const id = JSON.stringify([one.posted.posting, one.posted.source, one.from]);
    groups.set(id, [...(groups.get(id) ?? []), one]);
  }
  const { posted } = found[0] ?? {};
  if (posted === undefined) return out;
  const source = tableOf(look.view, posted.source);
  const receipts = tableOf(look.view, posted.receipts);
  if (source === null || receipts === null || source.primaryKey.length !== 1) return out;
  const keys = [...new Set(found.flatMap((one) => (one.from === null ? [] : [one.from])))];
  const rows = await rowsOf(look, source, keys);
  const last = whose.sure ? await lastHandedOver(look.here.db, posted, receipts, keys) : new Map<string, number | null>();
  const declared = theirsOn(look, entry, source);
  for (const copies of groups.values()) {
    const key = copies[0]!.from;
    const row = key === null ? undefined : rows.get(key);
    const verdict = ((): Verdict => {
      // It names their row by its key, whatever became of what it was made of.
      if (whose.sure && copies.every((one) => one.named)) return 'empty';
      if (row === undefined || key === null) return whose.sure ? 'list' : 'leave';
      const handed = last.get(key) ?? null;
      const before = whose.at !== null && handed !== null && handed <= whose.at;
      // Handed over again after they were removed: that may be somebody else.
      const later = whose.at !== null && !before;
      /** The add-on's row says who somebody is where the app's row says nothing any more. */
      const tells = (columns: ReadonlyMap<string, ErasedRole>): boolean => copies.some((copy) => mapped(copy, source, true).some(([column, from]) => columns.has(from) && look.here.blank(source, from, columns.get(from)!, row[from]) && isSet(copy.row[column])));
      if (source.id === own?.id) return whose.sure ? (later ? 'list' : 'empty') : tells(whoOf(look, entry, source)) ? 'list' : 'leave';
      const direct = columnsOn(source.id, key);
      const theirs = look.kept.has(source.id) || direct === null ? new Map<string, ErasedRole>() : new Map([...declared].filter(([column]) => direct.has(column)));
      if (theirs.size > 0) {
        const blank = [...theirs].every(([column, role]) => look.here.blank(source, column, role, row[column]));
        if (!whose.sure) return blank && tells(theirs) ? 'list' : 'leave';
        if (blank) return later ? 'list' : 'empty';
        return saysAgain(look, theirs, source, row, copies) ? 'leave' : 'list';
      }
      const pairs = copies.flatMap((copy) => mapped(copy, source, true).filter(([column]) => isSet(copy.row[column])).map(([column, from]) => said(copy.row[column]) === said(row[from] ?? '')));
      // The law keeps their order, so it can't tell. Somebody whose own row says nothing, and an order that names them.
      if (!whose.sure) return pairs.length > 0 ? 'list' : 'leave';
      return before && pairs.length > 0 && pairs.every(Boolean) ? 'empty' : 'list';
    })();
    if (verdict === 'leave') continue;
    const [clear, doubt] = [copies.filter((one) => !one.doubt), copies.filter((one) => one.doubt)];
    const from = key === null ? null : { table: source.id, key: row === undefined ? key : rowKeyOf(source, row) };
    if (clear.length > 0) out.push({ copies: clear, verdict, source: from });
    if (doubt.length > 0) out.push({ copies: doubt, verdict: 'list', source: from });
  }
  return out;
}

export interface Emptied {
  rows: number;
  held: number;
  /** Changed since they were found, or gone. */
  changed: number;
}

/**
 * Empties the given rows in one transaction, each read again and as it was
 * found, under the lock that placing a hold takes. `beside`: the rows a hold
 * on which keeps them too.
 */
export async function emptyCopies(deps: CopiesLeftDeps, look: CopiesLook, copies: readonly Copy[], beside: readonly { table: string; key: string }[]): Promise<Emptied> {
  const { meta } = deps;
  const { here, connectionId } = look;
  const erased = look.names[0]!;
  const blankOf = (copy: Copy, row: Row) => blankRow(copy.table, row, copy.columns, here.dialect, erased, new Map(), here.currency);
  const at = (deps.now ?? Date.now)();
  const forgotten = copies.map((copy): ForgottenRow & { copy: Copy } => ({ copy, table: copy.table, key: rowKeyOf(copy.table, copy.row), before: copy.row, emptied: copy.whole ? [...copy.columns.keys()] : blankOf(copy, copy.row).columns }));
  const out: Emptied = { rows: 0, held: 0, changed: 0 };
  const isKept = (held: HeldKeys): boolean => [...beside, ...forgotten.map((one) => ({ table: one.table.id, key: one.key }))].some((one) => isRowHeld(held, connectionId, one.table, one.key));
  /** A row somebody else is on too, while there is a hold on anybody here: nobody can say that it isn't theirs. */
  const inDoubt = async (): Promise<boolean> => copies.some((copy) => copy.shared) && (await holdsRepo(meta).active()).some((hold) => hold.connectionId === connectionId);
  if (isKept(await holdsRepo(meta).heldKeys()) || (await inDoubt())) return { ...out, held: copies.length };
  const files = new Map<string, string[]>();
  for (const one of forgotten) files.set(JSON.stringify([one.table.id, one.key]), await filesOf(meta, connectionId, [one]));
  await noteLetGo(meta, deps.enqueue, connectionId, forgotten, at);
  const done = await withNamedLocks({ db: here.db as Kysely<SourceDatabase>, dialect: here.dialect }, [holdsLock(connectionId)], async (tx) => {
    const db = tx as unknown as Kysely<SourceDatabase>;
    if (isKept(await holdsRepo(meta).heldKeys()) || (await inDoubt())) return null;
    const gone: typeof forgotten = [];
    // What goes whole goes from the end: a photo before what it hangs on.
    for (const one of [...forgotten.filter((entry) => !entry.copy.whole), ...forgotten.filter((entry) => entry.copy.whole).reverse()]) {
      const pk = Object.entries(pkOf(one.table, one.before));
      let read = db.selectFrom(one.table.id as never).selectAll();
      for (const [column, value] of pk) read = read.where(sql.ref(column), '=', value as never);
      if (here.dialect !== 'sqlite') read = read.forUpdate();
      const row = (await read.executeTakeFirst()) as Row | undefined;
      if (row === undefined || [...one.copy.columns.keys()].some((column) => canonicalJson(row[column] ?? null) !== canonicalJson(one.before[column] ?? null))) continue;
      if (one.copy.whole) {
        let query = db.deleteFrom(one.table.id as never);
        for (const [column, value] of pk) query = query.where(sql.ref(column), '=', value as never);
        await query.execute();
      } else {
        const { values } = blankOf(one.copy, row);
        if (Object.keys(values).length === 0) continue;
        let query = db.updateTable(one.table.id as never).set(values as never);
        for (const [column, value] of pk) query = query.where(sql.ref(column), '=', value as never);
        await query.execute();
      }
      gone.push(one);
    }
    return gone;
  });
  if (done === null) return { ...out, held: copies.length };
  for (const table of new Set(done.map((one) => one.table))) await sharedRowsRepo(meta).forget(connectionId, table.id, done.flatMap((one) => (one.table === table && !one.copy.shared ? [pkLabel(table, one.before)] : [])));
  // What fails here is done by the job that was written down.
  const failed = (error: unknown, what: string): void => deps.logger?.warn({ err: error, what }, 'privacy: what an add-on\'s rows let go of could not all be removed; tried again later');
  await letGoOf({ ...deps.letGo, meta, manager: deps.manager, now: () => at, failed }, connectionId, done, done.flatMap((one) => files.get(JSON.stringify([one.table.id, one.key])) ?? []));
  return { ...out, rows: done.length, changed: forgotten.length - done.length };
}

/** A listed row as it stands, or null when there is nothing to decide on it: it is on hold, gone or empty, or its order says the same of somebody again. `beside`: the rows a hold on which keeps it too. `heldToo`: one on hold, or that the law keeps by now, counts as there. */
export async function stillLeft(look: CopiesLook, one: MaybeCopy, heldToo = false): Promise<(Copy & { beside: { table: string; key: string }[] }) | null> {
  const table = tableOf(look.view, one.table);
  const isHeld = (id: string, key: string): boolean => !heldToo && isRowHeld(look.here.held, one.connection, id, key);
  if (table === null || (!heldToo && look.kept.has(table.id)) || isHeld(table.id, one.key)) return null;
  for (const entry of look.declared) {
    if (entry.appKey !== one.app) continue;
    for (const posted of entry.posted!) {
      const held = posted.addOn === one.addOn ? posted.tables.find((candidate) => candidate.table === one.table) : undefined;
      if (held === undefined || (one.source !== null && one.source.table !== posted.source)) continue;
      const row = (await rowsByKey(look.here.db, table, one.key))[0];
      if (row === undefined) return null;
      const all = postedColumns(table, held, linkColumnsOf(look.view, table.id));
      const columns = new Map([...all].filter(([column]) => one.columns.includes(column)));
      const whole = held.columns === 'delete';
      if (columns.size === 0 || (!whole && !goes(look, table, row, columns))) return null;
      const source = one.source === null ? null : tableOf(look.view, one.source.table);
      const beside: { table: string; key: string }[] = [];
      if (source !== null) {
        beside.push({ table: source.id, key: one.source!.key });
        const handed = (await rowsByKey(look.here.db, source, one.source!.key))[0];
        // Whom it links to: somebody may be on hold whose order is not among what a hold writes down.
        const own = tableOf(look.view, entry.table);
        for (const copy of handed === undefined || own === null ? [] : entry.copies) if (copy.table === source.id && copy.through === undefined && copy.path === undefined && copy.via !== null && isSet(handed![copy.via])) beside.push({ table: own!.id, key: String(handed![copy.via]) });
        if (beside.some((other) => isHeld(other.table, other.key))) return null;
        if (handed !== undefined && !look.kept.has(source.id) && saysAgain(look, theirsOn(look, entry, source), source, handed, [{ posted, table, columns, row, own: held.receipt && isSet(row['receipt_id']) }])) return null;
      }
      return { table, row, columns, whole, shared: [...all.keys()].some((column) => !columns.has(column) && isSet(row[column])), beside };
    }
  }
  return null;
}

/** Another server has taken the work over. */
class TakenOver extends Error {}
/** The database does not answer. */
class Away extends Error {}

interface Outcome {
  rows: number;
  held: number;
  refused: number;
  maybe: MaybeCopy[];
  /** Those the list has no room for, by app. */
  more: Map<string, number>;
}

export function createCopiesLeft(deps: CopiesLeftDeps): { settle(): Promise<void> } {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const once = onceState(meta, COPIES_LEFT, now);

  /** One add-on on one database. `right`: the rows somebody said are right; `before`: those on the list already. `pause`: between two people. */
  async function lookThrough(look: CopiesLook, addOn: string, right: ReadonlySet<string>, before: readonly MaybeCopy[], pause: () => Promise<void>): Promise<Outcome> {
    const { view, here, connectionId } = look;
    const out: Outcome = { rows: 0, held: 0, refused: 0, maybe: [], more: new Map() };
    const listed = new Map<string, MaybeCopy>();
    const asked = new Set(before.map(listId));
    /**
     * What was made of one row is never parted: once a stop is empty, its
     * hand-over is no longer found by itself. `rows`: those nobody was asked
     * about before. `stays`: somebody was asked about another one of them.
     */
    const groups = new Map<string, { app: string; rows: Map<string, MaybeCopy>; stays: boolean }>();
    const groupOf = (one: MaybeCopy): string => JSON.stringify([one.app, ...(one.source === null ? [one.table, one.key] : [one.source.table, one.source.key, true])]);
    const add = (all: Map<string, MaybeCopy>, one: MaybeCopy): void => {
      const known = all.get(listId(one));
      all.set(listId(one), known === undefined ? one : { ...known, columns: [...new Set([...known.columns, ...one.columns])] });
    };
    const list = (app: string, source: MaybeCopy['source'], copies: readonly Found[]): void => {
      for (const { table, row, columns } of copies) {
        const one = { connection: connectionId, addOn, app, table: table.id, key: rowKeyOf(table, row), columns: [...columns.keys()].filter((column) => isSet(row[column])), source };
        const id = listId(one);
        if (right.has(id) || one.columns.length === 0) continue;
        const key = groupOf(one);
        let group = groups.get(key);
        if (group === undefined) groups.set(key, (group = { app, rows: new Map(), stays: false }));
        if (asked.has(id)) {
          group.stays = true;
          add(listed, one);
        } else add(group.rows, one);
      }
    };
    /** Does what was judged; `person`: the removed person's own row, where there is one. */
    const settle = async (app: string, judged: readonly Judged[], person: { table: string; key: string } | null): Promise<void> => {
      for (const { copies, verdict, source } of judged) {
        const free = copies.filter((one) => !right.has(listId({ connection: connectionId, table: one.table.id, key: rowKeyOf(one.table, one.row) })));
        if (free.length === 0) continue;
        const beside = [...(source === null ? [] : [source]), ...(person === null ? [] : [person])];
        if (verdict === 'list') {
          here.held = await holdsRepo(meta).heldKeys();
          if ([...beside, ...free.map((one) => ({ table: one.table.id, key: rowKeyOf(one.table, one.row) }))].some((one) => isRowHeld(here.held, connectionId, one.table, one.key))) out.held += free.length;
          else list(app, source, free);
          continue;
        }
        try {
          const done = await emptyCopies(deps, look, free, beside);
          out.rows += done.rows;
          out.held += done.held;
        } catch (error) {
          await alive();
          // Never the error itself: a database repeats the row in it.
          if (out.refused === 0) deps.logger?.warn({ connectionId, addOn, code: (error as { code?: unknown } | null)?.code }, 'privacy: the database refused an add-on\'s row of somebody removed earlier; it is on the list on the privacy page');
          out.refused += free.length;
          list(app, source, free);
        }
      }
    };
    const alive = async (): Promise<void> => {
      try {
        await sql`SELECT 1`.execute((await deps.manager.data(connectionId)).db);
      } catch (error) {
        throw new Away('away', { cause: error });
      }
    };

    for (const entry of look.declared) {
      const posted = entry.posted!.filter((one) => one.addOn === addOn);
      if (posted.length === 0) continue;
      const own = tableOf(view, entry.table);
      if (own !== null && own.primaryKey.length === 1) await ofPeople(entry, own, posted);
      await ofUnlinked(entry, posted);
    }
    // One that was asked is asked until somebody decides: what stood beside it may be empty by now.
    const open = new Map<string, number>();
    for (const one of before) {
      const id = listId(one);
      if (right.has(id)) continue;
      const canDecide = listed.has(id) || (await stillLeft(look, one)) !== null;
      if (!canDecide && (await stillLeft(look, one, true)) === null) continue;
      if (!listed.has(id)) listed.set(id, one);
      const group = groups.get(groupOf(one));
      if (group !== undefined) group.stays = true;
      // One on hold is not shown, and takes nobody's room.
      if (canDecide) open.set(one.app, (open.get(one.app) ?? 0) + 1);
    }
    // They come first, with what belongs to them. The others follow while there is room, and the rest has its turn later.
    for (const group of [...groups.values()].sort((a, b) => Number(b.stays) - Number(a.stays))) {
      const taken = open.get(group.app) ?? 0;
      const fresh = [...group.rows.values()].filter((one) => !listed.has(listId(one)));
      if (group.stays || taken < LISTED) {
        for (const one of group.rows.values()) add(listed, one);
        open.set(group.app, taken + fresh.length);
      } else if (fresh.length > 0) out.more.set(group.app, (out.more.get(group.app) ?? 0) + fresh.length);
    }
    return { ...out, maybe: [...listed.values()] };

    /** The people of one table who were removed, or may have been. */
    async function ofPeople(entry: DeclaredPeopleTable, own: ResolvedTable, posted: readonly PostedPeople[]): Promise<void> {
      const who = whoOf(look, entry, own);
      const stamp = look.made.has(own.id) ? stampOf(look, own) : null;
      if (who.size === 0) return;
      const pk = own.primaryKey[0]!;
      for await (const page of here.portions(own, here.whereGone(own, who))) {
        const unsure: Row[] = [];
        for (const row of page) {
          const { gone, sure } = here.gone(own, row, who);
          if (!gone) continue;
          const at = stamp === null ? null : (readInstant(row[stamp])?.getTime() ?? null);
          if (!sure && at === null) {
            unsure.push(row);
            continue;
          }
          await ofThese([row], { sure: true, at }, { table: own.id, key: rowKeyOf(own, row) });
          await pause();
        }
        if (unsure.length > 0) await ofThese(unsure, { sure: false, at: null }, null);
        await pause();
      }

      async function ofThese(rows: readonly Row[], whose: Whose, person: { table: string; key: string } | null): Promise<void> {
        const pks = rows.map((row) => row[pk]);
        const theirs = await theirCopyRows({ db: here.db, view, shared: { meta, connectionId }, copies: entry.copies.filter((copy) => copy.through === undefined), address: '', pks, ownRows: rows, ownTable: own, ownPhone: entry.phone, tableOf: (id) => tableOf(view, id), linksOnly: true });
        const on = new Map(theirs.map((one) => [one.table.id, one.rows.filter((row) => row.numberOnly !== true)]));
        for (const one of posted) {
          const found = await copiesOf(deps, look, {
            entry,
            posted: one,
            pks,
            rowsOf: (id) => (id === own.id ? rows.map((row) => ({ row, theirs: null })) : (on.get(id) ?? []).map(({ row, columns, shared }) => ({ row, theirs: shared === true ? new Set(columns.keys()) : null }))),
          });
          if (found.length === 0) continue;
          await settle(entry.appKey, await judge(look, entry, own, whose, found, (id, key) => {
            const key_ = tableOf(view, id)?.primaryKey[0] ?? '';
            const row = on.get(id)?.find((candidate) => String(candidate.row[key_]) === key);
            return row === undefined ? null : new Set(row.columns.keys());
          }), person);
        }
      }
    }

    /** What was made of rows with no link to a person (a sale to a guest): the row alone says that its person is gone. */
    async function ofUnlinked(entry: DeclaredPeopleTable, posted: readonly PostedPeople[]): Promise<void> {
      const tables = new Map<string, DeclaredCopy[]>();
      for (const copy of entry.copies) if (copy.path === undefined && copy.through === undefined) tables.set(copy.table, [...(tables.get(copy.table) ?? []), copy]);
      for (const [id, copies] of tables) {
        const table = tableOf(view, id);
        const from = posted.filter((one) => one.source === id || one.up?.to === id);
        if (table === null || table.primaryKey.length !== 1 || from.length === 0 || look.kept.has(id)) continue;
        const who = whoColumns(table, copies.filter((copy) => copy.json !== true && copy.holds !== 'details').map((copy) => copy.column), rolesOf(table, copies));
        if (who.size === 0) continue;
        const links = [...new Set(copies.flatMap((copy) => (copy.via === null || !table.columns.has(copy.via) ? [] : [copy.via])))];
        for await (const page of here.portions(table, sql<boolean>`(${sql.join([here.whereGone(table, who), ...links.map((via) => sql<boolean>`${sql.ref(via)} is null`)], sql` and `)})`)) {
          const told = page.map((row) => ({ row, ...here.gone(table, row, who) })).filter((one) => one.gone);
          for (const sure of [true, false]) {
            const rows = told.filter((one) => one.sure === sure).map((one) => one.row);
            if (rows.length === 0) continue;
            for (const one of from) {
              const found = await copiesOf(deps, look, { entry, posted: one, pks: [], rowsOf: (of) => (of === id ? rows.map((row) => ({ row, theirs: null })) : []) });
              if (found.length > 0) await settle(entry.appKey, await judge(look, entry, null, { sure, at: null }, found, (of) => (of === id ? new Set(who.keys()) : null)), null);
            }
          }
          await pause();
        }
      }
    }
  }

  /** What was installed where when a database was last found to have nothing left to look through: an hour with nothing new asks no more than this. */
  const settled = new Map<string, string>();
  async function installs(): Promise<(connectionId: string) => string> {
    const rows = await meta.db.selectFrom('adminium_manifests').select(['id', 'version', 'status', 'updatedAt', 'connectionId']).orderBy('id').execute();
    return (connectionId) => JSON.stringify(rows.flatMap((row) => (row.connectionId === null || row.connectionId === connectionId ? [[row.id, row.version, row.status, String(row.updatedAt)]] : [])));
  }
  const saidAway = new Set<string>();
  /** Whether rows of an add-on that the list had no room for have some now: nothing of that app's on it is left to decide. */
  async function hasRoom(look: CopiesLook, addOn: string, state: { more: readonly { connection: string; addOn: string; app: string }[]; maybe: readonly MaybeCopy[] }): Promise<boolean> {
    const mine = (one: { connection: string; addOn: string }): boolean => one.connection === look.connectionId && one.addOn === addOn;
    for (const { app } of state.more.filter(mine)) {
      let open = false;
      for (const one of state.maybe) if (!open && mine(one) && one.app === app) open = (await stillLeft(look, one)) !== null;
      if (!open) return true;
    }
    return false;
  }

  async function run(): Promise<void> {
    const before = await once.read();
    if (before.state?.by != null && now() - before.state.by.at < CLAIM_MS) return;
    const holds = holdsRepo(meta);
    const there = new Set((await meta.db.selectFrom('adminium_connections').select('id').execute()).map((row) => row.id));
    const here = <T extends { connection: string }>(all: readonly T[] | undefined): T[] => (all ?? []).filter((one) => there.has(one.connection));
    const state = { seen: here(before.state?.seen), held: here(before.state?.held), tries: here(before.state?.tries), maybe: here(before.state?.maybe), more: here(before.state?.more) };
    const right = here(before.state?.right);
    const inForce = new Set(state.held.length === 0 ? [] : (await holds.active()).map((hold) => hold.id));
    const isFreed = (one: { holds: readonly string[] }): boolean => one.holds.some((id) => !inForce.has(id));
    const stampOfInstalls = await installs();
    const due: { look: CopiesLook; addOn: string; says: string }[] = [];
    for (const connectionId of await readyDatabases(meta)) {
      const waits = [...state.tries, ...state.more].some((one) => one.connection === connectionId) || state.held.some((one) => one.connection === connectionId && isFreed(one));
      const stamp = stampOfInstalls(connectionId);
      if (!waits && settled.get(connectionId) === stamp) continue;
      try {
        const look = await lookAtCopies(deps, connectionId);
        const mine: [string, string][] = [];
        for (const [addOn, says] of look === null ? [] : saidByAddOns(look)) {
          const isNew = !state.seen.some((one) => one.connection === connectionId && one.addOn === addOn && one.says === says);
          if (isNew || state.held.some((one) => one.connection === connectionId && one.addOn === addOn && isFreed(one)) || (await hasRoom(look!, addOn, state))) mine.push([addOn, says]);
        }
        if (mine.length === 0) settled.set(connectionId, stamp);
        for (const [addOn, says] of mine) due.push({ look: look!, addOn, says });
      } catch (error) {
        // Not to be read now: asked again every hour, and said once.
        if (!saidAway.has(connectionId)) deps.logger?.warn({ err: error, connectionId }, 'privacy: a database could not be looked through for what add-ons hold of people removed earlier; it is tried again');
        saidAway.add(connectionId);
      }
    }
    if (due.length === 0) return;
    const by = randomUUID();
    let stamp = before.stamp;
    let at = now();
    const write = async (working: boolean): Promise<void> => {
      const { seen, ...lists } = state;
      const kept = Object.fromEntries(Object.entries({ ...lists, right }).filter(([, all]) => all.length > 0));
      const moved = await once.write({ by: working ? { id: by, at: now() } : null, seen, ...kept }, stamp);
      if (moved === null) throw new TakenOver();
      [stamp, at] = [moved, now()];
    };
    await write(true);
    // SQLite answers without a pause: the server's other work gets its turn.
    const turn = async (): Promise<void> => {
      await new Promise((next) => setImmediate(next));
      if (now() - at >= BEAT_MS) await write(true);
    };
    for (const [index, { look, addOn, says }] of due.entries()) {
      const { connectionId } = look;
      const others = <T extends { connection: string; addOn: string }>(all: readonly T[]): T[] => all.filter((one) => one.connection !== connectionId || one.addOn !== addOn);
      const times = state.tries.find((one) => one.connection === connectionId && one.addOn === addOn)?.times ?? 0;
      const holdsBefore = await holds.active();
      let found: Outcome | null = null;
      try {
        found = await lookThrough(look, addOn, new Set(right.map(listId)), state.maybe.filter((one) => one.connection === connectionId && one.addOn === addOn), turn);
      } catch (error) {
        if (error instanceof TakenOver) throw error;
        deps.logger?.warn({ err: error instanceof Away ? error.cause : error, connectionId, addOn }, 'privacy: an add-on could not be looked through to its end for people removed earlier');
        if (error instanceof Away) {
          await write(index < due.length - 1);
          continue;
        }
      }
      state.tries = others(state.tries);
      if (found === null && times + 1 < TRIES) state.tries.push({ connection: connectionId, addOn, times: times + 1 });
      else {
        saidAway.delete(connectionId);
        state.seen = [...others(state.seen), { connection: connectionId, addOn, says }];
      }
      if (found !== null) {
        state.maybe = [...others(state.maybe), ...found.maybe];
        state.more = [...others(state.more), ...[...found.more].map(([app, count]) => ({ connection: connectionId, addOn, app, count }))];
        // Those before and after: one placed or lifted meanwhile is among them.
        state.held = [...others(state.held), ...(found.held === 0 ? [] : [{ connection: connectionId, addOn, holds: [...new Set([...holdsBefore, ...(await holds.active())].map((hold) => hold.id))] }])];
        const after = Object.fromEntries(Object.entries({ rows: found.rows, held: found.held, refused: found.refused, unsure: found.maybe.length + [...found.more.values()].reduce((sum, count) => sum + count, 0) }).filter(([, count]) => count > 0));
        if (Object.keys(after).length > 0) {
          await auditRepo(meta).append({ actorKind: 'system', actorId: null, actorLabel: 'privacy', category: 'data', action: COPIES_EMPTIED, connectionId, changes: { after: { addOn, ...after } } }, now());
          deps.logger?.info?.({ connectionId, addOn, ...after }, 'privacy: an add-on was looked through for what it still held of people removed earlier');
        }
      }
      await write(index < due.length - 1);
    }
  }

  let running: Promise<void> | null = null;
  return {
    /** Looks through what is there to look through. Never throws. */
    settle: () =>
      (running ??= run()
        .catch((error: unknown) => {
          if (!(error instanceof TakenOver)) deps.logger?.warn({ err: error }, 'privacy: add-ons could not be looked through for people removed earlier');
        })
        .finally(() => {
          running = null;
        })),
  };
}
