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
 */
import { onceState, CLAIM_MS } from '../meta/once-state.js';
import { writableConnections } from '../connections/own-writes.js';
import { openOfStoredRow, type LoggedOpen } from '../crud/read-log-door.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { ConflictError } from '../errors.js';
import { isRowHeld, type MetaDb } from '@adminium/meta';
import { pkOf } from './erase-rows.js';
import { rowsByKey, tableOf } from './reading.js';
import type { AppScope } from './scope.js';
import { listId, lookAt, looksAgain, SETTING, stampOf, whoOf, type Look, type Maybe, type State, type WorkedOutAgainDeps } from './worked-out-again.js';

/** How many rows one answer shows. */
export const SHOWN = 50;

export interface MaybeRow {
  connectionId: string;
  database: string;
  table: string;
  tableLabel: string;
  key: string;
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

export function createMaybeRemoved(deps: Pick<WorkedOutAgainDeps, 'meta' | 'manager' | 'now'>) {
  const { meta } = deps;
  const now = deps.now ?? Date.now;
  const once = onceState(meta, SETTING, now);
  const isLooking = (state: State | null): boolean => state?.by != null && now() - state.by.at < CLAIM_MS;

  /** The databases as a request reaches them, each looked at once. */
  function databases(scope: AppScope) {
    const looks = new Map<string, Promise<Look | null>>();
    return (connectionId: string): Promise<Look | null> => {
      let look = looks.get(connectionId);
      // One that is away shows nothing today; its rows stay on the list.
      if (look === undefined) looks.set(connectionId, (look = lookAt(deps, connectionId, scope).catch(() => null)));
      return look;
    };
  }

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
    const { state } = await once.read();
    const out: MaybeList = { looking: isLooking(state), rows: [], total: 0, more: 0, logged: [] };
    const maybe = state?.maybe ?? [];
    if (maybe.length === 0) return out;
    const writable = await writableConnections(meta);
    const names = new Map((await meta.db.selectFrom('adminium_connections').select(['id', 'name']).execute()).map((row) => [row.id, row.name]));
    const at = databases(scope);
    for (const one of maybe) {
      const look = writable.has(one.connection) ? await at(one.connection) : null;
      if (look === null || !look.theirs.has(tableOf(look.view, one.table)?.id ?? '')) continue;
      if (out.rows.length >= SHOWN) {
        out.total += 1;
        continue;
      }
      const found = await still(look, one);
      if (found === null) continue;
      out.total += 1;
      const { table, row, columns, values } = found;
      if (table.table.readLog !== undefined) out.logged.push(openOfStoredRow(one.connection, table, row, 'privacy'));
      out.rows.push({
        connectionId: one.connection,
        database: names.get(one.connection) ?? '',
        table: one.table,
        tableLabel: table.table.label ?? table.name,
        key: one.key,
        texts: columns.map((column) => ({ column, label: table.table.columns.find((entry) => entry.name === column)?.label ?? column, text: String(row[column]), after: values[column] === null || values[column] === undefined || values[column] === '' ? null : String(values[column]) })),
      });
    }
    // Rows past the list's room are known by their number alone, of the whole database.
    if (scope === null) out.more = (state?.more ?? []).reduce((sum, one) => sum + one.count, 0);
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
    throw new ConflictError('The list is being changed at this moment. Try again.', 'WRITE_CONFLICT', { retry: true });
  }

  /** Decides on the chosen rows that are on the list and within reach. `kept`: left as they are, because they are on hold, changed since, or refused by the database. */
  async function decide(scope: AppScope, action: 'empty' | 'keep', chosen: readonly ChosenRow[]): Promise<{ rows: number; audit: number; kept: number }> {
    const { state } = await once.read();
    if (isLooking(state)) throw new ConflictError('Adminium is looking through a database for these texts right now. Try again in a few minutes.', 'CONFLICT', { reason: 'looking' });
    const wanted = new Set(chosen.map((one) => listId({ ...one, connection: one.connectionId })));
    const writable = await writableConnections(meta);
    const at = databases(scope);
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
    return out;
  }

  return { list, decide };
}
