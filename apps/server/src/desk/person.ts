// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHO A PERSON IS ON A SUPPORT DESK: the desks of the apps in scope, and on
 * each their tickets (those the privacy search found, an erased or asked-for
 * customer row's, and those written from an address of theirs), their names
 * and their addresses. What the erase writes (`erase.ts`) and the export
 * holds (`export.ts`) are read from this.
 */
import { manifestsRepo, type MetaDb } from '@adminium/meta';
import { sql } from 'kysely';

import type { SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { appKeyOfTable } from '../leave/runtime.js';
import { inScope, type AppScope } from '../privacy/scope.js';
import { NO_SECRETS, PRESENT } from '../privacy/sources.js';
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
  apps: AppScope;
  rows: readonly DeskPersonRow[];
}

export interface DeskPersonDeps {
  meta: MetaDb;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  target(readerKey: string): Promise<DeskTarget | null>;
  keys: Pick<DeskMailKeys, 'addressKeys'>;
}

const BATCH = 500;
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
  /** Rows of a desk table whose column is one of the values. */
  rowsIn(place: DeskPlace, name: DeskTableName, column: string, values: readonly string[]): Promise<Row[]>;
  /** Rows of a desk table holding one of these addresses (any case) or address keys. */
  byAddress(place: DeskPlace, name: DeskTableName, addresses: readonly string[], keys: readonly string[]): Promise<Row[]>;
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

  /** Rows of a desk table whose column is one of the values, in batches. */
  async function rowsIn(place: DeskPlace, name: DeskTableName, column: string, values: readonly string[]): Promise<Row[]> {
    const id = place.table(name);
    if (id === null || values.length === 0 || !place.rows.has(name, column)) return [];
    const out: Row[] = [];
    for (const batch of chunks(values)) {
      const query = place.target.db.selectFrom(id as never).selectAll().where(ref(place, column), 'in', batch.map((one) => place.rows.bound(name, column, one)) as never);
      out.push(...((await query.execute()) as Row[]));
    }
    return out;
  }

  /** Rows of a desk table whose text column is one of these addresses (any case), or whose key column is one of these keys. */
  async function byAddress(place: DeskPlace, name: DeskTableName, addresses: readonly string[], keys: readonly string[]): Promise<Row[]> {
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
    return [...found.values()];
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
          for (const row of rows) tickets.set(String(row['id']), row);
        }
      }
      for (const row of tickets.values()) {
        const name = textOf(row['name']);
        if (name !== null) names.add(name);
      }
      const addressKeys = (await Promise.all([...addresses].map((address) => deps.keys.addressKeys(address)))).flat();
      return { place, customers, tickets: [...tickets.values()], person: { names: [...names], addresses: [...addresses] }, addressKeys };
    }
  }

  return { desksIn, placeOf, find: async (input) => Promise.all((await desksIn(input.apps)).map((place) => findOn(place, input))), findOn, rowsIn, byAddress };
}
