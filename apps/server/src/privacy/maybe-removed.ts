// SPDX-License-Identifier: MIT
/**
 * TEXTS THAT MAY BE LEFT FROM REMOVED PEOPLE, for a person to decide on.
 *
 * The one-time work on people removed earlier (`worked-out-again.ts`) writes
 * only where a removal left a sure sign. A row whose person's fields are
 * blank while a text worked out from them still says something may be a
 * removed person's, or a customer another program wrote down with a full name
 * and nothing else. Nothing on the row tells which, so it is listed by its
 * key, and somebody who may erase people looks at the text and says: empty
 * it, or it is right and goes off the list.
 *
 * Every row is read again when the list is opened and again, held, when it is
 * written. One whose text is in step by now, whose person has a name again,
 * that is on hold or gone, is not shown and never written. Reach is the
 * privacy scope's: whoever has an app's people alone sees that app's rows.
 *
 * On the same list: what an add-on still holds of somebody who may have been
 * removed while it didn't say what its rows hold (`copies-left.ts`).
 */
import { onceState, CLAIM_MS } from '../meta/once-state.js';
import { writableConnections } from '../connections/own-writes.js';
import { openOfStoredRow, type LoggedOpen } from '../crud/read-log-door.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { ConflictError } from '../errors.js';
import { filesRepo, isRowHeld, manifestsRepo } from '@adminium/meta';
import { fileIdsIn } from '../files/column-values.js';
import { COPIES_LEFT, emptyCopies, lookAtCopies, stillLeft, wouldBe, type CopiesLeftDeps, type CopiesLook, type CopiesState } from './copies-left.js';
import { pkOf } from './erase-rows.js';
import { NO_SECRETS, rowsByKey, tableOf } from './reading.js';
import type { AppScope } from './scope.js';
import { listId, lookAt, looksAgain, SETTING, stampOf, whoOf, type Look, type Maybe, type State } from './worked-out-again.js';

const busy = (): ConflictError => new ConflictError('The list is being changed at this moment. Try again.', 'WRITE_CONFLICT', { retry: true });

/** How many rows one answer shows. */
export const SHOWN = 50;

export interface MaybeRow {
  connectionId: string;
  database: string;
  table: string;
  tableLabel: string;
  key: string;
  /** The add-on whose row it is, by its name; null: a row with a text Adminium worked out. */
  addOn: string | null;
  /** The row would be deleted, not emptied. */
  whole: boolean;
  /** Each text as it stands, and as it would be worked out again. */
  texts: { column: string; label: string; text: string; after: string | null }[];
}

export interface MaybeList {
  /** A server is looking through a database now: nothing is decided meanwhile. */
  looking: boolean;
  rows: MaybeRow[];
  /** How many are on the list, those shown among them. */
  total: number;
  /** How many more were found than the list has room for. */
  more: number;
  /** The rows of read-logged tables among those shown. */
  logged: LoggedOpen[];
}

export interface ChosenRow {
  connectionId: string;
  table: string;
  key: string;
}

export function createMaybeRemoved(deps: Omit<CopiesLeftDeps, 'logger'>) {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const once = onceState(meta, SETTING, now);
  const copies = onceState(meta, COPIES_LEFT, now);
  const isLooking = (state: Pick<State, 'by'> | null): boolean => state?.by != null && now() - state.by.at < CLAIM_MS;

  /** The databases as a request reaches them, each looked at once. */
  function databases<T>(look: (connectionId: string) => Promise<T | null>) {
    const looks = new Map<string, Promise<T | null>>();
    return (connectionId: string): Promise<T | null> => {
      let known = looks.get(connectionId);
      // One that is away shows nothing today; its rows stay on the list.
      if (known === undefined) looks.set(connectionId, (known = look(connectionId).catch(() => null)));
      return known;
    };
  }
  /** Whether this reach is told of an add-on's row: it was handed over by an app within it. */
  const reaches = (look: CopiesLook, one: { app: string; addOn: string; table: string }): boolean =>
    look.declared.some((entry) => entry.appKey === one.app && entry.posted!.some((posted) => posted.addOn === one.addOn && posted.tables.some((held) => held.table === one.table)));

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
  async function still(look: Look, one: Maybe): Promise<{ table: ResolvedTable; row: Row; columns: string[]; values: Row } | null> {
    const table = tableOf(look.view, one.table);
    const theirs = table === null ? undefined : look.theirs.get(table.id);
    if (table === null || theirs === undefined || look.kept.has(table.id) || isRowHeld(look.here.held, one.connection, table.id, one.key)) return null;
    const row = (await rowsByKey(look.here.db, table, one.key))[0];
    if (row === undefined || !(await isAboutNobody(look, table, row))) return null;
    const { values } = look.here.left(table, row, theirs.roles);
    const columns = one.columns.filter((column) => column in values);
    return columns.length === 0 ? null : { table, row, columns, values };
  }

  async function list(scope: AppScope): Promise<MaybeList> {
    const [{ state }, { state: left }] = [await once.read(), await copies.read()];
    const out: MaybeList = { looking: isLooking(state) || isLooking(left), rows: [], total: 0, more: 0, logged: [] };
    const [maybe, handed] = [state?.maybe ?? [], left?.maybe ?? []];
    if (maybe.length + handed.length === 0) return out;
    const writable = await writableConnections(meta);
    const names = new Map((await meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
    /** One row that is there to decide on. */
    const show = (connectionId: string, id: string, key: string, table: ResolvedTable, row: Row, more: Pick<MaybeRow, 'addOn' | 'whole'>, texts: readonly { column: string; text: string; after: string | null }[]): void => {
      out.total += 1;
      if (table.table.readLog !== undefined) out.logged.push(openOfStoredRow(connectionId, table, row, 'privacy'));
      out.rows.push({
        connectionId,
        database: names.get(connectionId) ?? '',
        table: id,
        tableLabel: table.table.label ?? table.name,
        key,
        ...more,
        texts: texts.map((one) => ({ ...one, label: table.table.columns.find((entry) => entry.name === one.column)?.label ?? one.column })),
      });
    };
    const at = databases((connectionId) => lookAt(deps, connectionId, scope));
    for (const one of maybe) {
      const look = writable.has(one.connection) ? await at(one.connection) : null;
      if (look === null || !look.theirs.has(tableOf(look.view, one.table)?.id ?? '')) continue;
      if (out.rows.length >= SHOWN) {
        out.total += 1;
        continue;
      }
      const found = await still(look, one);
      if (found === null) continue;
      const { table, row, columns, values } = found;
      show(one.connection, one.table, one.key, table, row, { addOn: null, whole: false }, columns.map((column) => ({ column, text: String(row[column]), after: values[column] === null || values[column] === undefined || values[column] === '' ? null : String(values[column]) })));
    }
    if (handed.length > 0) {
      const copiesAt = databases((connectionId) => lookAtCopies(deps, connectionId, scope));
      const addOns = await namesOf(handed.map((one) => one.addOn));
      for (const one of handed) {
        const look = writable.has(one.connection) ? await copiesAt(one.connection) : null;
        if (look === null || !reaches(look, one)) continue;
        if (out.rows.length >= SHOWN) {
          out.total += 1;
          continue;
        }
        const found = await stillLeft(look, one);
        if (found === null) continue;
        const { table, row, whole } = found;
        const texts: { column: string; text: string; after: string | null }[] = [];
        for (const [column, after] of wouldBe(look, found)) if (row[column] !== null && row[column] !== undefined && row[column] !== '') texts.push({ column, text: await textOf(row[column]), after });
        show(one.connection, one.table, one.key, table, row, { addOn: addOns.get(one.addOn) ?? one.addOn, whole }, texts);
      }
    }
    // Rows past the list's room are known by their number alone, of the whole database.
    if (scope === null) out.more = [...(state?.more ?? []), ...(left?.more ?? [])].reduce((sum, one) => sum + one.count, 0);
    return out;
  }

  /** What a value of an add-on's row reads as: a file by its name. */
  async function textOf(value: unknown): Promise<string> {
    if (value instanceof Date) return value.toISOString();
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    const files = await Promise.all(fileIdsIn(text).map(async (id) => (await filesRepo(meta).findById(id))?.filename ?? id));
    return files.length === 0 ? text : files.join(', ');
  }

  /** The names of add-ons, by their key. */
  async function namesOf(keys: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const key of new Set(keys)) {
      const document = (await manifestsRepo(meta, NO_SECRETS).listByKey(key)).find((one) => one.row.kind === 'add-on')?.document as { name?: unknown } | undefined;
      if (typeof document?.name === 'string') out.set(key, document.name);
    }
    return out;
  }

  /** Takes these rows off the list: the state is read again until nobody was in between. `right`: somebody said that they are, and a second look leaves them alone. */
  async function takeOff(ids: ReadonlySet<string>, areRight: boolean): Promise<void> {
    for (let tries = 0; tries < 5; tries += 1) {
      const { state, stamp } = await once.read();
      if (state === null) return;
      const { maybe = [], more = [], right = [], ...rest } = state;
      const left = maybe.filter((one) => !ids.has(listId(one)));
      // Once all of a database's are decided on, how many had no room says nothing any more.
      const counts = more.filter((one) => left.some((row) => row.connection === one.connection));
      const known = new Set(right.map(listId));
      const said = [...right, ...(areRight ? maybe.filter((one) => ids.has(listId(one)) && !known.has(listId(one))).map(({ connection, table, key }) => ({ connection, table, key })) : [])].filter((one) => looksAgain(state, one.connection));
      if ((await once.write({ ...rest, ...(said.length === 0 ? {} : { right: said }), ...(left.length === 0 ? {} : { maybe: left }), ...(counts.length === 0 ? {} : { more: counts }) }, stamp)) !== null) return;
    }
    throw busy();
  }

  /** The same for the rows of add-ons: what was said right is remembered for good, since an add-on's next version may be looked through again. */
  async function takeCopiesOff(ids: ReadonlySet<string>, areRight: boolean): Promise<void> {
    for (let tries = 0; tries < 5; tries += 1) {
      const { state, stamp } = await copies.read();
      if (state === null) return;
      const { maybe = [], more = [], right = [], ...rest } = state;
      const left = maybe.filter((one) => !ids.has(listId(one)));
      const counts = more.filter((one) => left.some((row) => row.connection === one.connection && row.addOn === one.addOn));
      const known = new Set(right.map(listId));
      const said = [...right, ...(areRight ? maybe.filter((one) => ids.has(listId(one)) && !known.has(listId(one))).map(({ connection, table, key }) => ({ connection, table, key })) : [])];
      const next: CopiesState = { ...rest, ...(said.length === 0 ? {} : { right: said }), ...(left.length === 0 ? {} : { maybe: left }), ...(counts.length === 0 ? {} : { more: counts }) };
      if ((await copies.write(next, stamp)) !== null) return;
    }
    throw busy();
  }

  /** Decides on the chosen rows that are on the list and within reach. `kept`: left as they are, because they are on hold, changed since, or refused by the database. */
  async function decide(scope: AppScope, action: 'empty' | 'keep', chosen: readonly ChosenRow[]): Promise<{ rows: number; audit: number; kept: number }> {
    const [{ state }, { state: left }] = [await once.read(), await copies.read()];
    if (isLooking(state) || isLooking(left)) throw new ConflictError('Adminium is looking through a database for these texts right now. Try again in a few minutes.', 'CONFLICT', { reason: 'looking' });
    const wanted = new Set(chosen.map((one) => listId({ ...one, connection: one.connectionId })));
    const writable = await writableConnections(meta);
    const at = databases((connectionId) => lookAt(deps, connectionId, scope));
    const out = { rows: 0, audit: 0, kept: 0 };
    const off = new Set<string>();
    for (const one of (state?.maybe ?? []).filter((entry) => wanted.has(listId(entry)))) {
      const look = writable.has(one.connection) ? await at(one.connection) : null;
      const table = look === null ? null : tableOf(look.view, one.table);
      const theirs = table === null ? undefined : look!.theirs.get(table.id);
      if (look === null || table === null || theirs === undefined) continue;
      if (action === 'keep') {
        off.add(listId(one));
        out.rows += 1;
        continue;
      }
      try {
        const found = await still(look, one);
        const done = found === null ? null : await look.here.write(meta, table, pkOf(table, found.row), theirs.roles, new Set(found.columns));
        if (done?.written !== true) {
          out.kept += 1;
          continue;
        }
        out.rows += 1;
        out.audit += done.audit;
        off.add(listId(one));
      } catch {
        // The database refused this one, and said so with the row in it: it stays listed, and the others go on.
        out.kept += 1;
      }
    }
    if (off.size > 0) await takeOff(off, action === 'keep');
    const handed = (left?.maybe ?? []).filter((entry) => wanted.has(listId(entry)));
    const copiesAt = databases((connectionId) => lookAtCopies(deps, connectionId, scope));
    const done = new Set<string>();
    for (const one of handed) {
      const look = writable.has(one.connection) ? await copiesAt(one.connection) : null;
      if (look === null || !reaches(look, one)) continue;
      if (action === 'empty') {
        try {
          const found = await stillLeft(look, one);
          if (found === null || (await emptyCopies(deps, look, [found], found.beside)).rows === 0) {
            out.kept += 1;
            continue;
          }
        } catch {
          out.kept += 1;
          continue;
        }
      }
      out.rows += 1;
      done.add(listId(one));
    }
    if (done.size > 0) await takeCopiesOff(done, action === 'keep');
    return out;
  }

  return { list, decide };
}
