// SPDX-License-Identifier: MIT
/**
 * WHO A PERSON IS ON A SUPPORT DESK: the desks of the apps in scope, and on
 * each their tickets (those the privacy search found, an erased or asked-for
 * customer row's, and those written from an address of theirs), their names
 * and their addresses. What the erase writes (`erase.ts`) and the export
 * holds (`export.ts`) are read from this.
 *
 * WHOSE WORDS. A message or a note a mail brought keeps its sender's address,
 * and a chat line the address its visitor typed (`address`, `address_key`):
 * a mail from somebody else let in on a person's ticket, or a chat added to
 * it, is the sender's, never the ticket's. So a person's words are those on
 * their tickets that name no other sender, and those anywhere that name them
 * ({@link DeskPersonFinder.wordsOf}).
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readInstant } from '../crud/moments.js';
import { appKeyOfTable } from '../leave/runtime.js';
import type { Others } from '../privacy/others.js';
import { inScope, type AppScope } from '../privacy/scope.js';
import { NO_SECRETS, PRESENT } from '../privacy/sources.js';
import { normaliseAddress } from '../public-api/claim-code.js';
import { deskDoorRows, textOf, type DeskDoorRows, type DeskTableName } from './door-rows.js';
import { deskReaderKey } from './mail/inbound.js';
import type { DeskMailKeys } from './mail/keys.js';
import type { DeskTarget } from './mail/rows.js';

/** One row the privacy search found, as it was before anything was written. */
export interface DeskPersonRow {
  connectionId: string;
  table: string;
  key: string;
  before: Readonly<Record<string, unknown>>;
}

export interface DeskPersonInput {
  /** Their address, or `''` when none is known (by phone). */
  address: string;
  /** Whether tickets, Cc rows and held mail are found by the address too, not by their customer rows alone. */
  byAddress: boolean;
  /** An erasure gone on with: what came by the address after this is somebody new's. */
  until?: number | undefined;
  apps: AppScope;
  rows: readonly DeskPersonRow[];
  /** Rows of somebody else's that only name the address for letters (`privacy/others.ts`): a ticket of such a customer is theirs. */
  others?: Others | undefined;
}

export interface DeskPersonDeps {
  meta: MetaDb;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  target(readerKey: string): Promise<DeskTarget | null>;
  keys: Pick<DeskMailKeys, 'addressKeys'>;
}

const BATCH = 500;
/** Whether a desk's row was there by then. One that keeps no time was. */
function cameBy(row: Row, until: number | undefined): boolean {
  const at = until === undefined ? null : readInstant(row['created_at'] ?? row['received_at'] ?? row['added_at']);
  return at === null || at.getTime() <= until!;
}
const chunks = <T>(list: readonly T[]): T[][] => {
  const out: T[][] = [];
  for (let at = 0; at < list.length; at += BATCH) out.push(list.slice(at, at + BATCH));
  return out;
};

/** One desk in scope: where it is, and how to write it. */
export interface DeskPlace {
  target: DeskTarget;
  rows: DeskDoorRows;
  table: (name: DeskTableName) => string | null;
}

export interface DeskPerson {
  place: DeskPlace;
  customers: string[];
  tickets: Row[];
  person: { names: string[]; addresses: string[] };
  addressKeys: string[];
  until?: number | undefined;
}

export interface DeskPersonFinder {
  /** The desks of the apps in scope. */
  desksIn(apps: AppScope): Promise<DeskPlace[]>;
  /** The desk a reader key names, as a place. */
  placeOf(target: DeskTarget): DeskPlace;
  /** The person on each desk in scope. */
  find(input: DeskPersonInput): Promise<DeskPerson[]>;
  /** The person on one desk. */
  findOn(place: DeskPlace, input: DeskPersonInput): Promise<DeskPerson>;
  /** Rows of a desk table whose column is one of the values; at most `cap` when given (one past it says there were more). */
  rowsIn(place: DeskPlace, name: DeskTableName, column: string, values: readonly string[], cap?: number): Promise<Row[]>;
  /** Rows of a desk table holding one of these addresses (any case) or address keys. */
  byAddress(place: DeskPlace, name: DeskTableName, addresses: readonly string[], keys: readonly string[], until?: number): Promise<Row[]>;
  /**
   * The person's words in a table that keeps whose they are (see the
   * header): `own`, on their tickets and naming no other sender (staff's
   * included: they are on the person's ticket); `elsewhere`, naming them on
   * somebody else's ticket; `others`, on their tickets but naming another
   * sender, which are that sender's.
   */
  wordsOf(person: DeskPerson, name: 'messages' | 'notes' | 'chatLines', cap?: number): Promise<{ own: Row[]; elsewhere: Row[]; others: Row[] }>;
  /** Whether a row names a sender who is not this person. */
  otherSender(person: DeskPerson, row: Row): boolean;
}

export function createDeskPersonFinder(deps: DeskPersonDeps): DeskPersonFinder {
  function placeOf(target: DeskTarget): DeskPlace {
    const rows = deskDoorRows(target);
    return {
      target,
      rows,
      table: (name) => {
        try {
          return rows.table(name).id;
        } catch {
          return null;
        }
      },
    };
  }

  /** The desks of the apps in scope. */
  async function desksIn(apps: AppScope): Promise<DeskPlace[]> {
    const installed = (await manifestsRepo(deps.meta, NO_SECRETS).list('app')).filter((entry) => entry.row.connectionId !== null && PRESENT.has(entry.row.status) && inScope(apps, entry.row.id));
    const out: DeskPlace[] = [];
    const seen = new Set<string>();
    for (const entry of installed) {
      const connectionId = entry.row.connectionId!;
      const view = await deps.viewFor(connectionId);
      if (view === null) continue;
      for (const table of view.model.tables) {
        if (table.desk === undefined || seen.has(`${connectionId}\n${table.id}`)) continue;
        if ((await appKeyOfTable(deps.meta, connectionId, table.id)) !== entry.row.manifestKey) continue;
        const target = await deps.target(deskReaderKey(connectionId, table.id));
        if (target === null) continue;
        seen.add(`${connectionId}\n${table.id}`);
        out.push(placeOf(target));
      }
    }
    return out;
  }

  const ref = (place: DeskPlace, column: string) => place.target.db.dynamic.ref(column);

  /** Rows of a desk table whose column is one of the values, in batches; past `cap`, one more and no further. */
  async function rowsIn(place: DeskPlace, name: DeskTableName, column: string, values: readonly string[], cap?: number): Promise<Row[]> {
    const id = place.table(name);
    if (id === null || values.length === 0 || !place.rows.has(name, column)) return [];
    const out: Row[] = [];
    for (const batch of chunks(values)) {
      let query = place.target.db.selectFrom(id as never).selectAll().where(ref(place, column), 'in', batch.map((one) => place.rows.bound(name, column, one)) as never);
      if (cap !== undefined) query = query.orderBy(ref(place, 'id')).limit(cap + 1 - out.length);
      out.push(...((await query.execute()) as Row[]));
      if (cap !== undefined && out.length > cap) break;
    }
    return out;
  }

  /** Whether a row names a sender who is not this person: an address of somebody else's, or a key of none of theirs. */
  function otherSender(person: DeskPerson, row: Row): boolean {
    const address = textOf(row['address']);
    const key = textOf(row['address_key']);
    if (address === null && key === null) return false;
    if (address !== null && person.person.addresses.some((one) => normaliseAddress(one) === normaliseAddress(address))) return false;
    if (key !== null && person.addressKeys.includes(key)) return false;
    return true;
  }

  async function wordsOf(person: DeskPerson, name: 'messages' | 'notes' | 'chatLines', cap?: number): Promise<{ own: Row[]; elsewhere: Row[]; others: Row[] }> {
    const { place } = person;
    const ids = new Set(person.tickets.map((row) => String(row['id'])));
    const on = await rowsIn(place, name, 'ticket_id', [...ids], cap);
    const own = on.filter((row) => !otherSender(person, row));
    const others = on.filter((row) => otherSender(person, row));
    const named = person.person.addresses.length > 0 || person.addressKeys.length > 0 ? await byAddress(place, name, person.person.addresses, person.addressKeys, person.until) : [];
    const elsewhere = named.filter((row) => !ids.has(String(row['ticket_id'])));
    return { own, elsewhere: cap === undefined ? elsewhere : elsewhere.slice(0, cap + 1), others };
  }

  /** Rows of a desk table whose text column is one of these addresses (any case), or whose key column is one of these keys. */
  async function byAddress(place: DeskPlace, name: DeskTableName, addresses: readonly string[], keys: readonly string[], until?: number): Promise<Row[]> {
    const id = place.table(name);
    if (id === null) return [];
    const found = new Map<string, Row>();
    if (addresses.length > 0 && place.rows.has(name, 'address')) {
      for (const batch of chunks(addresses)) {
        const rows = (await place.target.db
          .selectFrom(id as never)
          .selectAll()
          .where(sql`lower(${ref(place, 'address')})`, 'in', batch as never)
          .execute()) as Row[];
        for (const row of rows) found.set(String(row['id']), row);
      }
    }
    for (const row of await rowsIn(place, name, 'address_key', keys)) found.set(String(row['id']), row);
    return [...found.values()].filter((row) => cameBy(row, until));
  }

  async function findOn(place: DeskPlace, input: DeskPersonInput): Promise<DeskPerson> {
    {
      const { target } = place;
      const customersId = place.table('customers');
      const here = input.rows.filter((row) => row.connectionId === target.connectionId);
      const customers = customersId === null ? [] : [...new Set(here.filter((row) => row.table === customersId).map((row) => row.key))];
      const names = new Set<string>();
      const addresses = new Set<string>(input.address === '' ? [] : [input.address]);
      for (const row of here.filter((one) => one.table === customersId || one.table === target.tickets.id)) {
        const name = textOf(row.before['name']);
        if (name !== null) names.add(name);
        const email = textOf(row.before['email']);
        if (email !== null && email.includes('@')) addresses.add(email.trim().toLowerCase());
      }
      for (const row of await rowsIn(place, 'emails', 'customer_id', customers)) {
        const address = textOf(row['address']);
        if (address !== null && address.includes('@')) addresses.add(address.trim().toLowerCase());
      }
      // Their tickets: those the search found (emptied before this step reads them), an erased customer's, and those
      // written from an address of theirs.
      const tickets = new Map<string, Row>();
      const found = [...new Set(here.filter((row) => row.table === target.tickets.id).map((row) => row.key))];
      for (const row of await rowsIn(place, 'tickets', 'id', found)) tickets.set(String(row['id']), row);
      if (target.tickets.columns.has('customer_id')) for (const row of await rowsIn(place, 'tickets', 'customer_id', customers)) tickets.set(String(row['id']), row);
      const ticketAddresses = input.byAddress ? [...addresses] : [];
      if (ticketAddresses.length > 0 && target.tickets.columns.has('email')) {
        for (const batch of chunks(ticketAddresses)) {
          const rows = (await target.db
            .selectFrom(target.tickets.id as never)
            .selectAll()
            .where(sql`lower(${ref(place, 'email')})`, 'in', batch as never)
            .execute()) as Row[];
          for (const row of rows.filter((one) => cameBy(one, input.until))) if (input.others?.has(target.connectionId, customersId, row['customer_id']) !== true) tickets.set(String(row['id']), row);
        }
      }
      for (const row of tickets.values()) {
        const name = textOf(row['name']);
        if (name !== null) names.add(name);
      }
      const addressKeys = (await Promise.all([...addresses].map((address) => deps.keys.addressKeys(address)))).flat();
      return { place, customers, tickets: [...tickets.values()], person: { names: [...names], addresses: [...addresses] }, addressKeys, until: input.until };
    }
  }

  return { desksIn, placeOf, find: async (input) => Promise.all((await desksIn(input.apps)).map((place) => findOn(place, input))), findOn, rowsIn, byAddress, wordsOf, otherSender };
}
